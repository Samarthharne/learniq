# routes/contests.py
import json
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from datetime import datetime, timezone
from models import (db, Contest, ContestProblem, ContestBatch,
                    Classroom, Assignment, Enrollment, BatchStudent, Submission, User)
from extensions import socketio
from routes.utils import require_role, get_current_user


def _parse_dt(s: str) -> datetime:
    """Parse ISO 8601 datetime string (with or without timezone) to naive UTC datetime."""
    s = s.strip()
    if s.endswith('Z'):
        s = s[:-1] + '+00:00'
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt

contests_bp = Blueprint('contests', __name__, url_prefix='/api/contests')


# ── Eligibility helper ────────────────────────────────────────────────────────
def _is_eligible(contest, student_id):
    if contest.visibility == 'open':
        return True
    enrolled = Enrollment.query.filter_by(
        classroom_id=contest.classroom_id, student_id=student_id).first()
    if not enrolled:
        return False
    if contest.visibility == 'classroom':
        return True
    batch_ids = [cb.batch_id for cb in contest.batches]
    return BatchStudent.query.filter(
        BatchStudent.batch_id.in_(batch_ids),
        BatchStudent.student_id == student_id
    ).first() is not None


def _find_active_contest(assignment_id, student_id):
    """Return the running Contest that links this assignment and the student is eligible for."""
    now = datetime.utcnow()
    contests = (
        db.session.query(Contest)
        .join(ContestProblem, ContestProblem.contest_id == Contest.id)
        .filter(
            ContestProblem.assignment_id == assignment_id,
            Contest.start_time <= now,
            Contest.end_time >= now,
        )
        .all()
    )
    for contest in contests:
        if _is_eligible(contest, student_id):
            return contest
    return None


# ── POST /api/contests ────────────────────────────────────────────────────────
@contests_bp.route('', methods=['POST'])
@jwt_required()
@require_role('teacher')
def create_contest(current_user):
    """Create a new contest
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 201: { description: Contest created }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True) or {}
    classroom_id = data.get('classroom_id')
    title = data.get('title', '').strip()
    start_time_str = data.get('start_time')
    end_time_str = data.get('end_time')
    visibility = data.get('visibility', 'classroom')
    if visibility not in ('open', 'classroom', 'batches'):
        return jsonify({'error': "visibility must be 'open', 'classroom', or 'batches'"}), 400
    problem_assignments = data.get('problem_assignments', [])

    if not all([classroom_id, title, start_time_str, end_time_str]):
        return jsonify({'error': 'classroom_id, title, start_time, end_time are required'}), 400

    classroom = db.session.get(Classroom, classroom_id)
    if not classroom or classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Classroom not found or access denied'}), 403

    try:
        start_time = _parse_dt(start_time_str)
        end_time = _parse_dt(end_time_str)
    except (ValueError, AttributeError):
        return jsonify({'error': 'Invalid datetime format. Use ISO 8601.'}), 400

    if start_time >= end_time:
        return jsonify({'error': 'start_time must be before end_time'}), 400

    duration_secs = (end_time - start_time).total_seconds()
    if duration_secs < 60:
        return jsonify({'error': 'Contest must be at least 1 minute long'}), 400

    if not problem_assignments:
        return jsonify({'error': 'At least one problem is required'}), 400

    for pa in problem_assignments:
        aid = pa.get('assignment_id')
        a = db.session.get(Assignment, aid) if aid else None
        if not a or a.classroom_id != classroom_id:
            return jsonify({'error': f'Assignment {aid} not found in this classroom'}), 400

    contest = Contest(
        classroom_id=classroom_id,
        created_by=current_user.id,
        title=title,
        description=data.get('description', ''),
        start_time=start_time,
        end_time=end_time,
        visibility=visibility,
    )
    db.session.add(contest)
    db.session.flush()

    for order, pa in enumerate(problem_assignments, start=1):
        a = db.session.get(Assignment, pa['assignment_id'])
        default_pts = sum(tc.points for tc in a.test_cases) or 100
        pts = pa.get('points') or default_pts
        db.session.add(ContestProblem(
            contest_id=contest.id,
            assignment_id=pa['assignment_id'],
            problem_order=order,
            points=pts,
        ))

    if visibility == 'batches':
        for bid in (data.get('batch_ids') or []):
            db.session.add(ContestBatch(contest_id=contest.id, batch_id=bid))

    db.session.commit()
    socketio.emit('contest_created', contest.to_dict(), room=f"classroom_{classroom_id}")
    return jsonify({'contest': contest.to_dict()}), 201


# ── GET /api/contests/open ────────────────────────────────────────────────────
@contests_bp.route('/open', methods=['GET'])
@jwt_required()
def get_open_contests():
    """List all open-for-all contests
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: List of open contests } }
    """
    contests = Contest.query.filter_by(visibility='open')\
        .order_by(Contest.start_time.desc()).all()
    result = []
    for c in contests:
        d = c.to_dict()
        d['participant_count'] = db.session.query(Submission.student_id)\
            .filter_by(contest_id=c.id).distinct().count()
        result.append(d)
    return jsonify({'contests': result}), 200


# ── GET /api/contests/classroom/<classroom_id> ────────────────────────────────
@contests_bp.route('/classroom/<int:classroom_id>', methods=['GET'])
@jwt_required()
def get_contests_by_classroom(classroom_id):
    """List contests for a classroom
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: List of contests } }
    """
    cu = get_current_user()
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404

    if cu.role == 'teacher':
        if classroom.teacher_id != cu.id:
            return jsonify({'error': 'Access denied'}), 403
        contests = Contest.query.filter_by(classroom_id=classroom_id)\
            .order_by(Contest.start_time.desc()).all()
    else:
        if not Enrollment.query.filter_by(classroom_id=classroom_id, student_id=cu.id).first():
            return jsonify({'error': 'Not enrolled in this classroom'}), 403
        all_contests = Contest.query.filter_by(classroom_id=classroom_id)\
            .order_by(Contest.start_time.desc()).all()
        contests = [c for c in all_contests if _is_eligible(c, cu.id)]

    result = []
    for c in contests:
        d = c.to_dict()
        if c.visibility == 'open':
            eligible_ids = {
                row[0] for row in
                db.session.query(Submission.student_id).filter_by(contest_id=c.id).distinct().all()
            }
        else:
            enrolled_ids = [e.student_id for e in Enrollment.query.filter_by(classroom_id=classroom_id).all()]
            if c.visibility == 'batches':
                batch_ids = [cb.batch_id for cb in c.batches]
                eligible_ids = {
                    bs.student_id for bs in BatchStudent.query.filter(
                        BatchStudent.batch_id.in_(batch_ids),
                        BatchStudent.student_id.in_(enrolled_ids)
                    ).all()
                }
            else:
                eligible_ids = set(enrolled_ids)
        d['participant_count'] = len(eligible_ids)
        result.append(d)

    return jsonify({'contests': result}), 200


# ── GET /api/contests/<id> ────────────────────────────────────────────────────
@contests_bp.route('/<int:contest_id>', methods=['GET'])
@jwt_required()
def get_contest(contest_id):
    """Get full contest details
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Contest detail }, 403: { description: Not eligible } }
    """
    cu = get_current_user()
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404

    classroom = db.session.get(Classroom, contest.classroom_id)
    is_teacher = (cu.role == 'teacher' and classroom.teacher_id == cu.id)

    if not is_teacher:
        if not _is_eligible(contest, cu.id):
            return jsonify({'error': 'Not eligible for this contest'}), 403

    d = contest.to_dict()
    problems = []
    for cp in contest.problems:
        p = {
            'id': cp.id,
            'assignment_id': cp.assignment_id,
            'label': cp.label(),
            'problem_order': cp.problem_order,
            'points': cp.points,
            'title': cp.assignment.title,
        }
        if not is_teacher:
            best_sub = Submission.query.filter_by(
                assignment_id=cp.assignment_id,
                student_id=cu.id,
                contest_id=contest_id,
            ).order_by(Submission.score.desc()).first()
            p['best_score'] = best_sub.score if best_sub else 0
            p['attempts'] = Submission.query.filter_by(
                assignment_id=cp.assignment_id,
                student_id=cu.id,
                contest_id=contest_id,
            ).count()
            p['is_solved'] = best_sub is not None and best_sub.score == cp.points
        problems.append(p)

    d['problems'] = problems
    return jsonify({'contest': d}), 200


# ── PUT /api/contests/<id> ────────────────────────────────────────────────────
@contests_bp.route('/<int:contest_id>', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def update_contest(current_user, contest_id):
    """Update a contest (only if upcoming)
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Updated }, 403: { description: Forbidden } }
    """
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404
    classroom = db.session.get(Classroom, contest.classroom_id)
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    if contest.status != 'upcoming':
        return jsonify({'error': 'Can only edit upcoming contests'}), 400

    data = request.get_json(silent=True) or {}
    if 'title' in data:
        contest.title = data['title'].strip()
    if 'description' in data:
        contest.description = data['description']
    if 'start_time' in data:
        contest.start_time = _parse_dt(data['start_time'])
    if 'end_time' in data:
        contest.end_time = _parse_dt(data['end_time'])
    if 'visibility' in data:
        if data['visibility'] not in ('open', 'classroom', 'batches'):
            return jsonify({'error': "visibility must be 'open', 'classroom', or 'batches'"}), 400
        contest.visibility = data['visibility']
        if data['visibility'] == 'batches' and 'batch_ids' in data:
            ContestBatch.query.filter_by(contest_id=contest_id).delete()
            for bid in data['batch_ids']:
                db.session.add(ContestBatch(contest_id=contest_id, batch_id=bid))

    if 'problems' in data:
        ContestProblem.query.filter_by(contest_id=contest_id).delete()
        for order, pa in enumerate(data['problems'], start=1):
            a = db.session.get(Assignment, pa['assignment_id'])
            if not a or a.classroom_id != contest.classroom_id:
                continue
            default_pts = sum(tc.points for tc in a.test_cases) or 100
            pts = pa.get('points') or default_pts
            db.session.add(ContestProblem(
                contest_id=contest_id,
                assignment_id=pa['assignment_id'],
                problem_order=order,
                points=pts,
            ))

    db.session.commit()
    return jsonify({'contest': contest.to_dict()}), 200


# ── DELETE /api/contests/<id> ─────────────────────────────────────────────────
@contests_bp.route('/<int:contest_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def delete_contest(current_user, contest_id):
    """Delete a contest (only if upcoming)
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Deleted }, 403: { description: Forbidden } }
    """
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404
    classroom = db.session.get(Classroom, contest.classroom_id)
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    if contest.status != 'upcoming':
        return jsonify({'error': 'Can only delete upcoming contests'}), 400

    classroom_id = contest.classroom_id
    db.session.delete(contest)
    db.session.commit()
    socketio.emit('contest_deleted', {'contest_id': contest_id}, room=f"classroom_{classroom_id}")
    return jsonify({'message': 'Contest deleted'}), 200


# ── GET /api/contests/<id>/leaderboard ────────────────────────────────────────
@contests_bp.route('/<int:contest_id>/leaderboard', methods=['GET'])
@jwt_required()
def get_leaderboard(contest_id):
    """Get contest leaderboard
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Leaderboard } }
    """
    cu = get_current_user()
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404

    classroom = db.session.get(Classroom, contest.classroom_id)
    is_teacher = (cu.role == 'teacher' and classroom.teacher_id == cu.id)

    if not is_teacher and not _is_eligible(contest, cu.id):
        return jsonify({'error': 'Not eligible for this contest'}), 403

    if contest.visibility == 'open':
        eligible_ids = {
            row[0] for row in
            db.session.query(Submission.student_id).filter_by(contest_id=contest_id).distinct().all()
        }
    else:
        enrolled = Enrollment.query.filter_by(classroom_id=contest.classroom_id).all()
        enrolled_ids = [e.student_id for e in enrolled]
        if contest.visibility == 'batches':
            batch_ids = [cb.batch_id for cb in contest.batches]
            eligible_ids = {
                bs.student_id for bs in BatchStudent.query.filter(
                    BatchStudent.batch_id.in_(batch_ids),
                    BatchStudent.student_id.in_(enrolled_ids)
                ).all()
            }
        else:
            eligible_ids = set(enrolled_ids)

    students = User.query.filter(User.id.in_(eligible_ids)).all()
    student_map = {s.id: s for s in students}
    problems = contest.problems
    problem_assignment_ids = [cp.assignment_id for cp in problems]

    # ── Single bulk query: best score, attempt count, latest verdict, last AC time
    # per (student, assignment) for this contest ──────────────────────────────
    from sqlalchemy import func, case
    agg_rows = (
        db.session.query(
            Submission.student_id,
            Submission.assignment_id,
            func.count(Submission.id).label('attempts'),
            func.max(Submission.score).label('best_score'),
            func.max(
                case(
                    (Submission.verdict == 'Accepted', Submission.submitted_at),
                    else_=None,
                )
            ).label('last_ac_time'),
        )
        .filter(
            Submission.contest_id == contest_id,
            Submission.student_id.in_(eligible_ids),
            Submission.assignment_id.in_(problem_assignment_ids),
        )
        .group_by(Submission.student_id, Submission.assignment_id)
        .all()
    )

    # Also fetch latest verdict per (student, assignment) via a window / subquery
    latest_sub = (
        db.session.query(
            Submission.student_id,
            Submission.assignment_id,
            Submission.verdict,
        )
        .filter(
            Submission.contest_id == contest_id,
            Submission.student_id.in_(eligible_ids),
            Submission.assignment_id.in_(problem_assignment_ids),
        )
        .order_by(Submission.student_id, Submission.assignment_id, Submission.submitted_at.desc())
        .all()
    )
    latest_verdict_map = {}
    for row in latest_sub:
        key = (row.student_id, row.assignment_id)
        if key not in latest_verdict_map:
            latest_verdict_map[key] = row.verdict

    # Build lookup: (student_id, assignment_id) -> aggregate
    agg_map = {}
    for row in agg_rows:
        agg_map[(row.student_id, row.assignment_id)] = row

    rows = []
    for sid in eligible_ids:
        student = student_map.get(sid)
        if not student:
            continue
        total_score = 0
        total_possible = 0
        last_ac_time = None
        problem_stats = []

        for cp in problems:
            agg = agg_map.get((sid, cp.assignment_id))
            attempts = agg.attempts if agg else 0
            best_score = agg.best_score if agg else 0
            is_solved = best_score == cp.points and best_score > 0

            ac_time = agg.last_ac_time if agg else None
            if ac_time and (last_ac_time is None or ac_time > last_ac_time):
                last_ac_time = ac_time

            if attempts == 0:
                verdict = None
            elif is_solved:
                verdict = 'Accepted'
            else:
                verdict = latest_verdict_map.get((sid, cp.assignment_id))

            total_score += best_score
            total_possible += cp.points
            problem_stats.append({
                'label': cp.label(),
                'best_score': best_score,
                'max_points': cp.points,
                'attempts': attempts,
                'verdict': verdict,
                'is_solved': is_solved,
            })

        rows.append({
            'student_id': student.id,
            'student_name': student.full_name,
            'avatar_url': student.avatar_url,
            'total_score': total_score,
            'total_possible': total_possible,
            'problems': problem_stats,
            'last_accepted_at': last_ac_time.isoformat() if last_ac_time else None,
        })

    rows.sort(key=lambda r: (
        -r['total_score'],
        r['last_accepted_at'] or '9999-12-31T23:59:59',
    ))
    # Tied ranking: students with same score+time share a rank (#28)
    rank = 1
    for i, row in enumerate(rows):
        if i > 0:
            prev = rows[i - 1]
            if (prev['total_score'] != row['total_score'] or
                    prev['last_accepted_at'] != row['last_accepted_at']):
                rank = i + 1
        row['rank'] = rank

    # Pagination (#8)
    total_count = len(rows)
    page = max(1, request.args.get('page', 1, type=int))
    per_page = min(200, max(1, request.args.get('per_page', 100, type=int)))
    start_idx = (page - 1) * per_page
    paginated = rows[start_idx:start_idx + per_page]

    return jsonify({
        'leaderboard': paginated,
        'contest': contest.to_dict(),
        'pagination': {'page': page, 'per_page': per_page, 'total': total_count},
    }), 200


# ── GET /api/contests/<id>/student/<student_id>/submissions ──────────────────
@contests_bp.route('/<int:contest_id>/student/<int:student_id>/submissions', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_student_contest_submissions(current_user, contest_id, student_id):
    """Get all contest submissions for a specific student (teacher only, for replay viewer)
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Submissions with replay logs } }
    """
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404
    classroom = db.session.get(Classroom, contest.classroom_id)
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    subs = Submission.query.filter_by(
        student_id=student_id, contest_id=contest_id
    ).order_by(Submission.submitted_at.desc()).all()

    result = []
    for s in subs:
        d = s.to_dict(include_code=True)
        try:
            d['replay_log'] = json.loads(s.replay_log) if s.replay_log else None
        except (json.JSONDecodeError, TypeError):
            d['replay_log'] = None
        d['assignment_title'] = s.assignment.title
        result.append(d)
    return jsonify({'submissions': result}), 200


# ── POST /api/contests/<id>/problems ─────────────────────────────────────────
@contests_bp.route('/<int:contest_id>/problems', methods=['POST'])
@jwt_required()
@require_role('teacher')
def add_problem(current_user, contest_id):
    """Add a problem to a contest
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 201: { description: Problem added } }
    """
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404
    classroom = db.session.get(Classroom, contest.classroom_id)
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    if contest.status != 'upcoming':
        return jsonify({'error': 'Can only modify upcoming contests'}), 400

    data = request.get_json(silent=True) or {}
    aid = data.get('assignment_id')
    a = db.session.get(Assignment, aid) if aid else None
    if not a or a.classroom_id != contest.classroom_id:
        return jsonify({'error': 'Assignment not found in this classroom'}), 400

    existing = ContestProblem.query.filter_by(contest_id=contest_id, assignment_id=aid).first()
    if existing:
        return jsonify({'error': 'Problem already in contest'}), 400

    max_order = max((cp.problem_order for cp in contest.problems), default=0)
    default_pts = sum(tc.points for tc in a.test_cases) or 100
    pts = data.get('points') or default_pts
    cp = ContestProblem(
        contest_id=contest_id,
        assignment_id=aid,
        problem_order=max_order + 1,
        points=pts,
    )
    db.session.add(cp)
    db.session.commit()

    problems = [{'id': p.id, 'assignment_id': p.assignment_id, 'label': p.label(),
                 'problem_order': p.problem_order, 'points': p.points, 'title': p.assignment.title}
                for p in contest.problems]
    return jsonify({'problems': problems}), 201


# ── DELETE /api/contests/<id>/problems/<problem_id> ───────────────────────────
@contests_bp.route('/<int:contest_id>/problems/<int:problem_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def remove_problem(current_user, contest_id, problem_id):
    """Remove a problem from a contest
    ---
    tags: [Contests]
    security: [{ Bearer: [] }]
    responses: { 200: { description: Removed } }
    """
    contest = db.session.get(Contest, contest_id)
    if not contest:
        return jsonify({'error': 'Contest not found'}), 404
    classroom = db.session.get(Classroom, contest.classroom_id)
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    if contest.status != 'upcoming':
        return jsonify({'error': 'Can only modify upcoming contests'}), 400

    cp = db.session.get(ContestProblem, problem_id)
    if not cp or cp.contest_id != contest_id:
        return jsonify({'error': 'Problem not found'}), 404

    db.session.delete(cp)
    db.session.commit()
    return jsonify({'message': 'Problem removed'}), 200
