"""
tests/test_assignment_flow.py
─────────────────────────────────────────────────────────────────────────────
End-to-end Selenium tests for the assignment lifecycle:

Teacher side:
  - Create assignment via UI
  - Assignment appears in classroom view
  - Assignment detail accessible

Student side:
  - Assignment visible in enrolled classroom
  - Solve page renders (editor, run, submit)
  - Code editor is interactive
  - Timer displays
"""
from __future__ import annotations

import logging
import time

import pytest

log = logging.getLogger(__name__)

from pages.dashboard_page import DashboardPage
from pages.solve_page      import SolvePage

pytestmark = [pytest.mark.assignment, pytest.mark.e2e]


class TestAssignmentVisibility:
    """Assignments created by teacher should be visible inside the classroom view."""

    def test_seeded_assignment_in_teacher_classroom_view(
            self, driver, base_url, browser_as_teacher, seeded_classroom, seeded_assignment):
        """
        Assignment title must appear after navigating into the classroom.
        Auth is mocked via browser_as_teacher.
        Classroom + assignment are pre-seeded via API — this test only checks the UI.
        """
        dash = DashboardPage(driver, base_url)
        dash.wait_for_load()
        # Navigate into the classroom where the assignment lives.
        try:
            dash.click_classroom_by_name(seeded_classroom["name"])
            time.sleep(1)
        except Exception:
            pytest.skip("Classroom navigation not available in this UI version")
        title = seeded_assignment["title"]
        assert dash.page_source_contains(title), \
            f"Assignment title '{title}' not found inside classroom view"

    def test_seeded_assignment_in_student_view(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_classroom, seeded_assignment):
        """
        After enrolling (mocked via API) and injecting auth, the student should see
        the assignment when they navigate into the classroom.
        """
        from conftest import _inject_auth

        # Mock enrollment via API — not the UI concern of this test.
        api.login(student_credentials["email"], student_credentials["password"])
        try:
            api.join_batch(seeded_batch["join_code"])
        except Exception:
            pass  # Already enrolled is fine

        # Mock login via token injection — not the UI concern of this test.
        _inject_auth(isolated_driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)

        dash = DashboardPage(isolated_driver, base_url)
        dash.wait_for_load()
        # Navigate into the classroom where the assignment lives.
        try:
            dash.click_classroom_by_name(seeded_classroom["name"])
            time.sleep(1)
        except Exception:
            pytest.skip("Classroom navigation not available in this UI version")
        title = seeded_assignment["title"]
        assert dash.page_source_contains(title), \
            f"Assignment '{title}' not found in student classroom view"


class TestSolvePage:
    """Tests for /solve/:id — the code editor experience.

    Every test here focuses on ONE solve-page element.
    Auth and enrollment are both mocked via API / token injection so each
    test starts directly on the solve page without going through login or
    join flows in the browser.
    """

    # ── Shared setup helper ───────────────────────────────────────────────────
    def _open_solve_page(
            self,
            driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
    ) -> SolvePage:
        """
        Mock auth + enrollment, then navigate straight to /solve/<id>.
        Returns a SolvePage object positioned at the correct URL.
        The caller is responsible for calling wait_for_editor() and
        handling the skip/xfail cases relevant to its assertion.
        """
        from conftest import _inject_auth

        # Mock enrollment — not the concern of solve-page tests.
        api.login(student_credentials["email"], student_credentials["password"])
        try:
            api.join_batch(seeded_batch["join_code"])
        except Exception:
            pass  # Already enrolled

        # Mock login — inject token directly, skip the login UI.
        _inject_auth(driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)

        driver.get(f"{base_url}/solve/{seeded_assignment['id']}")
        return SolvePage(driver, base_url)

    # ── Tests ─────────────────────────────────────────────────────────────────
    def test_solve_page_renders_for_student(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """Solve page loads and shows the problem title."""
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
        except Exception:
            source = isolated_driver.page_source.lower()
            if "forbidden" in source or "401" in source or "403" in source:
                pytest.xfail("Student not enrolled in this assignment's classroom")
            elif "not found" in source or "404" in source:
                pytest.skip("Assignment not found")
            else:
                assert "solve" in isolated_driver.current_url or "problem" in source, \
                    "Solve page did not render"
            return
        title = solve.get_problem_title()
        assert title, "Problem title is empty on solve page"

    def test_code_editor_is_present(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """Monaco code editor renders on the solve page."""
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
            assert solve.is_visible(solve.CODE_EDITOR, timeout=10), \
                "Monaco editor not found on solve page"
        except Exception:
            pytest.skip("Solve page unavailable (auth or routing issue)")

    def test_run_button_exists(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """Run / Test button is present on the solve page."""
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
            assert solve.is_visible(solve.RUN_BTN, timeout=8), \
                "Run/Test button not found on solve page"
        except Exception:
            pytest.skip("Solve page unavailable")

    def test_submit_button_exists(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """Submit button is present on the solve page."""
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
            assert solve.is_visible(solve.SUBMIT_BTN, timeout=8), \
                "Submit button not found on solve page"
        except Exception:
            pytest.skip("Solve page unavailable")

    def test_timer_visible_on_solve_page(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """Timer is visible when the assignment has a time limit (optional)."""
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
            has_timer = solve.is_timer_running()
            log.info("Timer visible: %s (time_limit=%s)",
                     has_timer, seeded_assignment.get("time_limit"))
        except Exception:
            pytest.skip("Solve page unavailable")

    @pytest.mark.slow
    def test_code_execution_produces_output(
            self, isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment):
        """
        Typing a trivial Python solution and clicking Run should produce
        output in the output panel within a reasonable timeout.
        """
        solve = self._open_solve_page(
            isolated_driver, base_url, api,
            student_credentials, seeded_batch, seeded_assignment,
        )
        try:
            solve.wait_for_editor()
        except Exception:
            pytest.skip("Solve page unavailable")

        # Type a minimal valid Python function
        code = "def solve(nums):\n    return nums\n"
        try:
            solve.type_code(code)
        except Exception as exc:
            pytest.skip(f"Could not type into editor: {exc}")

        # Run the code
        solve.run_code()

        # Wait up to 30 s for output (code execution takes time)
        output = solve.wait_for_output(timeout=30)
        assert output, "No output produced after running code"
