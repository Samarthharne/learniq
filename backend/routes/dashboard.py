# routes/dashboard.py
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, User, Classroom, Enrollment, Batch, Assignment, Submission, BatchStudent, BatchAssignment
from sqlalchemy import func

dashboard_bp = Blueprint('dashboard', __name__, url_prefix='/api/dashboard')


def _visible_assignments_query(classroom_id, student_batch_ids):
    """Return a query of Assignment.id visible to a student given their batch memberships."""
    has_restriction = db.session.query(BatchAssignment.assignment_id)
    q = db.session.query(Assignment.id).filter(Assignment.classroom_id == classroom_id)
    if student_batch_ids:
        in_batch = db.session.query(BatchAssignment.assignment_id).filter(
            BatchAssignment.batch_id.in_(student_batch_ids))
        return q.filter(db.or_(~Assignment.id.in_(has_restriction), Assignment.id.in_(in_batch)))
    return q.filter(~Assignment.id.in_(has_restriction))


@dashboard_bp.route('/student', methods=['GET'])
@jwt_required()
def get_student_dashboard():
    """Student dashboard
    ---
    tags: [Dashboard]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Student dashboard data }, 403: { description: Access denied } }
    """
    user_id = int(get_jwt_identity())
    user = User.query.get_or_404(user_id)
    if user.role != 'student':
        return jsonify({'error': 'Access denied'}), 403

    enrollments = Enrollment.query.filter_by(student_id=user_id).all()
    enrolled_classes = []

    for enrollment in enrollments:
        classroom = enrollment.classroom
        batch_ids = [b[0] for b in db.session.query(BatchStudent.batch_id).join(Batch).filter(
            BatchStudent.student_id == user_id, Batch.classroom_id == classroom.id).all()]
        visible_q = _visible_assignments_query(classroom.id, batch_ids)
        total = visible_q.count()
        completed = db.session.query(func.count(func.distinct(Submission.assignment_id))).filter(
            Submission.student_id == user_id, Submission.verdict == 'Accepted',
            Submission.assignment_id.in_(visible_q)).scalar() or 0
        progress = round(completed / total * 100, 1) if total else 0

        batch_name = batch_id = None
        if batch_ids:
            first = db.session.get(Batch, batch_ids[0])
            batch_name, batch_id = first.name, first.id

        enrolled_classes.append({
            'id': classroom.id, 'name': classroom.name,
            'teacher_name': classroom.teacher.full_name,
            'progress': progress, 'pending_assignments': total - completed,
            'total_assignments': total, 'batch_name': batch_name, 'batch_id': batch_id,
        })

    total_completed = db.session.query(func.count(func.distinct(Submission.assignment_id))).filter_by(
        student_id=user_id, verdict='Accepted').scalar() or 0
    n = len(enrolled_classes)
    avg = round(sum(c['progress'] for c in enrolled_classes) / n, 1) if n else 0

    return jsonify({
        'enrolled_classes': enrolled_classes,
        'stats': {'enrolled_classes': n, 'completed_assignments': total_completed, 'average_progress': avg},
    }), 200


@dashboard_bp.route('/teacher', methods=['GET'])
@jwt_required()
def get_teacher_dashboard():
    """Teacher dashboard
    ---
    tags: [Dashboard]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Teacher dashboard data }, 403: { description: Access denied } }
    """
    user_id = int(get_jwt_identity())
    user = User.query.get_or_404(user_id)
    if user.role != 'teacher':
        return jsonify({'error': 'Access denied'}), 403

    classrooms = Classroom.query.filter_by(teacher_id=user_id).all()
    classroom_data = []
    for cr in classrooms:
        recent = Enrollment.query.filter_by(classroom_id=cr.id).order_by(
            Enrollment.enrolled_at.desc()).limit(5).all()
        sc = Enrollment.query.filter_by(classroom_id=cr.id).count()
        ac = Assignment.query.filter_by(classroom_id=cr.id).count()
        bc = Batch.query.filter_by(classroom_id=cr.id).count()
        classroom_data.append({
            'id': cr.id, 'name': cr.name, 'description': cr.description,
            'student_count': sc, 'assignment_count': ac, 'batch_count': bc,
            'recent_students': [{'id': e.student.id, 'full_name': e.student.full_name} for e in recent],
            'created_at': cr.created_at.isoformat(),
        })

    return jsonify({
        'classrooms': classroom_data,
        'stats': {
            'total_classrooms': len(classrooms),
            'total_students': sum(c['student_count'] for c in classroom_data),
            'total_assignments': sum(c['assignment_count'] for c in classroom_data),
            'total_batches': sum(c['batch_count'] for c in classroom_data),
        },
    }), 200
