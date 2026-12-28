"""a pretend agent that works slowly, so you can watch a run arrive live. no model is called.

    python examples/live_agent.py
"""
import random
import time

import loosebrick

TOOLS = {
    "search_logs": {"about": "find log lines that contain the words", "args": {"words": "text", "minutes": "number, optional"}},
    "read_metrics": {"about": "read one number for a service", "args": {"service": "text", "metric": "text"}},
    "restart_service": {"about": "restart one service", "args": {"service": "text"}},
}


def work(low, high):
    time.sleep(random.uniform(low, high))


run = loosebrick.Run("pretend incident agent", question="checkout is slow since 9 pm. find out why.", instructions="you help the on-call engineer. look before you act, and ask a person before you restart anything.", tools=TOOLS)
print(f"running. watch it at {loosebrick.URL}/#/runs")

with run.step("model", "pretend model") as step:
    work(2, 3)
    calls = [{"name": "search_logs", "args": {"words": "timeout checkout"}}, {"name": "read_metrics", "args": {"service": "payments", "metric": "wait time"}}, {"name": "read_metrics", "args": {"service": "database", "metric": "open connections"}}]
    step.output = {"text": "i'll look at the logs and the numbers together.", "tool_calls": calls}

for call, output in zip(calls, [[{"at": "21:03", "line": "connection pool is full"}, {"at": "21:04", "line": "too many retries"}], {"wait time": "4.2 sec"}, {"open connections": 100, "limit": 100}]):
    with run.step("search" if call["name"] == "search_logs" else "tool", call["name"], turn=1, input=call["args"]) as step:
        work(1, 2.5)
        step.output = output

with run.step("model", "pretend model") as step:
    work(3, 4)
    step.output = {"tool_calls": [{"name": "restart_service", "args": {"service": "database"}}]}

with run.step("check", "is this safe to do alone?", input={"service": "database"}, outcome="sent back") as step:
    work(1, 1.5)
    step.output = "a restart needs a person"

with run.step("model", "pretend model") as step:
    work(2, 3)
    step.output = "the database has no free connections. a person should restart it."

run.finish("the database has no free connections. a person should restart it.", status="needs a person", graph={
    "outcome": "service",
    "meanings": {"used up": {"means": "breaks"}, "depends on": {"means": "needs", "word": "needed by"}},
    "nodes": [{"id": "retry", "type": "change", "label": "too many retries"}, {"id": "db", "type": "part", "label": "database"}, {"id": "cache", "type": "part", "label": "cache"}, {"id": "pay", "type": "service", "label": "payments"}, {"id": "checkout", "type": "service", "label": "checkout"}, {"id": "search", "type": "service", "label": "search"}],
    "links": [{"from": "retry", "to": "db", "type": "used up"}, {"from": "pay", "to": "db", "type": "depends on"}, {"from": "checkout", "to": "pay", "type": "depends on"}, {"from": "checkout", "to": "cache", "type": "depends on"}, {"from": "search", "to": "cache", "type": "depends on"}],
})
print("done.")
