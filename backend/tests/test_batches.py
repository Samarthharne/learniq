# tests/test_batches.py

class TestBatchCreation:
    def test_create_batch_success(self, client, auth_headers_teacher, test_classroom):
        resp = client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher,
            json={'name': 'Monday Morning', 'description': '10-12 batch'})
        assert resp.status_code == 201
        d = resp.get_json()['batch']
        assert d['name'] == 'Monday Morning' and 'student_count' in d

    def test_create_batch_minimal(self, client, auth_headers_teacher, test_classroom):
        assert client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher,
            json={'name': 'Test Batch'}).status_code == 201

    def test_create_batch_missing_name(self, client, auth_headers_teacher, test_classroom):
        assert client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher,
            json={'description': 'No name'}).status_code == 400

    def test_create_batch_empty_name(self, client, auth_headers_teacher, test_classroom):
        assert client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher,
            json={'name': '   '}).status_code == 400

    def test_create_batch_classroom_not_found(self, client, auth_headers_teacher):
        assert client.post('/api/batches/classrooms/99999', headers=auth_headers_teacher,
            json={'name': 'X'}).status_code == 404

    def test_create_batch_forbidden_other_teacher(self, client, auth_headers_teacher2, test_classroom):
        assert client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher2,
            json={'name': 'X'}).status_code == 403

    def test_create_batch_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.post(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_student,
            json={'name': 'X'}).status_code == 403


class TestBatchRetrieval:
    def test_get_batches_teacher(self, client, auth_headers_teacher, test_classroom, test_batch):
        resp = client.get(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200 and len(resp.get_json()['batches']) >= 1

    def test_get_batches_student_enrolled(self, client, auth_headers_student, test_classroom, test_enrollment):
        assert client.get(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_student).status_code == 200

    def test_get_batches_classroom_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/batches/classrooms/99999', headers=auth_headers_teacher).status_code == 404

    def test_get_batches_forbidden_other_teacher(self, client, auth_headers_teacher2, test_classroom):
        assert client.get(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_teacher2).status_code == 403

    def test_get_batches_student_not_enrolled(self, client, auth_headers_student2, test_classroom):
        assert client.get(f'/api/batches/classrooms/{test_classroom.id}', headers=auth_headers_student2).status_code == 403


class TestBatchStudentAssignment:
    def test_assign_students_success(self, client, auth_headers_teacher, test_batch, test_student, test_enrollment):
        resp = client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher,
            json={'student_ids': [test_student.id]})
        assert resp.status_code == 200 and len(resp.get_json()['students']) >= 1

    def test_assign_multiple_students(self, client, auth_headers_teacher, test_batch, test_enrollment, db):
        from models import User, Enrollment
        s2 = User(email='student3@test.com', full_name='Student Three', role='student')
        s2.set_password('Password123')
        db.session.add(s2); db.session.flush()
        db.session.add(Enrollment(classroom_id=test_batch.classroom_id, student_id=s2.id))
        db.session.commit()
        resp = client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher,
            json={'student_ids': [test_enrollment.student_id, s2.id]})
        assert resp.status_code == 200 and len(resp.get_json()['students']) >= 2

    def test_assign_students_not_enrolled(self, client, auth_headers_teacher, test_batch, test_student2):
        resp = client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher,
            json={'student_ids': [test_student2.id]})
        assert resp.status_code == 400 and 'not enrolled' in resp.get_json()['error'].lower()

    def test_assign_students_missing_field(self, client, auth_headers_teacher, test_batch):
        assert client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher, json={}).status_code == 400

    def test_assign_students_batch_not_found(self, client, auth_headers_teacher):
        assert client.put('/api/batches/99999/assign', headers=auth_headers_teacher, json={'student_ids': [1]}).status_code == 404

    def test_assign_students_forbidden(self, client, auth_headers_teacher2, test_batch):
        assert client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher2, json={'student_ids': [1]}).status_code == 403

    def test_assign_students_duplicate(self, client, auth_headers_teacher, test_batch, test_student, test_enrollment):
        client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher,
            json={'student_ids': [test_student.id]})
        assert client.put(f'/api/batches/{test_batch.id}/assign', headers=auth_headers_teacher,
            json={'student_ids': [test_student.id]}).status_code == 200


class TestBatchStudents:
    def test_get_batch_students(self, client, auth_headers_teacher, test_batch, db, test_student, test_enrollment):
        from models import BatchStudent
        db.session.add(BatchStudent(batch_id=test_batch.id, student_id=test_student.id)); db.session.commit()
        resp = client.get(f'/api/batches/{test_batch.id}/students', headers=auth_headers_teacher)
        assert resp.status_code == 200 and len(resp.get_json()['students']) >= 1

    def test_get_batch_students_forbidden(self, client, auth_headers_teacher2, test_batch):
        assert client.get(f'/api/batches/{test_batch.id}/students', headers=auth_headers_teacher2).status_code == 403

    def test_get_batch_students_student_forbidden(self, client, auth_headers_student, test_batch):
        assert client.get(f'/api/batches/{test_batch.id}/students', headers=auth_headers_student).status_code == 403


class TestBatchUpdate:
    def test_update_batch_name(self, client, auth_headers_teacher, test_batch, db):
        resp = client.put(f'/api/batches/{test_batch.id}', headers=auth_headers_teacher, json={'name': 'Updated'})
        assert resp.status_code == 200 and resp.get_json()['batch']['name'] == 'Updated'

    def test_update_batch_description(self, client, auth_headers_teacher, test_batch):
        assert client.put(f'/api/batches/{test_batch.id}', headers=auth_headers_teacher, json={'description': 'New'}).status_code == 200

    def test_update_batch_forbidden(self, client, auth_headers_teacher2, test_batch):
        assert client.put(f'/api/batches/{test_batch.id}', headers=auth_headers_teacher2, json={'name': 'X'}).status_code == 403

    def test_update_batch_student_forbidden(self, client, auth_headers_student, test_batch):
        assert client.put(f'/api/batches/{test_batch.id}', headers=auth_headers_student, json={'name': 'X'}).status_code == 403


class TestBatchDelete:
    def test_delete_batch_success(self, client, auth_headers_teacher, db, test_teacher):
        from models import Batch, Classroom
        c = Classroom(name='Test', teacher_id=test_teacher.id)
        db.session.add(c); db.session.flush()
        b = Batch(classroom_id=c.id, name='To Delete', description='Test', join_code=Batch.generate_join_code())
        db.session.add(b); db.session.commit()
        bid = b.id
        assert client.delete(f'/api/batches/{bid}', headers=auth_headers_teacher).status_code == 200
        assert db.session.get(Batch, bid) is None

    def test_delete_batch_forbidden(self, client, auth_headers_teacher2, test_batch):
        assert client.delete(f'/api/batches/{test_batch.id}', headers=auth_headers_teacher2).status_code == 403

    def test_delete_batch_student_forbidden(self, client, auth_headers_student, test_batch):
        assert client.delete(f'/api/batches/{test_batch.id}', headers=auth_headers_student).status_code == 403


class TestBatchAssignments:
    def test_get_batch_assignments_teacher(self, client, auth_headers_teacher, test_batch):
        resp = client.get(f'/api/batches/{test_batch.id}/assignments', headers=auth_headers_teacher)
        assert resp.status_code == 200 and 'assignments' in resp.get_json()

    def test_get_batch_assignments_student_in_batch(self, client, auth_headers_student, test_batch, db, test_student):
        from models import BatchStudent
        db.session.add(BatchStudent(batch_id=test_batch.id, student_id=test_student.id)); db.session.commit()
        assert client.get(f'/api/batches/{test_batch.id}/assignments', headers=auth_headers_student).status_code == 200

    def test_get_batch_assignments_student_not_in_batch(self, client, auth_headers_student, test_batch):
        assert client.get(f'/api/batches/{test_batch.id}/assignments', headers=auth_headers_student).status_code == 403
