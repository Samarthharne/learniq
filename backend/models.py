# models.py
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime
import json, random, string

db = SQLAlchemy()

# ── Helpers ──────────────────────────────────────────────────────────────────
def _try_json(val):
    """Parse JSON string or return original value."""
    if not val:
        return None
    try:
        return json.loads(val)
    except Exception:
        return val


# ── Users ────────────────────────────────────────────────────────────────────
class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    avatar_url = db.Column(db.String(512))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    classrooms = db.relationship('Classroom', backref='teacher', lazy=True, cascade='all, delete-orphan')
    enrollments = db.relationship('Enrollment', backref='student', lazy=True, cascade='all, delete-orphan')
    submissions = db.relationship('Submission', backref='student', lazy=True, cascade='all, delete-orphan')
    batch_assignments = db.relationship('BatchStudent', backref='student', lazy=True, cascade='all, delete-orphan')

    def set_password(self, pw):
        self.password_hash = generate_password_hash(pw)

    def check_password(self, pw):
        return check_password_hash(self.password_hash, pw)

    def to_dict(self):
        return {'id': self.id, 'email': self.email, 'full_name': self.full_name,
                'role': self.role, 'avatar_url': self.avatar_url,
                'created_at': self.created_at.isoformat()}


# ── Classrooms ───────────────────────────────────────────────────────────────
class Classroom(db.Model):
    __tablename__ = 'classrooms'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text)
    teacher_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    enrollments = db.relationship('Enrollment', backref='classroom', lazy=True, cascade='all, delete-orphan')
    assignments = db.relationship('Assignment', backref='classroom', lazy=True, cascade='all, delete-orphan')
    batches = db.relationship('Batch', backref='classroom', lazy=True, cascade='all, delete-orphan')

    __table_args__ = (db.UniqueConstraint('teacher_id', 'name', name='unique_teacher_classroom'),)

    def to_dict(self, include_teacher=True):
        d = {'id': self.id, 'name': self.name, 'description': self.description,
             'teacher_id': self.teacher_id,
             'created_at': self.created_at.isoformat(),
             'updated_at': self.updated_at.isoformat()}
        if include_teacher:
            d['teacher_name'] = self.teacher.full_name
        return d


# ── Batches ──────────────────────────────────────────────────────────────────
class Batch(db.Model):
    __tablename__ = 'batches'
    id = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey('classrooms.id', ondelete='CASCADE'), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text)
    join_code = db.Column(db.String(10), unique=True, nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    students = db.relationship('BatchStudent', backref='batch', lazy=True, cascade='all, delete-orphan')
    assignments = db.relationship('BatchAssignment', backref='batch', lazy=True, cascade='all, delete-orphan')

    __table_args__ = (db.UniqueConstraint('classroom_id', 'name', name='unique_classroom_batch'),)

    @staticmethod
    def generate_join_code():
        while True:
            code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
            if not Batch.query.filter_by(join_code=code).first():
                return code

    def to_dict(self, include_student_count=False):
        d = {'id': self.id, 'classroom_id': self.classroom_id, 'name': self.name,
             'description': self.description, 'join_code': self.join_code,
             'created_at': self.created_at.isoformat(),
             'updated_at': self.updated_at.isoformat()}
        if include_student_count:
            d['student_count'] = len(self.students)
        return d


class BatchStudent(db.Model):
    __tablename__ = 'batch_students'
    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('batches.id', ondelete='CASCADE'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    assigned_at = db.Column(db.DateTime, default=datetime.utcnow)
    __table_args__ = (db.UniqueConstraint('batch_id', 'student_id', name='unique_batch_student'),)


class BatchAssignment(db.Model):
    __tablename__ = 'batch_assignments'
    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('batches.id', ondelete='CASCADE'), nullable=False)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    __table_args__ = (db.UniqueConstraint('batch_id', 'assignment_id', name='unique_batch_assignment'),)


class Enrollment(db.Model):
    __tablename__ = 'enrollments'
    id = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey('classrooms.id', ondelete='CASCADE'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    enrolled_at = db.Column(db.DateTime, default=datetime.utcnow)
    __table_args__ = (db.UniqueConstraint('classroom_id', 'student_id', name='unique_enrollment'),)


# ── Assignments ──────────────────────────────────────────────────────────────
class Assignment(db.Model):
    __tablename__ = 'assignments'
    id = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey('classrooms.id', ondelete='CASCADE'), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=False)
    language = db.Column(db.String(100), nullable=False)
    memory_limit = db.Column(db.Integer, default=256)
    duration_minutes = db.Column(db.Integer)
    max_attempts = db.Column(db.Integer)
    due_date = db.Column(db.DateTime)
    hints = db.Column(db.Text)
    template_code = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    test_cases = db.relationship('TestCase', backref='assignment', lazy=True, cascade='all, delete-orphan')
    submissions = db.relationship('Submission', backref='assignment', lazy=True, cascade='all, delete-orphan')
    batch_assignments = db.relationship('BatchAssignment', backref='assignment', lazy=True, cascade='all, delete-orphan')
    sessions = db.relationship('AssignmentSession', backref='assignment', lazy=True, cascade='all, delete-orphan')

    @property
    def allowed_languages(self):
        parsed = _try_json(self.language)
        return parsed if isinstance(parsed, list) else [self.language]

    def to_dict(self, include_test_cases=False, show_hidden=False):
        languages = self.allowed_languages
        data = {
            'id': self.id, 'classroom_id': self.classroom_id,
            'title': self.title, 'description': self.description,
            'language': self.language, 'languages': languages,
            'batch_ids': [ba.batch_id for ba in self.batch_assignments],
            'memory_limit': self.memory_limit,
            'duration_minutes': self.duration_minutes,
            'max_attempts': self.max_attempts,
            'due_date': self.due_date.isoformat() if self.due_date else None,
            'hints': _try_json(self.hints),
            'template_code': _try_json(self.template_code),
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }
        if include_test_cases:
            tcs = self.test_cases if show_hidden else [tc for tc in self.test_cases if tc.is_sample]
            data['test_cases'] = [tc.to_dict() for tc in tcs]
        return data


# ── Assignment Session (elapsed-time tracking) ──────────────────────────────
class AssignmentSession(db.Model):
    __tablename__ = 'assignment_sessions'
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    started_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    elapsed_seconds = db.Column(db.Integer, default=0, nullable=False)
    last_resumed_at = db.Column(db.DateTime, nullable=True)

    __table_args__ = (db.UniqueConstraint('assignment_id', 'student_id', name='unique_assignment_session'),)

    def live_elapsed_seconds(self) -> int:
        total = self.elapsed_seconds
        if self.last_resumed_at:
            total += round((datetime.utcnow() - self.last_resumed_at).total_seconds())
        return max(0, total)

    def is_expired(self, duration_minutes: int) -> bool:
        # Allow 2-second grace to absorb rounding/network jitter
        return self.live_elapsed_seconds() >= duration_minutes * 60 - 2

    def seconds_remaining(self, duration_minutes: int) -> int:
        return max(0, duration_minutes * 60 - self.live_elapsed_seconds())

    def to_dict(self, duration_minutes: int | None = None):
        elapsed = self.live_elapsed_seconds()
        d = {'assignment_id': self.assignment_id, 'student_id': self.student_id,
             'started_at': self.started_at.isoformat(), 'elapsed_seconds': elapsed,
             'is_active': self.last_resumed_at is not None}
        if duration_minutes is not None:
            d['seconds_remaining'] = max(0, duration_minutes * 60 - elapsed)
            d['is_expired'] = elapsed >= duration_minutes * 60
        return d


# ── Test Cases ───────────────────────────────────────────────────────────────
class TestCase(db.Model):
    __tablename__ = 'test_cases'
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    input = db.Column(db.Text, nullable=False)
    expected_output = db.Column(db.Text, nullable=False)
    is_sample = db.Column(db.Boolean, default=False)
    points = db.Column(db.Integer, default=10)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    results = db.relationship('SubmissionResult', backref='test_case', lazy=True, cascade='all, delete-orphan')

    def to_dict(self, include_expected=True):
        d = {'id': self.id, 'assignment_id': self.assignment_id,
             'input': self.input, 'is_sample': self.is_sample, 'points': self.points}
        if include_expected:
            d['expected_output'] = self.expected_output
        return d


# ── Submissions ──────────────────────────────────────────────────────────────
class Submission(db.Model):
    __tablename__ = 'submissions'
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    contest_id = db.Column(db.Integer, db.ForeignKey('contests.id', ondelete='SET NULL'), nullable=True)
    code = db.Column(db.Text, nullable=False)
    language = db.Column(db.String(20), nullable=False)
    verdict = db.Column(db.String(50))
    score = db.Column(db.Integer, default=0)
    total_points = db.Column(db.Integer, default=0)
    execution_time = db.Column(db.Integer)
    memory_used = db.Column(db.Integer)
    submitted_at = db.Column(db.DateTime, default=datetime.utcnow)
    replay_log = db.Column(db.Text, nullable=True)

    results = db.relationship('SubmissionResult', backref='submission', lazy=True, cascade='all, delete-orphan')

    __table_args__ = (
        db.Index('idx_submission_contest', 'contest_id'),
        db.Index('idx_submission_student_assignment', 'student_id', 'assignment_id'),
        db.Index('idx_submission_contest_student_assignment', 'contest_id', 'student_id', 'assignment_id'),
    )

    def to_dict(self, include_code=False, include_results=False):
        d = {'id': self.id, 'assignment_id': self.assignment_id,
             'student_id': self.student_id, 'contest_id': self.contest_id,
             'language': self.language,
             'verdict': self.verdict, 'score': self.score,
             'total_points': self.total_points, 'execution_time': self.execution_time,
             'memory_used': self.memory_used, 'submitted_at': self.submitted_at.isoformat()}
        if include_code:
            d['code'] = self.code
        if include_results:
            d['results'] = [r.to_dict() for r in self.results]
        return d


class SubmissionResult(db.Model):
    __tablename__ = 'submission_results'
    id = db.Column(db.Integer, primary_key=True)
    submission_id = db.Column(db.Integer, db.ForeignKey('submissions.id', ondelete='CASCADE'), nullable=False)
    test_case_id = db.Column(db.Integer, db.ForeignKey('test_cases.id', ondelete='CASCADE'), nullable=False)
    verdict = db.Column(db.String(50), nullable=False)
    execution_time = db.Column(db.Integer)
    memory_used = db.Column(db.Integer)
    output = db.Column(db.Text)
    error_message = db.Column(db.Text)

    def to_dict(self):
        return {c.name: getattr(self, c.name) for c in self.__table__.columns}


# ── Assignment Unlocks (per-student extra attempts) ──────────────────────────
class AssignmentUnlock(db.Model):
    __tablename__ = 'assignment_unlocks'
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    student_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    unlocked_by = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    extra_attempts = db.Column(db.Integer, default=1, nullable=False)
    unlocked_at = db.Column(db.DateTime, default=datetime.utcnow)

    __table_args__ = (db.UniqueConstraint('assignment_id', 'student_id', name='unique_assignment_unlock'),)

    def to_dict(self):
        return {'id': self.id, 'assignment_id': self.assignment_id,
                'student_id': self.student_id, 'extra_attempts': self.extra_attempts,
                'unlocked_at': self.unlocked_at.isoformat()}


# ── Contests ──────────────────────────────────────────────────────────────────
class Contest(db.Model):
    __tablename__ = 'contests'
    id           = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey('classrooms.id', ondelete='CASCADE'), nullable=False)
    created_by   = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    title        = db.Column(db.String(255), nullable=False)
    description  = db.Column(db.Text)
    start_time   = db.Column(db.DateTime, nullable=False)
    end_time     = db.Column(db.DateTime, nullable=False)
    visibility   = db.Column(db.String(20), nullable=False, default='classroom')
    created_at   = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at   = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    problems     = db.relationship('ContestProblem', backref='contest', cascade='all, delete-orphan',
                                   order_by='ContestProblem.problem_order')
    batches      = db.relationship('ContestBatch',   backref='contest', cascade='all, delete-orphan')

    __table_args__ = (
        db.Index('idx_contest_classroom', 'classroom_id'),
    )

    @property
    def status(self):
        now = datetime.utcnow()
        if now < self.start_time:  return 'upcoming'
        if now <= self.end_time:   return 'running'
        return 'ended'

    def to_dict(self):
        return {
            'id': self.id, 'classroom_id': self.classroom_id,
            'title': self.title, 'description': self.description,
            'start_time': self.start_time.isoformat() + 'Z',
            'end_time': self.end_time.isoformat() + 'Z',
            'visibility': self.visibility,
            'status': self.status,
            'created_at': self.created_at.isoformat() + 'Z',
            'problem_count': len(self.problems),
        }


class ContestProblem(db.Model):
    __tablename__ = 'contest_problems'
    id            = db.Column(db.Integer, primary_key=True)
    contest_id    = db.Column(db.Integer, db.ForeignKey('contests.id', ondelete='CASCADE'), nullable=False)
    assignment_id = db.Column(db.Integer, db.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False)
    problem_order = db.Column(db.Integer, nullable=False)
    points        = db.Column(db.Integer, nullable=False)
    created_at    = db.Column(db.DateTime, default=datetime.utcnow)

    assignment    = db.relationship('Assignment')

    __table_args__ = (
        db.UniqueConstraint('contest_id', 'assignment_id', name='unique_contest_problem'),
        db.UniqueConstraint('contest_id', 'problem_order', name='unique_contest_order'),
    )

    def label(self):
        return chr(ord('A') + self.problem_order - 1)


class ContestBatch(db.Model):
    __tablename__ = 'contest_batches'
    id         = db.Column(db.Integer, primary_key=True)
    contest_id = db.Column(db.Integer, db.ForeignKey('contests.id', ondelete='CASCADE'), nullable=False)
    batch_id   = db.Column(db.Integer, db.ForeignKey('batches.id', ondelete='CASCADE'), nullable=False)
    __table_args__ = (db.UniqueConstraint('contest_id', 'batch_id', name='unique_contest_batch'),)
