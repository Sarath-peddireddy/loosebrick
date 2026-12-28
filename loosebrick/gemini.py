"""follows a google-genai client, for loosebrick.watch(client). every real model call becomes one step of the run it happens in.

it listens on the library's own inner call, because one generate_content can ask the model many times when it runs tools by itself.
"""
import functools
import inspect
import json

from google.genai import types

from .recording import Record, Place, Shown, current, decorate, quiet


LONGEST = 20_000  # letters of one message. more than that is cut in the middle
MOST = 60_000     # letters of all messages together, because a chat sends everything again with every question


def as_part(thing):
    """google also takes plain dicts, with names like inlineData or inline_data. its own classes know both."""
    if isinstance(thing, dict):
        try:
            return types.Part.model_validate(thing)
        except ValueError:
            return types.FileData.model_validate(thing)
    return thing


def piece(part, clean):
    """one part of a message: text as it is, a tool call or its result as a small group, and of a file only the type and size"""
    if isinstance(part, types.File):
        return f"{part.mime_type or 'file'}, {part.size_bytes or 'unknown'} bytes"
    if isinstance(part, types.FileData):
        return f"{part.mime_type or 'file'}, a file stored at google"
    if not isinstance(part, types.Part):
        return clean(part)
    if part.function_call:
        return clean({"tool_call": Shown(part.function_call.name), "args": part.function_call.args or {}})
    if part.function_response:
        return clean({"tool_result": Shown(part.function_response.name), "output": part.function_response.response})
    if part.inline_data:
        return f"{part.inline_data.mime_type or 'file'}, {len(part.inline_data.data or b'')} bytes"
    if part.file_data:
        return piece(part.file_data, clean)
    if part.text is not None:
        return {"thinking": clean(part.text)} if part.thought else clean(part.text)
    return clean({k: v for k in type(part).model_fields if (v := getattr(part, k)) is not None and k != "thought_signature"})


def message(role, parts, clean):
    parts = [as_part(p) for p in parts]
    results = [isinstance(p, types.Part) and bool(p.function_response) for p in parts]
    # loosebrick's own words for who said it. google sends the results of tools as if the user said them
    role = "tool" if results and all(results) else {"model": "assistant", None: "user"}.get(role, role)
    said = [piece(p, clean) for p in parts]
    content = said[0] if len(said) == 1 else "\n".join(said) if all(isinstance(s, str) for s in said) else said
    return {"role": role, "content": content}


def is_call(part):
    part = as_part(part)
    return isinstance(part, types.Part) and bool(part.function_call)


def messages(contents, clean):
    """google takes one text, one message, loose parts, or a list of all of these. loose parts next to each other are one message."""
    made, loose = [], []

    def close():
        if loose:
            made.append(message("model" if is_call(loose[0]) else "user", loose, clean))
            loose.clear()

    for one in contents if isinstance(contents, list) else [contents]:
        if isinstance(one, dict) and ("parts" in one or "role" in one):
            one = types.Content.model_validate(one)
        if isinstance(one, types.Content):
            close()
            made.append(message(one.role, one.parts or [], clean))
        elif isinstance(one, list):
            close()
            made.append(message("user", one, clean))
        else:
            if loose and is_call(loose[0]) != is_call(one):
                close()
            loose.append(one)
    close()
    return made


def shorter(one):
    """a very long message keeps its start and its end"""
    text = one["content"] if isinstance(one["content"], str) else json.dumps(one["content"], ensure_ascii=False)
    if len(text) <= LONGEST:
        return one, len(text)
    half = LONGEST // 2
    text = f"{text[:half]}\n… {len(text) - 2 * half:,} letters left out …\n{text[-half:]}"
    return {**one, "content": text}, len(text)


def fewer(made):
    """a very long talk keeps its first and its last messages"""
    sized = [shorter(one) for one in made]
    if sum(size for _, size in sized) <= MOST:
        return [one for one, _ in sized]
    first, last, used = 0, len(sized), 0
    while used + sized[first][1] <= MOST // 2:
        used += sized[first][1]
        first += 1
    used = 0
    while last > first and used + sized[last - 1][1] <= MOST // 2:
        used += sized[last - 1][1]
        last -= 1
    gone = sum(size for _, size in sized[first:last])
    note = {"role": "left out", "content": f"{last - first} messages with {gone:,} letters left out"}
    return [one for one, _ in sized[:first]] + [note] + [one for one, _ in sized[last:]]


@quiet
def was_sent(contents, told, clean):
    """what the model was sent, the system instruction first"""
    system = []
    if told:
        parts = told.parts or [] if isinstance(told, types.Content) else told if isinstance(told, list) else [told]
        if isinstance(told, dict) and "parts" in told:
            parts = types.Content.model_validate(told).parts or []
        system = [{**message("system", parts, clean), "role": "system"}]
    return fewer(system + messages(contents, clean))


def with_steps(config):
    """the same settings, with tools that also show up as steps. tools with @loosebrick.tool do that already."""
    tools = config.get("tools") if isinstance(config, dict) else getattr(config, "tools", None)
    if not isinstance(tools, (list, tuple)):
        return config
    tools = [decorate("tool", t) if inspect.isroutine(t) and not hasattr(t, "loosebrick") else t for t in tools]
    return {**config, "tools": tools} if isinstance(config, dict) else config.model_copy(update={"tools": tools})


@quiet
def begin(models, given):
    place = current()
    if place is None:
        return None
    key = getattr(getattr(models, "_api_client", None), "api_key", None)
    if key and key not in place.hidden:
        place.hidden.append(key)
    config = given.get("config")
    told = config.get("system_instruction") if isinstance(config, dict) else getattr(config, "system_instruction", None)
    if isinstance(told, str) and place.into is place.run:
        place.run.data.setdefault("instructions", place.clean(told))
    sent = was_sent(given.get("contents"), told, place.clean)
    step = place.into.step("model", str(given.get("model") or "model").removeprefix("models/"), **({"input": sent} if sent else {}))
    return Record(Place(place.run, step, place.hidden), False), place


@quiet
def end(started, response):
    record, place = started
    candidates = getattr(response, "candidates", None) or []
    parts = getattr(getattr(candidates[0], "content", None), "parts", None) or [] if candidates else []
    text = "".join(p.text for p in parts if p.text and not p.thought)
    calls = [{"name": p.function_call.name, "args": p.function_call.args or {}, "id": p.function_call.id} for p in parts if p.function_call]
    files = [f"{p.inline_data.mime_type or 'file'}, {len(p.inline_data.data or b'')} bytes" for p in parts if p.inline_data]
    place.answered(calls)
    used = getattr(response, "usage_metadata", None)
    if used:
        for name, count in (("tokens_in", used.prompt_token_count), ("tokens_out", (used.candidates_token_count or 0) + (used.thoughts_token_count or 0))):
            if count:
                setattr(record.place.into, name, count)
    more = {}
    if calls:
        more["tool_calls"] = [{"name": Shown(c["name"]), "args": c["args"]} for c in calls]
    if files:
        more["files"] = files
    if not text and not more:  # for example when google blocked the answer
        why = getattr(candidates[0], "finish_reason", None) if candidates else getattr(getattr(response, "prompt_feedback", None), "block_reason", None)
        more["finish_reason"] = getattr(why, "value", None) or "no answer"
    record.end({**({"text": text} if text else {}), **more} if more else text)


def follow(models, inner, is_async):
    """puts the listener on one client, not on the library"""
    ask, ask_model = models.generate_content, getattr(models, inner)

    # generate_content only gets the tools changed. the step is made around the inner call
    if is_async:
        @functools.wraps(ask)
        async def generate_content(*args, **given):
            return await ask(*args, **changed(given))

        @functools.wraps(ask_model)
        async def model_call(*args, **given):
            started = begin(models, given)
            try:
                response = await ask_model(*args, **given)
            except BaseException as error:
                if started:
                    started[0].fail(error)
                raise
            if started:
                end(started, response)
            return response
    else:
        @functools.wraps(ask)
        def generate_content(*args, **given):
            return ask(*args, **changed(given))

        @functools.wraps(ask_model)
        def model_call(*args, **given):
            started = begin(models, given)
            try:
                response = ask_model(*args, **given)
            except BaseException as error:
                if started:
                    started[0].fail(error)
                raise
            if started:
                end(started, response)
            return response
    setattr(models, inner, model_call)
    models.generate_content = generate_content


def changed(given):
    return {**given, "config": quiet(with_steps)(given["config"]) or given["config"]} if given.get("config") else given


def follow_chats(client):
    """a chat runs the tools by itself too. client.chats is made new every time it is read, so this one client gets its own kind of it."""
    kind = type(client)

    class Watched(kind):
        @property
        def chats(self):
            chats = super().chats
            make = chats.create

            @functools.wraps(make)
            def create(*args, **given):
                chat = make(*args, **changed(given))
                for name in ("send_message", "send_message_stream"):
                    if hasattr(chat, name):
                        setattr(chat, name, sender(getattr(chat, name)))
                return chat
            chats.create = create
            return chats

    Watched.__name__, Watched.__qualname__, Watched.__module__ = kind.__name__, kind.__qualname__, kind.__module__
    client.__class__ = Watched


def sender(send):
    @functools.wraps(send)
    def send_message(message, config=None):
        return send(message, **changed({"config": config}))
    return send_message


def listen(client):
    """gives back the same client with a listener on it, or words that say why it can't"""
    pairs = [(client.models, False), (client.aio.models, True)] if hasattr(client, "aio") else [(client.models, True)]
    if any(not hasattr(models, "_generate_content") for models, _ in pairs):
        return None, "watch() does not know this version of google-genai"
    for models, is_async in pairs:
        if not hasattr(models, "loosebrick"):
            follow(models, "_generate_content", is_async)
            models.loosebrick = True
    for one in (client, getattr(client, "aio", None)):
        if hasattr(type(one), "chats") and not hasattr(one, "loosebrick"):
            quiet(follow_chats)(one)
            one.loosebrick = True
    return client, None
