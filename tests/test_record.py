"""@loosebrick.agent, @loosebrick.tool and watch(genai client). the google library is real, the gemini it talks to is a pretend one on this computer."""
import asyncio
import collections
import contextvars
import dataclasses
import functools
import http.server
import inspect
import io
import json
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pydantic
import pytest
from google import genai
from google.genai import errors, types

import loosebrick
from loosebrick import recording

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(autouse=True)
def fresh():
    recording.said.clear()
    recording.off_until.clear()


@pytest.fixture
def sent(monkeypatch):
    all_sent = []
    monkeypatch.setattr(loosebrick, "send", lambda run, url: all_sent.append(json.loads(json.dumps(run, allow_nan=False))))
    return all_sent


def shape(steps):
    return [(s["kind"], s["name"], s["status"]) for s in steps]


# questions, runs and steps

def test_a_question_and_its_tools(sent):
    @loosebrick.tool
    def look(words):
        return {"found": words}

    @loosebrick.tool(label="read the logs")
    def read(words, limit=3):
        raise ValueError("no logs")

    @loosebrick.agent
    def helper(question, limit=5):
        """my words"""
        look("x")
        with pytest.raises(ValueError):
            read("y", limit=1)
        return "because"

    assert helper("why?", limit=9) == "because"
    assert (helper.__name__, helper.__doc__, list(inspect.signature(helper).parameters)) == ("helper", "my words", ["question", "limit"])
    run = sent[-1]
    assert (run["agent"], run["question"], run["answer"], run["status"]) == ("helper", "why?", "because", "finished")
    assert shape(run["steps"]) == [("tool", "look", "done"), ("tool", "read", "failed")]
    assert run["steps"][0]["input"] == {"words": "x"} and run["steps"][0]["output"] == {"found": "x"}
    assert run["steps"][1]["label"] == "read the logs" and run["steps"][1]["input"] == {"words": "y", "limit": 1}
    assert run["steps"][1]["error"] == "ValueError: no logs"


def test_naming_the_question(sent, capsys):
    @loosebrick.agent(name="support", question="user_message")
    def one(user_id, user_message):
        return 1

    @loosebrick.agent
    def two(user_id, user_message):
        return 2

    @loosebrick.agent(question="typo")
    def three(user_message):
        return 3

    one("u1", "hello")
    assert sent[-1]["question"] == "hello" and sent[-1]["agent"] == "support" and sent[-1]["answer"] == 1
    assert two("u1", "hello") == 2 and "question" not in sent[-1]
    assert "name it: @loosebrick.agent(question=" in capsys.readouterr().err
    assert three("hello") == 3 and "question" not in sent[-1]


def test_an_agent_inside_an_agent_is_one_run(sent):
    @loosebrick.tool
    def look():
        return 1

    @loosebrick.agent
    def inner(words):
        look()
        return "inner answer"

    @loosebrick.agent
    def outer(question):
        return inner("find it") + "!"

    outer("why?")
    assert len({r["id"] for r in sent}) == 1
    step = sent[-1]["steps"][0]
    assert (step["kind"], step["name"], step["input"], step["output"]) == ("agent", "inner", {"words": "find it"}, "inner answer")
    assert shape(step["steps"]) == [("tool", "look", "done")] and sent[-1]["answer"] == "inner answer!"
    inner("alone")
    assert len({r["id"] for r in sent}) == 2 and sent[-1]["agent"] == "inner"


def test_methods_and_other_kinds_of_functions(sent):
    class Agent:
        @loosebrick.agent
        def ask(self, question):
            return self.look("a") + self.make("b") + self.plain("c") + short("d")

        @loosebrick.tool
        def look(self, words):
            return words

        @loosebrick.tool
        @classmethod
        def make(cls, words):
            assert cls is Agent
            return words

        @staticmethod
        @loosebrick.tool()
        def plain(words):
            return words

    short = loosebrick.tool(functools.partial(lambda a, words: words, 1))
    assert Agent().ask("why?") == "abcd"
    assert sent[-1]["question"] == "why?"
    assert [s["input"] for s in sent[-1]["steps"]] == [{"words": "a"}, {"words": "b"}, {"words": "c"}, {"words": "d"}]


def test_async_functions_side_by_side(sent):
    @loosebrick.tool
    async def look(words):
        await asyncio.sleep(0.02)
        return words

    @loosebrick.tool
    def slow(words):
        return words

    @loosebrick.agent
    async def ask(question):
        return [*await asyncio.gather(look(question + "1"), look(question + "2")), await asyncio.to_thread(slow, question)]

    async def many():
        return await asyncio.gather(*(ask(str(i)) for i in range(5)))

    assert inspect.iscoroutinefunction(ask) and inspect.iscoroutinefunction(look)
    assert asyncio.run(many()) == [[f"{i}1", f"{i}2", f"{i}"] for i in range(5)]
    last = {r["id"]: r for r in sent}
    assert len(last) == 5
    for run in last.values():
        assert [s["output"] for s in run["steps"]] == run["answer"] and run["answer"][2] == run["question"]


def test_a_cancelled_agent_is_not_left_running(sent):
    @loosebrick.agent
    async def ask(question):
        await asyncio.sleep(30)

    async def go():
        await asyncio.wait_for(ask("why?"), 0.05)

    with pytest.raises(asyncio.TimeoutError):
        asyncio.run(go())
    assert sent[-1]["status"] == "failed"


# checks

@pytest.mark.parametrize("is_async", [False, True])
def test_a_check_is_its_own_kind_of_step(sent, gemini, is_async):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("yes"), says("because"), (503, {"error": {"code": 503, "message": "busy", "status": "UNAVAILABLE"}})]

    if is_async:
        @loosebrick.check
        async def is_safe(text, api_key="key-of-the-check"):
            return (await client.aio.models.generate_content(model="gemini-x", contents=f"{text} {api_key}")).text == "yes"

        @loosebrick.check(label="look at the answer")
        async def is_right(text):
            await client.aio.models.generate_content(model="gemini-x", contents=text)

        @loosebrick.agent
        async def ask(question):
            assert await is_safe(question)
            answer = (await client.aio.models.generate_content(model="gemini-x", contents=question)).text
            with pytest.raises(errors.APIError):
                await is_right(answer)
            return answer
        assert asyncio.run(ask("why?")) == "because"
    else:
        @loosebrick.check
        def is_safe(text, api_key="key-of-the-check"):
            return client.models.generate_content(model="gemini-x", contents=f"{text} {api_key}").text == "yes"

        @loosebrick.check(label="look at the answer")
        def is_right(text):
            client.models.generate_content(model="gemini-x", contents=text)

        @loosebrick.agent
        def ask(question):
            assert is_safe(question)
            answer = client.models.generate_content(model="gemini-x", contents=question).text
            with pytest.raises(errors.APIError):
                is_right(answer)
            return answer
        assert ask("why?") == "because"

    assert shape(sent[-1]["steps"]) == [("check", "is_safe", "done"), ("model", "gemini-x", "done"), ("check", "is_right", "failed")]
    safe, _, right = sent[-1]["steps"]
    assert safe["input"] == {"text": "why?"} and safe["output"] is True and "label" not in safe
    assert shape(safe["steps"]) == [("model", "gemini-x", "done")] and safe["steps"][0]["input"] == [{"role": "user", "content": "why? hidden"}]
    assert right["label"] == "look at the answer" and "503" in right["error"] and shape(right["steps"]) == [("model", "gemini-x", "failed")]
    assert "key-of-the-check" not in json.dumps(sent) and sent[-1]["status"] == "finished"


def test_a_check_in_methods_streams_and_outside_a_run(sent):
    class Guard:
        @loosebrick.check()
        def look(self, text):
            loosebrick.fail("not safe")  # a check speaks for the agent, like a tool
            return False

        @loosebrick.check
        def words(self):
            yield "a"
            yield "b"

    @loosebrick.agent
    def ask(question):
        return [Guard().look(question), *Guard().words()]

    assert Guard().look("x") is False and list(Guard().words()) == ["a", "b"] and sent == []
    assert ask("why?") == [False, "a", "b"]
    assert shape(sent[-1]["steps"]) == [("check", "look", "done"), ("check", "words", "done")]
    assert sent[-1]["steps"][0]["output"] is False and sent[-1]["steps"][1]["output"] == "ab"
    assert sent[-1]["status"] == "failed" and sent[-1]["error"] == "not safe"


# an agent that catches its own error

def test_fail_marks_the_run_and_keeps_the_answer(sent):
    @loosebrick.agent
    def ask(question, api_key="secret-key-1"):
        try:
            raise ValueError(f"no page for {api_key}")
        except ValueError as error:
            loosebrick.fail(error if question == "error" else f"gave up with {api_key}")
            assert sent[-1]["status"] == "running"
        return "sorry"

    assert ask("text") == "sorry"
    assert (sent[-1]["status"], sent[-1]["answer"], sent[-1]["error"]) == ("failed", "sorry", "gave up with hidden")
    ask("error")
    assert (sent[-1]["status"], sent[-1]["error"]) == ("failed", "ValueError: no page for hidden")


def test_fail_in_an_inner_agent_marks_only_its_step(sent):
    @loosebrick.tool
    def look():
        loosebrick.fail("nothing found")  # a tool speaks for the agent it works for
        return "empty"

    @loosebrick.agent
    def inner(words):
        look()
        return "inner sorry"

    @loosebrick.agent
    def outer(question):
        return inner("x") + "!"

    outer("why?")
    step = sent[-1]["steps"][0]
    assert (step["status"], step["output"], step["error"]) == ("failed", "inner sorry", "nothing found")
    assert step["steps"][0]["status"] == "done"
    assert (sent[-1]["status"], sent[-1]["answer"]) == ("finished", "inner sorry!") and "error" not in sent[-1]


def test_fail_in_async_agents_and_streams(sent):
    @loosebrick.agent
    async def ask(question):
        await asyncio.sleep(0.01)
        if question == "bad":
            await asyncio.to_thread(loosebrick.fail, "went wrong")
        return question

    @loosebrick.agent
    def stream(question):
        yield "a"
        loosebrick.fail("cut off")
        yield "b"

    async def both():
        return await asyncio.gather(ask("good"), ask("bad"))

    assert asyncio.run(both()) == ["good", "bad"]
    assert {r["question"]: r["status"] for r in sent} == {"good": "finished", "bad": "failed"}
    assert list(stream("why?")) == ["a", "b"]
    assert (sent[-1]["status"], sent[-1]["answer"], sent[-1]["error"]) == ("failed", "ab", "cut off")


def test_fail_in_a_watched_langchain_agent(sent):
    from langchain_core.runnables import RunnableLambda

    def work(words):
        loosebrick.fail("no luck")
        return "sorry"

    agent = loosebrick.watch(RunnableLambda(work), name="chain")
    assert agent.invoke("why?") == "sorry"
    assert (sent[-1]["status"], sent[-1]["answer"], sent[-1]["error"]) == ("failed", "sorry", "no luck")
    loosebrick.agent(lambda question: agent.invoke(question))("why?")
    assert sent[-1]["status"] == "finished" and sent[-1]["steps"][0]["status"] == "failed" and sent[-1]["steps"][0]["output"] == "sorry"


def test_fail_outside_a_run_does_nothing(sent, capsys):
    loosebrick.fail("x")
    loosebrick.agent(lambda question: question)("why?")
    assert sent[-1]["status"] == "finished" and capsys.readouterr().err == ""


def test_a_real_error_after_fail_is_the_one_shown(sent):
    @loosebrick.agent
    def ask(question):
        loosebrick.fail("small")
        raise ValueError("big")

    with pytest.raises(ValueError):
        ask("why?")
    assert sent[-1]["status"] == "failed" and sent[-1]["error"] == "ValueError: big"


# streams

def test_a_stream_ends_the_step_when_it_ends(sent):
    @loosebrick.tool
    def look():
        return 1

    @loosebrick.tool
    def words():
        look()
        got = yield "a"
        yield got
        return "the end"

    @loosebrick.agent
    def ask(question):
        stream = words()
        assert next(stream) == "a"
        assert sent[-1]["steps"][0]["status"] == "running"
        look()  # between two pieces: this is not inside the stream
        assert stream.send("b") == "b"
        with pytest.raises(StopIteration) as end:
            next(stream)
        assert end.value.value == "the end"
        return "ok"

    assert inspect.isgeneratorfunction(words)
    ask("why?")
    assert shape(sent[-1]["steps"]) == [("tool", "words", "done"), ("tool", "look", "done")]
    assert sent[-1]["steps"][0]["output"] == "ab" and shape(sent[-1]["steps"][0]["steps"]) == [("tool", "look", "done")]


@pytest.mark.parametrize("how", ["close", "forget", "break inside"])
def test_a_stream_closed_early(sent, how):
    cleaned = []

    @loosebrick.agent
    def ask(question):
        try:
            for i in range(100):
                yield f"{i} "
        finally:
            cleaned.append(1)

    stream = ask("why?")
    assert [next(stream), next(stream)] == ["0 ", "1 "] and sent[-1]["status"] == "running"
    if how == "close":
        stream.close()
    elif how == "forget":
        del stream
    else:
        with pytest.raises(KeyError):
            stream.throw(KeyError("x"))
    assert cleaned == [1]
    assert sent[-1]["status"] == ("failed" if how == "break inside" else "finished")
    if how != "break inside":
        assert sent[-1]["answer"] == "0 1 "


def test_a_function_that_gives_back_a_stream(sent):
    def numbers():
        yield 1
        yield 2

    @loosebrick.agent
    def ask(question):
        return numbers()

    stream = ask("why?")
    assert sent[-1]["status"] == "running"
    assert list(stream) == [1, 2] and sent[-1]["answer"] == [1, 2]
    never = ask("why?")
    never.close()
    assert sent[-1]["status"] == "finished"


@pytest.mark.parametrize("early", [False, True])
def test_async_streams(sent, early):
    @loosebrick.tool
    async def look():
        return 1

    @loosebrick.agent
    async def ask(question):
        for i in "abc":
            await look()
            yield i

    async def go():
        got = []
        stream = ask("why?")
        async for one in stream:
            got.append(one)
            if early:
                break
        await stream.aclose()
        return got

    assert inspect.isasyncgenfunction(ask)
    want = ["a"] if early else ["a", "b", "c"]
    assert asyncio.run(go()) == want
    assert sent[-1]["status"] == "finished" and sent[-1]["answer"] == "".join(want) and len(sent[-1]["steps"]) == len(want)


def test_a_stream_that_breaks(sent):
    @loosebrick.agent
    def ask(question):
        yield "a"
        raise ValueError("lost")

    with pytest.raises(ValueError):
        list(ask("why?"))
    assert sent[-1]["status"] == "failed" and sent[-1]["error"] == "ValueError: lost"


# what may be shown

@pytest.mark.parametrize("name, secret", [
    *((n, True) for n in ("api_key", "apiKey", "APIKey", "GEMINI_API_KEY", "x-api-key", "token", "access_token", "accessToken", "authtoken", "password", "db_password", "Password2", "client_secret", "secrets", "api_keys", "credentials", "Authorization", "private_key")),
    *((n, False) for n in ("max_tokens", "tokens_in", "token_count", "key", "keyboard", "question", "author", "secretary", "monkey", "tokenizer")),
])
def test_names_of_secrets(name, secret):
    assert recording.is_secret(name, "abc" if secret else 5) is secret


GOOGLE = "AIza" + "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q"
KEYS = [
    GOOGLE, "sk-abcdefghijklmnop1234", "sk-proj-Ab12_cd34-Ef56gh78", "ghp_" + "aB3" * 12, "github_pat_" + "aB3_" * 10, "gsk_" + "aB3" * 10,
    "xoxb-" + "123456789012-abcdefABCDEF", "AKIA" + "ABCD1234EFGH5678", "hf_" + "aBcDeF" * 5, "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl",
    "a1b2c3d4e5f6g7h8", "ABCDEFGH12345678", "0f8e7d6c5b4a39281706f5e4d3c2b1a0ffeeddcc",
]


@pytest.mark.parametrize("name, value", [
    ("api_key_status", "ACTIVE"), ("api_key_status", "EXPIRED"), ("apiKeyStatus", "ACTIVE"), ("API_KEY_STATUS", "ACTIVE"), ("token_state", "revoked"),
    ("token_type", "bearer"), ("key_alias", "FB2"), ("api_key_alias", "PRIMARY"), ("api_key_count", 3), ("api_key_expiry", "2026-12-31"),
    ("token_expires_at", "2026-12-28T15:08:52.728+00:00"), ("token_expires_in", 3600), ("access_token_details", {"scope": "read"}),
    ("password_status", "changed"), ("credentials_state", None),
    ("input_tokens_by_modality", [{"modality": "text", "tokens": 100}]), ("prompt_tokens_details", [{"modality": "TEXT", "token_count": 2500}]),
    ("total_input_tokens", {"text": 5, "image": 2}), ("cached_tokens", [1, 2]), ("tokens", 7), ("max_tokens", 5),
    ("usage", {"prompt_tokens": 5, "completion_tokens_details": {"reasoning_tokens": 3}}),
    # not secrets, whatever they are called
    ("made", "2026-12-28T15:08:52.728+00:00"), ("made", "20261228T151432Z"), ("id", "538bec09-1eb2-4db7-aa11-b3014252b280"), ("id", "538bec091eb24db7aa11b3014252b280"),
    ("case_id", "CASE-2041"), ("path", "services/state_machine.py:88"), ("model", "gemini-3.5-flash-lite"), ("tool", "get_device_and_permissions_2"),
    ("word", "Internationalization"), ("number", "1234567890123456789"), ("text", "risk-assessment-for-2026 is done, task-list-number-12345678 too"),
])
def test_names_that_only_describe_a_key_are_shown(name, value):
    assert recording.plain({name: value}) == {name: value}


@pytest.mark.parametrize("name", ["api_key", "api_key_status", "token_type", "key_alias", "prompt_tokens_details", "note", "id"])
@pytest.mark.parametrize("value", KEYS)
def test_a_value_that_looks_like_a_key_is_hidden_whatever_its_name(name, value):
    hidden = []
    assert recording.plain({name: value}, hidden) == {name: "hidden"} and value in hidden
    assert value not in json.dumps(recording.plain({name: [{"a": (value,)}], "b": value}))


@pytest.mark.parametrize("name, value", [
    ("api_key", "ACTIVE"), ("token", "abc"), ("token", 123456), ("password", "x"), ("tokens", ["abc", "def"]), ("auth_tokens", {"github": "abc"}),
    ("input_token", "abc"), ("tokens", {"github": "abc", "count": 1}), ("status_token", "abc"), ("details_password", "abc"), ("api_keys", ["abc"]),
])
def test_names_of_secrets_still_hide(name, value):
    assert recording.plain({name: value}) == {name: "hidden"}


@pytest.mark.parametrize("key", KEYS[:10])
def test_a_known_kind_of_key_inside_a_text_is_taken_out(key):
    assert recording.plain(f"use {key}, please") == "use hidden, please"


def test_a_known_secret_stays_hidden_everywhere(sent):
    @loosebrick.tool
    def look(api_key_status, note, details):
        return {"api_key_status": api_key_status, "key_alias": note, "text": f"it was {note}"}

    @loosebrick.agent
    def ask(question, password):
        return look(api_key_status="ACTIVE", note=password, details={"token_type": password, "seen": GOOGLE}) and f"{GOOGLE} and {password}"

    ask("why?", password="my-own-word")
    step = sent[-1]["steps"][0]
    assert step["input"] == {"api_key_status": "ACTIVE", "note": "hidden", "details": {"token_type": "hidden", "seen": "hidden"}}
    assert step["output"] == {"api_key_status": "ACTIVE", "key_alias": "hidden", "text": "it was hidden"}
    assert sent[-1]["answer"] == "hidden and hidden" and "my-own-word" not in json.dumps(sent) and GOOGLE not in json.dumps(sent)


def test_a_tool_with_a_long_name_keeps_it(sent, gemini):
    client = loosebrick.watch(gemini.client)

    def searchProductsInStore2(words: str) -> str:
        """look something up"""
        return "found"

    gemini.answers = [says(wants("searchProductsInStore2", words="a")), says("because")]
    asker(client, False, tools=[searchProductsInStore2])("why?")
    first, tool, last = sent[-1]["steps"]
    assert first["output"]["tool_calls"][0]["name"] == tool["name"] == "searchProductsInStore2"
    assert last["input"][1]["content"]["tool_call"] == last["input"][2]["content"]["tool_result"] == "searchProductsInStore2"


def test_secrets_never_leave(sent):
    @loosebrick.tool
    def login(user, password, options=None, **more):
        raise PermissionError(f"wrong password {password} for {user}")

    @loosebrick.tool
    def echo(text):
        return f"you sent {text}"

    @loosebrick.agent
    def ask(question, api_key):
        with pytest.raises(PermissionError, match="hunter2-long"):
            login("me", "hunter2-long", options={"headers": [{"Authorization": "Bearer abcdefgh"}], "max_tokens": 5}, token=123456)
        return echo(api_key)

    assert ask("is sk-very-secret fine?", "sk-very-secret") == "you sent sk-very-secret"
    everything = json.dumps(sent)
    for secret in ("sk-very-secret", "hunter2-long", "abcdefgh", "123456"):
        assert secret not in everything
    first, second = sent[-1]["steps"]
    assert first["input"] == {"user": "me", "password": "hidden", "options": {"headers": [{"Authorization": "hidden"}], "max_tokens": 5}, "token": "hidden"}
    assert first["error"] == "PermissionError: wrong password hidden for me"
    assert second["input"] == {"text": "hidden"} and sent[-1]["answer"] == "you sent hidden" and sent[-1]["question"] == "is hidden fine?"


def test_secrets_in_default_values_never_leave(sent):
    @loosebrick.tool
    def read_logs(words, db_password="hunter2-long", *, options={"api_key": "key-in-options"}, limit=3):
        return f"{words} from db://me:{db_password}@host with {options['api_key']}"

    @loosebrick.tool
    def breaks(client_secret="secret-in-error"):
        raise ValueError(client_secret)

    def stream(words, token="token-in-stream"):
        yield words
        yield token

    login = loosebrick.tool(functools.partial(lambda password, words: password + words, "filled-in-before"))

    @loosebrick.agent
    def inner(words, access_token="token-of-inner"):
        return access_token

    @loosebrick.agent
    def ask(question, api_key="key-of-the-agent"):
        with pytest.raises(ValueError, match="secret-in-error"):
            breaks()
        return [read_logs("timeout"), list(loosebrick.tool(stream)("x")), login("!"), inner("y"), api_key]

    # your function still gets the real values
    assert ask("why?") == ["timeout from db://me:hunter2-long@host with key-in-options", ["x", "token-in-stream"], "filled-in-before!", "token-of-inner", "key-of-the-agent"]
    everything = json.dumps(sent)
    for secret in ("hunter2-long", "key-in-options", "secret-in-error", "token-in-stream", "filled-in-before", "token-of-inner", "key-of-the-agent"):
        assert secret not in everything, secret
    steps = {s["name"]: s for s in sent[-1]["steps"]}
    assert steps["read_logs"]["output"] == "timeout from db://me:hidden@host with hidden"
    # defaults that were not sent are not shown as arguments
    assert steps["read_logs"]["input"] == {"words": "timeout"} and steps["breaks"]["input"] == {} and steps["inner"]["input"] == {"words": "y"}


def test_a_secret_default_is_known_before_langchain_shows_the_answer(sent):
    from langchain_core.runnables import RunnableLambda
    from langchain_core.tools import tool

    @tool
    @loosebrick.tool
    def read_logs(words: str, db_password: str = "hunter2-long") -> str:
        """read the logs"""
        return words + db_password

    agent = loosebrick.watch(RunnableLambda(lambda q: read_logs.invoke({"words": q})))
    assert agent.invoke("why?") == "why?hunter2-long"
    assert "hunter2-long" not in json.dumps(sent) and sent[-1]["steps"][0]["output"] == "why?hidden"


def test_files_and_objects_are_only_named(sent, tmp_path):
    class Database:
        def __repr__(self):
            raise RuntimeError("never ask me")

    class Image:  # looks like a pillow image
        mode, size = "RGB", (640, 480)

    (tmp_path / "a.txt").write_text("do not read")

    @loosebrick.agent
    def ask(question, *things):
        return things

    loop = []
    loop.append(loop)
    with open(tmp_path / "a.txt") as file:
        given = (b"PRIVATE", bytearray(3), io.BytesIO(b"PRIVATE"), file, Image(), "data:image/png;base64," + "UFJJ" * 100, Database(), types.Part.from_bytes(data=b"PRIVATE", mime_type="image/png"), {1, 1}, float("nan"), Path("a/b"))
        got = ask("why?", *given)
        assert all(a is b for a, b in zip(got, given)) and file.read() == "do not read"
    answer = sent[-1]["answer"]
    assert answer[:9] == ["bytes, 7 bytes", "bytearray, 3 bytes", "BytesIO, 7 bytes", "TextIOWrapper, 11 bytes", "Image, 640 x 480", "image/png, 300 bytes", "Database", {**dict.fromkeys(types.Part.model_fields), "inline_data": {**dict.fromkeys(types.Blob.model_fields), "data": "bytes, 7 bytes", "mime_type": "image/png"}}, [1]]
    assert answer[9] == "NaN"
    ask("why?", loop)  # a list inside itself
    assert sent[-1]["status"] == "finished"
    assert "PRIVATE" not in json.dumps(sent) and "UFJJ" not in json.dumps(sent)


def test_reports_are_readable(sent):
    @dataclasses.dataclass
    class Source:
        name: str
        api_key: str
        picture: bytes

    class Finding(pydantic.BaseModel):
        model_config = pydantic.ConfigDict(arbitrary_types_allowed=True, extra="allow")
        cause: str
        login: pydantic.SecretStr
        connection: object

    Point = collections.namedtuple("Point", "x y")

    @dataclasses.dataclass
    class Report:
        title: str
        sources: list
        finding: Finding
        point: Point
        above: object = None

    connection = sqlite3.connect(":memory:")
    report = Report("disk is full", [Source("logs", "sk-in-a-report", b"PRIVATE")], Finding(cause="old sk-in-a-report", login="login-secret", connection=connection, extra="kept, login-secret"), Point(1, float("inf")))
    report.above = report  # a report that holds itself

    @loosebrick.agent
    def ask(question):
        return report

    assert ask("why?") is report
    connection.close()
    assert sent[-1]["answer"] == {
        "title": "disk is full",
        "sources": [{"name": "logs", "api_key": "hidden", "picture": "bytes, 7 bytes"}],
        "finding": {"cause": "old hidden", "login": "hidden", "connection": "Connection", "extra": "kept, hidden"},
        "point": {"x": 1, "y": "Infinity"},
        "above": "Report",
    }


def test_clients_keep_only_their_name(sent, gemini):
    from langchain_core.language_models import GenericFakeChatModel  # a pydantic model too, but it is a client
    ask = loosebrick.agent(lambda question, *things: things)
    ask("why?", gemini.client, GenericFakeChatModel(messages=iter([])), pydantic.BaseModel, recording.Place(None, None))
    assert sent[-1]["answer"] == ["Client", "GenericFakeChatModel", "ModelMetaclass", "Place"]


def test_things_that_all_hold_each_other_do_not_hang(sent):
    @dataclasses.dataclass
    class Node:
        links: list

    nodes = [Node([]) for _ in range(40)]
    for node in nodes:
        node.links = nodes
    began = time.monotonic()
    loosebrick.agent(lambda question: nodes)("why?")
    assert time.monotonic() - began < 5 and sent[-1]["status"] == "finished"


# nothing here may break an agent

def test_outside_a_run_a_tool_is_just_a_function(sent):
    look = loosebrick.tool(lambda words: words)
    assert look("x") == "x" and sent == []


@pytest.mark.parametrize("broken", ["plain", "arguments", "current", "new_run", "find_question"])
def test_a_mistake_in_loosebrick_does_not_reach_the_agent(sent, monkeypatch, broken):
    def bad(*args, **more):
        raise RuntimeError("bug")

    monkeypatch.setattr(recording, broken, bad)
    calls = []

    @loosebrick.tool
    def look(words):
        calls.append(words)
        if words == "bad":
            raise KeyError("mine")
        return words

    @loosebrick.agent
    def ask(question):
        with pytest.raises(KeyError, match="mine"):
            look("bad")
        return look("x")

    assert ask("why?") == "x" and calls == ["bad", "x"]


def test_without_loosebrick_only_the_first_question_waits(monkeypatch):
    monkeypatch.setattr(loosebrick, "URL", "http://127.0.0.1:9")
    ask = loosebrick.agent(lambda question: question)
    assert ask("a") == "a"
    began = time.monotonic()
    assert [ask("b") for _ in range(20)] == ["b"] * 20
    assert time.monotonic() - began < 0.5


def test_things_that_are_not_functions_stay_as_they_are(capsys):
    class Thing:
        pass

    assert loosebrick.tool(Thing) is Thing and loosebrick.agent(5) == 5
    assert "works on functions" in capsys.readouterr().err


def test_the_one_file_alone_does_not_break(tmp_path):
    shutil.copy(ROOT / "loosebrick" / "__init__.py", tmp_path / "loosebrick.py")
    code = "import loosebrick as l\n@l.tool\n@l.check\ndef a(): return 1\n@l.agent(question='q')\ndef b(q): l.fail('x'); return a()\nprint(b('x'))"
    answer = subprocess.run([sys.executable, "-S", "-c", code], cwd=tmp_path, capture_output=True, text=True)
    assert answer.stdout.strip() == "1" and "whole loosebrick package" in answer.stderr


def test_your_own_threads(sent):
    look = loosebrick.tool(lambda words: words)

    @loosebrick.agent
    def ask(question):
        with ThreadPoolExecutor() as pool:
            lost = pool.submit(look, "lost").result()
            kept = pool.submit(contextvars.copy_context().run, look, "kept").result()
        return [lost, kept]

    assert ask("why?") == ["lost", "kept"]
    assert [s["input"]["words"] for s in sent[-1]["steps"]] == ["kept"]


# google-genai

class Gemini(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_POST(self):
        self.server.asked.append(json.loads(self.rfile.read(int(self.headers["content-length"]))))
        status, answer = self.server.answers.pop(0)
        body = json.dumps(answer).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def says(*parts):
    parts = [{"text": p} if isinstance(p, str) else p for p in parts]
    return 200, {"candidates": [{"content": {"role": "model", "parts": parts}, "finishReason": "STOP"}], "usageMetadata": {"promptTokenCount": 9, "candidatesTokenCount": 4, "thoughtsTokenCount": 2}}


def wants(name, **args):
    return {"functionCall": {"name": name, "args": args}}


@pytest.fixture
def gemini():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Gemini)
    server.asked, server.answers, server.daemon_threads = [], [], True
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
    server.client = genai.Client(api_key="pretend-key-123", http_options=types.HttpOptions(base_url=f"http://127.0.0.1:{server.server_address[1]}"))
    yield server
    server.shutdown()
    server.server_close()


def asker(client, is_async, **config):
    """an agent that asks once, in the normal or the async way"""
    if is_async:
        @loosebrick.agent
        async def ask(question):
            return (await client.aio.models.generate_content(model="gemini-x", contents=question, config=config or None)).text
        return lambda q: asyncio.run(ask(q))

    @loosebrick.agent
    def ask(question):
        return client.models.generate_content(model="gemini-x", contents=question, config=config or None).text
    return ask


@pytest.mark.parametrize("is_async", [False, True])
def test_a_model_call_is_a_step(sent, gemini, is_async):
    client = loosebrick.watch(gemini.client)
    assert client is gemini.client and loosebrick.watch(client) is client  # twice changes nothing
    gemini.answers = [says({"text": "hmm", "thought": True}, "because")]
    assert asker(client, is_async, system_instruction="be careful")("why?") == "because"
    run = sent[-1]
    assert run["instructions"] == "be careful" and shape(run["steps"]) == [("model", "gemini-x", "done")]
    step = run["steps"][0]
    assert (step["output"], step["tokens_in"], step["tokens_out"]) == ("because", 9, 6)
    assert "pretend-key-123" not in json.dumps(sent)


@pytest.mark.parametrize("is_async", [False, True])
@pytest.mark.parametrize("decorated", [False, True])
@pytest.mark.parametrize("typed", [False, True])
def test_tools_google_calls_by_itself_show_once(sent, gemini, is_async, decorated, typed):
    ran = []

    def look(words: str, times: int = 1) -> dict:
        """look something up"""
        ran.append(words)
        if words == "bad":
            raise ValueError("no such thing")
        return {"found": times}

    tool = loosebrick.tool(look) if decorated else look
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("wait", wants("look", words="a", times=2), wants("look", words="bad")), says("because")]
    config = {"tools": [tool]}
    if typed:
        config = types.GenerateContentConfig(**config).model_dump(exclude_none=True) | {"tools": [tool]}
    assert asker(client, is_async, **config)("why?") == "because"
    assert ran == ["a", "bad"]
    assert shape(sent[-1]["steps"]) == [("model", "gemini-x", "done"), ("tool", "look", "done"), ("tool", "look", "failed"), ("model", "gemini-x", "done")]
    first, a, b, last = sent[-1]["steps"]
    assert first["output"] == {"text": "wait", "tool_calls": [{"name": "look", "args": {"words": "a", "times": 2}}, {"name": "look", "args": {"words": "bad"}}]}
    assert a["turn"] == b["turn"] == 1 and a["input"] == {"words": "a", "times": 2} and a["output"] == {"found": 2}
    assert "no such thing" in b["error"] and last["output"] == "because"
    # google was told the same about the tool as without loosebrick
    told = gemini.asked[0]["tools"][0]["functionDeclarations"][0]
    assert told["name"] == "look" and told["description"] == "look something up" and "words" in json.dumps(told)


def test_the_tools_look_the_same_to_google(gemini):
    def look(words: str, times: int = 1) -> dict:
        """look something up"""

    for tool in (look, loosebrick.tool(look)):
        gemini.answers.append(says("ok"))
        gemini.client.models.generate_content(model="m", contents="x", config=types.GenerateContentConfig(tools=[tool]))
    assert gemini.asked[0] == gemini.asked[1]


@pytest.mark.parametrize("is_async", [False, True])
@pytest.mark.parametrize("decorated", [False, True])
@pytest.mark.parametrize("late", [False, True])
def test_chats_show_each_tool_once(sent, gemini, is_async, decorated, late):
    keep = loosebrick.tool if decorated else lambda f: f

    class Shop:
        if is_async:
            @keep
            async def look(self, words: str) -> str:
                """look something up"""
                return words + "!"
        else:
            @keep
            def look(self, words: str) -> str:
                """look something up"""
                return words + "!"

    client = loosebrick.watch(gemini.client)
    assert isinstance(client, genai.Client)
    gemini.answers = [says(wants("look", words="a")), says("because"), says("bye")]
    config = types.GenerateContentConfig(tools=[Shop().look])
    # the tools come with the chat, or only with the message
    first, then = (None, [config]) if late else (config, [])

    if is_async:
        @loosebrick.agent
        async def ask(question):
            chat = client.aio.chats.create(model="gemini-x", config=first)
            return [(await chat.send_message(question, *then)).text, (await chat.send_message("more")).text]
        assert asyncio.run(ask("why?")) == ["because", "bye"]
    else:
        @loosebrick.agent
        def ask(question):
            chat = client.chats.create(model="gemini-x", config=first)
            return [chat.send_message(question, *then).text, chat.send_message("more").text]
        assert ask("why?") == ["because", "bye"]
    assert shape(sent[-1]["steps"]) == [("model", "gemini-x", "done"), ("tool", "look", "done"), ("model", "gemini-x", "done"), ("model", "gemini-x", "done")]
    assert sent[-1]["steps"][1]["output"] == "a!" and sent[-1]["steps"][1]["turn"] == 1


def test_calling_the_tools_yourself(sent, gemini):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says(wants("look", words="a"), wants("look", words="b")), says("because")]

    @loosebrick.tool
    def look(words):
        return words

    @loosebrick.agent
    def ask(question):
        config = types.GenerateContentConfig(tools=[types.Tool(function_declarations=[types.FunctionDeclaration(name="look")])], automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True))
        reply = client.models.generate_content(model="gemini-x", contents=question, config=config)
        found = [look(**call.args) for call in reply.function_calls]
        return client.models.generate_content(model="gemini-x", contents=str(found), config=config).text

    assert ask("why?") == "because"
    assert shape(sent[-1]["steps"]) == [("model", "gemini-x", "done"), ("tool", "look", "done"), ("tool", "look", "done"), ("model", "gemini-x", "done")]
    assert [s.get("turn") for s in sent[-1]["steps"]] == [None, 1, 1, None]


@pytest.mark.parametrize("is_async", [False, True])
def test_when_google_says_no(sent, gemini, is_async):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [(400, {"error": {"code": 400, "message": "bad pretend-key-123", "status": "INVALID_ARGUMENT"}})]
    with pytest.raises(errors.APIError, match="pretend-key-123"):
        asker(client, is_async)("why?")
    assert sent[-1]["status"] == "failed" and sent[-1]["steps"][0]["status"] == "failed"
    assert "400" in sent[-1]["steps"][0]["error"] and "pretend-key-123" not in json.dumps(sent)


def test_pictures_and_blocked_answers(sent, gemini):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("here", {"inlineData": {"mimeType": "image/png", "data": "UFJJVkFURQ=="}}), (200, {"candidates": [{"finishReason": "SAFETY"}]}), (200, {"promptFeedback": {"blockReason": "SAFETY"}})]
    ask = asker(client, False)
    for output in ({"text": "here", "files": ["image/png, 7 bytes"]}, {"finish_reason": "SAFETY"}, {"finish_reason": "SAFETY"}):
        ask("why?")
        assert sent[-1]["steps"][0]["output"] == output
    assert "UFJJ" not in json.dumps(sent)


def sent_for(sent, client, contents, **config):
    """what loosebrick saved as the input of one model call"""
    @loosebrick.agent
    def ask(question, password="hunter2-long"):
        return client.models.generate_content(model="gemini-x", contents=contents, config=config or None).text
    ask("why?")
    return sent[-1]["steps"][0]["input"]


P, C = types.Part, types.Content
TOLD = {"role": "system", "content": "be careful"}


@pytest.mark.parametrize("contents, want", [
    ("why?", [{"role": "user", "content": "why?"}]),
    (["a", "b"], [{"role": "user", "content": "a\nb"}]),
    (P.from_text(text="a"), [{"role": "user", "content": "a"}]),
    ({"role": "user", "parts": [{"text": "a"}]}, [{"role": "user", "content": "a"}]),
    ({"text": "a"}, [{"role": "user", "content": "a"}]),
    ([C(role="user", parts=[P(text="a")]), C(role="model", parts=[P(text="b")]), "c"], [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}, {"role": "user", "content": "c"}]),
    (["look", P.from_bytes(data=b"PRIVATE", mime_type="image/png")], [{"role": "user", "content": "look\nimage/png, 7 bytes"}]),
    ([{"inlineData": {"mimeType": "image/png", "data": "UFJJVkFURQ=="}}], [{"role": "user", "content": "image/png, 7 bytes"}]),
    ([types.File(uri="https://files/PRIVATE", mime_type="text/csv", size_bytes=12), P.from_uri(file_uri="https://files/PRIVATE", mime_type="a/pdf")], [{"role": "user", "content": "text/csv, 12 bytes\na/pdf, a file stored at google"}]),
    ([C(role="model", parts=[P(text="hm", thought=True, thought_signature=b"PRIVATE"), P.from_function_call(name="look", args={"api_key": "PRIVATE", "n": 1})]), C(role="user", parts=[P.from_function_response(name="look", response={"token": "PRIVATE", "found": 3})])],
     [{"role": "assistant", "content": [{"thinking": "hm"}, {"tool_call": "look", "args": {"api_key": "hidden", "n": 1}}]}, {"role": "tool", "content": {"tool_result": "look", "output": {"token": "hidden", "found": 3}}}]),
    ("the password is hunter2-long", [{"role": "user", "content": "the password is hidden"}]),
])
def test_what_the_model_was_sent(sent, gemini, contents, want):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("ok"), says("ok")]
    assert sent_for(sent, client, contents) == want
    assert sent_for(sent, client, contents, system_instruction="be careful") == [TOLD, *want]
    for secret in ("PRIVATE", "hunter2", "UFJJ"):
        assert secret not in json.dumps(sent)


@pytest.mark.parametrize("told", ["be careful", P(text="be careful"), C(parts=[P(text="be careful")]), ["be careful"], {"parts": [{"text": "be careful"}]}, {"text": "be careful"}])
def test_every_way_to_give_the_system_instruction(sent, gemini, told):
    gemini.answers = [says("ok")]
    assert sent_for(sent, loosebrick.watch(gemini.client), "why?", system_instruction=told) == [TOLD, {"role": "user", "content": "why?"}]


@pytest.mark.parametrize("is_async", [False, True])
def test_a_failed_call_also_shows_what_was_sent(sent, gemini, is_async):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [(503, {"error": {"code": 503, "message": "busy", "status": "UNAVAILABLE"}})]
    with pytest.raises(errors.APIError):
        asker(client, is_async, system_instruction="be careful")("why?")
    step = sent[-1]["steps"][0]
    assert step["status"] == "failed" and step["input"] == [TOLD, {"role": "user", "content": "why?"}]
    first = next(r for r in sent if r["steps"])["steps"][0]
    assert first["status"] == "running" and first["input"] == step["input"]  # it is there before the answer


def test_every_turn_shows_the_talk_so_far(sent, gemini):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("wait", wants("look", words="a")), says("because")]

    def look(words: str) -> str:
        """look something up"""
        return "found it"

    asker(client, False, tools=[look])("why?")
    first, _, last = sent[-1]["steps"]
    assert first["input"] == [{"role": "user", "content": "why?"}]
    assert last["input"][0] == first["input"][0] and [m["role"] for m in last["input"]] == ["user", "assistant", "tool"]
    assert last["input"][1]["content"] == ["wait", {"tool_call": "look", "args": {"words": "a"}}]
    assert last["input"][2]["content"] == {"tool_result": "look", "output": {"result": "found it"}}


def test_a_very_long_text_keeps_its_start_and_end(sent, gemini):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("ok"), says("ok"), says("ok")]
    [one] = sent_for(sent, client, "START" + "x" * 99_990 + "FINAL")
    assert one["content"].startswith("STARTx") and one["content"].endswith("xFINAL")
    assert "80,000 letters left out" in one["content"] and len(one["content"]) < 20_100
    # a secret on the edge of the cut is not shown in half
    secret = "hunter2-long"
    [one] = sent_for(sent, client, "x" * (10_000 - 5) + secret + "x" * 50_000)
    assert "hunte" not in json.dumps(one)
    [one] = sent_for(sent, client, [C(role="user", parts=[P.from_function_response(name="look", response={"rows": ["y" * 50] * 5000})])])
    assert one["role"] == "tool" and "letters left out" in one["content"] and len(one["content"]) < 20_100


def test_a_very_long_talk_keeps_its_first_and_last_messages(sent, gemini):
    gemini.answers = [says("ok")]
    talk = [C(role="user" if i % 2 == 0 else "model", parts=[P(text=f"{i} " + "x" * 5000)]) for i in range(41)]
    saved = sent_for(sent, loosebrick.watch(gemini.client), talk, system_instruction="be careful")
    assert saved[0] == TOLD and saved[1]["content"].startswith("0 ") and saved[-1]["content"].startswith("40 ")
    [note] = [m for m in saved if m["role"] == "left out"]
    kept = len(saved) - 2
    assert note["content"].startswith(f"{41 - kept} messages with ") and len(json.dumps(saved)) < 70_000
    assert len(gemini.asked[0]["contents"]) == 41  # google still got everything


def test_a_mistake_while_reading_the_input_changes_nothing(sent, gemini, monkeypatch):
    from loosebrick import gemini as listener
    monkeypatch.setattr(listener, "messages", lambda *a: 1 / 0)
    gemini.answers = [says("because")]
    assert asker(loosebrick.watch(gemini.client), False)("why?") == "because"
    assert "input" not in sent[-1]["steps"][0] and sent[-1]["steps"][0]["output"] == "because"


def test_a_watched_client_outside_a_run_changes_nothing(sent, gemini):
    client = loosebrick.watch(gemini.client)
    gemini.answers = [says("hi")]
    assert client.models.generate_content(model="m", contents="x").text == "hi" and sent == []


# together with langgraph

@pytest.mark.parametrize("is_async", [False, True])
def test_langgraph_and_the_decorators_make_one_run(sent, is_async):
    from langchain_core.tools import tool
    from langgraph.graph import START, StateGraph

    look = loosebrick.tool(lambda words: words)

    @tool
    @loosebrick.tool
    def both(words: str) -> str:
        """langchain and loosebrick both know this one"""
        return words

    @loosebrick.agent
    def helper(words):
        look("in helper")
        return inner.invoke({"q": "x"})["q"]

    def node(state):
        look("in node")
        both.invoke({"words": "b"})
        return {"q": helper("h")}

    def graph(work):
        g = StateGraph(dict)
        g.add_node("work", work)
        g.add_edge(START, "work")
        return g.compile()

    inner = loosebrick.watch(graph(lambda s: {"q": both.invoke({"words": "deep"})}), name="inner")
    agent = loosebrick.watch(graph(node), name="graph")

    def names(steps):
        return [(s["name"], names(s["steps"])) if "steps" in s else s["name"] for s in steps]

    look.__wrapped__.__name__ = "look"
    want = ["<lambda>", "both", ("helper", ["<lambda>", "both"])]
    if is_async:
        @loosebrick.agent
        async def outer(question):
            return (await agent.ainvoke({"q": question}))["q"]
        assert asyncio.run(outer("why?")) == "deep"
    else:
        outer = loosebrick.agent(name="outer")(lambda question: agent.invoke({"q": question})["q"])
        assert outer("why?") == "deep"
    assert len({r["id"] for r in sent}) == 1
    assert names(sent[-1]["steps"]) == [("graph", want)]
    assert sent[-1]["steps"][0]["kind"] == "agent" and sent[-1]["steps"][0]["output"] == "deep"
    assert agent.invoke({"q": "why?"})["q"] == "deep"
    assert len({r["id"] for r in sent}) == 2 and names(sent[-1]["steps"]) == want
