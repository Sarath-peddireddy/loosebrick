"""the package and the loosebrick command. nothing here touches the real home folder or port 4100."""
import http.server
import os
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from contextlib import closing
from pathlib import Path

import pytest

from loosebrick import __main__ as command
from loosebrick import send
from loosebrick.server import store as store_file
from loosebrick.server.store import Store

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def opened(monkeypatch):
    pages = []
    monkeypatch.setattr(command.webbrowser, "open", pages.append)
    return pages


@pytest.fixture
def places(tmp_path, monkeypatch):
    """a pretend home folder and a pretend project folder"""
    monkeypatch.delenv("LOOSEBRICK_DB", raising=False)
    monkeypatch.setattr(store_file.Path, "home", lambda: tmp_path / "home")
    monkeypatch.setattr(store_file, "PROJECT", tmp_path / "project")
    monkeypatch.chdir(tmp_path)
    return tmp_path / "project" / "data" / "loosebrick.db", tmp_path / "home" / ".loosebrick" / "loosebrick.db"


def free_port():
    with closing(socket.socket()) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_the_import_is_light():
    code = "import sys, loosebrick; loosebrick.Run, loosebrick.Step, loosebrick.send; print([m for m in ('fastapi', 'uvicorn', 'starlette', 'pydantic', 'sqlite3', 'langchain_core', 'loosebrick.server') if m in sys.modules])"
    answer = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, check=True)
    assert answer.stdout.strip() == "[]"


def test_the_one_file_works_alone(tmp_path):
    shutil.copy(ROOT / "loosebrick" / "__init__.py", tmp_path / "loosebrick.py")
    # -S leaves out every installed package
    code = "import loosebrick; print(loosebrick.__file__); r = loosebrick.Run('a', url='http://127.0.0.1:9'); r.step('tool', 'x').end(1); r.finish('ok')"
    answer = subprocess.run([sys.executable, "-S", "-c", code], cwd=tmp_path, capture_output=True, text=True)
    assert answer.returncode == 0 and str(tmp_path) in answer.stdout and "carries on" in answer.stderr


def test_the_command_starts_then_opens_the_browser_only_once(tmp_path, opened):
    port = free_port()
    env = {**os.environ, "LOOSEBRICK_DB": str(tmp_path / "test.db")}
    server = subprocess.Popen([sys.executable, "-m", "loosebrick", "--port", str(port), "--no-browser"], cwd=ROOT, env=env, stdout=subprocess.PIPE, text=True)
    try:
        until = time.monotonic() + 30
        while not command.in_use(port):
            assert server.poll() is None and time.monotonic() < until
            time.sleep(0.05)
        url = f"http://127.0.0.1:{port}"
        assert send({"id": "a"}, url)["ok"]
        with urllib.request.urlopen(url) as page:
            assert 'id="root"' in page.read().decode()
        # a second start sees the first one
        command.main(["--port", str(port), "--no-browser"])
        assert opened == []
        command.main(["--port", str(port)])
        assert opened == [url]
    finally:
        server.kill()
        server.communicate()


def test_the_browser_opens_when_the_server_is_ready(places, monkeypatch):
    port, seen = free_port(), []
    servers = []
    import uvicorn
    real = uvicorn.Server.startup

    async def startup(self, sockets=None):
        servers.append(self)
        await real(self, sockets)

    def open_page(url):
        try:
            with urllib.request.urlopen(url, timeout=10) as page:
                seen.append((url, page.status))
        finally:
            servers[0].should_exit = True

    monkeypatch.setattr(uvicorn.Server, "startup", startup)
    monkeypatch.setattr(command.webbrowser, "open", open_page)
    command.main(["--port", str(port)])
    assert seen == [(f"http://127.0.0.1:{port}", 200)]


def test_a_port_used_by_another_program(opened):
    other = http.server.ThreadingHTTPServer(("127.0.0.1", 0), http.server.BaseHTTPRequestHandler)
    threading.Thread(target=other.serve_forever, daemon=True).start()
    port = other.server_address[1]
    try:
        with pytest.raises(SystemExit) as stopped:
            command.main(["--port", str(port)])
    finally:
        other.shutdown()
        other.server_close()
    words = str(stopped.value)
    assert f"Port {port} is used by another program" in words and "--port" in words and "\n" not in words
    assert opened == []


def test_old_runs_are_copied_once(places):
    old, new = places
    Store(old).save({"id": "a"})
    before = old.read_bytes()
    assert Store().path == new
    assert Store().get("a") == {"id": "a"}
    assert old.read_bytes() == before
    # later changes to the old file are not copied again
    Store(old).save({"id": "b"})
    assert Store().get("b") is None and old.exists()


def test_a_new_file_is_never_replaced_by_the_old_one(places):
    old, new = places
    Store(new).save({"id": "new"})
    Store(old).save({"id": "old"})
    assert Store().get("new") and Store().get("old") is None


def test_a_broken_copy_is_not_kept(places):
    old, new = places
    old.parent.mkdir(parents=True)
    old.write_bytes(b"this is not a database" * 100)
    with pytest.raises(sqlite3.DatabaseError):
        Store()
    assert not new.exists()


def test_your_own_place_wins(places, monkeypatch, tmp_path):
    old, new = places
    Store(old).save({"id": "a"})
    monkeypatch.setenv("LOOSEBRICK_DB", str(tmp_path / "mine.db"))
    assert Store().path == tmp_path / "mine.db"
    assert Store().get("a") is None and not new.exists()


def test_the_screens_are_inside_the_built_package(tmp_path):
    subprocess.run([sys.executable, "-m", "pip", "wheel", "--no-deps", "--no-build-isolation", "-q", "-w", str(tmp_path), str(ROOT)], check=True)
    with zipfile.ZipFile(next(tmp_path.glob("*.whl"))) as wheel:
        names = wheel.namelist()
        page = wheel.read("loosebrick/screens/index.html").decode()
    needed = re.findall(r'(?:src|href)="/([^"]+)"', page)
    assert needed and all(f"loosebrick/screens/{n}" in names for n in needed)
    assert "loosebrick/server/app.py" in names
    assert not [n for n in names if not n.startswith(("loosebrick/", "loosebrick-"))]
    assert not [n for n in names if n.endswith((".db", ".pyc", ".env"))]
