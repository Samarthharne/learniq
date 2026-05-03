# app.py
import os
import sys

# eventlet does not support Python 3.13+ threading internals; use threading mode there.
if 'SOCKETIO_ASYNC_MODE' not in os.environ:
    os.environ['SOCKETIO_ASYNC_MODE'] = (
        'threading' if sys.version_info >= (3, 13) else 'eventlet'
    )
if os.environ.get('SOCKETIO_ASYNC_MODE') == 'eventlet':
    import eventlet
    eventlet.monkey_patch()

from flask import Flask, request
from flasgger import Swagger
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import config
from models import db, User, Classroom, Enrollment, BatchStudent, Contest
from extensions import socketio


def create_app(config_name='default'):
    app = Flask(__name__)
    app.config.from_object(config[config_name])
    if config_name == 'production':
        for key in ('SECRET_KEY', 'JWT_SECRET_KEY'):
            if key not in os.environ or not os.environ[key]:
                raise RuntimeError(
                    f'{key} must be set in the environment when FLASK_ENV=production'
                )
            app.config[key] = os.environ[key]
    if app.config.get('TESTING'):
        app.config.update(JWT_SECRET_KEY='test-secret-key', JWT_ACCESS_TOKEN_EXPIRES=False)

    swagger_config = {
        "headers": [], "specs_route": "/api/docs/",
        "specs": [{"endpoint": 'apispec', "route": '/apispec.json',
                    "rule_filter": lambda rule: True, "model_filter": lambda tag: True}],
        "static_url_path": "/flasgger_static", "swagger_ui": True,
    }
    swagger_template = {
        "swagger": "2.0",
        "info": {"title": "Learn IQ Backend API", "version": "1.0.0",
                 "description": "Learn IQ Platform with Online Judge Integration"},
        "basePath": "/", "schemes": ["http", "https"],
        "securityDefinitions": {
            "Bearer": {"type": "apiKey", "name": "Authorization", "in": "header",
                       "description": "JWT Authorization: 'Bearer {token}'"}},
        "security": [{"Bearer": []}],
    }

    # Init extensions
    db.init_app(app)
    JWTManager(app)
    socketio.init_app(app)

    # Enable FK constraints for SQLite (needed for CASCADE)
    from sqlalchemy import event
    from sqlalchemy.engine import Engine
    import sqlite3

    @event.listens_for(Engine, "connect")
    def _set_sqlite_fk(dbapi_conn, _):
        if isinstance(dbapi_conn, sqlite3.Connection):
            dbapi_conn.execute("PRAGMA foreign_keys=ON")

    # Inject dark-mode CSS for Swagger UI
    @app.after_request
    def _add_darkmode_css(response):
        if response.content_type and 'text/html' in response.content_type and '/api/docs' in request.path:
            dark_css = '<link rel="stylesheet" type="text/css" href="/static/swagger-dark.css">'
            response.set_data(response.get_data(as_text=True).replace('</head>', f'{dark_css}</head>'))
        return response

    CORS(app, origins=app.config['CORS_ORIGINS'], supports_credentials=True)

    # Register all blueprints
    from routes.auth import auth_bp
    from routes.dashboard import dashboard_bp
    from routes.classrooms import classrooms_bp
    from routes.batches import batches_bp
    from routes.assignments import assignments_bp
    from routes.testcases import testcases_bp
    from routes.submissions import submissions_bp
    from routes.analytics import analytics_bp
    from routes.assistant import assistant_bp
    from routes.contests import contests_bp

    for bp in (auth_bp, dashboard_bp, classrooms_bp, batches_bp,
               assignments_bp, testcases_bp, submissions_bp, analytics_bp, assistant_bp,
               contests_bp):
        app.register_blueprint(bp)

    Swagger(app, config=swagger_config, template=swagger_template)

    if not app.config.get('TESTING'):
        with app.app_context():
            db.create_all()

    # ── Dev-only clear-DB endpoint ───────────────────────────────────────
    @app.route('/api/admin/clear-db', methods=['POST'])
    def clear_db():
        """Drop & recreate schema (dev/test only, requires X-Admin-Key)
        ---
        tags: [Admin]
        responses: { 200: { description: DB cleared }, 403: { description: Forbidden } }
        """
        if os.getenv('FLASK_ENV') == 'production':
            return {'error': 'Not allowed in production'}, 403
        if request.headers.get('X-Admin-Key', '') != os.getenv('ADMIN_KEY', ''):
            return {'error': 'Unauthorized'}, 401
        db.drop_all()
        db.create_all()
        return {'message': 'Database cleared and schema recreated successfully'}, 200

    @app.route('/api/health', methods=['GET'])
    def health_check():
        """Health check
        ---
        tags: [System]
        responses: { 200: { description: Healthy } }
        """
        return {'status': 'healthy', 'service': 'LMS Backend'}, 200

    @app.route('/', methods=['GET'])
    def browser_root():
        """Explain that this process is API-only (avoids a blank tab at :8001)."""
        html = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Learn IQ — API</title>
<style>body{font-family:system-ui,Segoe UI,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1rem;line-height:1.55;color:#1a1a1a}a{color:#2563eb}code{font-size:.9em}</style>
</head><body>
<h1>Learn IQ API</h1>
<p>This address is the <strong>backend only</strong> (REST + Socket.IO). The web app is not served here.</p>
<p><strong>Local app:</strong> <a href="http://127.0.0.1:5173">http://127.0.0.1:5173</a> — run <code>npm run dev</code> in the <code>frontend/</code> folder.</p>
<p><a href="/api/docs/">API documentation</a> · <a href="/api/health">Health check</a></p>
</body></html>"""
        return html, 200, {'Content-Type': 'text/html; charset=utf-8'}

    @app.errorhandler(404)
    def not_found(_):
        return {'error': 'Resource not found'}, 404

    @app.errorhandler(500)
    def internal_error(_):
        db.session.rollback()
        return {'error': 'Internal server error'}, 500

    # ── SocketIO handlers ────────────────────────────────────────────────
    def _socket_user_id():
        """Extract the authenticated user id from the JWT in the socket context."""
        try:
            from flask_jwt_extended import decode_token
            from flask import request as _req
            token = _req.args.get('token') or ''
            if not token:
                auth = _req.headers.get('Authorization', '')
                if auth.startswith('Bearer '):
                    token = auth[7:]
            if token:
                decoded = decode_token(token)
                return decoded.get('sub')
        except Exception:
            pass
        return None

    @socketio.on('join_classroom')
    def on_join(data):
        from flask_socketio import join_room
        uid = _socket_user_id()
        cid = data.get('classroom_id')
        if not cid or not uid:
            return
        # Validate: teacher owns classroom or student enrolled
        user = db.session.get(User, uid)
        classroom = db.session.get(Classroom, cid)
        if not user or not classroom:
            return
        if user.role == 'teacher' and classroom.teacher_id == uid:
            join_room(f"classroom_{cid}")
            join_room(f"classroom_{cid}_teachers")
        elif Enrollment.query.filter_by(classroom_id=cid, student_id=uid).first():
            join_room(f"classroom_{cid}")

    @socketio.on('join_user')
    def on_join_user(data):
        from flask_socketio import join_room
        uid = _socket_user_id()
        requested_uid = data.get('user_id')
        if not uid or uid != requested_uid:
            return
        join_room(f"user_{uid}")

    @socketio.on('join_batch')
    def on_join_batch(data):
        from flask_socketio import join_room
        uid = _socket_user_id()
        bid = data.get('batch_id')
        if not uid or not bid:
            return
        if BatchStudent.query.filter_by(batch_id=bid, student_id=uid).first():
            join_room(f"batch_{bid}")

    @socketio.on('join_contest')
    def on_join_contest(data):
        from flask_socketio import join_room
        uid = _socket_user_id()
        cid = data.get('contest_id')
        if not uid or not cid:
            return
        contest = db.session.get(Contest, cid)
        if not contest:
            return
        # Teachers who own the classroom or eligible students
        classroom = db.session.get(Classroom, contest.classroom_id)
        user = db.session.get(User, uid)
        if not user:
            return
        if user.role == 'teacher' and classroom and classroom.teacher_id == uid:
            join_room(f"contest_{cid}")
        else:
            from routes.contests import _is_eligible
            if _is_eligible(contest, uid):
                join_room(f"contest_{cid}")

    @socketio.on('leave_contest')
    def on_leave_contest(data):
        from flask_socketio import leave_room
        cid = data.get('contest_id')
        if cid:
            leave_room(f"contest_{cid}")

    return app


if __name__ == '__main__':
    env = os.getenv('FLASK_ENV', 'development')
    application = create_app(env)
    socketio.run(application, host='0.0.0.0', port=8001, debug=True, allow_unsafe_werkzeug=True)
