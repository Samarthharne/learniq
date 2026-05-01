# routes/analytics.py
from flask import Blueprint, request, jsonify, make_response
from flask_jwt_extended import jwt_required
from models import db, Classroom, Assignment, Submission, Enrollment, User
from sqlalchemy import func, desc
from routes.utils import require_role
import csv
from io import StringIO

analytics_bp = Blueprint('analytics', __name__, url_prefix='/api/analytics')


def _sanitize(val):
    if isinstance(val, str) and val and val[0] in ('=', '+', '-', '@', '\t', '\r'):
        return "'" + val
    return val


@analytics_bp.route('/classrooms/<int:classroom_id>/grades', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_classroom_grades(classroom_id, current_user):
    """Get classroom grades
    ---
    tags: [Analytics]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
      - { in: query, name: format, type: string, enum: [json, csv], default: json }
    responses: { 200: { description: Grades }, 404: { description: Not found } }
    """
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    assignments = Assignment.query.filter_by(classroom_id=classroom_id).order_by(Assignment.created_at).all()
    enrollments = Enrollment.query.filter_by(classroom_id=classroom_id).order_by(Enrollment.enrolled_at).all()
    grades_data = []

    for enr in enrollments:
        s = enr.student
        sd = {'student_id': s.id, 'student_name': s.full_name, 'student_email': s.email,
              'enrolled_at': enr.enrolled_at.isoformat(), 'assignments': []}
        total_score = total_possible = 0
        for a in assignments:
            best = Submission.query.filter_by(assignment_id=a.id, student_id=s.id)\
                .order_by(desc(Submission.score)).first()
            if best:
                sc, tp, v, sa = best.score, best.total_points, best.verdict, best.submitted_at.isoformat()
            else:
                sc, tp, v, sa = 0, sum(tc.points for tc in a.test_cases), 'Not Submitted', None
            sd['assignments'].append({'assignment_id': a.id, 'assignment_title': a.title,
                                       'score': sc, 'total_points': tp, 'verdict': v, 'submitted_at': sa})
            total_score += sc
            total_possible += tp
        sd['total_score'] = total_score
        sd['total_possible'] = total_possible
        sd['percentage'] = round(total_score / total_possible * 100, 2) if total_possible else 0
        grades_data.append(sd)

    if request.args.get('format', 'json').lower() == 'csv':
        if not assignments:
            return jsonify({'error': 'No assignments found in this classroom'}), 400
        buf = StringIO()
        w = csv.writer(buf)
        headers = ['Student Name', 'Email']
        for a in assignments:
            headers += [f'{a.title} (Score)', f'{a.title} (Total)']
        headers += ['Total Score', 'Total Possible', 'Percentage (%)']
        w.writerow(headers)
        for sd in grades_data:
            row = [_sanitize(sd['student_name']), _sanitize(sd['student_email'])]
            for ad in sd['assignments']:
                row += [ad['score'], ad['total_points']]
            row += [sd['total_score'], sd['total_possible'], sd['percentage']]
            w.writerow(row)
        buf.seek(0)
        resp = make_response(buf.getvalue())
        resp.headers['Content-Type'] = 'text/csv'
        resp.headers['Content-Disposition'] = f'attachment; filename=classroom_{classroom_id}_grades.csv'
        return resp

    return jsonify({'classroom': classroom.to_dict(), 'grades': grades_data,
                    'summary': {'total_students': len(grades_data), 'total_assignments': len(assignments)}}), 200


@analytics_bp.route('/students/<int:student_id>/report', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_student_report(student_id, current_user):
    """Get student performance report
    ---
    tags: [Analytics]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: student_id, type: integer, required: true }
      - { in: query, name: classroom_id, type: integer }
    responses: { 200: { description: Report }, 404: { description: Not found } }
    """
    student = db.session.get(User, student_id)
    if not student or student.role != 'student':
        return jsonify({'error': 'Student not found'}), 404

    cid = request.args.get('classroom_id', type=int)
    q = Submission.query.filter_by(student_id=student_id)

    if cid:
        cr = db.session.get(Classroom, cid)
        if not cr or cr.teacher_id != current_user.id:
            return jsonify({'error': 'Access denied'}), 403
        aids = [a.id for a in cr.assignments]
        q = q.filter(Submission.assignment_id.in_(aids))
    else:
        tcrs = Classroom.query.filter_by(teacher_id=current_user.id).all()
        aids, cids = [], []
        for c in tcrs:
            cids.append(c.id)
            aids.extend(a.id for a in c.assignments)
        if not aids:
            return jsonify({'error': 'No data available'}), 404
        if not Enrollment.query.filter(Enrollment.student_id == student_id,
                                        Enrollment.classroom_id.in_(cids)).first():
            return jsonify({'error': 'Student is not enrolled in any of your classrooms'}), 403
        q = q.filter(Submission.assignment_id.in_(aids))

    submissions = q.order_by(Submission.submitted_at.desc()).all()
    accepted_count = sum(1 for s in submissions if s.verdict == 'Accepted')

    perf = {}
    for s in submissions:
        a = s.assignment
        p = perf.setdefault(a.id, {'assignment_id': a.id, 'assignment_title': a.title,
            'classroom_name': a.classroom.name, 'best_score': 0, 'total_points': s.total_points,
            'attempts': 0, 'best_verdict': None, 'last_submitted': None})
        p['attempts'] += 1
        if s.score > p['best_score']:
            p['best_score'] = s.score
            p['best_verdict'] = s.verdict
        if not p['last_submitted'] or s.submitted_at > p['last_submitted']:
            p['last_submitted'] = s.submitted_at

    alist = list(perf.values())
    for it in alist:
        if it['last_submitted']:
            it['last_submitted'] = it['last_submitted'].isoformat()
        it['percentage'] = round(it['best_score'] / it['total_points'] * 100, 2) if it['total_points'] else 0

    ts = sum(i['best_score'] for i in alist)
    tp = sum(i['total_points'] for i in alist)
    vd = {}
    for s in submissions:
        vd[s.verdict] = vd.get(s.verdict, 0) + 1

    return jsonify({
        'student': student.to_dict(),
        'summary': {
            'total_submissions': len(submissions), 'total_assignments_attempted': len(alist),
            'accepted_count': accepted_count,
            'acceptance_rate': round(accepted_count / len(submissions) * 100, 2) if submissions else 0,
            'total_score': ts, 'total_possible': tp,
            'overall_percentage': round(ts / tp * 100, 2) if tp else 0},
        'verdict_distribution': vd,
        'assignment_performance': sorted(alist, key=lambda x: x['last_submitted'] or '', reverse=True),
        'recent_submissions': [{'submission_id': s.id, 'assignment_title': s.assignment.title,
            'verdict': s.verdict, 'score': s.score, 'total_points': s.total_points,
            'submitted_at': s.submitted_at.isoformat()} for s in submissions[:10]]
    }), 200


@analytics_bp.route('/classrooms/<int:classroom_id>/analytics', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_classroom_analytics(classroom_id, current_user):
    """Get classroom analytics
    ---
    tags: [Analytics]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: classroom_id, type: integer, required: true }
    responses: { 200: { description: Analytics }, 404: { description: Not found } }
    """
    classroom = db.session.get(Classroom, classroom_id)
    if not classroom:
        return jsonify({'error': 'Classroom not found'}), 404
    if classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    student_count = Enrollment.query.filter_by(classroom_id=classroom_id).count()
    assignment_count = Assignment.query.filter_by(classroom_id=classroom_id).count()
    aids = [a.id for a in classroom.assignments]

    if aids:
        total_subs = Submission.query.filter(Submission.assignment_id.in_(aids)).count()
        vc = db.session.query(Submission.verdict, func.count(Submission.id))\
            .filter(Submission.assignment_id.in_(aids)).group_by(Submission.verdict).all()
        vd = {v: c for v, c in vc}
        astats = []
        for a in classroom.assignments:
            sc = Submission.query.filter_by(assignment_id=a.id).count()
            us = db.session.query(func.count(func.distinct(Submission.student_id)))\
                .filter(Submission.assignment_id == a.id).scalar()
            ac = Submission.query.filter_by(assignment_id=a.id, verdict='Accepted').count()
            astats.append({'assignment_id': a.id, 'title': a.title, 'total_submissions': sc,
                           'unique_students': us, 'accepted_submissions': ac,
                           'acceptance_rate': round(ac / sc * 100, 2) if sc else 0})
    else:
        total_subs, vd, astats = 0, {}, []

    return jsonify({
        'classroom': classroom.to_dict(),
        'summary': {'total_students': student_count, 'total_assignments': assignment_count,
                     'total_submissions': total_subs},
        'verdict_distribution': vd, 'assignment_statistics': astats
    }), 200
