# routes/submissions.py
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import (db, Submission, SubmissionResult, Assignment, TestCase,
                    Enrollment, User, AssignmentSession, BatchStudent, BatchAssignment,
                    AssignmentUnlock)
import requests as http_requests
from extensions import socketio
from routes.utils import require_role, get_current_user

submissions_bp = Blueprint('submissions', __name__, url_prefix='/api/submissions')

VALID_LANGS = ('cpp', 'java', 'python')
VERDICT_PRIORITY = ['Compilation Error', 'Runtime Error', 'CPU Limit Exceeded',
                    'Time Limit Exceeded', 'Memory Limit Exceeded', 'Wrong Answer']


def _check_batch_access(assignment, student_id):
    bas = BatchAssignment.query.filter_by(assignment_id=assignment.id).all()
    if not bas:
        return True
    return BatchStudent.query.filter(
        BatchStudent.batch_id.in_([ba.batch_id for ba in bas]),
        BatchStudent.student_id == student_id).first() is not None


def _validate_submission_data(data, assignment, current_user, check_attempts=False, contest_id=None):
    """Common validation for run/submit. Returns (error_response, None) or (None, test_cases)."""
    if not data or not all(k in data for k in ('assignment_id', 'code', 'language')):
        return (jsonify({'error': 'Missing required fields'}), 400), None
    code, language = data['code'], data['language']
    max_size = current_app.config.get('MAX_CODE_SIZE', 102400)
    if len(code) > max_size:
        return (jsonify({'error': f'Code exceeds maximum size of {max_size // 1024} KB'}), 400), None
    if language not in VALID_LANGS:
        return (jsonify({'error': 'Invalid language'}), 400), None
    if not assignment:
        return (jsonify({'error': 'Assignment not found'}), 404), None
    # Skip enrollment / batch-access checks for contest submissions —
    # the contest itself is the eligibility gate (checked in submit_code).
    if not contest_id:
        if not Enrollment.query.filter_by(classroom_id=assignment.classroom_id, student_id=current_user.id).first():
            return (jsonify({'error': 'Not enrolled in this classroom'}), 403), None
        if not _check_batch_access(assignment, current_user.id):
            return (jsonify({'error': 'You are not in a batch assigned to this assignment'}), 403), None
    if assignment.duration_minutes:
        sess = AssignmentSession.query.filter_by(assignment_id=assignment.id, student_id=current_user.id).first()
        if sess and sess.is_expired(assignment.duration_minutes):
            return (jsonify({'error': 'Time limit exceeded for this assignment'}), 403), None
    if language not in assignment.allowed_languages:
        return (jsonify({'error': f'Assignment requires {assignment.language}'}), 400), None
    if check_attempts:
        if assignment.max_attempts:
            cnt = Submission.query.filter_by(assignment_id=assignment.id, student_id=current_user.id).count()
            unlock = AssignmentUnlock.query.filter_by(assignment_id=assignment.id, student_id=current_user.id).first()
            extra = unlock.extra_attempts if unlock else 0
            if cnt >= assignment.max_attempts + extra:
                return (jsonify({'error': f'Maximum submission attempts ({assignment.max_attempts}) reached'}), 403), None
        if assignment.due_date:
            from datetime import datetime
            if datetime.utcnow() > assignment.due_date:
                return (jsonify({'error': 'Submission deadline has passed'}), 403), None
    return None, True


# Judge waits up to 90s for an executor; client must not time out first
_OJ_REQUEST_TIMEOUT = 95


def _call_oj(code, language, test_cases, memory_limit):
    url = f"{current_app.config['OJ_SERVICE_URL']}/execute"
    payload = {'sourceCode': code, 'language': language,
               'test_cases': [{'input': tc.input, 'expected_output': tc.expected_output} for tc in test_cases],
               'memory_limit': memory_limit}
    resp = http_requests.post(url, json=payload, timeout=_OJ_REQUEST_TIMEOUT)
    resp.raise_for_status()
    return resp.json()  # full response; callers must handle compilationError


def _oj_unavailable_response(exc):
    """503 helper — log detail, return a clearer message when possible."""
    if isinstance(exc, http_requests.exceptions.ConnectionError):
        current_app.logger.error(f'OJ connection failed (is Docker + code-judge up?): {exc}')
        return jsonify({
            'error': 'Cannot reach the code judge. Start Docker Desktop, then run '
                     '`docker compose up -d` in the `code-execution-api` folder.',
        }), 503
    if isinstance(exc, http_requests.exceptions.Timeout):
        current_app.logger.error(f'OJ request timed out after {_OJ_REQUEST_TIMEOUT}s: {exc}')
        return jsonify({'error': 'Code execution service timed out — try again.'}), 503
    if isinstance(exc, http_requests.exceptions.HTTPError) and exc.response is not None:
        current_app.logger.error(f'OJ HTTP {exc.response.status_code}: {exc.response.text[:500]}')
    else:
        current_app.logger.error(f'OJ service error: {exc}')
    return jsonify({'error': 'Code execution service is temporarily unavailable'}), 503


@submissions_bp.route('/run', methods=['POST'])
@jwt_required()
@require_role('student', 'teacher')
def run_code(current_user):
    """Run code against sample test cases (no save)
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [assignment_id, code, language]
          properties:
            assignment_id: { type: integer }
            code: { type: string }
            language: { type: string, enum: [cpp, java, python] }
    responses: { 200: { description: Executed }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    aid = (data or {}).get('assignment_id')
    contest_id = (data or {}).get('contest_id')
    assignment = db.session.get(Assignment, aid) if aid else None
    err, _ = _validate_submission_data(data, assignment, current_user, contest_id=contest_id)
    if err:
        return err

    samples = TestCase.query.filter_by(assignment_id=aid, is_sample=True).order_by(TestCase.id).all()
    if not samples:
        return jsonify({'error': 'No sample test cases available'}), 400

    try:
        oj_resp = _call_oj(data['code'], data['language'], samples, assignment.memory_limit)
    except (http_requests.exceptions.RequestException, ValueError, KeyError) as e:
        return _oj_unavailable_response(e)

    if oj_resp.get('compilationError'):
        return jsonify({'error': 'Compilation Error', 'details': oj_resp['compilationError']}), 400

    results = oj_resp.get('results', [])
    if len(results) != len(samples):
        current_app.logger.error(f"Mismatch: Expected {len(samples)}, got {len(results)}")
        return jsonify({'error': 'Unexpected result from execution service — please try again'}), 502

    passed = sum(1 for r in results if r.get('verdict') == 'Accepted')
    formatted = [{'test_case_id': tc.id, 'input': tc.input, 'expected_output': tc.expected_output,
                   'actual_output': r.get('output'), 'verdict': r.get('verdict', 'Unknown'),
                   'execution_time': r.get('execution_time'), 'memory_used': r.get('memory_used'),
                   'error_message': r.get('error')} for tc, r in zip(samples, results)]
    return jsonify({'message': 'Code executed successfully', 'results': formatted,
                    'summary': {'total_test_cases': len(samples), 'passed': passed,
                                'failed': len(samples) - passed}}), 200


@submissions_bp.route('/submit', methods=['POST'])
@jwt_required()
@require_role('student')
def submit_code(current_user):
    """Submit code (runs all tests, saves)
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [assignment_id, code, language]
          properties:
            assignment_id: { type: integer }
            code: { type: string }
            language: { type: string, enum: [cpp, java, python] }
    responses: { 201: { description: Submitted }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    aid = (data or {}).get('assignment_id')
    assignment = db.session.get(Assignment, aid) if aid else None
    err, _ = _validate_submission_data(data, assignment, current_user, check_attempts=True)
    if err:
        return err

    test_cases = TestCase.query.filter_by(assignment_id=aid).order_by(TestCase.id).all()
    if not test_cases:
        return jsonify({'error': 'No test cases found for this assignment'}), 500

    # Cap replay_log size (max 512 KB) to prevent abuse
    raw_replay = data.get('replay_log')
    if raw_replay and len(raw_replay) > 524288:
        raw_replay = raw_replay[:524288]

    submission = Submission(assignment_id=aid, student_id=current_user.id,
                            code=data['code'], language=data['language'],
                            replay_log=raw_replay)
    # Link to contest: use explicit contest_id if provided, else auto-detect
    try:
        from routes.contests import _find_active_contest, _is_eligible
        from models import Contest as _Contest, ContestProblem as _CP
        from datetime import datetime as _dt
        explicit_cid = data.get('contest_id')
        if explicit_cid:
            # Submission cooldown: 5 seconds between contest submissions
            last_sub = Submission.query.filter_by(
                student_id=current_user.id, contest_id=int(explicit_cid)
            ).order_by(Submission.submitted_at.desc()).first()
            if last_sub:
                gap = (_dt.utcnow() - last_sub.submitted_at).total_seconds()
                if gap < 5:
                    return jsonify({'error': f'Please wait {int(5 - gap)}s before submitting again'}), 429
            c = db.session.get(_Contest, int(explicit_cid))
            if not c:
                return jsonify({'error': 'Contest not found'}), 404
            now = _dt.utcnow()
            if now < c.start_time:
                return jsonify({'error': 'Contest has not started yet'}), 403
            if now > c.end_time:
                return jsonify({'error': 'Contest has ended — submission rejected'}), 403
            # Verify this assignment is part of the contest
            cp = _CP.query.filter_by(contest_id=c.id, assignment_id=aid).first()
            if not cp:
                return jsonify({'error': 'Assignment is not part of this contest'}), 400
            # Verify student is eligible
            if not _is_eligible(c, current_user.id):
                return jsonify({'error': 'You are not eligible for this contest'}), 403
            submission.contest_id = c.id
        if not submission.contest_id:
            active_contest = _find_active_contest(aid, current_user.id)
            if active_contest:
                submission.contest_id = active_contest.id
    except Exception:
        pass
    try:
        db.session.add(submission)

        try:
            oj_resp = _call_oj(data['code'], data['language'], test_cases, assignment.memory_limit)
        except (http_requests.exceptions.RequestException, ValueError, KeyError) as e:
            db.session.rollback()
            return _oj_unavailable_response(e)

        # Re-check contest hasn't ended while OJ was executing (#18)
        if submission.contest_id:
            from models import Contest as _Contest2
            from datetime import datetime as _dt2
            c2 = db.session.get(_Contest2, submission.contest_id)
            if c2 and _dt2.utcnow() > c2.end_time:
                db.session.rollback()
                return jsonify({'error': 'Contest ended while your code was being judged — submission rejected'}), 403

        db.session.flush()

        total_pts = sum(tc.points for tc in test_cases)

        if oj_resp.get('compilationError'):
            submission.verdict = 'Compilation Error'
            submission.score = 0
            submission.total_points = total_pts
            db.session.commit()
            return jsonify({'message': 'Compilation Error',
                            'details': oj_resp['compilationError'],
                            'submission': submission.to_dict(include_code=True, include_results=False)}), 400

        results = oj_resp.get('results', [])
        if len(results) < len(test_cases):
            db.session.rollback()
            current_app.logger.error(f"Mismatch in submit: Expected {len(test_cases)}, got {len(results)}")
            return jsonify({'error': 'Unexpected result from execution service — please try again'}), 502
        earned, max_time, max_mem = 0, 0, 0
        verdict_counts = {}

        for tc, r in zip(test_cases, results):
            v = r.get('verdict', 'Unknown')
            et = r.get('execution_time', 0) or 0
            mu = r.get('memory_used', 0) or 0
            verdict_counts[v] = verdict_counts.get(v, 0) + 1
            max_time, max_mem = max(max_time, et), max(max_mem, mu)
            if v == 'Accepted':
                earned += tc.points
            db.session.add(SubmissionResult(
                submission_id=submission.id, test_case_id=tc.id,
                verdict=v, execution_time=et, memory_used=mu,
                output=r.get('output'), error_message=r.get('error')))

        if verdict_counts.get('Accepted', 0) == len(test_cases):
            overall = 'Accepted'
        else:
            overall = next((v for v in VERDICT_PRIORITY if v in verdict_counts), 'Unknown')

        submission.verdict = overall
        submission.score = earned
        submission.total_points = total_pts
        submission.execution_time = max_time
        submission.memory_used = max_mem
        db.session.commit()

        evt = {'submission_id': submission.id, 'assignment_id': aid,
               'verdict': overall, 'score': earned}
        socketio.emit('submission_received', {**evt, 'student_name': current_user.full_name},
                       room=f"classroom_{assignment.classroom_id}")
        socketio.emit('submission_received', evt, room=f"user_{current_user.id}")
        if submission.contest_id:
            socketio.emit('leaderboard_updated',
                          {'contest_id': submission.contest_id, 'student_id': current_user.id},
                          room=f"contest_{submission.contest_id}")

        return jsonify({'message': 'Code submitted successfully',
                        'submission': submission.to_dict(include_code=True, include_results=True)}), 201
    except Exception as e:
        db.session.rollback()
        current_app.logger.error(f'Submission error: {e}')
        return jsonify({'error': 'Submission failed — please try again'}), 500


@submissions_bp.route('/assignment/<int:assignment_id>/student/<int:student_id>', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_student_submissions_with_replay(current_user, assignment_id, student_id):
    """Get all submissions (with replay logs) for a student on an assignment — teacher only.
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
      - { in: path, name: student_id, type: integer, required: true }
    responses: { 200: { description: Submissions with replay logs } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment or assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Not found or access denied'}), 404
    student = db.session.get(User, student_id)
    if not student:
        return jsonify({'error': 'Student not found'}), 404
    subs = Submission.query.filter_by(
        assignment_id=assignment_id, student_id=student_id
    ).order_by(Submission.submitted_at.desc()).all()
    result = []
    for s in subs:
        d = s.to_dict(include_code=True)
        d['replay_log'] = s.replay_log  # raw JSON string, parsed client-side
        result.append(d)
    return jsonify({'submissions': result, 'student_name': student.full_name}), 200


@submissions_bp.route('/assignment/<int:assignment_id>', methods=['GET'])
@jwt_required()
def get_assignment_submissions(assignment_id):
    """Get submissions for an assignment
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Submissions list } }
    """
    cu = get_current_user()
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404

    if cu.role == 'teacher':
        if assignment.classroom.teacher_id != cu.id:
            return jsonify({'error': 'Access denied'}), 403
        subs = Submission.query.filter_by(assignment_id=assignment_id)\
            .order_by(Submission.submitted_at.desc()).all()
        result = [{**s.to_dict(), 'student_name': s.student.full_name,
                    'student_email': s.student.email} for s in subs]
    else:
        if not Enrollment.query.filter_by(classroom_id=assignment.classroom_id, student_id=cu.id).first():
            return jsonify({'error': 'Access denied'}), 403
        subs = Submission.query.filter_by(assignment_id=assignment_id, student_id=cu.id)\
            .order_by(Submission.submitted_at.desc()).all()
        result = [s.to_dict() for s in subs]
    return jsonify({'submissions': result}), 200


@submissions_bp.route('/<int:submission_id>', methods=['GET'])
@jwt_required()
def get_submission(submission_id):
    """Get detailed submission
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: submission_id, type: integer, required: true }
    responses: { 200: { description: Submission detail } }
    """
    cu = get_current_user()
    submission = db.session.get(Submission, submission_id)
    if not submission:
        return jsonify({'error': 'Submission not found'}), 404
    if cu.role == 'teacher':
        if submission.assignment.classroom.teacher_id != cu.id:
            return jsonify({'error': 'Access denied'}), 403
    elif submission.student_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403

    sd = submission.to_dict(include_code=True, include_results=True)
    # Include replay_log for teachers and for students viewing their own submissions
    if cu.role == 'teacher' or submission.student_id == cu.id:
        sd['replay_log'] = submission.replay_log
    for r in sd.get('results', []):
        tc = db.session.get(TestCase, r['test_case_id'])
        if tc:
            r['test_case_points'] = tc.points
            r['is_sample'] = tc.is_sample
            if cu.role == 'teacher' or tc.is_sample:
                r['input'] = tc.input
                r['expected_output'] = tc.expected_output
    return jsonify({'submission': sd}), 200


@submissions_bp.route('/student/me', methods=['GET'])
@jwt_required()
@require_role('student')
def get_my_submissions(current_user):
    """Get all my submissions
    ---
    tags: [Submissions]
    security: [{ Bearer: [] }]
    responses: { 200: { description: My submissions } }
    """
    subs = Submission.query.filter_by(student_id=current_user.id)\
        .order_by(Submission.submitted_at.desc()).all()
    result = [{**s.to_dict(), 'assignment_title': s.assignment.title,
               'classroom_name': s.assignment.classroom.name} for s in subs]
    return jsonify({'submissions': result}), 200
