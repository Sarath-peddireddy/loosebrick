import json
import sqlite3
import subprocess
import sys
import threading
import time
from contextlib import closing
from pathlib import Path

import pytest
import uvicorn
from fastapi.testclient import TestClient

import loosebrick
from loosebrick.server.app import make_app
from loosebrick.server.store import Store

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def store(tmp_path):
    return Store(tmp_path / "test.db")


@pytest.fixture
def web(store):
    return TestClient(make_app(store), base_url="http://localhost")


@pytest.fixture
def url(store):
    server = uvicorn.Server(uvicorn.Config(make_app(store), host="127.0.0.1", port=0, log_level="error"))
    thread = threading.Thread(target=server.run)
    thread.start()
    while not server.started:
        time.sleep(0.01)
    yield f"http://127.0.0.1:{server.servers[0].sockets[0].getsockname()[1]}"
    server.should_exit = True
    thread.join()


def test_only_new_changes_come_back(web):
    for i in ("a", "b"):
        assert web.post("/api/runs", json={"id": i, "status": "running"}).status_code == 200
    first = web.get("/api/runs").json()
    assert {r["id"] for r in first["runs"]} == {"a", "b"}
    assert web.get(f"/api/runs?since={first['seq']}").json()["runs"] == []
    web.post("/api/runs", json={"id": "a", "status": "finished"})
    assert web.get(f"/api/runs?since={first['seq']}").json()["runs"] == [{"id": "a", "status": "finished"}]
    assert len(web.get("/api/runs").json()["runs"]) == 2


def test_one_run_can_be_read(web):
    web.post("/api/runs", json={"id": "team/1", "answer": "₹500"})
    assert web.get("/api/runs/team/1").json()["answer"] == "₹500"
    assert web.get("/api/runs/nope").status_code == 404


@pytest.mark.parametrize("run, words", [
    ([], "json object"),
    ({}, "needs an id"),
    ({"id": "a", "steps": {}}, "steps must be a list"),
    ({"id": "a", "steps": [{"steps": [3]}]}, "steps[0].steps[0]"),
    ({"id": "a", "steps": [{"seconds": "2"}]}, "must be a number"),
    ({"id": "a", "graph": {"links": []}}, "list of nodes"),
])
def test_wrong_runs_are_refused_in_plain_words(web, run, words):
    answer = web.post("/api/runs", json=run)
    assert answer.status_code == 422 and words in answer.json()["detail"]
    assert web.get("/api/runs").json()["runs"] == []


ODD_RUN = '{"id": "odd", "score": NaN, "steps": [{"name": "x", "seconds": NaN, "output": [Infinity, -Infinity, 1e999, 0.5], "steps": [{"seconds": Infinity}]}]}'


def check_odd(web):
    runs = {r["id"]: r for r in web.get("/api/runs").json()["runs"]}
    assert set(runs) == {"odd", "good"}
    assert runs["odd"] == web.get("/api/runs/odd").json()
    assert runs["odd"]["score"] == "NaN"
    step = runs["odd"]["steps"][0]
    assert step["output"] == ["Infinity", "-Infinity", "Infinity", 0.5]
    assert step["seconds"] is None and step["steps"][0]["seconds"] is None


def test_the_server_cleans_odd_numbers(web, store):
    web.post("/api/runs", json={"id": "good"})
    assert web.post("/api/runs", content=ODD_RUN, headers={"content-type": "application/json"}).status_code == 200
    check_odd(web)
    with closing(sqlite3.connect(store.path)) as db:
        saved = db.execute("SELECT body FROM runs WHERE id = 'odd'").fetchone()[0]
    json.loads(saved, parse_constant=pytest.fail)  # clean in the file too


def test_an_odd_run_saved_earlier_does_not_stop_the_list(web, store):
    web.post("/api/runs", json={"id": "good"})
    with closing(sqlite3.connect(store.path)) as db, db:
        db.execute("INSERT INTO runs (id, seq, body) VALUES ('odd', 2, ?)", (ODD_RUN,))
    check_odd(web)


def test_the_sdk_sends_odd_numbers_as_text(url, store, monkeypatch):
    bodies, real = [], loosebrick.urllib.request.urlopen
    monkeypatch.setattr(loosebrick.urllib.request, "urlopen", lambda request, **more: bodies.append(request.data) or real(request, **more))
    run = loosebrick.Run("a", url=url)
    with run.step("tool", "x", input={"é": float("nan")}) as step:
        step.output = [float("inf"), float("-inf"), 1.5]
    run.finish("ok")
    assert not run.lost
    for body in bodies:
        json.loads(body, parse_constant=pytest.fail)
    saved = store.get(run.data["id"])["steps"][0]
    assert saved["input"] == {"é": "NaN"} and saved["output"] == ["Infinity", "-Infinity", 1.5]


def test_other_websites_can_not_write_or_read(web):
    # a page on another site can only send plain text without asking first
    assert web.post("/api/runs", content='{"id":"x"}', headers={"content-type": "text/plain"}).status_code == 415
    assert web.get("/api/runs", headers={"host": "evil.example"}).status_code == 400


def test_the_sdk_sends_each_step(url, store):
    run = loosebrick.Run("a", question="q", url=url)
    with run.step("tool", "look", input={"x": 1}) as step:
        assert store.get(run.data["id"])["steps"][0]["status"] == "running"
        step.output = [1, 2]
    with pytest.raises(ZeroDivisionError):
        with run.step("tool", "break"):
            1 / 0
    helper = run.step("agent", "helper")
    helper.step("tool", "inside").end("ok")
    helper.end("done")
    run.finish("yes")
    saved = store.get(run.data["id"])
    assert [s["status"] for s in saved["steps"]] == ["done", "failed", "done"]
    assert saved["steps"][0]["output"] == [1, 2] and saved["steps"][2]["steps"][0]["output"] == "ok"
    assert saved["status"] == "finished" and saved["answer"] == "yes"


def test_steps_side_by_side(url, store):
    run = loosebrick.Run("a", url=url)

    def one(i):
        with run.step("tool", f"t{i}", turn=1) as step:
            step.output = i

    threads = [threading.Thread(target=one, args=(i,)) for i in range(12)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    run.finish()
    assert not run.lost
    assert sorted(s["output"] for s in store.get(run.data["id"])["steps"]) == list(range(12))


def test_an_agent_that_stops_midway_is_not_left_running(url, store):
    code = f"import sys; sys.path.insert(0, {str(ROOT)!r}); import loosebrick; loosebrick.Run('a', id='gone', url={url!r}).step('tool', 'x')"
    subprocess.run([sys.executable, "-c", code], check=True)
    assert store.get("gone")["status"] == "failed"


def test_the_agent_carries_on_without_loosebrick(capsys):
    run = loosebrick.Run("a", url="http://127.0.0.1:9")
    with run.step("tool", "x") as step:
        step.output = 1
    run.finish("fine")
    assert "carries on" in capsys.readouterr().err


@pytest.mark.parametrize("name", ["sample_runs.json"])
def test_every_sample_is_accepted(web, name):
    runs = json.loads((ROOT / "examples" / name).read_text(encoding="utf-8"))
    for run in runs:
        assert web.post("/api/runs", json=run).status_code == 200, run["id"]
    assert len(web.get("/api/runs").json()["runs"]) == len(runs)


def test_the_screen_is_served(web):
    page = web.get("/")
    assert page.status_code == 200 and 'id="root"' in page.text
    script = page.text.split('src="')[1].split('"')[0]
    assert web.get(script).headers["content-type"].startswith("text/javascript")
