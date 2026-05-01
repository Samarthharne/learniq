# tests/conftest.py
import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import pytest
from app import create_app
from models import db as db_instance, User, Classroom, Assignment, TestCase, Enrollment, Submission, SubmissionResult, Batch
from flask_jwt_extended import create_access_token


def _make_user(database, email, name, role):
    u = User(email=email, full_name=name, role=role)
    u.set_password('Password123')
    database.session.add(u)
    database.session.commit()
    database.session.refresh(u)
    return u


def _auth(app, user):
    with app.app_context():
        return {'Authorization': f'Bearer {create_access_token(identity=str(user.id))}'}


@pytest.fixture(scope='session')
def app():
    a = create_app('testing')
    a.config.update(TESTING=True, SQLALCHEMY_DATABASE_URI='sqlite:///:memory:',
                    JWT_SECRET_KEY='test-secret-key', JWT_ACCESS_TOKEN_EXPIRES=False,
                    WTF_CSRF_ENABLED=False)
    with a.app_context():
        db_instance.create_all()
    return a


@pytest.fixture(scope='function')
def database(app):
    with app.app_context():
        db_instance.drop_all()
        db_instance.create_all()
        yield db_instance


@pytest.fixture(scope='function')
def client(app, database):
    """Test client with a guaranteed clean database for every test."""
    return app.test_client()


# Users
@pytest.fixture
def test_teacher(app, database):
    with app.app_context():
        return _make_user(database, 'teacher@test.com', 'Test Teacher', 'teacher')

@pytest.fixture
def test_teacher2(app, database):
    with app.app_context():
        return _make_user(database, 'teacher2@test.com', 'Test Teacher 2', 'teacher')

@pytest.fixture
def test_student(app, database):
    with app.app_context():
        return _make_user(database, 'student@test.com', 'Test Student', 'student')

@pytest.fixture
def test_student2(app, database):
    with app.app_context():
        return _make_user(database, 'student2@test.com', 'Test Student 2', 'student')


# Auth headers
@pytest.fixture
def auth_headers_teacher(app, test_teacher):
    return _auth(app, test_teacher)

@pytest.fixture
def auth_headers_teacher2(app, test_teacher2):
    return _auth(app, test_teacher2)

@pytest.fixture
def auth_headers_student(app, test_student):
    return _auth(app, test_student)

@pytest.fixture
def auth_headers_student2(app, test_student2):
    return _auth(app, test_student2)


# Domain objects
@pytest.fixture
def test_classroom(app, database, test_teacher):
    with app.app_context():
        c = Classroom(name='Test Classroom', description='Test Description',
                      teacher_id=test_teacher.id)
        database.session.add(c); database.session.commit(); database.session.refresh(c)
        return c

@pytest.fixture
def test_enrollment(app, database, test_classroom, test_student):
    with app.app_context():
        e = Enrollment(classroom_id=test_classroom.id, student_id=test_student.id)
        database.session.add(e); database.session.commit(); database.session.refresh(e)
        return e

@pytest.fixture
def test_assignment(app, database, test_classroom):
    with app.app_context():
        a = Assignment(classroom_id=test_classroom.id, title='Test Assignment',
                       description='Test Description', language='python', memory_limit=256)
        database.session.add(a); database.session.flush()
        database.session.add(TestCase(assignment_id=a.id, input='5 3', expected_output='8',
                                       is_sample=True, points=10))
        database.session.add(TestCase(assignment_id=a.id, input='10 20', expected_output='30',
                                       is_sample=False, points=10))
        database.session.commit(); database.session.refresh(a)
        return a

@pytest.fixture
def test_submission(app, database, test_assignment, test_student):
    with app.app_context():
        test_assignment = database.session.get(Assignment, test_assignment.id)
        s = Submission(assignment_id=test_assignment.id, student_id=test_student.id,
                       code='a, b = map(int, input().split())\nprint(a + b)',
                       language='python', verdict='Accepted', score=20, total_points=20,
                       execution_time=100, memory_used=1024)
        database.session.add(s); database.session.flush()
        for tc in test_assignment.test_cases:
            database.session.add(SubmissionResult(
                submission_id=s.id, test_case_id=tc.id, verdict='Accepted',
                execution_time=100, memory_used=1024, output='8' if tc.is_sample else '30'))
        database.session.commit(); database.session.refresh(s)
        return s

@pytest.fixture
def test_batch(app, database, test_classroom):
    with app.app_context():
        b = Batch(classroom_id=test_classroom.id, name='Test Batch',
                  description='Test batch description', join_code=Batch.generate_join_code())
        database.session.add(b); database.session.commit(); database.session.refresh(b)
        return b

@pytest.fixture
def db(database):
    return database
