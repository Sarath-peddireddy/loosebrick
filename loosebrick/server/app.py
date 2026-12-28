"""the loosebrick server. it takes runs from agents, saves them, and gives them to the screen."""
import mimetypes
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .store import Store, read

# some windows computers call .js files plain text, and then the browser shows a blank page
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")

BIGGEST = 20 * 1024 * 1024
HERE = Path(__file__).resolve().parent.parent
# in an installed package the screens are inside it. in the project folder they are in web/dist
SCREEN = HERE / "screens" if (HERE / "screens").is_dir() else HERE.parent / "web" / "dist"


class Screen(StaticFiles):
    """asks the browser to check for a newer page every time, so a rebuild shows up on refresh"""

    async def get_response(self, path, scope):
        answer = await super().get_response(path, scope)
        if answer.headers.get("content-type", "").startswith("text/html"):
            answer.headers["cache-control"] = "no-cache"
        return answer


def problem(run):
    """says in plain words what is wrong with a run, or nothing if it is fine. only the id is a must."""
    if not isinstance(run, dict):
        return "a run must be a json object"
    if not isinstance(run.get("id"), str) or not run["id"].strip():
        return "a run needs an id, as text"
    if not isinstance(run.get("status", ""), str):
        return "status must be text"
    if run.get("tools") is not None and not isinstance(run["tools"], dict):
        return "tools must be an object, one entry per tool name"
    graph = run.get("graph")
    if graph is not None:
        if not isinstance(graph, dict) or not isinstance(graph.get("nodes"), list) or not isinstance(graph.get("links", []), list):
            return "graph needs a list of nodes and a list of links"
        if any(not isinstance(n, dict) or n.get("id") is None for n in graph["nodes"]) or any(not isinstance(e, dict) for e in graph.get("links", [])):
            return "every graph node needs an id, and every link must be an object"
    return bad_steps(run.get("steps"), "steps")


def bad_steps(steps, where, depth=0):
    if steps is None:
        return None
    if not isinstance(steps, list):
        return f"{where} must be a list"
    if depth > 20:
        return "agents inside agents can go 20 levels deep, not more"
    for i, step in enumerate(steps):
        if not isinstance(step, dict):
            return f"{where}[{i}] must be a json object"
        if step.get("seconds") is not None and (isinstance(step["seconds"], bool) or not isinstance(step["seconds"], (int, float))):
            return f"{where}[{i}].seconds must be a number"
        wrong = bad_steps(step.get("steps"), f"{where}[{i}].steps", depth + 1)
        if wrong:
            return wrong
    return None


def make_app(store=None):
    store = store or Store()
    app = FastAPI(title="loosebrick", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
    # other websites open in the same browser can't talk to this server
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

    @app.post("/api/runs")
    async def save_run(request: Request):
        if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
            raise HTTPException(415, "send json, with content-type application/json")
        body = await request.body()
        if len(body) > BIGGEST:
            raise HTTPException(413, "this run is over 20 mb")
        try:
            run = read(body)
        except (ValueError, RecursionError):
            raise HTTPException(422, "this is not valid json")
        wrong = problem(run)
        if wrong:
            raise HTTPException(422, wrong)
        run.setdefault("status", "finished")
        await run_in_threadpool(store.save, run)
        return {"ok": True, "id": run["id"]}

    @app.get("/api/runs")
    def list_runs(since: int = 0, limit: int = 500):
        seq, runs = store.since(max(0, since), max(1, min(limit, 2000)))
        return {"seq": seq, "runs": runs}

    @app.get("/api/runs/{run_id:path}")
    def one_run(run_id: str):
        run = store.get(run_id)
        if run is None:
            raise HTTPException(404, "no run with this id")
        return run

    if SCREEN.is_dir():
        app.mount("/", Screen(directory=SCREEN, html=True), name="screen")
    return app
