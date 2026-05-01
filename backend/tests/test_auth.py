# tests/test_auth.py
from models import User


class TestAuthRegistration:
    def test_register_teacher_success(self, client):
        resp = client.post('/api/auth/register', json={'email': 'teacher@example.com',
            'password': 'Password123', 'full_name': 'Test Teacher', 'role': 'teacher'})
        assert resp.status_code == 201
        d = resp.get_json()
        assert 'token' in d and d['user']['email'] == 'teacher@example.com' and d['user']['role'] == 'teacher'

    def test_register_student_success(self, client):
        resp = client.post('/api/auth/register', json={'email': 'student@example.com',
            'password': 'Password123', 'full_name': 'Test Student', 'role': 'student'})
        assert resp.status_code == 201 and 'token' in resp.get_json()

    def test_register_missing_fields(self, client):
        resp = client.post('/api/auth/register', json={'email': 'test@test.com', 'password': 'Password123'})
        assert resp.status_code == 400 and 'error' in resp.get_json()

    def test_register_invalid_email(self, client):
        resp = client.post('/api/auth/register', json={'email': 'invalid-email',
            'password': 'Password123', 'full_name': 'Test', 'role': 'student'})
        assert resp.status_code == 400

    def test_register_short_password(self, client):
        resp = client.post('/api/auth/register', json={'email': 'test@test.com',
            'password': '12345', 'full_name': 'Test', 'role': 'student'})
        assert resp.status_code == 400

    def test_register_invalid_role(self, client):
        resp = client.post('/api/auth/register', json={'email': 'test@test.com',
            'password': 'Password123', 'full_name': 'Test', 'role': 'admin'})
        assert resp.status_code == 400

    def test_register_duplicate_email(self, client, test_student):
        resp = client.post('/api/auth/register', json={'email': test_student.email,
            'password': 'Password123', 'full_name': 'Another', 'role': 'student'})
        assert resp.status_code == 400 and 'already registered' in resp.get_json()['error'].lower()


class TestAuthLogin:
    def test_login_success(self, client, test_student):
        resp = client.post('/api/auth/login', json={'email': test_student.email, 'password': 'Password123'})
        assert resp.status_code == 200
        d = resp.get_json()
        assert 'token' in d and d['user']['id'] == test_student.id

    def test_login_wrong_password(self, client, test_student):
        assert client.post('/api/auth/login', json={'email': test_student.email, 'password': 'wrong'}).status_code == 401

    def test_login_nonexistent_user(self, client):
        assert client.post('/api/auth/login', json={'email': 'no@test.com', 'password': 'x'}).status_code == 401

    def test_login_missing_fields(self, client):
        assert client.post('/api/auth/login', json={'email': 'test@test.com'}).status_code == 400

    def test_login_case_insensitive_email(self, client, test_student):
        assert client.post('/api/auth/login', json={'email': test_student.email.upper(), 'password': 'Password123'}).status_code == 200


class TestAuthProfile:
    def test_get_current_user(self, client, auth_headers_student, test_student):
        resp = client.get('/api/auth/me', headers=auth_headers_student)
        assert resp.status_code == 200
        d = resp.get_json()
        assert d['user']['id'] == test_student.id and d['user']['email'] == test_student.email

    def test_get_current_user_unauthorized(self, client):
        assert client.get('/api/auth/me').status_code == 401

    def test_update_profile_full_name(self, client, auth_headers_student, test_student, db):
        resp = client.put('/api/auth/profile', headers=auth_headers_student, json={'full_name': 'Updated Name'})
        assert resp.status_code == 200 and resp.get_json()['user']['full_name'] == 'Updated Name'
        assert db.session.get(User, test_student.id).full_name == 'Updated Name'

    def test_update_profile_password(self, client, auth_headers_student, test_student):
        assert client.put('/api/auth/profile', headers=auth_headers_student, json={'password': 'NewPassword123'}).status_code == 200
        assert client.post('/api/auth/login', json={'email': test_student.email, 'password': 'NewPassword123'}).status_code == 200

    def test_update_profile_short_password(self, client, auth_headers_student):
        assert client.put('/api/auth/profile', headers=auth_headers_student, json={'password': '12345'}).status_code == 400

    def test_update_profile_avatar_url(self, client, auth_headers_student):
        resp = client.put('/api/auth/profile', headers=auth_headers_student, json={'avatar_url': 'https://example.com/a.jpg'})
        assert resp.status_code == 200 and resp.get_json()['user']['avatar_url'] == 'https://example.com/a.jpg'

    def test_update_profile_empty_name(self, client, auth_headers_student):
        assert client.put('/api/auth/profile', headers=auth_headers_student, json={'full_name': '   '}).status_code == 400

    def test_update_profile_unauthorized(self, client):
        assert client.put('/api/auth/profile', json={'full_name': 'New'}).status_code == 401
