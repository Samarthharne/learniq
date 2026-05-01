# routes/testcases.py
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, TestCase, Assignment, Enrollment, User
from routes.utils import require_role, get_current_user

testcases_bp = Blueprint('testcases', __name__, url_prefix='/api/testcases')


@testcases_bp.route('/<int:assignment_id>', methods=['POST'])
@jwt_required()
@require_role('teacher')
def add_test_cases(assignment_id, current_user):
    """Add test cases
    ---
    tags: [Test Cases]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
      - in: body
        name: body
        required: true
        schema: { type: object, required: [test_cases], properties: { test_cases: { type: array, items: { type: object } } } }
    responses: { 201: { description: Added }, 400: { description: Invalid } }
    """
    data = request.get_json(silent=True)
    if not data or not isinstance(data.get('test_cases'), list) or not data['test_cases']:
        return jsonify({'error': 'Non-empty test_cases array is required'}), 400
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403

    added = []
    try:
        for tc in data['test_cases']:
            if 'input' not in tc or 'expected_output' not in tc:
                raise ValueError('Each test case must have input and expected_output')
            t = TestCase(assignment_id=assignment_id, input=tc['input'],
                         expected_output=tc['expected_output'],
                         is_sample=tc.get('is_sample', False), points=tc.get('points', 10))
            db.session.add(t)
            added.append(t)
        db.session.commit()
        return jsonify({'message': f'{len(added)} test case(s) added successfully',
                        'test_cases': [t.to_dict() for t in added]}), 201
    except ValueError as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to add test cases'}), 500


@testcases_bp.route('/<int:assignment_id>', methods=['GET'])
@jwt_required()
@require_role('teacher')
def get_all_test_cases(assignment_id, current_user):
    """Get all test cases (teachers)
    ---
    tags: [Test Cases]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Test case list } }
    """
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    tcs = TestCase.query.filter_by(assignment_id=assignment_id).order_by(TestCase.id).all()
    sample = sum(1 for t in tcs if t.is_sample)
    return jsonify({'test_cases': [t.to_dict() for t in tcs], 'total_count': len(tcs),
                    'sample_count': sample, 'hidden_count': len(tcs) - sample}), 200


@testcases_bp.route('/<int:assignment_id>/samples', methods=['GET'])
@jwt_required()
def get_sample_test_cases(assignment_id):
    """Get sample test cases (students)
    ---
    tags: [Test Cases]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: assignment_id, type: integer, required: true }
    responses: { 200: { description: Sample test cases } }
    """
    cu = get_current_user()
    assignment = db.session.get(Assignment, assignment_id)
    if not assignment:
        return jsonify({'error': 'Assignment not found'}), 404
    if cu.role == 'teacher' and assignment.classroom.teacher_id != cu.id:
        return jsonify({'error': 'Access denied'}), 403
    if cu.role == 'student' and not Enrollment.query.filter_by(
            classroom_id=assignment.classroom_id, student_id=cu.id).first():
        return jsonify({'error': 'Access denied'}), 403
    samples = TestCase.query.filter_by(assignment_id=assignment_id, is_sample=True).order_by(TestCase.id).all()
    return jsonify({'test_cases': [t.to_dict() for t in samples], 'count': len(samples)}), 200


@testcases_bp.route('/<int:testcase_id>', methods=['PUT'])
@jwt_required()
@require_role('teacher')
def update_test_case(testcase_id, current_user):
    """Update a test case
    ---
    tags: [Test Cases]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: testcase_id, type: integer, required: true }
      - in: body
        name: body
        schema: { type: object, properties: { input: { type: string }, expected_output: { type: string }, is_sample: { type: boolean }, points: { type: integer } } }
    responses: { 200: { description: Updated } }
    """
    tc = db.session.get(TestCase, testcase_id)
    if not tc:
        return jsonify({'error': 'Test case not found'}), 404
    if tc.assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'error': 'Request body must be valid JSON'}), 400
    for field in ('input', 'expected_output', 'is_sample', 'points'):
        if field in data:
            setattr(tc, field, data[field])
    try:
        db.session.commit()
        return jsonify({'message': 'Test case updated successfully', 'test_case': tc.to_dict()}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to update test case'}), 500


@testcases_bp.route('/<int:testcase_id>', methods=['DELETE'])
@jwt_required()
@require_role('teacher')
def delete_test_case(testcase_id, current_user):
    """Delete a test case
    ---
    tags: [Test Cases]
    security: [{ Bearer: [] }]
    parameters:
      - { in: path, name: testcase_id, type: integer, required: true }
    responses: { 200: { description: Deleted } }
    """
    tc = db.session.get(TestCase, testcase_id)
    if not tc:
        return jsonify({'error': 'Test case not found'}), 404
    if tc.assignment.classroom.teacher_id != current_user.id:
        return jsonify({'error': 'Access denied'}), 403
    try:
        db.session.delete(tc)
        db.session.commit()
        return jsonify({'message': 'Test case deleted successfully'}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to delete test case'}), 500
