# routes/classrooms.py
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, Classroom, Enrollment, User, Batch
from sqlalchemy import func
from extensions import socketio
from routes.utils import require_role, get_current_user

classrooms_bp = Blueprint('classrooms', __name__, url_prefix='/api/classrooms')


@classrooms_bp.route('', methods=['POST'])
@jwt_required()
@require_role('teacher')
def create_classroom(current_user):
    """Create a classroom
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [name]
          properties:
            name: { type: string }
            description: { type: string }
    responses: { 201: { description: Created }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    if not data or not data.get('name', '').strip():
        return jsonify({'error': 'Classroom name is required'}), 400

    name = data['name'].strip()
    if Classroom.query.filter_by(teacher_id=current_user.id, name=name).first():
        return jsonify({'error': f'You already have a classroom named "{name}"'}), 400

    classroom = Classroom(name=name, description=data.get('description', '').strip(), teacher_id=current_user.id)
    try:
        db.session.add(classroom)
        db.session.flush()
        db.session.add(Batch(classroom_id=classroom.id, name="General Batch",
                             description="Default batch for all students.", join_code=Batch.generate_join_code()))
        db.session.commit()
        socketio.emit('classroom_created', {'classroom': classroom.to_dict()}, room=f"user_{current_user.id}")
        return jsonify({'message': 'Classroom created successfully with a general batch!', 'classroom': classroom.to_dict()}), 201
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to create classroom'}), 500


@classrooms_bp.route('', methods=['GET'])
@jwt_required()
def get_classrooms():
    """List classrooms
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Classroom list } }
    """
    cu = get_current_user()
    if cu.role == 'teacher':
        rows = db.session.query(Classroom, func.count(Enrollment.id).label('sc')).outerjoin(Enrollment).filter(
            Classroom.teacher_id == cu.id).group_by(Classroom.id).order_by(Classroom.created_at.desc()).all()
        result = [{**c.to_dict(), 'student_count': sc} for c, sc in rows]
    else:
        enrollments = Enrollment.query.filter_by(student_id=cu.id).order_by(Enrollment.enrolled_at.desc()).all()
        result = [e.classroom.to_dict() for e in enrollments]
    return jsonify({'classrooms': result}), 200


@classrooms_bp.route('/<int:classroom_id>', methods=['GET'])
@jwt_required()
def get_classroom(classroom_id):
    """Get classroom details
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Classroom details }, 404: { description: Not found } }
    """
    cu = get_current_user()
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if cu.role == 'teacher' and classroom.teacher_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403
    if cu.role == 'student' and not Enrollment.query.filter_by(classroom_id=classroom_id, student_id=cu.id).first():
        return jsonify({'error': 'Not enrolled in this classroom'}), 403
    d = classroom.to_dict()
    d['student_count'] = Enrollment.query.filter_by(classroom_id=classroom_id).count()
    return jsonify({'classroom': d}), 200


@classrooms_bp.route('/<int:classroom_id>/students', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_classroom_students(classroom_id, current_user):
    """List students in a classroom
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Student list } }
    """
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    enrollments = Enrollment.query.filter_by(classroom_id=classroom_id).order_by(Enrollment.enrolled_at.desc()).all()
    students = [{**e.student.to_dict(), 'enrolled_at': e.enrolled_at.isoformat()} for e in enrollments]
    return jsonify({'students': students}), 200


@classrooms_bp.route('/<int:classroom_id>', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def update_classroom(classroom_id, current_user):
    """Update classroom
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
      - in: body
        name: body
        schema:
          type: object
          properties:
            name: { type: string }
            description: { type: string }
    responses: { 200: { description: Updated } }
    """
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    if 'name' in data:
        name = data['name'].strip()
        if not name or len(name) > 255:
            return jsonify({'error': 'Invalid classroom name'}), 400
        classroom.name = name
    if 'description' in data:
        desc = data.get('description', '').strip()
        if len(desc) > 2000:
            return jsonify({'error': 'Description too long'}), 400
        classroom.description = desc
    try:
        db.session.commit()
        payload = {'classroom': classroom.to_dict()}
        socketio.emit('classroom_updated', payload, room=f"classroom_{classroom.id}")
        socketio.emit('classroom_updated', payload, room=f"user_{current_user.id}")
        return jsonify({'message': 'Classroom updated successfully', **payload}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to update classroom'}), 500


@classrooms_bp.route('/<int:classroom_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def delete_classroom(classroom_id, current_user):
    """Delete classroom
    ---
    tags: [Classrooms]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Deleted } }
    """
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    try:
        cid, tid = classroom.id, current_user.id
        db.session.delete(classroom)
        db.session.commit()
        socketio.emit('classroom_deleted', {'classroom_id': cid}, room=f"classroom_{cid}")
        socketio.emit('classroom_deleted', {'classroom_id': cid}, room=f"user_{tid}")
        return jsonify({'message': 'Classroom deleted successfully'}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete classroom'}), 500
