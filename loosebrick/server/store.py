"""keeps every run in one small sqlite file. nothing leaves this computer."""
import json
import math
import os
import sqlite3
from contextlib import closing
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent.parent
ODD = ["NaN", "Infinity", "-Infinity"]


def number(text):
    # a number like 1e999 is too big for python and turns into infinity
    value = float(text)
    return value if math.isfinite(value) else "Infinity" if value > 0 else "-Infinity"


def read(text):
    """json into a run. NaN and Infinity are not real json, and one of them would stop the whole list, so they become text."""
    run = json.loads(text, parse_constant=str, parse_float=number)
    # the seconds of a step must stay a number, so there an odd one counts as not known
    todo = [run]
    while todo:
        one = todo.pop()
        if isinstance(one, dict):
            if one.get("seconds") in ODD:
                one["seconds"] = None
            if isinstance(one.get("steps"), list):
                todo.extend(one["steps"])
    return run


def home():
    return Path.home() / ".loosebrick" / "loosebrick.db"


def copy_old(new):
    """runs used to be kept in the project's data folder. copies them once, and never touches the old file."""
    if new.exists():
        return
    old = next((p for p in (PROJECT / "data" / "loosebrick.db", Path.cwd() / "data" / "loosebrick.db") if p.is_file()), None)
    if old is None:
        return
    # copied under another name first, so a copy that breaks halfway is never taken for the real one
    half = new.with_suffix(".copying")
    half.unlink(missing_ok=True)
    with closing(sqlite3.connect(f"{old.as_uri()}?mode=ro", uri=True, timeout=10)) as a, closing(sqlite3.connect(half)) as b:
        a.backup(b)
    half.replace(new)
    print(f"Copied your old runs from {old} to {new}. The old file is still there.", flush=True)


class Store:
    def __init__(self, path=None):
        chosen = path or os.environ.get("LOOSEBRICK_DB")
        self.path = Path(chosen or home())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not chosen:
            copy_old(self.path)
        with closing(self._open()) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, seq INTEGER NOT NULL, body TEXT NOT NULL)")
            db.execute("CREATE INDEX IF NOT EXISTS runs_seq ON runs (seq)")

    def _open(self):
        return sqlite3.connect(self.path, timeout=10)

    def save(self, run):
        """adds the run, or replaces it if the id is already there. every save gets the next number, so the screen can ask what is new."""
        body = json.dumps(run, ensure_ascii=False, separators=(",", ":"))
        with closing(self._open()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            seq = db.execute("SELECT COALESCE(MAX(seq), 0) + 1 FROM runs").fetchone()[0]
            db.execute("INSERT INTO runs (id, seq, body) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET seq = excluded.seq, body = excluded.body", (run["id"], seq, body))
        return seq

    def since(self, seq, limit):
        """runs saved after this number. at most the newest `limit`."""
        with closing(self._open()) as db:
            top = db.execute("SELECT COALESCE(MAX(seq), 0) FROM runs").fetchone()[0]
            rows = db.execute("SELECT body FROM runs WHERE seq > ? AND seq <= ? ORDER BY seq DESC LIMIT ?", (seq, top, limit)).fetchall()
        return top, [read(r[0]) for r in rows]

    def get(self, run_id):
        with closing(self._open()) as db:
            row = db.execute("SELECT body FROM runs WHERE id = ?", (run_id,)).fetchone()
        return read(row[0]) if row else None
