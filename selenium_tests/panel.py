#!/usr/bin/env python3
"""
panel.py — LearnIQ Selenium Test Panel API Server
────────────────────────────────────────────────────────────────────────────────
Flask API backend for the React-based Selenium Test Control Panel.
The UI is served by the frontend (TestPanel.tsx) via the /tests route.

Usage (from selenium_tests/ directory):
    python3 panel.py              # starts API on :5050
    python3 panel.py --port 8888
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

from flask import Flask, Response, request, stream_with_context

# ── Paths ─────────────────────────────────────────────────────────────────────
SCRIPT_DIR  = Path(__file__).parent
ROOT_DIR    = SCRIPT_DIR.parent
VENV_PYTHON = ROOT_DIR / "venv" / "bin" / "python"

# ── Flask app ─────────────────────────────────────────────────────────────────
app = Flask(__name__)

# ── Shared mutable state (protected by _lock) ─────────────────────────────────
_lock         = threading.Lock()
_current_proc = None
_output_lines: list[str] = []
_run_state    = {"running": False, "returncode": None, "started_at": None}


# ── Helpers ───────────────────────────────────────────────────────────────────
def _python() -> str:
    return str(VENV_PYTHON) if VENV_PYTHON.exists() else sys.executable


def collect_tests() -> list[dict]:
    """Run pytest --collect-only and return a structured list of test dicts."""
    res = subprocess.run(
        [_python(), "-m", "pytest", "--collect-only", "-q",
         "--no-header", "--tb=no",
         "--override-ini=addopts="],   # suppress -v/-p flags from pytest.ini
        capture_output=True, text=True, cwd=str(SCRIPT_DIR),
        env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
    )
    tests = []
    for raw in res.stdout.splitlines():
        raw = raw.strip()
        if "::" not in raw or raw.startswith("<") or raw.startswith("="):
            continue
        parts = raw.split("::")
        if len(parts) == 3:
            file_path, cls, fn = parts
        elif len(parts) == 2:
            file_path, fn = parts[0], parts[1]
            cls = ""
        else:
            continue
        tests.append({"id": raw, "file": file_path, "cls": cls, "fn": fn})
    return tests


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.route("/api/tests")
def api_tests():
    return Response(json.dumps(collect_tests()), mimetype="application/json")


@app.route("/api/run", methods=["POST"])
def api_run():
    global _current_proc, _output_lines, _run_state

    body     = request.get_json(force=True, silent=True) or {}
    tests    = body.get("tests", [])
    delay    = int(body.get("delay", 0))
    headless = bool(body.get("headless", False))

    with _lock:
        if _run_state["running"]:
            return Response(json.dumps({"error": "already running"}),
                            status=409, mimetype="application/json")
        _output_lines = []
        _run_state = {"running": True, "returncode": None,
                      "started_at": time.time()}

    def _run():
        global _current_proc, _run_state
        args = [_python(), "-m", "pytest", "--no-header",
                "-p", "no:cacheprovider", "--color=yes"]
        if headless:
            args.append("--headless")
        if delay:
            args += ["--delay", str(delay)]
        if tests:
            args += tests

        env = {
            **os.environ,
            "SELENIUM_SLOW_MO": str(delay),
            "PYTHONDONTWRITEBYTECODE": "1",
            "FORCE_COLOR": "1",
            "TERM": "xterm-256color",
        }

        proc = subprocess.Popen(
            args,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, bufsize=1,
            cwd=str(SCRIPT_DIR), env=env,
        )
        with _lock:
            _current_proc = proc

        for line in proc.stdout:
            with _lock:
                _output_lines.append(line)

        proc.wait()
        with _lock:
            _run_state = {
                "running": False,
                "returncode": proc.returncode,
                "started_at": _run_state["started_at"],
            }
            _current_proc = None

    threading.Thread(target=_run, daemon=True).start()
    return Response(json.dumps({"status": "started"}), mimetype="application/json")


@app.route("/api/stop", methods=["POST"])
def api_stop():
    with _lock:
        proc = _current_proc
    if proc:
        proc.terminate()
    return Response(json.dumps({"status": "stopped"}), mimetype="application/json")


@app.route("/api/stream")
def api_stream():
    """SSE — streams buffered output lines as they arrive, then fires __done__."""
    def gen():
        idx = 0
        while True:
            with _lock:
                if idx < len(_output_lines):
                    line = _output_lines[idx]
                    idx += 1
                    yield f"data: {json.dumps(line)}\n\n"
                    continue
                if not _run_state["running"]:
                    yield f"data: {json.dumps({'__done__': True, 'rc': _run_state['returncode']})}\n\n"
                    return
            time.sleep(0.05)

    return Response(
        stream_with_context(gen()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.route("/api/status")
def api_status():
    with _lock:
        st = {**_run_state, "buffered_lines": len(_output_lines)}
    return Response(json.dumps(st), mimetype="application/json")




# ── CLI entry-point ─────────────────────────────────────────────────────────────
if __name__ == "__main__":
    p = argparse.ArgumentParser(description="LearnIQ Selenium Test Control Panel")
    p.add_argument("--port", type=int, default=5050, help="Port to listen on (default: 5050)")
    p.add_argument("--host", default="0.0.0.0", help="Bind host (default: 0.0.0.0)")
    args = p.parse_args()

    print(f"\n  🔬  LearnIQ Selenium Panel API")
    print(f"  ──────────────────────────────")
    print(f"  API:   http://localhost:{args.port}/api/")
    print(f"  UI:    open the frontend at /tests")
    print(f"  Quit:  Ctrl+C\n")

    app.run(host=args.host, port=args.port, debug=False, threaded=True)
