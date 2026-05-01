"""
Gunicorn configuration for Learn-IQ Backend.

Eventlet workers handle thousands of concurrent connections each (green threads).
With Redis message queue, multiple workers safely share SocketIO state.

3 workers × 1 000 connections = 3 000 concurrent connections per replica.
3 replicas = 9 000 total capacity → comfortably handles 1 000 users.
"""
import os

# ─── Server Socket ──────────────────────────────────────────────────────────
bind = "0.0.0.0:8001"
backlog = 2048

# ─── Worker ─────────────────────────────────────────────────────────────────
worker_class = "eventlet"
workers = int(os.environ.get("GUNICORN_WORKERS", "3"))
worker_connections = 1000

# ─── Timeouts ───────────────────────────────────────────────────────────────
timeout = 120          # kill worker if it doesn't respond
graceful_timeout = 30  # time for graceful shutdown
keepalive = 5          # keep-alive connections

# ─── Pre-load ───────────────────────────────────────────────────────────────
preload_app = True     # fork after loading app → shared memory (CoW)

# ─── Logging ────────────────────────────────────────────────────────────────
accesslog = "-"
errorlog = "-"
loglevel = os.environ.get("LOG_LEVEL", "info")
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s" %(D)sμs'

# ─── Process ────────────────────────────────────────────────────────────────
proc_name = "learniq-backend"

# ─── Security ───────────────────────────────────────────────────────────────
limit_request_line = 8190
limit_request_fields = 100
limit_request_field_size = 8190

# ─── Server Mechanics ──────────────────────────────────────────────────────
tmp_upload_dir = None
# Only trust X-Forwarded-* headers from Docker internal networks
forwarded_allow_ips = os.environ.get("FORWARDED_ALLOW_IPS", "172.16.0.0/12,10.0.0.0/8,192.168.0.0/16")
proxy_allow_from = os.environ.get("PROXY_ALLOW_FROM", "172.16.0.0/12,10.0.0.0/8,192.168.0.0/16")

# ─── Worker Recycling (prevent memory leaks) ──────────────────────────────
max_requests = 2000
max_requests_jitter = 200
