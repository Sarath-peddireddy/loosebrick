"""listens to a langchain or langgraph agent and turns what it does into steps. loosebrick.watch() uses this.

langchain logs any mistake made in here and carries on, so the agent itself never breaks.
"""
import atexit
import json

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.documents import Document
from langchain_core.language_models import BaseLanguageModel
from langchain_core.messages import BaseMessage
from langchain_core.runnables import Runnable
from langchain_core.tools import BaseTool

from .recording import Place, converters, current, here, langchain_place, new_run, plain


def text(message):
    """the words in a message. some models send a list of parts instead of plain text"""
    said = message.content
    if isinstance(said, str):
        return said
    return "".join(part if isinstance(part, str) else part.get("text") or "" for part in said)


def simple(thing):
    if isinstance(thing, BaseMessage):
        return {"from": thing.type, "text": text(thing)}
    if isinstance(thing, Document):
        return {"text": thing.page_content, "data": thing.metadata}
    return None


converters.append(simple)


def only(state, before=None):
    """the part of an agent's input or output that a person wants to read"""
    if isinstance(state, BaseMessage):
        return text(state)
    if not isinstance(state, dict):
        return plain(state)
    if state.get("messages"):
        messages = state["messages"]
        last = messages[-1] if isinstance(messages, (list, tuple)) else messages
        if isinstance(last, BaseMessage):
            return text(last)
        if isinstance(last, dict):
            return plain(last.get("content"))
        return plain(last[1] if isinstance(last, (list, tuple)) and len(last) == 2 else last)
    if isinstance(before, dict):  # leave out what only came in and went out again
        state = {k: v for k, v in state.items() if k not in before or plain(before[k]) != plain(v)} or state
    return plain(next(iter(state.values())) if len(state) == 1 else state)


def is_pause(error):
    # langgraph stops an agent for a person by raising this. looked up by name, because langgraph may not be installed
    return any(c.__name__ == "GraphInterrupt" for c in type(error).__mro__)


class Root(Place):
    """the place of the whole agent. it also remembers what the agent waits for"""
    watcher = True

    def __init__(self, run, into, asked=None, hidden=None):
        super().__init__(run, into, hidden)
        self.asked, self.root = asked, self
        self.pauses, self.waiting, self.thread = {}, [], None


class Inside(Place):
    watcher = True


class Watcher(BaseCallbackHandler):
    def __init__(self, name, labels):
        self.name, self.labels = name, labels or {}
        self.places, self.steps, self.paused = {}, {}, {}
        self.loosebrick_places = self.places  # recording.py finds the place of a function through this

    def _at(self, part):
        """the place of this part, or a deeper one if a function with @loosebrick.agent or @loosebrick.tool is running in it"""
        place, now = self.places.get(part), here.get()
        if place and now and now[1] == part and now[0].run is place.run:
            now[0].root = now[0].root or place.root
            return now[0]
        return place

    # the agent, and the parts it is made of

    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, metadata=None, **more):
        if parent_run_id in self.places:
            self.places[run_id] = self._at(parent_run_id)
            return
        if langchain_place()[1]:
            return  # it runs inside an agent that is already watched, and that one shows it
        thread = (metadata or {}).get("thread_id")
        going_on = getattr(inputs, "resume", None) is not None
        place = self.paused.pop(thread, None) if thread else None
        if place and going_on:
            for step in place.waiting:
                step.end(place.clean(inputs.resume))
            place.run.data["status"] = "running"
            place.run.data.pop("ended_at", None)
            atexit.register(place.run._left)
            place.run._send()
        else:
            question = None if going_on or inputs is None else only(inputs)
            outer = current()
            if outer:
                place = Root(outer.run, outer.into.step("agent", self.name, input=outer.clean(question)), inputs, outer.hidden)
            else:
                run = new_run(self.name, question)
                if run is None:
                    return
                place = Root(run, run, inputs)
            place.thread = thread
        self.places[run_id] = place

    def on_chain_end(self, outputs, *, run_id, parent_run_id=None, **more):
        place = self.places.pop(run_id, None)
        if place is None or parent_run_id in self.places:
            return
        whole = place.into is place.run
        if place.pauses:
            place.waiting = [place.into.step("person", "person", input=place.clean(p), status="waiting") for p in place.pauses.values()]
            place.pauses = {}
            if not whole:
                place.into.status = "waiting"
                return
            if place.thread:
                self.paused[place.thread] = place
            place.run.finish(status="needs a person")
            return
        answer = place.clean(only(outputs, place.asked))
        if not whole:
            place.into.end(answer, place.failed)
        else:
            place.run.finish(answer, **({"status": "failed", "error": place.failed} if place.failed else {}))

    def on_chain_error(self, error, *, run_id, parent_run_id=None, **more):
        place = self.places.pop(run_id, None)
        if place is None:
            return
        if is_pause(error):
            self._pause(place, error)
        if parent_run_id not in self.places:
            wrong = place.words(error)
            place.run.fail(wrong) if place.into is place.run else place.into.end(error=wrong)

    def _pause(self, place, error):
        # the same pause is told once by the tool and again by every part around it
        for one in error.args[0] if error.args else []:
            place.root.pauses[getattr(one, "id", None) or id(one)] = getattr(one, "value", one)

    # the model

    def on_chat_model_start(self, serialized, messages, *, run_id, parent_run_id=None, metadata=None, **more):
        place = self._at(parent_run_id)
        if place is None:
            return
        told = next((text(m) for m in messages[0] if m.type == "system"), None) if messages else None
        if told and place.into is place.run:
            place.run.data.setdefault("instructions", place.clean(told))
        self._model(place, run_id, serialized, metadata, more)

    def on_llm_start(self, serialized, prompts, *, run_id, parent_run_id=None, metadata=None, **more):
        place = self._at(parent_run_id)
        if place is not None:
            self._model(place, run_id, serialized, metadata, more)

    def _model(self, place, run_id, serialized, metadata, more):
        name = (metadata or {}).get("ls_model_name") or more.get("name") or (serialized or {}).get("name") or "model"
        self.steps[run_id] = place.into.step("model", name), place

    def on_llm_end(self, response, *, run_id, **more):
        step, place = self.steps.pop(run_id, (None, None))
        if step is None:
            return
        made = response.generations[0][0]
        message = getattr(made, "message", None)
        said = text(message) if message is not None else made.text
        calls = getattr(message, "tool_calls", None) or []
        place.answered(calls)
        used = getattr(message, "usage_metadata", None) or {}
        for ours, theirs in (("tokens_in", "input_tokens"), ("tokens_out", "output_tokens")):
            if used.get(theirs) is not None:
                step._data[ours] = used[theirs]
        asked = [{"name": c["name"], "args": place.clean(c["args"])} for c in calls]
        step.end({**({"text": place.clean(said)} if said else {}), "tool_calls": asked} if asked else place.clean(said))

    def on_llm_error(self, error, *, run_id, **more):
        self._end(run_id, error=error)

    # tools and searches

    def on_tool_start(self, serialized, input_str, *, run_id, parent_run_id=None, inputs=None, tool_call_id=None, **more):
        place = self._at(parent_run_id)
        if place is None:
            return
        name = more.get("name") or (serialized or {}).get("name") or "tool"
        given = place.clean(inputs if inputs is not None else input_str)
        # after a pause langgraph runs the same tool again from its start. that is still the same step
        step = next((s for s, p in self.steps.values() if p is place and s._data["status"] == "waiting" and s.name == name and s._data.get("input") == given), None)
        if step is not None:
            self.steps = {k: v for k, v in self.steps.items() if v[0] is not step}
            step.status = "running"
        else:
            extra = {"label": self.labels[name]} if name in self.labels else {}
            step = place.into.step("tool", name, input=given, **place.turn_of(name, tool_call_id), **extra)
        self.steps[run_id] = step, place
        self.places[run_id] = Inside(place.run, step, place.hidden, place.agent)
        self.places[run_id].root = place.root

    def on_tool_end(self, output, *, run_id, **more):
        failed = None
        if isinstance(output, BaseMessage):
            failed = text(output) if getattr(output, "status", None) == "error" else None
            output = text(output)
        if isinstance(output, str):
            try:  # tools often answer with json written as text
                read = json.loads(output, parse_constant=str)
                output = read if isinstance(read, (dict, list)) else output
            except (ValueError, RecursionError):
                pass
        self._end(run_id, None if failed else output, failed)

    def on_tool_error(self, error, *, run_id, **more):
        inside = self.places.get(run_id)
        if inside is not None and is_pause(error):
            step, place = self.steps[run_id]
            self._pause(place, error)
            self.places.pop(run_id)
            step.status = "waiting"
            return
        self._end(run_id, error=error)

    def on_retriever_start(self, serialized, query, *, run_id, parent_run_id=None, **more):
        place = self._at(parent_run_id)
        if place is not None:
            name = more.get("name") or (serialized or {}).get("name") or "search"
            extra = {"label": self.labels[name]} if name in self.labels else {}
            self.steps[run_id] = place.into.step("search", name, input=place.clean(query), **extra), place

    def on_retriever_end(self, documents, *, run_id, **more):
        self._end(run_id, list(documents))

    def on_retriever_error(self, error, *, run_id, **more):
        self._end(run_id, error=error)

    def _end(self, run_id, output=None, error=None):
        self.places.pop(run_id, None)
        step, place = self.steps.pop(run_id, (None, None))
        if step is not None:
            step.end(place.clean(output), place.words(error) if isinstance(error, BaseException) else place.clean(error))


def listen(agent, name, labels):
    """gives back the same agent with a listener on it, or words that say why it can't"""
    inner = agent
    while hasattr(inner, "bound"):
        inner = inner.bound
    if isinstance(inner, (BaseLanguageModel, BaseTool)):
        return None, "watch() needs the whole agent, not one model or one tool"
    if not isinstance(agent, Runnable):
        return None, f"watch() can't follow a {type(agent).__name__} yet, only langchain and langgraph agents"
    return agent.with_config(callbacks=[Watcher(name or agent.get_name(), labels)]), None
