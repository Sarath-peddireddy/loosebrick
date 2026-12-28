"""an agent made of normal python functions. two kinds of lines are enough: @loosebrick.agent and @loosebrick.tool.

    python examples/own_functions.py

no model is called, so it needs no api key.
"""
import time

import loosebrick


@loosebrick.tool(label="read the logs")
def read_logs(words, api_key):
    time.sleep(2)
    return [{"at": "21:03", "line": "connection pool is full"}]


@loosebrick.tool
def write_answer(found):
    """a stream: the step ends when the last word is there"""
    for word in "the database has no free connections".split():
        time.sleep(0.4)
        yield word + " "


@loosebrick.agent
def helper(topic):
    time.sleep(1)
    return read_logs(topic, api_key="pretend-secret-key")


@loosebrick.agent(name="own functions agent")
def ask(question):
    found = helper("timeout")
    return "".join(write_answer(found)).strip()


print(f"running. watch it at {loosebrick.URL}/#/runs")
print(ask("why is checkout slow?"))
