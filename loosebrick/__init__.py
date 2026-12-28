"""sends what your agent does to loosebrick, step by step. this file needs only python itself,
so it can also be copied next to an agent as loosebrick.py.

    import loosebrick

    run = loosebrick.Run("my agent", question="why is the site slow?")
    with run.step("tool", "read_logs", input={"words": "timeout"}) as step:
        step.output = read_logs("timeout")
    run.finish("the database is full")

if loosebrick is not running, your agent carries on as if nothing happened.
"""
import atexit
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

URL = os.environ.get("LOOSEBRICK_URL", "http://127.0.0.1:4100")


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


class Step:
    """one thing the agent did. set output, and anything else you know, before it ends."""

    def __init__(self, run, data):
        self.__dict__.update(_run=run, _data=data, _began=time.monotonic())

    def __setattr__(self, name, value):
        with self._run._lock:
            self._data[name] = value

    def __getattr__(self, name):
        try:
            return self.__dict__["_data"][name]
        except KeyError:
            raise AttributeError(name)

    def step(self, kind, name, **more):
        """a step inside this one, for an agent that calls another agent."""
        return self._run._add(self._data.setdefault("steps", []), kind, name, more)

    def end(self, output=None, error=None):
        with self._run._lock:
            if output is not None:
                self._data["output"] = output
            if error is not None:
                self._data["error"] = str(error)
            self._data["status"] = "failed" if self._data.get("error") else "done"
            self._data["seconds"] = round(time.monotonic() - self._began, 3)
            self._run._send()

    def __enter__(self):
        return self

    def __exit__(self, kind, error, trace):
        self.end(error=f"{kind.__name__}: {error}" if error else None)
        return False


class Run:
    def __init__(self, agent, question=None, instructions=None, tools=None, id=None, url=None):
        self.url, self.lost, self._lock = (url or URL).rstrip("/"), False, threading.RLock()
        self.data = {"id": id or uuid.uuid4().hex, "agent": agent, "status": "running", "question": question, "instructions": instructions, "tools": tools, "started_at": _now(), "steps": []}
        self.data = {k: v for k, v in self.data.items() if v is not None}
        atexit.register(self._left)
        self._send()

    def step(self, kind, name, **more):
        """kind is model, tool, search, agent, check, person, or your own word.
        give steps that the model asked for together the same turn number."""
        return self._add(self.data["steps"], kind, name, more)

    def _add(self, steps, kind, name, more):
        step = {"kind": kind, "name": name, "status": "running", "at": _now(), **more}
        with self._lock:
            steps.append(step)
            self._send()
        return Step(self, step)

    def finish(self, answer=None, status="finished", graph=None, **more):
        self.data.update({"answer": answer, "status": status, "ended_at": _now(), **({"graph": graph} if graph else {}), **more})
        self._send()
        self._closed()

    def fail(self, error):
        self.data.update(error=str(error), status="failed", ended_at=_now())
        self._send()
        self._closed()

    def _closed(self):
        # a program that runs for days must not keep every old run in memory
        atexit.unregister(self._left)

    def _left(self):
        # the program ended before the run did, for example with ctrl + c
        if self.data["status"] == "running":
            self.fail("The agent stopped before it finished")

    def _send(self):
        # a tool for watching must never break the agent it watches
        if self.lost:
            return
        try:
            with self._lock:  # steps that run side by side are sent one after the other
                send(self.data, self.url)
        except Exception as error:
            self.lost = True
            print(f"loosebrick: could not send this run ({error}). your agent carries on.", file=sys.stderr)


def _decorate(kind, function, **more):
    try:
        from .recording import decorate
    except ImportError:
        print(f"loosebrick: @loosebrick.{kind} needs the whole loosebrick package, not only the one file. your agent carries on without it.", file=sys.stderr)
        return function if callable(function) else lambda f: f
    return decorate(kind, function, **more)


def agent(function=None, *, name=None, question=None):
    """put @loosebrick.agent above the function that answers one question. every call becomes one run.

    question is the name of the argument that holds the question. it is only needed if there is more than one text argument.
    inside another run it becomes a step of that run.
    """
    return _decorate("agent", function, name=name, question=question)


def tool(function=None, *, label=None):
    """put @loosebrick.tool above a function to show each call as a step. it does nothing outside a run."""
    return _decorate("tool", function, label=label)


def check(function=None, *, label=None):
    """like @loosebrick.tool, for a function that checks something. model calls made inside it are shown inside its step."""
    return _decorate("check", function, label=label)


def fail(reason):
    """call this inside an agent that caught its own error. the run, or the step of an inner agent, is shown as failed.

        except Exception as error:
            loosebrick.fail(error)
            return "sorry"             the answer is kept

    outside a run it does nothing.
    """
    try:
        from .recording import fail as mark
    except ImportError:
        return
    mark(reason)


def watch(agent, name=None, labels=None):
    """follows a langchain or langgraph agent, or a google-genai client, so you don't write any steps.

        agent = loosebrick.watch(agent, name="my agent", labels={"read_logs": "read the logs"})
        client = loosebrick.watch(genai.Client())      model calls inside @loosebrick.agent are shown

    use what it gives back.
    """
    try:
        if type(agent).__module__.startswith("google.genai"):
            from .gemini import listen
            watched, why = listen(agent)
        else:
            from .watching import listen
            watched, why = listen(agent, name, labels)
    except ImportError:
        watched, why = None, "watch() needs langchain or google-genai, and the whole loosebrick package, not only the one file"
    except Exception as error:
        watched, why = None, f"watch() did not work ({error})"
    if watched is None:
        print(f"loosebrick: {why}. your agent carries on without it.", file=sys.stderr)
        return agent
    return watched


def send(run, url=URL, timeout=2):
    """sends one whole run. use this for runs you saved earlier."""
    try:
        body = json.dumps(run, ensure_ascii=False, default=str, allow_nan=False)
    except ValueError:  # NaN and Infinity are not real json, so they are sent as text
        body = json.dumps(json.loads(json.dumps(run, default=str), parse_constant=str), ensure_ascii=False)
    body = body.encode("utf-8")
    request = urllib.request.Request(url.rstrip("/") + "/api/runs", data=body, headers={"content-type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as answer:
            return json.loads(answer.read())
    except urllib.error.HTTPError as error:
        raise ValueError(json.loads(error.read()).get("detail", error)) from None
