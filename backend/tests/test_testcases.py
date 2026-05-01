# tests/test_testcases.py
import pytest
from models import Assignment, db


class TestTestCaseCreation:
    def test_add_test_cases_success(self, client, auth_headers_teacher, test_assignment):
        resp = client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher,
            json={'test_cases': [{'input': '100 200', 'expected_output': '300', 'is_sample': True, 'points': 15},
                                  {'input': '-5 5', 'expected_output': '0', 'is_sample': False, 'points': 15}]})
        assert resp.status_code == 201 and len(resp.get_json()['test_cases']) == 2

    def test_add_test_cases_minimal(self, client, auth_headers_teacher, test_assignment):
        resp = client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher,
            json={'test_cases': [{'input': '1 1', 'expected_output': '2'}]})
        assert resp.status_code == 201
        tc = resp.get_json()['test_cases'][0]
        assert tc['is_sample'] == False and tc['points'] == 10

    def test_add_test_cases_missing_input(self, client, auth_headers_teacher, test_assignment):
        assert client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher,
            json={'test_cases': [{'expected_output': '5'}]}).status_code == 400

    def test_add_test_cases_missing_expected_output(self, client, auth_headers_teacher, test_assignment):
        assert client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher,
            json={'test_cases': [{'input': '5'}]}).status_code == 400

    def test_add_test_cases_empty_array(self, client, auth_headers_teacher, test_assignment):
        assert client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher,
            json={'test_cases': []}).status_code == 400

    def test_add_test_cases_assignment_not_found(self, client, auth_headers_teacher):
        assert client.post('/api/testcases/99999', headers=auth_headers_teacher,
            json={'test_cases': [{'input': '1', 'expected_output': '1'}]}).status_code == 404

    def test_add_test_cases_forbidden(self, client, auth_headers_teacher2, test_assignment):
        assert client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher2,
            json={'test_cases': [{'input': '1', 'expected_output': '1'}]}).status_code == 403

    def test_add_test_cases_student_forbidden(self, client, auth_headers_student, test_assignment):
        assert client.post(f'/api/testcases/{test_assignment.id}', headers=auth_headers_student,
            json={'test_cases': [{'input': '1', 'expected_output': '1'}]}).status_code == 403


class TestTestCaseRetrieval:
    def test_get_all_test_cases_teacher(self, client, auth_headers_teacher, test_assignment):
        a = db.session.get(Assignment, test_assignment.id)
        resp = client.get(f'/api/testcases/{a.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200
        d = resp.get_json()
        assert all(k in d for k in ('test_cases', 'total_count', 'sample_count', 'hidden_count'))
        assert d['total_count'] == len(a.test_cases)

    def test_get_sample_test_cases_student(self, client, auth_headers_student, test_assignment, test_enrollment):
        resp = client.get(f'/api/testcases/{test_assignment.id}/samples', headers=auth_headers_student)
        assert resp.status_code == 200
        assert all(tc['is_sample'] for tc in resp.get_json()['test_cases'])

    def test_get_sample_test_cases_teacher(self, client, auth_headers_teacher, test_assignment):
        assert client.get(f'/api/testcases/{test_assignment.id}/samples', headers=auth_headers_teacher).status_code == 200

    def test_get_test_cases_assignment_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/testcases/99999', headers=auth_headers_teacher).status_code == 404

    def test_get_test_cases_forbidden(self, client, auth_headers_teacher2, test_assignment):
        assert client.get(f'/api/testcases/{test_assignment.id}', headers=auth_headers_teacher2).status_code == 403

    def test_get_test_cases_student_forbidden(self, client, auth_headers_student, test_assignment):
        assert client.get(f'/api/testcases/{test_assignment.id}', headers=auth_headers_student).status_code == 403

    def test_get_sample_test_cases_not_enrolled(self, client, auth_headers_student2, test_assignment):
        assert client.get(f'/api/testcases/{test_assignment.id}/samples', headers=auth_headers_student2).status_code == 403


class TestTestCaseUpdate:
    def _tc(self, db, test_assignment):
        from models import TestCase
        tc = TestCase.query.filter_by(assignment_id=test_assignment.id).first()
        assert tc, "test_assignment fixture should create test cases"
        return tc

    def test_update_test_case_input(self, client, auth_headers_teacher, db, test_assignment):
        tc = self._tc(db, test_assignment)
        resp = client.put(f'/api/testcases/{tc.id}', headers=auth_headers_teacher, json={'input': 'Updated input'})
        assert resp.status_code == 200 and resp.get_json()['test_case']['input'] == 'Updated input'

    def test_update_test_case_expected_output(self, client, auth_headers_teacher, db, test_assignment):
        tc = self._tc(db, test_assignment)
        assert client.put(f'/api/testcases/{tc.id}', headers=auth_headers_teacher, json={'expected_output': 'Updated'}).status_code == 200

    def test_update_test_case_is_sample(self, client, auth_headers_teacher, db, test_assignment):
        tc = self._tc(db, test_assignment)
        original = tc.is_sample
        resp = client.put(f'/api/testcases/{tc.id}', headers=auth_headers_teacher, json={'is_sample': not original})
        assert resp.status_code == 200 and resp.get_json()['test_case']['is_sample'] == (not original)

    def test_update_test_case_points(self, client, auth_headers_teacher, db, test_assignment):
        tc = self._tc(db, test_assignment)
        resp = client.put(f'/api/testcases/{tc.id}', headers=auth_headers_teacher, json={'points': 25})
        assert resp.status_code == 200 and resp.get_json()['test_case']['points'] == 25

    def test_update_test_case_not_found(self, client, auth_headers_teacher):
        assert client.put('/api/testcases/99999', headers=auth_headers_teacher, json={'points': 20}).status_code == 404

    def test_update_test_case_forbidden(self, client, auth_headers_teacher2, db, test_assignment):
        tc = self._tc(db, test_assignment)
        assert client.put(f'/api/testcases/{tc.id}', headers=auth_headers_teacher2, json={'points': 99}).status_code == 403

    def test_update_test_case_student_forbidden(self, client, auth_headers_student, db, test_assignment):
        tc = self._tc(db, test_assignment)
        assert client.put(f'/api/testcases/{tc.id}', headers=auth_headers_student, json={'points': 99}).status_code == 403


class TestTestCaseDelete:
    def test_delete_test_case_success(self, client, auth_headers_teacher, db, test_teacher):
        from models import TestCase, Assignment, Classroom
        c = Classroom(name='Test', teacher_id=test_teacher.id)
        db.session.add(c); db.session.flush()
        a = Assignment(classroom_id=c.id, title='T', description='T', language='python', memory_limit=256)
        db.session.add(a); db.session.flush()
        tc = TestCase(assignment_id=a.id, input='Del', expected_output='Del', is_sample=False, points=5)
        db.session.add(tc); db.session.commit()
        tid = tc.id
        assert client.delete(f'/api/testcases/{tid}', headers=auth_headers_teacher).status_code == 200
        assert db.session.get(TestCase, tid) is None

    def test_delete_test_case_not_found(self, client, auth_headers_teacher):
        assert client.delete('/api/testcases/99999', headers=auth_headers_teacher).status_code == 404

    def test_delete_test_case_forbidden(self, client, auth_headers_teacher2, db, test_assignment):
        from models import TestCase
        tc = TestCase.query.filter_by(assignment_id=test_assignment.id).first()
        assert tc, "test_assignment fixture should create test cases"
        assert client.delete(f'/api/testcases/{tc.id}', headers=auth_headers_teacher2).status_code == 403

    def test_delete_test_case_student_forbidden(self, client, auth_headers_student, db, test_assignment):
        from models import TestCase
        tc = TestCase.query.filter_by(assignment_id=test_assignment.id).first()
        assert tc, "test_assignment fixture should create test cases"
        assert client.delete(f'/api/testcases/{tc.id}', headers=auth_headers_student).status_code == 403
