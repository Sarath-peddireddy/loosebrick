// every command and example on the docs page. they are copied from here, so test them here
export const INSTALL = { windows: 'python -m pip install "C:\\path\\to\\loosebrick"', mac: 'python3 -m pip install ~/path/to/loosebrick' };
export const START = 'loosebrick';
export const TRY_RUN = { windows: 'python try_loosebrick.py', mac: 'python3 try_loosebrick.py' };

export const TRY = `import time
import loosebrick

run = loosebrick.Run("My first agent", question="Why is the site slow?")

with run.step("model", "pretend model") as step:
    time.sleep(3)
    step.output = "I will look at the logs first."

with run.step("tool", "read_logs", input={"words": "timeout"}) as step:
    time.sleep(3)
    step.output = ["21:03 connection pool is full"]

run.finish("The database is full")
`;

export const WATCH = `import loosebrick

agent = loosebrick.watch(agent, name="My agent")
`;

export const WATCH_LABELS = `agent = loosebrick.watch(
    agent,
    name="My agent",
    labels={"read_logs": "Read the logs"},
)
`;

export const GEMINI = `import loosebrick
from google import genai

client = loosebrick.watch(genai.Client())

@loosebrick.tool
def search_docs(words: str):
    ...

@loosebrick.agent
def ask(question):
    ...
`;

export const FUNCTIONS = `import loosebrick

@loosebrick.tool
def search_docs(words):
    ...

@loosebrick.agent
def ask(question):
    ...
`;

export const FUNCTIONS_MORE = `@loosebrick.tool(label="Read the logs")
def read_logs(words, api_key):
    ...

@loosebrick.check(label="Safety check")
def is_safe(text):
    ...

@loosebrick.agent(name="My agent", question="user_message")
def ask(user_message, language):
    ...
`;

export const CONNECT = `import loosebrick

# 1. when a question comes in
run = loosebrick.Run("My agent", question=question)

# 2. around each thing your agent does
with run.step("tool", "search_docs", input={"words": words}) as step:
    step.output = search_docs(words)

# 3. when it has an answer
run.finish(answer)
`;

export const MODEL = `with run.step("model", "your model name") as step:
    reply = call_your_model(messages)
    step.output = reply.text
`;

export const TOGETHER = `# same turn number = the model asked for these together
with run.step("tool", "read_logs", turn=1) as step:
    step.output = read_logs()

with run.step("tool", "read_metrics", turn=1) as step:
    step.output = read_metrics()
`;

export const INSIDE = `with run.step("agent", "research helper") as helper:
    with helper.step("tool", "search_web", input={"words": words}) as step:
        step.output = search_web(words)
    helper.output = "Found 3 pages"
`;

export const ENDINGS = `run.finish(answer)                           # finished
run.finish(answer, status="needs a person")  # someone must look at it
run.fail("The model did not answer")         # failed
`;

export const GRAPH = `run.finish("Add more capacity", graph={
    "outcome": "decision",
    "meanings": {"relied on": {"means": "needs", "word": "used by"}},
    "nodes": [
        {"id": "d1", "type": "decision", "label": "Add more capacity"},
        {"id": "f1", "type": "fact", "label": "Database is full"},
    ],
    "links": [{"from": "d1", "to": "f1", "type": "relied on"}],
})
`;

export const FETCH = `const run = {
  id: "run-1", agent: "My agent", status: "running",
  question: "Why is the site slow?", steps: []
};

const send = () => fetch("http://127.0.0.1:4100/api/runs", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(run)
}).catch(() => {});   // your agent carries on if Loosebrick is off

await send();
run.steps.push({ kind: "tool", name: "read_logs", status: "done", output: ["pool is full"] });
await send();
run.status = "finished";
run.answer = "The database is full";
await send();
`;

export const PORT = 'loosebrick --port 4200';
export const URL_SET = { windows: '$env:LOOSEBRICK_URL = "http://127.0.0.1:4200"', mac: 'export LOOSEBRICK_URL="http://127.0.0.1:4200"' };
