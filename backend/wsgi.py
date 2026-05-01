"""
WSGI entry point for Gunicorn.

eventlet.monkey_patch() MUST run before any other imports
to properly patch stdlib for cooperative I/O.
"""
import eventlet
eventlet.monkey_patch()

import os
from app import create_app

app = create_app(os.getenv("FLASK_ENV", "production"))
