"""Fills Loosebrick with 8 invented runs, so there is something to look at. No real data, no model is called.

    python examples/send_samples.py
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import loosebrick

runs = json.loads((Path(__file__).parent / "sample_runs.json").read_text(encoding="utf-8"))
now = datetime.now(timezone.utc)
try:
    for run in runs:
        # each run says how many minutes ago it started, and how long it took
        start = now - timedelta(minutes=run.pop("mins"))
        end = start + timedelta(seconds=run.pop("secs"))
        loosebrick.send({**run, "started_at": start.isoformat(), "ended_at": end.isoformat()})
except OSError:
    sys.exit("Can't reach Loosebrick. Start it first in another terminal: loosebrick")
print(f"Sent {len(runs)} runs. Look at {loosebrick.URL}/#/runs")
