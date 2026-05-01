# tests/test_analytics.py

class TestClassroomGrades:
    def test_get_classroom_grades_teacher(self, client, auth_headers_teacher, test_classroom, test_assignment, test_submission):
        resp = client.get(f'/api/analytics/classrooms/{test_classroom.id}/grades', headers=auth_headers_teacher)
        assert resp.status_code == 200
        d = resp.get_json()
        assert 'grades' in d and 'summary' in d and d['summary']['total_students'] >= 0
        if d['grades']:
            g = d['grades'][0]
            assert all(k in g for k in ('student_name', 'assignments', 'total_score', 'percentage'))

    def test_get_classroom_grades_csv_export(self, client, auth_headers_teacher, test_classroom, test_assignment, test_submission):
        resp = client.get(f'/api/analytics/classrooms/{test_classroom.id}/grades?format=csv', headers=auth_headers_teacher)
        assert resp.status_code == 200 and resp.headers['Content-Type'] == 'text/csv'
        csv = resp.data.decode('utf-8')
        assert 'Student Name' in csv and 'Email' in csv

    def test_get_classroom_grades_forbidden_other_teacher(self, client, auth_headers_teacher2, test_classroom):
        assert client.get(f'/api/analytics/classrooms/{test_classroom.id}/grades', headers=auth_headers_teacher2).status_code == 403

    def test_get_classroom_grades_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.get(f'/api/analytics/classrooms/{test_classroom.id}/grades', headers=auth_headers_student).status_code == 403

    def test_get_classroom_grades_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/analytics/classrooms/99999/grades', headers=auth_headers_teacher).status_code == 404


class TestStudentReport:
    def test_get_student_report_all_classrooms(self, client, auth_headers_teacher, test_student, test_submission, test_enrollment):
        resp = client.get(f'/api/analytics/students/{test_student.id}/report', headers=auth_headers_teacher)
        assert resp.status_code == 200
        d = resp.get_json()
        assert all(k in d for k in ('student', 'summary', 'assignment_performance', 'recent_submissions', 'verdict_distribution'))
        s = d['summary']
        assert all(k in s for k in ('total_submissions', 'acceptance_rate', 'overall_percentage'))

    def test_get_student_report_specific_classroom(self, client, auth_headers_teacher, test_classroom, test_student):
        resp = client.get(f'/api/analytics/students/{test_student.id}/report?classroom_id={test_classroom.id}', headers=auth_headers_teacher)
        assert resp.status_code == 200 and 'student' in resp.get_json()

    def test_get_student_report_forbidden_other_teacher(self, client, auth_headers_teacher2, test_student):
        assert client.get(f'/api/analytics/students/{test_student.id}/report', headers=auth_headers_teacher2).status_code == 404

    def test_get_student_report_invalid_classroom(self, client, auth_headers_teacher, test_student):
        assert client.get(f'/api/analytics/students/{test_student.id}/report?classroom_id=99999', headers=auth_headers_teacher).status_code == 403

    def test_get_student_report_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/analytics/students/99999/report', headers=auth_headers_teacher).status_code == 404

    def test_get_student_report_student_forbidden(self, client, auth_headers_student, test_student):
        assert client.get(f'/api/analytics/students/{test_student.id}/report', headers=auth_headers_student).status_code == 403


class TestClassroomAnalytics:
    def test_get_classroom_analytics(self, client, auth_headers_teacher, test_classroom, test_assignment, test_submission):
        resp = client.get(f'/api/analytics/classrooms/{test_classroom.id}/analytics', headers=auth_headers_teacher)
        assert resp.status_code == 200
        d = resp.get_json()
        assert all(k in d for k in ('classroom', 'summary', 'verdict_distribution', 'assignment_statistics'))
        assert all(k in d['summary'] for k in ('total_students', 'total_assignments', 'total_submissions'))

    def test_get_classroom_analytics_assignment_stats(self, client, auth_headers_teacher, test_classroom, test_assignment, test_submission):
        resp = client.get(f'/api/analytics/classrooms/{test_classroom.id}/analytics', headers=auth_headers_teacher)
        stats = resp.get_json()['assignment_statistics']
        if stats:
            assert all(k in stats[0] for k in ('assignment_id', 'title', 'total_submissions', 'unique_students', 'acceptance_rate'))

    def test_get_classroom_analytics_forbidden(self, client, auth_headers_teacher2, test_classroom):
        assert client.get(f'/api/analytics/classrooms/{test_classroom.id}/analytics', headers=auth_headers_teacher2).status_code == 403

    def test_get_classroom_analytics_student_forbidden(self, client, auth_headers_student, test_classroom):
        assert client.get(f'/api/analytics/classrooms/{test_classroom.id}/analytics', headers=auth_headers_student).status_code == 403

    def test_get_classroom_analytics_not_found(self, client, auth_headers_teacher):
        assert client.get('/api/analytics/classrooms/99999/analytics', headers=auth_headers_teacher).status_code == 404

    def test_get_classroom_analytics_no_assignments(self, client, auth_headers_teacher, db, test_teacher):
        from models import Classroom
        c = Classroom(name='Empty', teacher_id=test_teacher.id)
        db.session.add(c); db.session.commit()
        resp = client.get(f'/api/analytics/classrooms/{c.id}/analytics', headers=auth_headers_teacher)
        assert resp.status_code == 200 and resp.get_json()['summary']['total_submissions'] == 0
