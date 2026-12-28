"""a small langgraph agent that loosebrick follows by itself. the model is pretend, so it needs no api key.

    python -m pip install langgraph
    python examples/watch_agent.py
"""
import time

import loosebrick
from langchain_core.language_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition


@tool
def read_logs(words: str) -> list:
    """find log lines that contain the words"""
    time.sleep(2)
    return [{"at": "21:03", "line": "connection pool is full"}]


@tool
def read_metrics(service: str) -> dict:
    """read the numbers of one service"""
    time.sleep(3)
    return {"open connections": 100, "limit": 100}


model = GenericFakeChatModel(messages=iter([
    AIMessage("i'll look at the logs and the numbers together.", tool_calls=[
        {"name": "read_logs", "args": {"words": "timeout"}, "id": "1"},
        {"name": "read_metrics", "args": {"service": "database"}, "id": "2"},
    ]),
    AIMessage("the database has no free connections."),
]))


def think(state):
    time.sleep(2)
    return {"messages": [model.invoke(state["messages"])]}


graph = StateGraph(MessagesState)
graph.add_node("think", think)
graph.add_node("tools", ToolNode([read_logs, read_metrics]))
graph.add_edge(START, "think")
graph.add_conditional_edges("think", tools_condition)
graph.add_edge("tools", "think")

# this one line is all loosebrick needs
agent = loosebrick.watch(graph.compile(), name="pretend langgraph agent", labels={"read_logs": "read the logs"})

print(f"running. watch it at {loosebrick.URL}/#/runs")
answer = agent.invoke({"messages": [("user", "why is checkout slow?")]})
print(answer["messages"][-1].content)
