# routes/utils.py — Shared decorators and helpers for all route modules
from functools import wraps
from flask import jsonify, request, g
from flask_jwt_extended import get_jwt_identity
from models import db, User


def require_role(*roles):
    """Decorator: verify JWT user has one of the specified roles.
    Sets kwargs['current_user'] (or g.current_user) for the wrapped view."""
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            user = db.session.get(User, int(get_jwt_identity()))
            if not user or user.role not in roles:
                return jsonify({'error': 'Insufficient permissions'}), 403
            g.current_user = user
            kwargs['current_user'] = user
            return f(*args, **kwargs)
        return wrapper
    return decorator


def get_current_user():
    """Fetch the User object for the current JWT identity."""
    return db.session.get(User, int(get_jwt_identity()))


def json_body(*required_keys):
    """Parse JSON body; return (data, error_response).
    If required_keys given, checks they all exist."""
    data = request.get_json(silent=True)
    if not data:
        return None, (jsonify({'error': 'Request body must be valid JSON'}), 400)
    for k in required_keys:
        if k not in data:
            return None, (jsonify({'error': f'Missing required field: {k}'}), 400)
    return data, None
