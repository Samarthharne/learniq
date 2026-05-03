# extensions.py
import os
import sys
from flask_socketio import SocketIO

# Redis message queue enables multi-worker / multi-replica SocketIO.
# When REDIS_URL is set (production), events are pub/sub'd through Redis
# so any backend replica can emit to any connected client.
redis_url = os.environ.get('REDIS_URL')  # e.g. redis://redis:6379/0

cors_origins = os.environ.get(
    'CORS_ORIGINS',
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000',
)

_socketio_async = os.environ.get(
    'SOCKETIO_ASYNC_MODE',
    'threading' if sys.version_info >= (3, 13) else 'eventlet',
)

socketio = SocketIO(
    cors_allowed_origins=cors_origins.split(',') if cors_origins != '*' else '*',
    async_mode=_socketio_async,
    message_queue=redis_url,
    logger=False,
    engineio_logger=False,
)
