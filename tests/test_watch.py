"""watch() on real langgraph agents, with a pretend model. nothing is sent, the runs are caught here."""
import asyncio
import copy
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from langchain_core.documents import Document
from langchain_core.language_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, SystemMessage
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import RunnableLambda
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.types import Command, interrupt

import loosebrick

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def sent(monkeypatch):
    """every version of every run, as it was at that moment"""
    all_sent = []
    monkeypatch.setattr(loosebrick, "send", lambda run, url: all_sent.append(copy.deepcopy(run)))
    return all_sent


@tool
def look(words: str) -> str:
    """look something up"""
    return '{"found": 3}'


@tool
def broken(words: str) -> str:
    """always breaks"""
    raise ValueError("no such file")


@tool
def ask(words: str) -> str:
    """asks a person"""
    return "they said " + interrupt({"may i": words})


def call(name, id, **args):
    return {"name": name, "args": args or {"words": "x"}, "id": id}


def build(replies, tools, saver=None):
    model = GenericFakeChatModel(messages=iter(replies))
    graph = StateGraph(MessagesState)
    graph.add_node("think", lambda s: {"messages": [model.invoke([SystemMessage("be careful"), *s["messages"]])]})
    graph.add_node("tools", ToolNode(tools, handle_tool_errors=True))
    graph.add_edge(START, "think")
    graph.add_conditional_edges("think", tools_condition)
    graph.add_edge("tools", "think")
    return graph.compile(checkpointer=saver)


ASK = {"messages": [("user", "why?")]}
TWO = lambda: [AIMessage("wait", tool_calls=[call("look", "1"), call("look", "2", words="y")], usage_metadata={"input_tokens": 9, "output_tokens": 4, "total_tokens": 13}), AIMessage("because")]


def check_two(sent):
    run = sent[-1]
    assert len({r["id"] for r in sent}) == 1
    assert (run["agent"], run["question"], run["answer"], run["status"], run["instructions"]) == ("me", "why?", "because", "finished", "be careful")
    assert [s["kind"] for s in run["steps"]] == ["model", "tool", "tool", "model"]
    first, a, b, last = run["steps"]
    assert first["output"]["text"] == "wait" and first["output"]["tool_calls"][0] == {"name": "look", "args": {"words": "x"}}
    assert (first["tokens_in"], first["tokens_out"]) == (9, 4)
    assert a["turn"] == b["turn"] == 1 and {a["input"]["words"], b["input"]["words"]} == {"x", "y"}
    assert a["output"] == {"found": 3} and a["label"] == "look it up" and last["output"] == "because"
    assert all(s["status"] == "done" and s["seconds"] >= 0 for s in run["steps"])
    assert any(s["status"] == "running" for r in sent for s in r["steps"])  # it arrived live


def test_an_agent_is_followed(sent):
    agent = loosebrick.watch(build(TWO(), [look]), name="me", labels={"look": "look it up"})
    assert agent.invoke(ASK)["messages"][-1].content == "because"
    check_two(sent)


def test_async_and_streaming(sent):
    agent = loosebrick.watch(build(TWO(), [look]), name="me", labels={"look": "look it up"})

    async def go():
        return [part async for part in agent.astream(ASK)]

    assert len(asyncio.run(go())) >= 3
    check_two(sent)


def test_your_own_callbacks_and_settings_stay(sent):
    from langchain_core.callbacks import UsageMetadataCallbackHandler
    mine = UsageMetadataCallbackHandler()
    agent = loosebrick.watch(build([AIMessage("hi")], [look], InMemorySaver()))
    agent.invoke(ASK, {"callbacks": [mine], "configurable": {"thread_id": "t"}})
    assert agent.get_state({"configurable": {"thread_id": "t"}}).values["messages"][-1].content == "hi"
    assert sent[-1]["status"] == "finished"


def test_a_tool_that_breaks(sent):
    loosebrick.watch(build([AIMessage("", tool_calls=[call("broken", "1")]), AIMessage("sorry")], [broken])).invoke(ASK)
    assert sent[-1]["steps"][1]["status"] == "failed" and "no such file" in sent[-1]["steps"][1]["error"]
    assert sent[-1]["status"] == "finished"


def test_an_agent_that_breaks_still_raises(sent):
    def bad(state):
        raise RuntimeError("out of paper")
    agent = loosebrick.watch(RunnableLambda(bad), name="me")
    with pytest.raises(RuntimeError):
        agent.invoke({"question": "why?"})
    assert sent[-1]["status"] == "failed" and "out of paper" in sent[-1]["error"] and sent[-1]["question"] == "why?"


def test_a_pause_for_a_person_is_one_run(sent):
    agent = loosebrick.watch(build([AIMessage("", tool_calls=[call("ask", "1")]), AIMessage("done")], [ask], InMemorySaver()))
    config = {"configurable": {"thread_id": "t"}}
    agent.invoke(ASK, config)
    run = sent[-1]
    assert run["status"] == "needs a person"
    assert [(s["kind"], s["status"]) for s in run["steps"]] == [("model", "done"), ("tool", "waiting"), ("person", "waiting")]
    assert run["steps"][-1]["input"] == {"may i": "x"}
    agent.invoke(Command(resume="yes"), config)
    run = sent[-1]
    assert len({r["id"] for r in sent}) == 1 and run["status"] == "finished" and run["answer"] == "done"
    assert [(s["kind"], s["status"]) for s in run["steps"]] == [("model", "done"), ("tool", "done"), ("person", "done"), ("model", "done")]
    assert run["steps"][2]["output"] == "yes" and run["steps"][1]["output"] == "they said yes"
    # the next question in the same chat is a new run
    with pytest.raises(Exception):
        agent.invoke(ASK, config)  # the pretend model has nothing more to say
    assert len({r["id"] for r in sent}) == 2


def test_an_agent_inside_a_tool(sent):
    inner = build([AIMessage("", tool_calls=[call("look", "9")]), AIMessage("inner answer")], [look])

    @tool
    def helper(words: str) -> str:
        """asks another agent"""
        return inner.invoke(ASK)["messages"][-1].content

    loosebrick.watch(build([AIMessage("", tool_calls=[call("helper", "1")]), AIMessage("ok")], [helper])).invoke(ASK)
    assert len({r["id"] for r in sent}) == 1
    assert [s["name"] for s in sent[-1]["steps"] if s["kind"] == "tool"] == ["helper"]
    assert [s["kind"] for s in sent[-1]["steps"][1]["steps"]] == ["model", "tool", "model"]


def test_a_search_and_a_plain_answer(sent):
    class Search(BaseRetriever):
        def _get_relevant_documents(self, query, *, run_manager):
            return [Document("page one", metadata={"score": float("nan")})]

    search = Search()
    loosebrick.watch(RunnableLambda(lambda q: {"question": q["question"], "answer": search.invoke(q["question"])[0].page_content})).invoke({"question": "why?"})
    step = sent[-1]["steps"][0]
    assert step["kind"] == "search" and step["output"] == [{"text": "page one", "data": {"score": "NaN"}}]
    assert sent[-1]["answer"] == "page one"


def test_two_questions_at_once_do_not_mix(sent):
    agent = loosebrick.watch(RunnableLambda(lambda q: look.invoke({"words": q}) and q))
    agent.batch([str(i) for i in range(8)])
    last = {r["id"]: r for r in sent}
    assert len(last) == 8
    assert all(r["question"] == r["answer"] == r["steps"][0]["input"]["words"] and len(r["steps"]) == 1 for r in last.values())


@pytest.mark.parametrize("thing", [lambda: None, look, GenericFakeChatModel(messages=iter([]))])
def test_what_it_can_not_watch_is_given_back(thing, capsys):
    assert loosebrick.watch(thing) is thing
    assert "carries on" in capsys.readouterr().err


def test_without_loosebrick_running_the_agent_still_answers(monkeypatch, capfd):
    monkeypatch.setattr(loosebrick, "URL", "http://127.0.0.1:9")
    assert loosebrick.watch(build(TWO(), [look])).invoke(ASK)["messages"][-1].content == "because"
    assert "carries on" in capfd.readouterr().err


def test_the_one_file_alone_does_not_break(tmp_path):
    shutil.copy(ROOT / "loosebrick" / "__init__.py", tmp_path / "loosebrick.py")
    answer = subprocess.run([sys.executable, "-S", "-c", "import loosebrick; print(loosebrick.watch(5))"], cwd=tmp_path, capture_output=True, text=True)
    assert answer.stdout.strip() == "5" and "whole loosebrick package" in answer.stderr


def test_finished_runs_are_let_go(sent):
    import gc
    import weakref
    run = loosebrick.Run("a")
    seen = weakref.ref(run)
    run.finish("ok")
    del run
    gc.collect()
    assert seen() is None
