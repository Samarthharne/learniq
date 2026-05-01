# routes/auth.py
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from models import db, User
from email_validator import validate_email, EmailNotValidError
import re

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def _validate_password(password, cfg=None):
    min_len = cfg.get('PASSWORD_MIN_LENGTH', 8) if cfg else 8
    if len(password) < min_len:
        return f'Password must be at least {min_len} characters'
    if not re.search(r'[A-Z]', password):
        return 'Password must contain at least one uppercase letter'
    if not re.search(r'[a-z]', password):
        return 'Password must contain at least one lowercase letter'
    if not re.search(r'\d', password):
        return 'Password must contain at least one digit'
    return None


def _validate_url(url):
    return not url or (url.startswith('https://') and len(url) <= 512)


@auth_bp.route('/register', methods=['POST'])
def register():
    """Register a new user
    ---
    tags: [Authentication]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [email, password, full_name, role]
          properties:
            email: { type: string }
            password: { type: string }
            full_name: { type: string }
            role: { type: string, enum: [teacher, student] }
    responses:
      201: { description: User registered }
      400: { description: Invalid input }
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    if not all(k in data for k in ('email', 'password', 'full_name', 'role')):
        return jsonify({'error': 'Missing required fields'}), 400

    email = data['email'].lower().strip()
    password = data['password']
    full_name = data['full_name'].strip()
    role = data['role']

    try:
        validate_email(email, check_deliverability=False)
    except EmailNotValidError:
        return jsonify({'error': 'Invalid email address'}), 400
    if not full_name or len(full_name) > 255:
        return jsonify({'error': 'Full name must be 1-255 characters'}), 400
    pwd_err = _validate_password(password, current_app.config)
    if pwd_err:
        return jsonify({'error': pwd_err}), 400
    if role not in ('teacher', 'student'):
        return jsonify({'error': 'Role must be either teacher or student'}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 400

    user = User(email=email, full_name=full_name, role=role)
    user.set_password(password)
    try:
        db.session.add(user)
        db.session.commit()
        token = create_access_token(identity=str(user.id))
        return jsonify({'message': 'User registered successfully', 'token': token, 'user': user.to_dict()}), 201
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Registration failed'}), 500


@auth_bp.route('/login', methods=['POST'])
def login():
    """User login
    ---
    tags: [Authentication]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [email, password]
          properties:
            email: { type: string }
            password: { type: string }
    responses:
      200: { description: Login successful }
      401: { description: Invalid credentials }
    """
    data = request.get_json(silent=True)
    if not data or not all(k in data for k in ('email', 'password')):
        return jsonify({'error': 'Missing email or password'}), 400

    user = User.query.filter_by(email=data['email'].lower().strip()).first()
    if not user or not user.check_password(data['password']):
        return jsonify({'error': 'Invalid email or password'}), 401

    token = create_access_token(identity=str(user.id))
    return jsonify({'message': 'Login successful', 'token': token, 'user': user.to_dict()}), 200


@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    """Get current user info
    ---
    tags: [Authentication]
    security: [{ Bearer: [] }]
    responses:
      200: { description: User info }
      404: { description: Not found }
    """
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify({'error': 'User not found'}), 404
    return jsonify({'user': user.to_dict()}), 200


@auth_bp.route('/profile', methods=['PUT'])
@jwt_required()
def update_profile():
    """Update user profile
    ---
    tags: [Authentication]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        schema:
          type: object
          properties:
            full_name: { type: string }
            password: { type: string }
            avatar_url: { type: string }
    responses:
      200: { description: Profile updated }
      400: { description: Invalid input }
    """
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify({'error': 'User not found'}), 404
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400

    if 'full_name' in data:
        fn = data['full_name'].strip()
        if not fn or len(fn) > 255:
            return jsonify({'error': 'Full name must be 1-255 characters'}), 400
        user.full_name = fn
    if 'password' in data:
        pwd_err = _validate_password(data['password'], current_app.config)
        if pwd_err:
            return jsonify({'error': pwd_err}), 400
        user.set_password(data['password'])
    if 'avatar_url' in data:
        url = (data['avatar_url'] or '').strip() or None
        if url and not _validate_url(url):
            return jsonify({'error': 'Avatar URL must be a valid HTTPS URL (max 512 chars)'}), 400
        user.avatar_url = url

    try:
        db.session.commit()
        return jsonify({'message': 'Profile updated successfully', 'user': user.to_dict()}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to update profile'}), 500
