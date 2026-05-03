"""
Gunicorn config for Code Judge Engine.

Must use workers=1 because the executor container pool (queue.Queue)
is process-local. Scale horizontally with Docker replicas instead.

64 threads handle 64 concurrent code-execution requests per replica.
Each request blocks on `docker exec` for a few seconds. The pool size
(EXECUTOR_POOL_SIZE) is the real concurrency bottleneck per replica.
"""
import os

# ─── Server Socket ──────────────────────────────────────────────────────────
bind = "0.0.0.0:5000"
backlog = 512

# ─── Workers ────────────────────────────────────────────────────────────────
workers = 1                 # MUST be 1 — pool queue is process-local
worker_class = "gthread"
threads = int(os.environ.get("GUNICORN_THREADS", "64"))

# ─── Timeouts ───────────────────────────────────────────────────────────────
timeout = 120               # compile + execute can take a while
graceful_timeout = 30

# ─── Pre-load ───────────────────────────────────────────────────────────────
# Keep preload off: scheduler worker threads are created at import time in app.py.
# With preload enabled, threads start in the master process before fork and do not
# process tasks in the worker process, leading to stuck queues / 503 busy responses.
preload_app = False

# ─── Logging ────────────────────────────────────────────────────────────────
accesslog = "-"
errorlog = "-"
loglevel = os.environ.get("LOG_LEVEL", "info")

# ─── Process ────────────────────────────────────────────────────────────────
proc_name = "code-judge-engine"

# ─── Security ───────────────────────────────────────────────────────────────
limit_request_line = 8190
