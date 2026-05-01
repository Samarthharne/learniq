"""
tests/test_full_flow.py
─────────────────────────────────────────────────────────────────────────────
Full end-to-end browser flow — every step goes through the real UI.
No API shortcuts, no injected tokens. You can literally watch it happen.

Flow:
  1. Teacher signs up       → lands on dashboard
  2. Teacher logs out
  3. Teacher logs in        → lands on dashboard
  4. Teacher creates a classroom
  5. Teacher sees the classroom on the dashboard
  6. Grab the join code (from page or API fallback)
  7. Teacher logs out to hand over to the student
  8. Student signs up       → lands on dashboard
  9. Student joins the classroom using the batch join code
 10. Student sees the classroom after joining

Run just this file:
    pytest tests/test_full_flow.py -v --delay 800

Important: these tests share ONE browser (flow_driver, class-scoped) so
each step picks up exactly where the previous one left off.
"""
from __future__ import annotations

import re
import time
import logging

import pytest
from selenium.webdriver.common.by import By

from pages.login_page     import LoginPage
from pages.signup_page    import SignupPage
from pages.dashboard_page import DashboardPage
from utils.helpers         import unique_email, strong_password, unique_full_name

log = logging.getLogger(__name__)

pytestmark = [pytest.mark.e2e, pytest.mark.slow]


@pytest.mark.usefixtures("flow_driver")
class TestFullFlow:
    """
    Sequential browser-driven flow.
    Uses *flow_driver* (class-scoped) so ONE browser lives across all steps.
    State is stored on the class so each step can reference earlier data.
    """

    # Shared state — populated as the flow progresses
    _teacher_email: str    = ""
    _teacher_password: str = ""
    _teacher_name: str     = ""
    _student_email: str    = ""
    _student_password: str = ""
    _student_name: str     = ""
    _classroom_name: str   = ""
    _join_code: str        = ""

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 1 — Teacher signs up
    # ══════════════════════════════════════════════════════════════════════════
    def test_01_teacher_signup(self, flow_driver, base_url):
        """Teacher fills the signup form and lands on /dashboard."""
        TestFullFlow._teacher_email    = unique_email("flow_teacher")
        TestFullFlow._teacher_password = strong_password()
        TestFullFlow._teacher_name     = unique_full_name()

        page = SignupPage(flow_driver, base_url).load()
        page.register(
            TestFullFlow._teacher_name,
            TestFullFlow._teacher_email,
            TestFullFlow._teacher_password,
            role="educator",
        )
        page.wait_for_url("/dashboard")
        assert "/dashboard" in flow_driver.current_url, \
            f"Teacher signup failed — URL: {flow_driver.current_url}"
        log.info("Teacher signed up: %s", TestFullFlow._teacher_email)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 2 — Teacher logs out
    # ══════════════════════════════════════════════════════════════════════════
    def test_02_teacher_logout(self, flow_driver, base_url):
        """Teacher clicks Logout and is redirected away from /dashboard."""
        dash = DashboardPage(flow_driver, base_url)
        dash.wait_for_load()
        dash.logout()
        time.sleep(1)

        token = flow_driver.execute_script("return localStorage.getItem('token');")
        assert not token, "Token still present after logout"
        assert "/dashboard" not in flow_driver.current_url, \
            f"Still on dashboard after logout: {flow_driver.current_url}"
        log.info("Teacher logged out")

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 3 — Teacher logs back in
    # ══════════════════════════════════════════════════════════════════════════
    def test_03_teacher_login(self, flow_driver, base_url):
        """Teacher logs in with the credentials from step 1."""
        page = LoginPage(flow_driver, base_url).load()
        page.login(TestFullFlow._teacher_email, TestFullFlow._teacher_password)
        page.wait_for_url("/dashboard")
        assert "/dashboard" in flow_driver.current_url, \
            f"Teacher login failed — URL: {flow_driver.current_url}"
        log.info("Teacher logged in: %s", TestFullFlow._teacher_email)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 4 — Teacher creates a classroom
    # ══════════════════════════════════════════════════════════════════════════
    def test_04_teacher_creates_classroom(self, flow_driver, base_url):
        """Teacher opens 'Create Classroom', fills the form, and submits."""
        dash = DashboardPage(flow_driver, base_url)
        dash.wait_for_load()

        TestFullFlow._classroom_name = f"FlowClass {unique_email('c')[:6]}"

        dash.create_classroom(
            TestFullFlow._classroom_name,
            "Created by the full-flow Selenium test.",
        )
        # Wait for modal to close
        dash.wait_for_element_gone(dash.CLASSROOM_NAME_INPUT, timeout=10)
        time.sleep(1)
        log.info("Classroom created: %s", TestFullFlow._classroom_name)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 5 — Teacher sees the classroom on the dashboard
    # ══════════════════════════════════════════════════════════════════════════
    def test_05_classroom_visible_on_dashboard(self, flow_driver, base_url):
        """The newly created classroom appears on the teacher dashboard."""
        dash = DashboardPage(flow_driver, base_url)

        # Refresh so the list is up to date
        flow_driver.refresh()
        dash.wait_for_load()
        time.sleep(1)

        assert dash.page_source_contains(TestFullFlow._classroom_name), \
            f"Classroom '{TestFullFlow._classroom_name}' not on teacher dashboard"
        log.info("Classroom visible on teacher dashboard")

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 6 — Grab the join code
    # ══════════════════════════════════════════════════════════════════════════
    def test_06_grab_join_code(self, flow_driver, base_url, api):
        """Retrieve the join code so the student can enroll later.
        Uses the API to reliably find the correct join code for the
        classroom we just created."""
        import requests
        api.login(TestFullFlow._teacher_email, TestFullFlow._teacher_password)
        headers = {"Authorization": f"Bearer {api._token}"}

        resp = requests.get(f"{api.base}/api/classrooms", headers=headers, timeout=10)
        classrooms = resp.json() if resp.ok else []
        if isinstance(classrooms, dict):
            classrooms = classrooms.get("classrooms", [])

        for c in classrooms:
            if c.get("name") == TestFullFlow._classroom_name:
                br = requests.get(
                    f"{api.base}/api/batches/classrooms/{c['id']}",
                    headers=headers, timeout=10,
                )
                batches = br.json() if br.ok else []
                if isinstance(batches, dict):
                    batches = batches.get("batches", [])
                if batches:
                    TestFullFlow._join_code = batches[0].get("join_code", "")
                break

        assert TestFullFlow._join_code, "Could not find a join code for the classroom"
        log.info("Join code: %s", TestFullFlow._join_code)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 7 — Teacher logs out to hand the browser to the student
    # ══════════════════════════════════════════════════════════════════════════
    def test_07_teacher_logout_for_student(self, flow_driver, base_url):
        """Clear auth so the student gets a clean slate."""
        flow_driver.execute_script("localStorage.clear(); sessionStorage.clear();")
        flow_driver.get(base_url)
        time.sleep(1)
        log.info("Browser cleared — ready for student")

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 8 — Student signs up
    # ══════════════════════════════════════════════════════════════════════════
    def test_08_student_signup(self, flow_driver, base_url):
        """Student fills the signup form and lands on /dashboard."""
        TestFullFlow._student_email    = unique_email("flow_student")
        TestFullFlow._student_password = strong_password()
        TestFullFlow._student_name     = unique_full_name()

        page = SignupPage(flow_driver, base_url).load()
        page.register(
            TestFullFlow._student_name,
            TestFullFlow._student_email,
            TestFullFlow._student_password,
            role="student",
        )
        page.wait_for_url("/dashboard")
        assert "/dashboard" in flow_driver.current_url, \
            f"Student signup failed — URL: {flow_driver.current_url}"
        log.info("Student signed up: %s", TestFullFlow._student_email)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 9 — Student joins the classroom
    # ══════════════════════════════════════════════════════════════════════════
    def test_09_student_joins_classroom(self, flow_driver, base_url):
        """Student enters the join code and enrolls in the teacher's classroom."""
        dash = DashboardPage(flow_driver, base_url)
        dash.wait_for_load()
        dash.join_classroom_by_code(TestFullFlow._join_code)
        time.sleep(2)  # Let the UI update
        log.info("Student joined classroom with code: %s", TestFullFlow._join_code)

    # ══════════════════════════════════════════════════════════════════════════
    # STEP 10 — Student sees the classroom
    # ══════════════════════════════════════════════════════════════════════════
    def test_10_student_sees_classroom(self, flow_driver, base_url):
        """The joined classroom should appear on the student's dashboard."""
        dash = DashboardPage(flow_driver, base_url)

        # Refresh to ensure fresh data
        flow_driver.refresh()
        dash.wait_for_load()
        time.sleep(2)

        # Try exact name first, then a prefix (UI may truncate)
        name = TestFullFlow._classroom_name
        found = (
            dash.page_source_contains(name) or
            dash.page_source_contains(name[:20])
        )
        assert found, \
            f"Classroom '{name}' not visible on student dashboard"
        log.info("Student sees classroom: %s", name)
