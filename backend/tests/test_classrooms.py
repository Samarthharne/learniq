# tests/test_classrooms.py
from models import Classroom, Batch


class TestClassroomCreation:
    def test_create_classroom_success(self, client, auth_headers_teacher):
        resp = client.post('/api/classrooms', headers=auth_headers_teacher,
            json={'name': 'Introduction to Python', 'description': 'Learn Python basics'})
        assert resp.status_code == 201
        d = resp.get_json()['classroom']
        assert d['name'] == 'Introduction to Python'

    def test_create_classroom_student_forbidden(self, client, auth_headers_student):
        assert client.post('/api/classrooms', headers=auth_headers_student, json={'name': 'Test'}).status_code == 403

    def test_create_classroom_missing_name(self, client, auth_headers_teacher):
        assert client.post('/api/classrooms', headers=auth_headers_teacher, json={'description': 'No name'}).status_code == 400

    def test_create_classroom_empty_name(self, client, auth_headers_teacher):
        assert client.post('/api/classrooms', headers=auth_headers_teacher, json={'name': '   '}).status_code == 400

    def test_create_classroom_without_auth(self, client):
        assert client.post('/api/classrooms', json={'name': 'Test'}).status_code == 401


class TestClassroomRetrieval:
    def test_get_classrooms_teacher(self, client, auth_headers_teacher, test_classroom):
        resp = client.get('/api/classrooms', headers=auth_headers_teacher)
        assert resp.status_code == 200
        cs = resp.get_json()['classrooms']
        assert len(cs) >= 1 and cs[0]['id'] == test_classroom.id and 'student_count' in cs[0]

    def test_get_classrooms_student_enrolled(self, client, auth_headers_student, test_classroom, test_enrollment):
        resp = client.get('/api/classrooms', headers=auth_headers_student)
        assert resp.status_code == 200 and resp.get_json()['classrooms'][0]['id'] == test_classroom.id

    def test_get_classroom_details_teacher(self, client, auth_headers_teacher, test_classroom):
        resp = client.get(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200
        assert resp.get_json()['classroom']['id'] == test_classroom.id

    def test_get_classroom_details_student_enrolled(self, client, auth_headers_student, test_classroom, test_enrollment):
        assert client.get(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_student).status_code == 200

    def test_get_classroom_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/classrooms/99999', headers=auth_headers_teacher).status_code == 404

    def test_get_classroom_forbidden_teacher(self, client, auth_headers_teacher2, test_classroom):
        assert client.get(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher2).status_code == 403

    def test_get_classroom_forbidden_student_not_enrolled(self, client, auth_headers_student2, test_classroom):
        assert client.get(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_student2).status_code == 403


class TestClassroomEnrollment:
    """Enrollment happens through /api/batches/join with batch join codes."""

    def test_join_classroom_via_batch(self, client, auth_headers_student, test_batch, app):
        with app.app_context():
            b = Batch.query.get(test_batch.id)
            resp = client.post('/api/batches/join', headers=auth_headers_student,
                json={'join_code': b.join_code})
            assert resp.status_code == 200

    def test_join_classroom_invalid_code(self, client, auth_headers_student):
        assert client.post('/api/batches/join', headers=auth_headers_student, json={'join_code': 'INVALID'}).status_code == 404

    def test_join_classroom_missing_code(self, client, auth_headers_student):
        assert client.post('/api/batches/join', headers=auth_headers_student, json={}).status_code == 400


class TestClassroomStudents:
    def test_get_classroom_students_teacher(self, client, auth_headers_teacher, test_classroom, test_enrollment):
        resp = client.get(f'/api/classrooms/{test_classroom.id}/students', headers=auth_headers_teacher)
        assert resp.status_code == 200
        assert len(resp.get_json()['students']) >= 1 and 'enrolled_at' in resp.get_json()['students'][0]

    def test_get_classroom_students_forbidden_other_teacher(self, client, auth_headers_teacher2, test_classroom):
        assert client.get(f'/api/classrooms/{test_classroom.id}/students', headers=auth_headers_teacher2).status_code == 403

    def test_get_classroom_students_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.get(f'/api/classrooms/{test_classroom.id}/students', headers=auth_headers_student).status_code == 403


class TestClassroomUpdate:
    def test_update_classroom_name(self, client, auth_headers_teacher, test_classroom, db):
        resp = client.put(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher, json={'name': 'Updated Name'})
        assert resp.status_code == 200 and resp.get_json()['classroom']['name'] == 'Updated Name'

    def test_update_classroom_description(self, client, auth_headers_teacher, test_classroom):
        resp = client.put(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher, json={'description': 'Updated'})
        assert resp.status_code == 200 and resp.get_json()['classroom']['description'] == 'Updated'

    def test_update_classroom_forbidden(self, client, auth_headers_teacher2, test_classroom):
        assert client.put(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher2, json={'name': 'X'}).status_code == 403

    def test_update_classroom_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.put(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_student, json={'name': 'X'}).status_code == 403


class TestClassroomDelete:
    def test_delete_classroom_success(self, client, auth_headers_teacher, db, test_teacher):
        c = Classroom(name='To Delete', teacher_id=test_teacher.id)
        db.session.add(c); db.session.commit()
        cid = c.id
        assert client.delete(f'/api/classrooms/{cid}', headers=auth_headers_teacher).status_code == 200
        assert db.session.get(Classroom, cid) is None

    def test_delete_classroom_forbidden(self, client, auth_headers_teacher2, test_classroom):
        assert client.delete(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_teacher2).status_code == 403

    def test_delete_classroom_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.delete(f'/api/classrooms/{test_classroom.id}', headers=auth_headers_student).status_code == 403
