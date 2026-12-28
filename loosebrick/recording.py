"""records an agent by itself: @loosebrick.agent, @loosebrick.tool, @loosebrick.check, and what every kind of watching shares.

two promises: your function runs exactly once with its own result or error, and secrets and files stay out of the runs.
"""
import contextvars
import dataclasses
import datetime
import decimal
import enum
import functools
import inspect
import io
import math
import numbers
import os
import pathlib
import re
import sys
import time
import uuid
from collections.abc import AsyncGenerator, Generator, Mapping

import loosebrick

# the place new steps go to right now, and the langchain part that was running when it was set
here = contextvars.ContextVar("loosebrick_here", default=None)
converters = []  # watching.py adds how to read langchain's own messages
said = set()


def say(words):
    """one line, only the first time"""
    if words not in said:
        said.add(words)
        print(f"loosebrick: {words}. your agent carries on.", file=sys.stderr)


def quiet(function):
    """a mistake in here must never reach the agent"""
    @functools.wraps(function)
    def safe(*args, **more):
        try:
            return function(*args, **more)
        except Exception as error:
            say(f"could not record something ({type(error).__name__} in {function.__name__})")
    return safe


# what may be shown

SECRET = {"password", "passwd", "passphrase", "pwd", "secret", "credential", "authorization", "bearer", "apikey", "token", "cookie"}
SECRET_PAIRS = {("api", "key"), ("private", "key"), ("access", "key"), ("secret", "key"), ("auth", "key"), ("encryption", "key")}
COUNTED = {"max", "min", "count", "limit", "total", "usage", "used", "budget", "num", "number", "per", "input", "output", "prompt"}
# a name with one of these at its end only tells something about a key: api_key_status, token_expires_at
ABOUT = {"status", "state", "type", "alias", "count", "expiry", "expires", "expired", "expiration", "detail", "details", "modality"}
# known kinds of keys, also in the middle of a text: google, openai, github, groq, slack, amazon, hugging face, stripe, gitlab, and signed web tokens
KEY = re.compile(r"""(?<![A-Za-z0-9])(?:
    AIza[\w-]{20,} | ya29\.[\w-]{16,} | AQ\.[\w-]{20,}
    | sk-(?:[A-Za-z0-9]{16,}|(?=[\w-]*\d)[\w-]{16,}) | [srp]k_(?:live|test)_\w{10,}
    | gh[pousr]_\w{16,} | github_pat_\w{16,} | glpat-[\w-]{16,} | gsk_\w{16,} | hf_[A-Za-z0-9]{16,}
    | xox[a-z]-[\w-]{10,} | (?:AKIA|ASIA)[A-Z0-9]{16}
    | eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*
)""", re.VERBOSE)
MIXED = re.compile(r"(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z0-9]{16,}")
HARMLESS = re.compile(r"\d{8}T\d{6,}Z?|[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}", re.IGNORECASE)  # a date, or a uuid without its lines


class Shown(str):
    """text that is no secret for sure, like the name of a tool"""


def looks_secret(text):
    """is this whole text a key? 16 or more letters and digits in one piece"""
    return bool(MIXED.fullmatch(text)) and not HARMLESS.fullmatch(text)


def only_counts(value):
    """numbers, also in groups and lists. the only words allowed say what was counted."""
    if value is None or isinstance(value, numbers.Number):
        return True
    if isinstance(value, (list, tuple)) and not hasattr(value, "_fields"):
        return all(only_counts(one) for one in value)
    whole = value if isinstance(value, Mapping) else fields(value)
    return whole is not None and all(only_counts(v) or isinstance(v, str) and str(k).lower() in ("modality", "type", "name", "model") for k, v in whole.items())


def is_secret(name, value=None):
    """does an argument with this name hold a secret? api_key, accessToken and DB_PASSWORD do, max_tokens and api_key_status do not"""
    words = [w.lower() for w in re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+", str(name))]
    if words and (words[-1] in ABOUT or words[-1] in ("at", "in") and "expires" in words):
        return False
    ones = [w[:-1] if w.endswith("s") and w not in SECRET else w for w in words]
    if set(ones) & (SECRET - {"token"}) or SECRET_PAIRS & set(zip(ones, ones[1:])):
        return True
    if any(w.endswith(("password", "apikey", "secret")) for w in ones):
        return True
    if any(w.endswith("token") for w in ones):
        counts = set(ones) & COUNTED or "tokens" in words
        return not (counts and only_counts(value))
    return False


def file_words(thing):
    """the type and size of a file, an image or bytes, or nothing if it is something else. never reads what is inside."""
    kind = type(thing).__name__
    if isinstance(thing, (bytes, bytearray)):
        return f"{kind}, {len(thing)} bytes"
    if isinstance(thing, memoryview) or isinstance(getattr(thing, "nbytes", None), int):
        return f"{kind}, {thing.nbytes} bytes"
    if isinstance(thing, io.BytesIO):
        return f"{kind}, {thing.getbuffer().nbytes} bytes"
    if isinstance(thing, io.IOBase):
        try:
            return f"{kind}, {os.fstat(thing.fileno()).st_size} bytes"
        except (OSError, ValueError):
            return kind
    size = getattr(thing, "size", None)
    if hasattr(thing, "mode") and isinstance(size, tuple) and len(size) == 2:  # a pillow image
        return f"{kind}, {size[0]} x {size[1]}"
    return None


def fields(thing):
    """the fields of a report: a dataclass, a pydantic model or a named tuple. nothing for any other object."""
    if isinstance(thing, type):
        return None
    if isinstance(thing, tuple):
        names = getattr(thing, "_fields", None)
        return dict(zip(names, thing)) if names else None
    if dataclasses.is_dataclass(thing):
        return {f.name: getattr(thing, f.name, None) for f in dataclasses.fields(thing)}
    if isinstance(getattr(type(thing), "model_fields", None), dict):
        langchain = sys.modules.get("langchain_core.runnables")
        if langchain and isinstance(thing, langchain.Runnable):
            return None  # langchain builds its clients and tools as pydantic models, but they are not reports
        return {**{name: getattr(thing, name, None) for name in type(thing).model_fields}, **(getattr(thing, "__pydantic_extra__", None) or {})}
    return None


def plain(thing, hidden=None, inside=(), left=None):
    """a copy made of plain json, without secrets and files. hidden collects the secrets, so they are also taken out of other text.

    inside is what we are in the middle of, so a thing that holds itself ends. left stops things that all hold each other.
    """
    hidden = [] if hidden is None else hidden
    left = [100_000] if left is None else left
    if thing is None or isinstance(thing, bool):
        return thing
    if isinstance(thing, enum.Enum):
        return plain(thing.value, hidden, inside, left)
    if isinstance(thing, str):
        text = str.__str__(thing)
        if text[:5].lower() == "data:" and ";base64," in text[:200]:
            return f"{text[5:].split(';')[0]}, {len(text.split(',', 1)[1]) * 3 // 4} bytes"
        for secret in list(hidden):
            text = text.replace(secret, "hidden")
        if isinstance(thing, Shown):
            return text
        for key in KEY.findall(text):
            keep_out(key, hidden)
            text = text.replace(key, "hidden")
        if looks_secret(text.strip()):
            keep_out(text.strip(), hidden)
            return "hidden"
        return text
    if isinstance(thing, numbers.Integral):
        return int(thing)
    if isinstance(thing, numbers.Real) and not isinstance(thing, decimal.Decimal):
        value = float(thing)
        return value if math.isfinite(value) else "NaN" if math.isnan(value) else "Infinity" if value > 0 else "-Infinity"
    if isinstance(thing, (decimal.Decimal, datetime.date, datetime.time, datetime.timedelta, uuid.UUID, pathlib.PurePath)):
        return plain(str(thing), hidden)
    left[0] -= 1
    if len(inside) > 30 or id(thing) in inside or left[0] < 0:
        return type(thing).__name__
    inside = (*inside, id(thing))
    if hasattr(type(thing), "get_secret_value"):  # pydantic's own way to mark a secret
        keep_out(thing.get_secret_value(), hidden)
        return "hidden"
    for convert in converters:
        made = convert(thing)
        if made is not None:
            return plain(made, hidden, inside, left)
    whole = thing if isinstance(thing, Mapping) else fields(thing)
    if whole is not None:
        clean = {}
        for key, value in list(whole.items()):
            if is_secret(key, value) and value is not None:
                keep_out(value, hidden)
                clean[str(key)] = "hidden"
            else:
                clean[plain(Shown(key), hidden)] = plain(value, hidden, inside, left)
        return clean
    if isinstance(thing, (list, tuple, set, frozenset)):
        return [plain(one, hidden, inside, left) for one in list(thing)]
    return file_words(thing) or type(thing).__name__


def keep_out(value, hidden):
    # very short ones are left alone, or half of every text would turn into "hidden"
    for one in value if isinstance(value, (list, tuple, set)) else [value]:
        if hasattr(type(one), "get_secret_value"):
            one = one.get_secret_value()
        one = one.decode("utf-8", "ignore") if isinstance(one, bytes) else one
        if isinstance(one, str) and len(one) >= 6 and one not in hidden:
            hidden.append(str.__str__(one))


# where steps go

class Place:
    """where new steps go: into the run itself, or into the step of an agent or a tool that works inside it"""
    root = None      # only used by watching.py
    watcher = False  # true if langchain told us about this place
    failed = None    # why, if the agent called loosebrick.fail()

    def __init__(self, run, into, hidden=None, agent=None):
        self.run, self.into = run, into
        self.agent = agent or self  # the place of the nearest agent. a tool is not one
        self.hidden = [] if hidden is None else hidden
        self.turn, self.calls = 0, []

    def clean(self, thing):
        before = len(self.hidden)
        made = plain(thing, self.hidden)
        # a secret found late may also stand in something that was read before it
        return plain(made, self.hidden) if len(self.hidden) > before else made

    def words(self, error):
        return self.clean(f"{type(error).__name__}: {error}")

    def answered(self, calls):
        """the model has answered, and asked for these tools"""
        self.turn += 1
        self.calls = calls

    def turn_of(self, name, call_id=None):
        """tools the model asked for in one go get the same turn, and are drawn side by side"""
        asked = any(c.get("id") == call_id if call_id else c["name"] == name for c in self.calls)
        return {"turn": self.turn} if asked else {}


off_until = {}


def new_run(name, question):
    """a new run, or nothing if loosebrick was off a moment ago. windows needs 2 seconds to notice that, so not every question should wait for it."""
    url = loosebrick.URL
    if time.monotonic() < off_until.get(url, 0):
        return None
    run = loosebrick.Run(name, question=question)
    if run.lost:
        off_until[url] = time.monotonic() + 30
        run._closed()
        return None
    return run


def langchain_place():
    """the langchain part that is running now, and its place if watch() follows it"""
    config = sys.modules.get("langchain_core.runnables.config")
    if config is None:
        return None, None
    manager = (config.var_child_runnable_config.get() or {}).get("callbacks")
    part = getattr(manager, "parent_run_id", None)
    for handler in getattr(manager, "handlers", None) or []:
        places = getattr(handler, "loosebrick_places", None)
        if places and part in places:
            return part, places[part]
    return part, None


def current():
    now = here.get()
    part, place = langchain_place()
    if now and (place is None or now[1] == part):
        return now[0]
    return place


class Record:
    """one function call that is being recorded"""

    def __init__(self, place, is_run):
        self.place, self.is_run, self.ended = place, is_run, False
        self.pieces, self.size = [], 0

    def __enter__(self):
        self.before = here.set((self.place, langchain_place()[0]))
        return self

    def __exit__(self, *_):
        try:
            here.reset(self.before)
        except ValueError:  # an async stream can be closed from somewhere else
            pass

    @quiet
    def end(self, result=None):
        if not self.ended:
            self.ended = True
            result, wrong = self.place.clean(result), self.place.failed
            if self.is_run:
                self.place.into.finish(result, **({"status": "failed", "error": wrong} if wrong else {}))
            else:
                self.place.into.end(result, wrong)

    @quiet
    def fail(self, error):
        if not self.ended:
            self.ended = True
            words = self.place.words(error)
            self.place.into.fail(words) if self.is_run else self.place.into.end(error=words)

    @quiet
    def piece(self, one):
        """a stream can go on forever, so only its beginning is kept"""
        if self.size < 1_000_000:
            one = self.place.clean(one)
            self.size += len(one) if isinstance(one, str) else 500
            self.pieces.append(one)
            if self.size >= 1_000_000:
                self.pieces.append("… and more")

    def end_stream(self):
        texts = all(isinstance(p, str) for p in self.pieces)
        self.end(("".join(self.pieces) if texts else self.pieces) if self.pieces else None)


# streams

class Stream(Generator):
    """hands on every piece of a stream, and ends the step when the stream ends"""

    def __init__(self, inner, record):
        self.inner, self.record = inner, record

    def _go(self, move, *args):
        try:
            with self.record:
                one = move(*args)
        except StopIteration:
            self.record.end_stream()
            raise
        except BaseException as error:
            self.record.end_stream() if isinstance(error, GeneratorExit) else self.record.fail(error)
            raise
        self.record.piece(one)
        return one

    def send(self, value):
        return self._go(self.inner.send, value)

    def throw(self, *error):
        return self._go(self.inner.throw, *error)

    def close(self):
        try:
            with self.record:
                self.inner.close()
        except BaseException as error:
            self.record.fail(error)
            raise
        self.record.end_stream()

    def __del__(self):
        self.record.end_stream()


class AsyncStream(AsyncGenerator):
    def __init__(self, inner, record):
        self.inner, self.record = inner, record

    async def _go(self, move, *args):
        try:
            with self.record:
                one = await move(*args)
        except StopAsyncIteration:
            self.record.end_stream()
            raise
        except BaseException as error:
            self.record.end_stream() if isinstance(error, GeneratorExit) else self.record.fail(error)
            raise
        self.record.piece(one)
        return one

    async def asend(self, value):
        return await self._go(self.inner.asend, value)

    async def athrow(self, *error):
        return await self._go(self.inner.athrow, *error)

    async def aclose(self):
        try:
            with self.record:
                await self.inner.aclose()
        except BaseException as error:
            self.record.fail(error)
            raise
        self.record.end_stream()

    def __del__(self):
        self.record.end_stream()


async def wait_for(coroutine, record):
    try:
        with record:
            result = await coroutine
    except BaseException as error:
        record.fail(error)
        raise
    return result_of(result, record)


def result_of(result, record):
    """what the function gave back, unchanged. a stream or a coroutine is not finished yet, so that one is followed."""
    if inspect.isgenerator(result):
        return Stream(result, record)
    if inspect.isasyncgen(result):
        return AsyncStream(result, record)
    if inspect.iscoroutine(result):
        return wait_for(result, record)
    record.end(result)
    return result


# the decorators

def arguments(function, args, more):
    """the arguments by name, without self and cls"""
    try:
        signature = inspect.signature(function)
        given = signature.bind_partial(*args, **more).arguments
    except (TypeError, ValueError):
        return dict(more)
    named = {}
    for i, (name, value) in enumerate(given.items()):
        if i == 0 and name in ("self", "cls"):
            continue
        if signature.parameters[name].kind is inspect.Parameter.VAR_KEYWORD:
            named.update(value)
        else:
            named[name] = value
    return named


def unsent(function):
    """default values, and what functools.partial filled in. never shown, but a secret in them must still be kept out"""
    try:
        values = {p.name: p.default for p in inspect.signature(function).parameters.values() if p.default is not p.empty}
    except (TypeError, ValueError):
        values = {}
    filled = arguments(function.func, function.args, function.keywords) if isinstance(function, functools.partial) else {}
    return [values, filled]


def find_question(given, wanted, name):
    if wanted:
        if wanted in given:
            return given[wanted]
        say(f"{name} was called without {wanted}, so the run has no question")
        return None
    texts = [v for k, v in given.items() if isinstance(v, str) and not is_secret(k, v)]
    if len(texts) == 1:
        return texts[0]
    if given:
        say(f'can\'t tell which argument of {name} is the question. name it: @loosebrick.agent(question="...")')
    return None


@quiet
def start(kind, function, name, label, question, args, more):
    """a record for this call, or nothing if it should not be recorded"""
    outer = current()
    if outer is None and kind != "agent":
        return None  # outside a run
    place = outer or Place(None, None)
    place.clean(unsent(function))  # finds the secrets first, before anything is shown
    if kind != "agent" and outer.watcher and outer.into is not outer.run and outer.into.name == name:
        return None  # langchain already told us about this very call
    given = arguments(function, args, more)
    if outer is None:
        clean = place.clean(given)  # before the question is read, it may hold one of the secrets
        asked = find_question(given, question, name)
        run = new_run(name, None if asked is None else clean.get(question) if question else place.clean(asked))
        if run is None:
            return None
        place.run = place.into = run
        return Record(place, True)
    extra = {"label": label} if label else {}
    if kind == "tool":
        extra.update(outer.turn_of(name))
    step = outer.into.step(kind, name, input=outer.clean(given), **extra)
    return Record(Place(outer.run, step, outer.hidden, outer.agent if kind != "agent" else None), False)


@quiet
def fail(reason):
    """remembers why the nearest agent failed. it is shown when that agent is done, together with its answer."""
    place = current()
    if place is not None:
        agent = place.agent
        agent.failed = agent.words(reason) if isinstance(reason, BaseException) else agent.clean(str(reason)) or "The agent did not say why"


def decorate(kind, function=None, name=None, label=None, question=None):
    if isinstance(function, str):  # @loosebrick.tool("read the logs")
        function, label = None, label or function
    if function is None:
        return lambda f: decorate(kind, f, name, label, question)
    if isinstance(function, (classmethod, staticmethod)):
        return type(function)(decorate(kind, function.__func__, name, label, question))
    if not (inspect.isroutine(function) or isinstance(function, functools.partial)):
        say(f"@loosebrick.{kind} works on functions, not on a {type(function).__name__}")
        return function
    inner = function.func if isinstance(function, functools.partial) else function
    begin = functools.partial(start, kind, function, name or getattr(inner, "__name__", kind), label, question)

    if inspect.iscoroutinefunction(function):
        @functools.wraps(function)
        async def wrapped(*args, **more):
            record = begin(args, more)
            if record is None:
                return await function(*args, **more)
            return await wait_for(function(*args, **more), record)
    elif inspect.isgeneratorfunction(function):
        @functools.wraps(function)
        def wrapped(*args, **more):
            stream = function(*args, **more)
            record = begin(args, more)
            return (yield from stream if record is None else Stream(stream, record))
    elif inspect.isasyncgenfunction(function):
        @functools.wraps(function)
        async def wrapped(*args, **more):
            stream = function(*args, **more)
            record = begin(args, more)
            stream = stream if record is None else AsyncStream(stream, record)
            try:
                one = await stream.asend(None)
                while True:
                    try:
                        value = yield one
                    except GeneratorExit:
                        raise
                    except BaseException as error:
                        one = await stream.athrow(error)
                    else:
                        one = await stream.asend(value)
            except StopAsyncIteration:
                pass
            finally:
                await stream.aclose()
    else:
        @functools.wraps(function)
        def wrapped(*args, **more):
            record = begin(args, more)
            if record is None:
                return function(*args, **more)
            try:
                with record:
                    result = function(*args, **more)
            except BaseException as error:
                record.fail(error)
                raise
            return result_of(result, record)
    wrapped.loosebrick = kind
    return wrapped
