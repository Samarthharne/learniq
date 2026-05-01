# tests/test_assignments.py
from datetime import datetime, timedelta
from models import db, Assignment

TC = [{'input': '5 3', 'expected_output': '8', 'is_sample': True, 'points': 10},
      {'input': '10 20', 'expected_output': '30', 'is_sample': False, 'points': 10}]
TC1 = [{'input': '1', 'expected_output': '1', 'is_sample': True, 'points': 10}]


class TestAssignmentCreation:
    def test_create_assignment_success(self, client, auth_headers_teacher, test_classroom):
        resp = client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'Sum of Two Numbers',
                  'description': 'Add two numbers', 'language': 'python', 'memory_limit': 256, 'test_cases': TC})
        assert resp.status_code == 201
        d = resp.get_json()['assignment']
        assert d['title'] == 'Sum of Two Numbers' and len(d['test_cases']) == 2

    def test_create_assignment_with_hints(self, client, auth_headers_teacher, test_classroom):
        resp = client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'Test', 'description': 'Test',
                  'language': 'python', 'hints': ['Hint 1', 'Hint 2'], 'test_cases': TC1})
        assert resp.status_code == 201 and resp.get_json()['assignment']['hints'] == ['Hint 1', 'Hint 2']

    def test_create_assignment_with_template_code(self, client, auth_headers_teacher, test_classroom):
        tmpl = {'python': 'def solve():\n    pass', 'cpp': 'int main(){}', 'java': 'public class Main{}'}
        resp = client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'Test', 'description': 'Test',
                  'language': 'python', 'template_code': tmpl, 'test_cases': TC1})
        assert resp.status_code == 201 and resp.get_json()['assignment']['template_code'] == tmpl

    def test_create_assignment_with_due_date(self, client, auth_headers_teacher, test_classroom):
        due = (datetime.utcnow() + timedelta(days=30)).isoformat() + 'Z'
        resp = client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'Test', 'description': 'Test',
                  'language': 'python', 'due_date': due, 'test_cases': TC1})
        assert resp.status_code == 201 and resp.get_json()['assignment']['due_date'] is not None

    def test_create_assignment_missing_fields(self, client, auth_headers_teacher):
        assert client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': 1, 'title': 'Test'}).status_code == 400

    def test_create_assignment_invalid_language(self, client, auth_headers_teacher, test_classroom):
        assert client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'T', 'description': 'T',
                  'language': 'javascript', 'test_cases': TC1}).status_code == 400

    def test_create_assignment_no_test_cases(self, client, auth_headers_teacher, test_classroom):
        assert client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': test_classroom.id, 'title': 'T', 'description': 'T',
                  'language': 'python', 'test_cases': []}).status_code == 400

    def test_create_assignment_invalid_classroom(self, client, auth_headers_teacher):
        assert client.post('/api/assignments', headers=auth_headers_teacher,
            json={'classroom_id': 99999, 'title': 'T', 'description': 'T',
                  'language': 'python', 'test_cases': TC1}).status_code == 403

    def test_create_assignment_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.post('/api/assignments', headers=auth_headers_student,
            json={'classroom_id': test_classroom.id, 'title': 'T', 'description': 'T',
                  'language': 'python', 'test_cases': TC1}).status_code == 403


class TestAssignmentRetrieval:
    def test_get_classroom_assignments_teacher(self, client, auth_headers_teacher, test_classroom, test_assignment):
        resp = client.get(f'/api/assignments/classroom/{test_classroom.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200
        assert len(resp.get_json()['assignments']) >= 1 and 'test_case_count' in resp.get_json()['assignments'][0]

    def test_get_classroom_assignments_student(self, client, auth_headers_student, test_classroom, test_assignment, test_enrollment):
        assert client.get(f'/api/assignments/classroom/{test_classroom.id}', headers=auth_headers_student).status_code == 200

    def test_get_classroom_assignments_not_enrolled(self, client, auth_headers_student2, test_classroom):
        assert client.get(f'/api/assignments/classroom/{test_classroom.id}', headers=auth_headers_student2).status_code == 403

    def test_get_assignment_details_teacher(self, client, auth_headers_teacher, test_assignment):
        a = db.session.get(Assignment, test_assignment.id)
        resp = client.get(f'/api/assignments/{a.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200 and len(resp.get_json()['assignment']['test_cases']) == len(a.test_cases)

    def test_get_assignment_details_student(self, client, auth_headers_student, test_assignment, test_enrollment):
        resp = client.get(f'/api/assignments/{test_assignment.id}', headers=auth_headers_student)
        assert resp.status_code == 200
        assert all(tc['is_sample'] for tc in resp.get_json()['assignment']['test_cases'])

    def test_get_assignment_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/assignments/99999', headers=auth_headers_teacher).status_code == 404


class TestAssignmentUpdate:
    def test_update_assignment_title(self, client, auth_headers_teacher, test_assignment, db):
        resp = client.put(f'/api/assignments/{test_assignment.id}', headers=auth_headers_teacher,
            json={'title': 'Updated Title'})
        assert resp.status_code == 200 and resp.get_json()['assignment']['title'] == 'Updated Title'

    def test_update_assignment_description(self, client, auth_headers_teacher, test_assignment):
        assert client.put(f'/api/assignments/{test_assignment.id}', headers=auth_headers_teacher,
            json={'description': 'Updated'}).status_code == 200

    def test_update_assignment_due_date(self, client, auth_headers_teacher, test_assignment):
        assert client.put(f'/api/assignments/{test_assignment.id}', headers=auth_headers_teacher,
            json={'due_date': (datetime.utcnow() + timedelta(days=14)).isoformat()}).status_code == 200

    def test_update_assignment_forbidden(self, client, auth_headers_teacher2, test_assignment):
        assert client.put(f'/api/assignments/{test_assignment.id}', headers=auth_headers_teacher2,
            json={'title': 'X'}).status_code == 403

    def test_update_assignment_student_forbidden(self, client, auth_headers_student, test_assignment):
        assert client.put(f'/api/assignments/{test_assignment.id}', headers=auth_headers_student,
            json={'title': 'X'}).status_code == 403


class TestAssignmentDelete:
    def test_delete_assignment_success(self, client, auth_headers_teacher, db, test_teacher):
        from models import Assignment, TestCase, Classroom
        c = Classroom(name='Test', teacher_id=test_teacher.id)
        db.session.add(c); db.session.flush()
        a = Assignment(classroom_id=c.id, title='To Delete', description='T', language='python', memory_limit=256)
        db.session.add(a); db.session.flush()
        db.session.add(TestCase(assignment_id=a.id, input='1', expected_output='1', is_sample=True, points=10))
        db.session.commit()
        aid = a.id
        assert client.delete(f'/api/assignments/{aid}', headers=auth_headers_teacher).status_code == 200
        assert db.session.get(Assignment, aid) is None

    def test_delete_assignment_forbidden(self, client, auth_headers_teacher2, test_assignment):
        assert client.delete(f'/api/assignments/{test_assignment.id}', headers=auth_headers_teacher2).status_code == 403

    def test_delete_assignment_student_forbidden(self, client, auth_headers_student, test_assignment):
        assert client.delete(f'/api/assignments/{test_assignment.id}', headers=auth_headers_student).status_code == 403
