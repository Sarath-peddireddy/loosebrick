# Loosebrick

See what your AI agent did, step by step, and why.

Loosebrick draws every agent run as a simple picture while the agent works: model calls, tools, checks and the answer. It runs on your own computer, needs no account, and sends your runs nowhere.

![The Loosebrick home page](docs/images/home.jpg)

> **Status:** a finished side project, not a hosted product. It works, and it is not being developed further for now. If you need tracing for a team in production, look at [Langfuse](https://langfuse.com) or [Arize Phoenix](https://phoenix.arize.com).

## What it shows

**Every run in one list.** What was asked, what was answered, how long it took, and whether a person is needed.

![A list of agent runs](docs/images/runs.jpg)

**A run, live.** Steps appear while the agent is still working. Tools that were used together sit side by side.

![A run while it is working](docs/images/live.jpg)

**The whole story of one run.** From the question to the answer, with the checks in between.

![A finished run](docs/images/run.jpg)

**What the model was told, and what it asked for.** In plain words, with the full JSON one click away.

![One model step, opened](docs/images/model-step.jpg)

**Where the time went.** The same thing failing again and again is one card, with every try inside.

![A model that failed five times](docs/images/failures.jpg)

**Agents inside agents.** Open a helper to see its own steps.

![An agent with three helpers](docs/images/helpers.jpg)

**A context graph, if your agent has one.** Which facts a decision stands on, and what breaks when a fact turns out to be wrong.

![A context graph](docs/images/graph.jpg)

**Docs inside the app.** Setup in four steps, with commands to copy.

![The docs page](docs/images/docs.jpg)

All pictures use invented runs. You can load the same ones, see below.

## Try it

You need Python 3.10 or newer. Node is only needed if you change the screens.

```
git clone https://github.com/Sarath-peddireddy/loosebrick
cd loosebrick
python -m venv .venv
```

Turn the environment on:

```
.venv\Scripts\activate          Windows
source .venv/bin/activate       Mac or Linux
```

Then install and start:

```
python -m pip install -e .
python -m loosebrick
```

Your browser opens at http://127.0.0.1:4100. In a second terminal, with the environment on:

```
python examples/send_samples.py       8 invented runs
python examples/live_agent.py         a pretend agent, watch it arrive live
```

## Connect your own agent

Install Loosebrick in the same Python your agent uses: `python -m pip install path/to/loosebrick`.

**LangChain or LangGraph:** one line.

```python
import loosebrick

agent = loosebrick.watch(agent, name="My agent")
```

**Gemini, with your own functions:**

```python
import loosebrick
from google import genai

client = loosebrick.watch(genai.Client())   # every model call becomes a step

@loosebrick.tool(label="Read the logs")     # a tool
def read_logs(words: str): ...

@loosebrick.check(label="Safety check")     # something that checks
def is_safe(text): ...

@loosebrick.agent(name="My agent")          # the function that answers one question
def ask(question): ...
```

`@loosebrick.tool`, `@loosebrick.check` and `@loosebrick.agent` work without Gemini too.

**By hand, if you want full control:**

```python
run = loosebrick.Run("My agent", question="Why is the site slow?")

with run.step("tool", "read_logs", input={"words": "timeout"}) as step:
    step.output = read_logs("timeout")

run.finish("The database is full")
```

**Not Python?** Send the run as JSON to `POST http://127.0.0.1:4100/api/runs`. The format is in [docs/format.md](docs/format.md).

## Good to know

- **Your agent carries on without Loosebrick.** If it is not running, your agent prints one line and works as before.
- **No AI writes the descriptions.** You see your own label or the tool's name, and what was really sent.
- **Secrets:** with `watch()` and the `@loosebrick` lines, arguments named like `api_key` or `password`, and values that look like keys, are shown as "hidden". This is a safety net, not a promise. Steps written by hand are sent as you write them.
- **There is no password.** Only your own computer can open it. Don't put it on a public server.

## What it can't do

- Record models by itself, except through LangChain, LangGraph and the `google-genai` library. For others, use the `@loosebrick` lines or write the step by hand.
- Show Gemini answers that stream (`generate_content_stream`).
- See pauses made with LangGraph's `interrupt_before` and `interrupt_after`. Those runs show as finished.
- Delete one run from the screen, or share runs with a team.

## Inside

```
loosebrick/    the Python package: the part your agent uses, the command and the server (FastAPI, SQLite)
web/src/       the screens (React)
web/dist/      the screens, built, so you only need Python
examples/      invented runs and small agents to try
tests/         Python tests. The screen tests are in web/tests
```

Run the tests:

```
python -m pip install -e ".[dev]"
python -m pytest
cd web
npm install
npm test
```

After you change `web/src`, run `npm run build` in `web`.
