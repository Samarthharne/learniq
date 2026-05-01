# tests/test_submissions.py
import pytest
from unittest.mock import Mock, patch

MOCK_OJ = 'routes.submissions.http_requests.post'


def _oj_mock(results):
    m = Mock()
    m.status_code = 200
    m.json.return_value = {'results': results}
    m.raise_for_status = Mock()
    return m


def _accepted(output, et=100, mem=1024):
    return {'verdict': 'Accepted', 'output': output, 'execution_time': et, 'memory_used': mem}


def _wa(output, et=95, mem=1020):
    return {'verdict': 'Wrong Answer', 'output': output, 'execution_time': et, 'memory_used': mem}


def _ce():
    return {'verdict': 'Compilation Error', 'output': '', 'error': 'SyntaxError: invalid syntax',
            'execution_time': 0, 'memory_used': 0}


class TestCodeRun:
    @patch(MOCK_OJ)
    def test_run_code_success(self, mock_post, client, auth_headers_student,
                              test_assignment, test_enrollment):
        mock_post.return_value = _oj_mock([_accepted('8')])
        resp = client.post('/api/submissions/run', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id,
                  'code': 'a,b=map(int,input().split())\nprint(a+b)', 'language': 'python'})
        assert resp.status_code == 200
        d = resp.get_json()
        assert 'results' in d and d['summary']['total_test_cases'] > 0

    def test_run_code_missing_fields(self, client, auth_headers_student):
        resp = client.post('/api/submissions/run', headers=auth_headers_student,
            json={'assignment_id': 1, 'code': 'print("test")'})
        assert resp.status_code == 400

    def test_run_code_invalid_language(self, client, auth_headers_student, test_assignment):
        resp = client.post('/api/submissions/run', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id, 'code': 'x', 'language': 'javascript'})
        assert resp.status_code == 400

    def test_run_code_not_enrolled(self, client, auth_headers_student2, test_assignment):
        resp = client.post('/api/submissions/run', headers=auth_headers_student2,
            json={'assignment_id': test_assignment.id, 'code': 'x', 'language': 'python'})
        assert resp.status_code == 403

    def test_run_code_wrong_language(self, client, auth_headers_student,
                                    test_assignment, test_enrollment):
        resp = client.post('/api/submissions/run', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id, 'code': '#include<iostream>', 'language': 'cpp'})
        assert resp.status_code == 400

    def test_run_code_student_forbidden(self, client, auth_headers_teacher, test_assignment):
        resp = client.post('/api/submissions/run', headers=auth_headers_teacher,
            json={'assignment_id': test_assignment.id, 'code': 'x', 'language': 'python'})
        assert resp.status_code == 403

    @patch(MOCK_OJ)
    def test_run_code_oj_service_error(self, mock_post, client, auth_headers_student,
                                       test_assignment, test_enrollment):
        mock_post.side_effect = Exception('Service unavailable')
        resp = client.post('/api/submissions/run', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id, 'code': 'x', 'language': 'python'})
        assert resp.status_code == 503


class TestCodeSubmit:
    @patch(MOCK_OJ)
    def test_submit_code_success(self, mock_post, client, auth_headers_student,
                                 test_assignment, test_enrollment, db):
        mock_post.return_value = _oj_mock([_accepted('8'), _accepted('30', 95, 1020)])
        resp = client.post('/api/submissions/submit', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id,
                  'code': 'a,b=map(int,input().split())\nprint(a+b)', 'language': 'python'})
        assert resp.status_code == 201
        d = resp.get_json()
        assert d['submission']['verdict'] == 'Accepted' and d['submission']['score'] > 0
        assert 'results' in d['submission']

    @patch(MOCK_OJ)
    def test_submit_code_partial_acceptance(self, mock_post, client, auth_headers_student,
                                           test_assignment, test_enrollment):
        mock_post.return_value = _oj_mock([_accepted('8'), _wa('29')])
        resp = client.post('/api/submissions/submit', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id, 'code': 'print("wrong")', 'language': 'python'})
        assert resp.status_code == 201
        d = resp.get_json()
        assert d['submission']['verdict'] == 'Wrong Answer'
        assert d['submission']['score'] < d['submission']['total_points']

    @patch(MOCK_OJ)
    def test_submit_code_compilation_error(self, mock_post, client, auth_headers_student,
                                          test_assignment, test_enrollment):
        mock_post.return_value = _oj_mock([_ce(), _ce()])
        resp = client.post('/api/submissions/submit', headers=auth_headers_student,
            json={'assignment_id': test_assignment.id, 'code': 'print(invalid syntax', 'language': 'python'})
        assert resp.status_code == 201
        d = resp.get_json()
        assert d['submission']['verdict'] == 'Compilation Error' and d['submission']['score'] == 0

    def test_submit_code_not_enrolled(self, client, auth_headers_student2, test_assignment):
        resp = client.post('/api/submissions/submit', headers=auth_headers_student2,
            json={'assignment_id': test_assignment.id, 'code': 'x', 'language': 'python'})
        assert resp.status_code == 403


class TestSubmissionRetrieval:
    def test_get_assignment_submissions_teacher(self, client, auth_headers_teacher,
                                               test_assignment, test_submission):
        resp = client.get(f'/api/submissions/assignment/{test_assignment.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200
        d = resp.get_json()
        assert len(d['submissions']) >= 1 and 'student_name' in d['submissions'][0]

    def test_get_assignment_submissions_student(self, client, auth_headers_student,
                                               test_assignment, test_submission, test_enrollment):
        resp = client.get(f'/api/submissions/assignment/{test_assignment.id}', headers=auth_headers_student)
        assert resp.status_code == 200
        assert all(s['student_id'] == 1 for s in resp.get_json()['submissions'])

    def test_get_submission_details_student(self, client, auth_headers_student, test_submission):
        resp = client.get(f'/api/submissions/{test_submission.id}', headers=auth_headers_student)
        assert resp.status_code == 200
        d = resp.get_json()
        assert d['submission']['id'] == test_submission.id and 'results' in d['submission']

    def test_get_submission_details_teacher(self, client, auth_headers_teacher, test_submission):
        resp = client.get(f'/api/submissions/{test_submission.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200

    def test_get_submission_forbidden(self, client, auth_headers_student2, test_submission):
        assert client.get(f'/api/submissions/{test_submission.id}', headers=auth_headers_student2).status_code == 403

    def test_get_my_submissions(self, client, auth_headers_student, test_submission):
        resp = client.get('/api/submissions/student/me', headers=auth_headers_student)
        assert resp.status_code == 200
        d = resp.get_json()
        assert len(d['submissions']) >= 1
        assert 'assignment_title' in d['submissions'][0] and 'classroom_name' in d['submissions'][0]

    def test_get_my_submissions_teacher_forbidden(self, client, auth_headers_teacher):
        assert client.get('/api/submissions/student/me', headers=auth_headers_teacher).status_code == 403
