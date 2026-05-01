# routes/batches.py
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, Batch, BatchStudent, BatchAssignment, Classroom, Enrollment, User, Assignment
from sqlalchemy import func
from extensions import socketio
from routes.utils import require_role, get_current_user

batches_bp = Blueprint('batches', __name__, url_prefix='/api/batches')


@batches_bp.route('/classrooms/<int:classroom_id>', methods=['POST'])
@jwt_required()
@require_role('teacher')
def create_batch(classroom_id, current_user):
    """Create a batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
      - in: body
        name: body
        required: true
        schema: { type: object, required: [name], properties: { name: { type: string }, description: { type: string } } }
    responses: { 201: { description: Created }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    if not data or not data.get('name', '').strip():
        return jsonify({'error': 'Batch name is required'}), 400
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    name = data['name'].strip()
    if Batch.query.filter_by(classroom_id=classroom_id, name=name).first():
        return jsonify({'error': f'A batch named "{name}" already exists in this classroom'}), 400
    batch = Batch(classroom_id=classroom_id, name=name, description=data.get('description', '').strip(),
                  join_code=Batch.generate_join_code())
    try:
        db.session.add(batch)
        db.session.commit()
        return jsonify({'message': 'Batch created successfully', 'batch': batch.to_dict(include_student_count=True)}), 201
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to create batch'}), 500


@batches_bp.route('/classrooms/<int:classroom_id>', methods=['GET'])
@jwt_required()
def get_batches(classroom_id):
    """List batches in a classroom
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Batch list } }
    """
    cu = get_current_user()
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if cu.role == 'teacher' and classroom.teacher_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403
    if cu.role == 'student' and not Enrollment.query.filter_by(classroom_id=classroom_id, student_id=cu.id).first():
        return jsonify({'error': 'Access denied'}), 403

    rows = db.session.query(Batch, func.count(BatchStudent.id).label('sc')).outerjoin(BatchStudent).filter(
        Batch.classroom_id == classroom_id).group_by(Batch.id).order_by(Batch.created_at.desc()).all()
    return jsonify({'batches': [{**b.to_dict(), 'student_count': sc} for b, sc in rows]}), 200


@batches_bp.route('/join', methods=['POST'])
@jwt_required()
@require_role('student')
def join_batch(current_user):
    """Join a batch via code
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema: { type: object, required: [join_code], properties: { join_code: { type: string } } }
    responses: { 200: { description: Joined }, 404: { description: Invalid code } }
    """
    data = request.get_json(silent=True)
    if not data or not data.get('join_code', '').strip():
        return jsonify({'error': 'Join code is required'}), 400
    batch = Batch.query.filter_by(join_code=data['join_code'].strip().upper()).first()
    if not batch:
        return jsonify({'error': 'Invalid join code'}), 404
    if BatchStudent.query.filter_by(batch_id=batch.id, student_id=current_user.id).first():
        return jsonify({'error': 'Already enrolled in this batch'}), 400
    try:
        if not Enrollment.query.filter_by(classroom_id=batch.classroom_id, student_id=current_user.id).first():
            db.session.add(Enrollment(classroom_id=batch.classroom_id, student_id=current_user.id))
        db.session.add(BatchStudent(batch_id=batch.id, student_id=current_user.id))
        db.session.commit()
        socketio.emit('student_joined', {'classroom_id': batch.classroom_id, 'student_name': current_user.full_name},
                       room=f"classroom_{batch.classroom_id}")
        return jsonify({'message': 'Successfully joined batch and classroom',
                        'classroom_id': batch.classroom_id, 'batch': batch.to_dict()}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to join batch'}), 500


@batches_bp.route('/<int:batch_id>/assign', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def assign_students_to_batch(batch_id, current_user):
    """Assign students to a batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
      - in: body
        name: body
        required: true
        schema: { type: object, required: [student_ids], properties: { student_ids: { type: array, items: { type: integer } } } }
    responses: { 200: { description: Assigned } }
    """
    data = request.get_json(silent=True)
    if not data or not isinstance(data.get('student_ids'), list):
        return jsonify({'error': 'student_ids array is required'}), 400
    batch = db.session.get(Batch, batch_id)
    if not batch:
        return jsonify({'error': 'Batch not found'}), 404
    if batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    student_ids = data['student_ids']
    enrolled = {s[0] for s in db.session.query(Enrollment.student_id).filter(
        Enrollment.classroom_id == batch.classroom_id, Enrollment.student_id.in_(student_ids)).all()}
    if len(enrolled) != len(student_ids):
        return jsonify({'error': f'Students not enrolled in classroom: {list(set(student_ids) - enrolled)}'}), 400
    try:
        for sid in student_ids:
            if not BatchStudent.query.filter_by(batch_id=batch_id, student_id=sid).first():
                db.session.add(BatchStudent(batch_id=batch_id, student_id=sid))
        db.session.commit()
        for sid in student_ids:
            socketio.emit('batch_assigned', {'batch_id': batch_id, 'batch_name': batch.name,
                           'classroom_name': batch.classroom.name}, room=f"user_{sid}")
        students = db.session.query(User).join(BatchStudent).filter(BatchStudent.batch_id == batch_id).all()
        return jsonify({'message': 'Students assigned successfully',
                        'batch': batch.to_dict(include_student_count=True),
                        'students': [s.to_dict() for s in students]}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to assign students'}), 500


@batches_bp.route('/<int:batch_id>/students', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_batch_students(batch_id, current_user):
    """List batch students
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
    responses: { 200: { description: Student list } }
    """
    batch = db.session.get(Batch, batch_id)
    if not batch:
        return jsonify({'error': 'Batch not found'}), 404
    if batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    rows = db.session.query(User, BatchStudent.assigned_at).join(BatchStudent).filter(
        BatchStudent.batch_id == batch_id).order_by(BatchStudent.assigned_at.desc()).all()
    return jsonify({'students': [{**s.to_dict(), 'assigned_at': at.isoformat()} for s, at in rows]}), 200


@batches_bp.route('/<int:batch_id>', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def update_batch(batch_id, current_user):
    """Update batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
      - in: body
        name: body
        schema: { type: object, properties: { name: { type: string }, description: { type: string } } }
    responses: { 200: { description: Updated } }
    """
    batch = db.session.get(Batch, batch_id)
    if not batch:
        return jsonify({'error': 'Batch not found'}), 404
    if batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    if 'name' in data:
        name = data['name'].strip()
        if not name:
            return jsonify({'error': 'Batch name cannot be empty'}), 400
        batch.name = name
    if 'description' in data:
        batch.description = data['description'].strip()
    try:
        db.session.commit()
        return jsonify({'message': 'Batch updated successfully', 'batch': batch.to_dict(include_student_count=True)}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to update batch'}), 500


@batches_bp.route('/<int:batch_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def delete_batch(batch_id, current_user):
    """Delete batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
    responses: { 200: { description: Deleted } }
    """
    batch = db.session.get(Batch, batch_id)
    if not batch:
        return jsonify({'error': 'Batch not found'}), 404
    if batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    try:
        db.session.delete(batch)
        db.session.commit()
        return jsonify({'message': 'Batch deleted successfully'}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete batch'}), 500


@batches_bp.route('/<int:batch_id>/assignments', methods=['GET'])
@jwt_required()
def get_batch_assignments(batch_id):
    """List batch assignments
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
    responses: { 200: { description: Assignment list } }
    """
    cu = get_current_user()
    batch = db.session.get(Batch, batch_id)
    if not batch:
        return jsonify({'error': 'Batch not found'}), 404
    if cu.role == 'teacher' and batch.classroom.teacher_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403
    if cu.role == 'student' and not BatchStudent.query.filter_by(batch_id=batch_id, student_id=cu.id).first():
        return jsonify({'error': 'Access denied'}), 403
    assignments = db.session.query(Assignment).join(BatchAssignment).filter(
        BatchAssignment.batch_id == batch_id).order_by(Assignment.created_at.desc()).all()
    return jsonify({'assignments': [a.to_dict() for a in assignments]}), 200


@batches_bp.route('/<int:batch_id>/assignments/<int:assignment_id>', methods=['POST'])
@jwt_required()
@require_role('teacher')
def link_assignment_to_batch(batch_id, assignment_id, current_user):
    """Link assignment to batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 201: { description: Linked } }
    """
    batch = db.session.get(Batch, batch_id)
    if not batch or batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Not found or access denied'}), 404
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.classroom_id != batch.classroom_id:
        return jsonify({'error': 'Assignment not found or belongs to another classroom'}), 404
    if BatchAssignment.query.filter_by(batch_id=batch_id, assignment_id=assignment_id).first():
        return jsonify({'error': 'Assignment already linked to this batch'}), 400
    db.session.add(BatchAssignment(batch_id=batch_id, assignment_id=assignment_id))
    db.session.commit()
    return jsonify({'message': 'Assignment linked successfully'}), 201


@batches_bp.route('/<int:batch_id>/assignments/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def unlink_assignment_from_batch(batch_id, assignment_id, current_user):
    """Unlink assignment from batch
    ---
    tags: [Batches]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: batch_id, type: integer, required: true }
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Unlinked } }
    """
    batch = db.session.get(Batch, batch_id)
    if not batch or batch.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Not found or access denied'}), 404
    link = BatchAssignment.query.filter_by(batch_id=batch_id, assignment_id=assignment_id).first()
    if not link:
        return jsonify({'error': 'Link not found'}), 404
    db.session.delete(link)
    db.session.commit()
    return jsonify({'message': 'Assignment unlinked successfully'}), 200
