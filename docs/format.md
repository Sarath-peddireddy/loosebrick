# what a run looks like

send the whole run as json to `POST /api/runs`, with `content-type: application/json`.
send it again with the same `id` whenever something changes. that is how a run shows live.
only `id` is a must. leave out what you don't have.
`NaN` and `Infinity` are not real json. they are kept as text, and in `seconds` they count as not known.

```
{
  "id": "run-1",
  "agent": "my agent",
  "status": "running",            running, finished, failed, needs a person, or your own word
  "question": "why is the site slow?",
  "instructions": "...",          what the model was told
  "answer": "the database is full",    text or an object
  "error": "...",                 why it failed
  "started_at": "2026-12-27T21:00:00+05:30",
  "ended_at": "...",
  "tools": { "read_logs": { "about": "reads log lines", "args": { "words": "text" } } },
  "relied_on": [ { "id": "log-14", "label": "log line 14" } ],
  "steps": [ ... ],
  "graph": { ... }
}
```

## a step

```
{
  "kind": "tool",                 model, tool, search, agent, check, person, or your own word
  "name": "read_logs",
  "label": "read the logs",       optional, shown to people
  "turn": 1,                      tools with the same turn were asked for together, and are drawn side by side
  "input": { "words": "timeout" },
  "output": [ ... ],
  "status": "done",               running, done, failed, waiting
  "seconds": 1.2,
  "error": "...",
  "outcome": "sent back",         one short word for what a check or a person decided
  "tokens_in": 900, "tokens_out": 40,
  "steps": [ ... ]                what another agent did inside this step
}
```

for a model step, `input` is what the model was sent, in order: `[ { "role": "system", "content": "..." }, { "role": "user", "content": "..." } ]`.
the roles are `system`, `user`, `assistant` (what the model said before) and `tool` (what a tool gave back). `content` is text, an object, or a list of these.

its `output` is text, or `{ "text": "...", "tool_calls": [ { "name": "read_logs", "args": { ... } } ] }`.

## a graph (optional)

```
{
  "outcome": "decision",          the node type the title counts
  "meanings": {
    "relied on":    { "means": "needs", "word": "used by" },
    "proves false": { "means": "breaks" }
  },
  "nodes": [ { "id": "d1", "type": "decision", "label": "...", "text": "...", "data": {} } ],
  "links": [ { "from": "d1", "to": "log-14", "type": "relied on" } ]
}
```

"needs" means `from` can't stand without `to`. "breaks" means `from` shows that `to` is wrong.
without meanings the graph is still drawn, but it can't say what breaks.
