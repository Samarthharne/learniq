# routes/assignments.py
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, Assignment, TestCase, Classroom, Enrollment, Submission, BatchAssignment, BatchStudent, Batch, AssignmentSession, User, AssignmentUnlock
from datetime import datetime
from sqlalchemy import func
import json
from extensions import socketio
from routes.utils import require_role, get_current_user

assignments_bp = Blueprint('assignments', __name__, url_prefix='/api/assignments')

VALID_LANGS = ('cpp', 'java', 'python')


def _parse_due_date(s):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace('Z', '+00:00'))
    except Exception:
        return False  # sentinel for invalid


def _batch_visibility_filter(student_batch_ids):
    """Return an SQLAlchemy filter for assignments visible to a student."""
    has_restriction = db.session.query(BatchAssignment.assignment_id)
    if student_batch_ids:
        in_batch = db.session.query(BatchAssignment.assignment_id).filter(
            BatchAssignment.batch_id.in_(student_batch_ids))
        return db.or_(~Assignment.id.in_(has_restriction), Assignment.id.in_(in_batch))
    return ~Assignment.id.in_(has_restriction)


def _notify_assignment(event, assignment, batch_ids):
    payload = {'classroom_id': assignment.classroom_id, 'title': assignment.title,
               'assignment_id': assignment.id, 'batch_ids': batch_ids}
    if batch_ids:
        for bid in batch_ids:
            socketio.emit(event, payload, room=f"batch_{bid}")
        socketio.emit(event, payload, room=f"classroom_{assignment.classroom_id}_teachers")
    else:
        socketio.emit(event, payload, room=f"classroom_{assignment.classroom_id}")


@assignments_bp.route('', methods=['POST'])
@jwt_required()
@require_role('teacher')
def create_assignment(current_user):
    """Create assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [classroom_id, title, description, language, test_cases]
          properties:
            classroom_id: { type: integer }
            title: { type: string }
            description: { type: string }
            language: { type: string }
            test_cases: { type: array, items: { type: object } }
    responses: { 201: { description: Created }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    for k in ('classroom_id', 'title', 'description', 'language', 'test_cases'):
        if k not in data:
            return jsonify({'error': 'Missing required fields'}), 400

    title, description = data['title'].strip(), data['description'].strip()
    lang_input = data['language']
    memory_limit = data.get('memory_limit', 256)
    duration_minutes = data.get('duration_minutes')
    max_attempts = data.get('max_attempts')
    test_cases = data['test_cases']

    # Validate language
    languages = lang_input if isinstance(lang_input, list) else [lang_input]
    lang_str = json.dumps(languages) if isinstance(lang_input, list) else lang_input
    for lang in languages:
        if lang not in VALID_LANGS:
            return jsonify({'error': f'Invalid language: {lang}'}), 400
    if not isinstance(memory_limit, int) or memory_limit <= 0:
        return jsonify({'error': 'Invalid memory limit'}), 400
    if duration_minutes is not None and (not isinstance(duration_minutes, int) or duration_minutes <= 0):
        return jsonify({'error': 'Invalid duration'}), 400
    if max_attempts is not None and (not isinstance(max_attempts, int) or max_attempts <= 0):
        return jsonify({'error': 'Invalid max attempts'}), 400
    if not isinstance(test_cases, list) or not test_cases:
        return jsonify({'error': 'At least one test case is required'}), 400

    classroom = db.session.get(Classroom, data['classroom_id'])
    if not classroom or classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    due_date = _parse_due_date(data.get('due_date'))
    if due_date is False:
        return jsonify({'error': 'Invalid due date format'}), 400

    hints = data.get('hints')
    template_code = data.get('template_code')
    batch_ids = data.get('batch_ids', [])
    if not isinstance(batch_ids, list):
        return jsonify({'error': 'batch_ids must be a list'}), 400

    try:
        assignment = Assignment(
            classroom_id=data['classroom_id'], title=title, description=description,
            language=lang_str, memory_limit=memory_limit, duration_minutes=duration_minutes,
            max_attempts=max_attempts, due_date=due_date,
            hints=json.dumps(hints) if hints is not None else None,
            template_code=json.dumps(template_code) if template_code is not None else None)
        db.session.add(assignment)
        db.session.flush()

        for tc in test_cases:
            if 'input' not in tc or 'expected_output' not in tc:
                db.session.rollback()
                return jsonify({'error': 'Test case missing input or expected_output'}), 400
            db.session.add(TestCase(assignment_id=assignment.id, input=tc['input'],
                                    expected_output=tc['expected_output'],
                                    is_sample=tc.get('is_sample', False), points=tc.get('points', 10)))
        for bid in batch_ids:
            b = db.session.get(Batch, bid)
            if b and b.classroom_id == data['classroom_id']:
                db.session.add(BatchAssignment(batch_id=bid, assignment_id=assignment.id))
        db.session.commit()

        _notify_assignment('assignment_created', assignment, batch_ids)
        return jsonify({'message': 'Assignment created successfully',
                        'assignment': assignment.to_dict(include_test_cases=True, show_hidden=True)}), 201
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to create assignment'}), 500


@assignments_bp.route('/classroom/<int:classroom_id>', methods=['GET'])
@jwt_required()
def get_classroom_assignments(classroom_id):
    """List assignments for a classroom
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Assignment list } }
    """
    cu = get_current_user()
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if cu.role == 'teacher' and classroom.teacher_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403
    if cu.role == 'student' and not Enrollment.query.filter_by(classroom_id=classroom_id, student_id=cu.id).first():
        return jsonify({'error': 'Not enrolled in this classroom'}), 403

    if cu.role == 'teacher':
        rows = db.session.query(
            Assignment, func.count(func.distinct(TestCase.id)), func.count(func.distinct(Submission.id))
        ).outerjoin(TestCase).outerjoin(Submission).filter(
            Assignment.classroom_id == classroom_id
        ).group_by(Assignment.id).order_by(Assignment.created_at.desc()).all()
        result = [{**a.to_dict(), 'test_case_count': tc, 'submission_count': sc, 'is_completed': False}
                  for a, tc, sc in rows]
    else:
        batch_ids = [b[0] for b in db.session.query(BatchStudent.batch_id).filter(
            BatchStudent.student_id == cu.id).all()]
        q = db.session.query(
            Assignment, func.count(func.distinct(TestCase.id)), func.count(func.distinct(Submission.id)),
            func.max(db.case((Submission.verdict == 'Accepted', 1), else_=0))
        ).outerjoin(TestCase).outerjoin(
            Submission, db.and_(Submission.assignment_id == Assignment.id, Submission.student_id == cu.id)
        ).filter(Assignment.classroom_id == classroom_id, _batch_visibility_filter(batch_ids)
        ).group_by(Assignment.id).order_by(Assignment.created_at.desc()).all()
        assignment_ids = [a.id for a, *_ in q]
        unlocks = {u.assignment_id: u.extra_attempts for u in
                   AssignmentUnlock.query.filter(
                       AssignmentUnlock.assignment_id.in_(assignment_ids),
                       AssignmentUnlock.student_id == cu.id).all()} if assignment_ids else {}
        sessions = {s.assignment_id: s for s in
                    AssignmentSession.query.filter(
                        AssignmentSession.assignment_id.in_(assignment_ids),
                        AssignmentSession.student_id == cu.id).all()} if assignment_ids else {}
        result = [{**a.to_dict(), 'test_case_count': tc, 'submission_count': sc, 'is_completed': bool(ip),
                   'extra_attempts': unlocks.get(a.id, 0),
                   'is_time_expired': (
                       bool(a.duration_minutes and
                            sessions.get(a.id) and
                            sessions[a.id].is_expired(a.duration_minutes) and
                            not unlocks.get(a.id, 0))
                   )}
                  for a, tc, sc, ip in q]
    return jsonify({'assignments': result}), 200


@assignments_bp.route('/<int:assignment_id>', methods=['GET'])
@jwt_required()
def get_assignment(assignment_id):
    """Get assignment details
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Assignment details } }
    """
    cu = get_current_user()
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    classroom = assignment.classroom
    if cu.role == 'teacher':
        if classroom.teacher_id != cu.id:
            return jsonify({'error': 'Access denied'}), 403
        show_hidden = True
    else:
        if not Enrollment.query.filter_by(classroom_id=classroom.id, student_id=cu.id).first():
            return jsonify({'error': 'Access denied'}), 403
        batch_ids = [ba.batch_id for ba in assignment.batch_assignments]
        if batch_ids and not BatchStudent.query.filter(
                BatchStudent.batch_id.in_(batch_ids), BatchStudent.student_id == cu.id).first():
            return jsonify({'error': 'This assignment is not assigned to your batch'}), 403
        show_hidden = False

    d = assignment.to_dict(include_test_cases=True, show_hidden=show_hidden)
    if cu.role == 'student':
        d['is_completed'] = bool(Submission.query.filter_by(
            assignment_id=assignment_id, student_id=cu.id, verdict='Accepted').first())
        unlock = AssignmentUnlock.query.filter_by(assignment_id=assignment_id, student_id=cu.id).first()
        d['extra_attempts'] = unlock.extra_attempts if unlock else 0
    else:
        d['is_completed'] = False
        d['extra_attempts'] = 0
    return jsonify({'assignment': d}), 200


# ── Session endpoints ────────────────────────────────────────────────────────
@assignments_bp.route('/<int:assignment_id>/session', methods=['GET'])
@jwt_required()
def get_session(assignment_id):
    """Get session state (read-only)
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Session state } }
    """
    cu = get_current_user()
    if cu.role != 'student':
        return jsonify({'error': 'Students only'}), 403
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    session = AssignmentSession.query.filter_by(assignment_id=assignment_id, student_id=cu.id).first()
    if not session:
        return jsonify({'error': 'No session found — call POST first'}), 404
    return jsonify(session.to_dict(duration_minutes=assignment.duration_minutes)), 200


@assignments_bp.route('/<int:assignment_id>/session', methods=['POST'])
@jwt_required()
def start_or_get_session(assignment_id):
    """Start/resume a timed session
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Session state } }
    """
    cu = get_current_user()
    if cu.role != 'student':
        return jsonify({'error': 'Students only'}), 403
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if not Enrollment.query.filter_by(classroom_id=assignment.classroom_id, student_id=cu.id).first():
        return jsonify({'error': 'Not enrolled in this classroom'}), 403

    now = datetime.utcnow()
    session = AssignmentSession.query.filter_by(assignment_id=assignment_id, student_id=cu.id).first()
    if not session:
        session = AssignmentSession(assignment_id=assignment_id, student_id=cu.id,
                                    elapsed_seconds=0, last_resumed_at=now)
        db.session.add(session)
    elif session.last_resumed_at is None:
        session.last_resumed_at = now

    # Enforce expiry
    if assignment.duration_minutes and session.live_elapsed_seconds() >= assignment.duration_minutes * 60:
        if session.last_resumed_at:
            session.elapsed_seconds += int((now - session.last_resumed_at).total_seconds())
            session.last_resumed_at = None
        db.session.commit()
        return jsonify({**session.to_dict(duration_minutes=assignment.duration_minutes), 'is_expired': True}), 200

    db.session.commit()
    return jsonify(session.to_dict(duration_minutes=assignment.duration_minutes)), 200


@assignments_bp.route('/<int:assignment_id>/session/pause', methods=['POST'])
@jwt_required()
def pause_session(assignment_id):
    """Pause elapsed timer
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Session state } }
    """
    cu = get_current_user()
    if cu.role != 'student':
        return jsonify({'error': 'Students only'}), 403
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    session = AssignmentSession.query.filter_by(assignment_id=assignment_id, student_id=cu.id).first()
    if not session:
        return jsonify({'error': 'No session found'}), 404
    if session.last_resumed_at:
        session.elapsed_seconds += max(0, round((datetime.utcnow() - session.last_resumed_at).total_seconds()))
        session.last_resumed_at = None
    db.session.commit()
    return jsonify(session.to_dict(duration_minutes=assignment.duration_minutes)), 200


# ── Update / Delete ──────────────────────────────────────────────────────────
@assignments_bp.route('/<int:assignment_id>', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def update_assignment(assignment_id, current_user):
    """Update assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
      - in: body
        name: body
        schema: { type: object }
    responses: { 200: { description: Updated } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400

    if 'title' in data:
        assignment.title = data['title'].strip()
    if 'description' in data:
        assignment.description = data['description'].strip()
    if 'due_date' in data:
        dd = _parse_due_date(data['due_date'])
        if dd is False:
            return jsonify({'error': 'Invalid due date format'}), 400
        assignment.due_date = dd
    for field in ('duration_minutes', 'max_attempts'):
        if field in data:
            val = data[field]
            if val is not None and (not isinstance(val, int) or val <= 0):
                return jsonify({'error': f'Invalid {field}'}), 400
            setattr(assignment, field, val)
    if 'memory_limit' in data:
        if not isinstance(data['memory_limit'], int) or data['memory_limit'] <= 0:
            return jsonify({'error': 'Invalid memory limit'}), 400
        assignment.memory_limit = data['memory_limit']
    if 'language' in data:
        li = data['language']
        langs = li if isinstance(li, list) else [li]
        for lang in langs:
            if lang not in VALID_LANGS:
                return jsonify({'error': f'Invalid language: {lang}'}), 400
        assignment.language = json.dumps(li) if isinstance(li, list) else li
    if 'test_cases' in data:
        tcs = data['test_cases']
        if not isinstance(tcs, list) or not tcs:
            return jsonify({'error': 'At least one test case is required'}), 400
        for tc in tcs:
            if 'input' not in tc or 'expected_output' not in tc:
                return jsonify({'error': 'Each test case must have input and expected_output'}), 400
        TestCase.query.filter_by(assignment_id=assignment.id).delete()
        for tc in tcs:
            db.session.add(TestCase(assignment_id=assignment.id, input=tc['input'],
                                    expected_output=tc['expected_output'],
                                    is_sample=tc.get('is_sample', False), points=tc.get('points', 10)))
    if 'batch_ids' in data:
        bids = data['batch_ids']
        if not isinstance(bids, list):
            return jsonify({'error': 'batch_ids must be a list'}), 400
        BatchAssignment.query.filter_by(assignment_id=assignment.id).delete()
        for bid in bids:
            b = db.session.get(Batch, bid)
            if b and b.classroom_id == assignment.classroom_id:
                db.session.add(BatchAssignment(batch_id=bid, assignment_id=assignment.id))

    try:
        db.session.commit()
        _notify_assignment('assignment_updated', assignment, [ba.batch_id for ba in assignment.batch_assignments])
        return jsonify({'message': 'Assignment updated successfully',
                        'assignment': assignment.to_dict(include_test_cases=True, show_hidden=True)}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to update assignment'}), 500


@assignments_bp.route('/<int:assignment_id>/locked-students', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_locked_students(assignment_id, current_user):
    """Get students who have exhausted attempts on an assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Locked students list } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    if not assignment.max_attempts:
        return jsonify({'locked_students': [], 'message': 'No attempt limit set'}), 200

    enrollments = Enrollment.query.filter_by(classroom_id=assignment.classroom_id).all()
    locked = []
    for enr in enrollments:
        cnt = Submission.query.filter_by(assignment_id=assignment_id, student_id=enr.student_id).count()
        unlock = AssignmentUnlock.query.filter_by(assignment_id=assignment_id, student_id=enr.student_id).first()
        extra = unlock.extra_attempts if unlock else 0
        effective_max = assignment.max_attempts + extra
        if cnt >= effective_max:
            locked.append({
                'student_id': enr.student_id,
                'student_name': enr.student.full_name,
                'student_email': enr.student.email,
                'attempts_used': cnt,
                'max_attempts': assignment.max_attempts,
                'extra_attempts': extra,
            })
    return jsonify({'locked_students': locked, 'total': len(locked)}), 200


@assignments_bp.route('/<int:assignment_id>/unlock', methods=['POST'])
@jwt_required()
@require_role('teacher')
def unlock_student(assignment_id, current_user):
    """Grant a student extra attempt(s) on a locked assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [student_id]
          properties:
            student_id: { type: integer }
            extra_attempts: { type: integer, default: 1 }
    responses: { 200: { description: Unlocked } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    data = request.get_json(silent=True) or {}
    student_id = data.get('student_id')
    if not student_id:
        return jsonify({'error': 'student_id is required'}), 400
    student = db.session.get(User, student_id)
    if not student:
        return jsonify({'error': 'Student not found'}), 404
    if not Enrollment.query.filter_by(classroom_id=assignment.classroom_id, student_id=student_id).first():
        return jsonify({'error': 'Student is not enrolled in this classroom'}), 403
    extra = max(1, int(data.get('extra_attempts', 1)))
    try:
        unlock = AssignmentUnlock.query.filter_by(assignment_id=assignment_id, student_id=student_id).first()
        if unlock:
            unlock.extra_attempts += extra
            unlock.unlocked_by = current_user.id
            unlock.unlocked_at = __import__('datetime').datetime.utcnow()
        else:
            unlock = AssignmentUnlock(assignment_id=assignment_id, student_id=student_id,
                                     unlocked_by=current_user.id, extra_attempts=extra)
            db.session.add(unlock)
        # Reset the assignment session so a time-locked student can re-enter
        session = AssignmentSession.query.filter_by(assignment_id=assignment_id, student_id=student_id).first()
        if session:
            session.elapsed_seconds = 0
            session.last_resumed_at = None
        db.session.commit()
        return jsonify({'message': f'{student.full_name} unlocked (+{extra} attempt(s))',
                        'unlock': unlock.to_dict()}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to unlock student'}), 500


@assignments_bp.route('/<int:assignment_id>/submission-stats', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_submission_stats(assignment_id, current_user):
    """Get per-student submission stats for an assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Submission stats } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    # Determine the set of students who should see this assignment
    batch_ids = [ba.batch_id for ba in assignment.batch_assignments]
    if batch_ids:
        student_ids = [bs.student_id for bs in BatchStudent.query.filter(
            BatchStudent.batch_id.in_(batch_ids)).all()]
        # deduplicate
        student_ids = list(set(student_ids))
        students = User.query.filter(User.id.in_(student_ids)).all() if student_ids else []
    else:
        enrollments = Enrollment.query.filter_by(classroom_id=assignment.classroom_id).all()
        students = [e.student for e in enrollments]

    # Fetch all submissions for this assignment grouped by student
    all_subs = Submission.query.filter_by(assignment_id=assignment_id).order_by(Submission.submitted_at).all()
    subs_by_student: dict[int, list] = {}
    for s in all_subs:
        subs_by_student.setdefault(s.student_id, []).append(s)

    student_stats = []
    passed_count = 0
    submitted_count = 0

    # Pre-fetch sessions for timer expiry check
    sessions_by_student: dict[int, AssignmentSession] = {}
    if assignment.duration_minutes:
        sessions = AssignmentSession.query.filter_by(assignment_id=assignment_id).all()
        sessions_by_student = {s.student_id: s for s in sessions}

    for student in students:
        subs = subs_by_student.get(student.id, [])
        attempts = len(subs)
        passed = any(s.verdict == 'Accepted' for s in subs)
        best_score = max((s.score for s in subs), default=0)
        total_points = subs[-1].total_points if subs else 0
        last_submitted = subs[-1].submitted_at.isoformat() if subs else None
        # Best verdict: prefer Accepted, else latest
        best_verdict = 'Accepted' if passed else (subs[-1].verdict if subs else None)
        failed_attempts = sum(1 for s in subs if s.verdict != 'Accepted')

        # Check if student's timer has expired
        timer_expired = False
        if assignment.duration_minutes:
            session = sessions_by_student.get(student.id)
            if session:
                timer_expired = session.is_expired(assignment.duration_minutes)

        if attempts > 0:
            submitted_count += 1
        if passed:
            passed_count += 1

        student_stats.append({
            'student_id': student.id,
            'student_name': student.full_name,
            'student_email': student.email,
            'attempts': attempts,
            'passed': passed,
            'best_score': best_score,
            'total_points': total_points,
            'best_verdict': best_verdict,
            'failed_attempts': failed_attempts,
            'last_submitted_at': last_submitted,
            'timer_expired': timer_expired,
        })

    total_students = len(students)
    not_attempted = total_students - submitted_count
    failed_count = submitted_count - passed_count

    return jsonify({
        'assignment_id': assignment_id,
        'assignment_title': assignment.title,
        'summary': {
            'total_students': total_students,
            'submitted_count': submitted_count,
            'passed_count': passed_count,
            'failed_count': failed_count,
            'not_attempted_count': not_attempted,
        },
        'students': student_stats,
    }), 200


@assignments_bp.route('/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def delete_assignment(assignment_id, current_user):
    """Delete assignment
    ---
    tags: [Assignments]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Deleted } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    try:
        cid, aid = assignment.classroom_id, assignment.id
        AssignmentSession.query.filter_by(assignment_id=aid).delete()
        db.session.delete(assignment)
        db.session.commit()
        socketio.emit('assignment_deleted', {'classroom_id': cid, 'assignment_id': aid}, room=f"classroom_{cid}")
        return jsonify({'message': 'Assignment deleted successfully'}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete assignment'}), 500
