"""
tests/test_auth.py
─────────────────────────────────────────────────────────────────────────────
Comprehensive Selenium tests for authentication flows:
  - Registration (student + teacher, validation, duplicates)
  - Login (success, wrong credentials, missing fields, case insensitivity)
  - Token persistence (localStorage)
  - Password visibility toggle
  - Redirect behaviour after auth
  - Logout
"""
from __future__ import annotations

import pytest
from selenium.webdriver.common.by import By

from pages.login_page  import LoginPage
from pages.signup_page import SignupPage
from utils.helpers     import unique_email, strong_password, unique_full_name

pytestmark = [pytest.mark.auth]


# ══════════════════════════════════════════════════════════════════════════════
# Registration tests
# ══════════════════════════════════════════════════════════════════════════════
class TestRegistration:

    def test_student_registration_success(self, isolated_driver, base_url):
        """A new student can complete registration and land on the dashboard."""
        page = SignupPage(isolated_driver, base_url).load()
        email = unique_email("student_reg")
        pwd   = strong_password()
        page.register(unique_full_name(), email, pwd, role="student")
        page.wait_for_url("/dashboard")
        assert "/dashboard" in isolated_driver.current_url, \
            f"Expected redirect to /dashboard, got: {isolated_driver.current_url}"

    def test_teacher_registration_success(self, isolated_driver, base_url):
        """A new teacher can register and land on the dashboard."""
        page = SignupPage(isolated_driver, base_url).load()
        email = unique_email("teacher_reg")
        pwd   = strong_password()
        page.register(unique_full_name(), email, pwd, role="educator")
        page.wait_for_url("/dashboard")
        assert "/dashboard" in isolated_driver.current_url

    def test_token_stored_in_localstorage_after_registration(self, isolated_driver, base_url):
        """After registration, token and user object must be in localStorage."""
        page = SignupPage(isolated_driver, base_url).load()
        page.register(unique_full_name(), unique_email("ls_test"), strong_password())
        page.wait_for_url("/dashboard")
        token = isolated_driver.execute_script("return localStorage.getItem('token');")
        user  = isolated_driver.execute_script("return localStorage.getItem('user');")
        assert token, "JWT token not stored in localStorage after registration"
        assert user,  "User object not stored in localStorage after registration"

    def test_register_mismatched_passwords_shows_error(self, isolated_driver, base_url):
        """Mismatched password + confirm should show a client-side error."""
        page = SignupPage(isolated_driver, base_url).load()
        page.register(unique_full_name(), unique_email(), "StrongPass1", confirm="DifferentPass1")
        error = page.error_message()
        assert error, "No error displayed for mismatched passwords"
        assert "match" in error.lower() or "password" in error.lower(), \
            f"Unexpected error text: {error!r}"

    def test_register_weak_password_shows_error(self, isolated_driver, base_url):
        """A password without uppercase should trigger a validation error."""
        page = SignupPage(isolated_driver, base_url).load()
        page.register(unique_full_name(), unique_email(), "weakpass1", confirm="weakpass1")
        error = page.error_message()
        assert error, "No error for weak password"

    def test_register_short_password_shows_error(self, isolated_driver, base_url):
        """A password shorter than 8 chars should be rejected."""
        page = SignupPage(isolated_driver, base_url).load()
        page.register(unique_full_name(), unique_email(), "Ab1", confirm="Ab1")
        # Could be client-side or server-side error
        error = page.error_message()
        assert error or "/dashboard" not in isolated_driver.current_url, \
            "Short password was silently accepted"

    def test_register_duplicate_email_shows_server_error(self, isolated_driver, base_url, api):
        """Registering with an already-used email must show a server-side error."""
        email = unique_email("dup")
        pwd   = strong_password()
        # Create the account via API
        api.register(email, pwd, unique_full_name(), "student")
        # Try to register the same email via UI
        page = SignupPage(isolated_driver, base_url).load()
        page.register(unique_full_name(), email, pwd)
        error = page.error_message()
        assert error, "No error displayed for duplicate email registration"

    def test_register_invalid_email_format(self, isolated_driver, base_url):
        """An email without '@' should be caught by the browser or server."""
        page = SignupPage(isolated_driver, base_url).load()
        page.enter_full_name(unique_full_name())
        page.enter_email("not-an-email")
        page.enter_password(strong_password())
        page.submit()
        # HTML5 validation or server error — either is acceptable
        assert "/dashboard" not in isolated_driver.current_url or page.error_message()

    def test_generate_password_button_fills_inputs(self, isolated_driver, base_url):
        """Clicking the generate-password button should pre-fill both password fields."""
        page = SignupPage(isolated_driver, base_url).load()
        page.generate_password()
        # At least one password input should be non-empty
        pwd_val = page.get_value(page.PASSWORD_INPUT)
        cpw_val = page.get_value(page.CONFIRM_PWD_INPUT)
        assert len(pwd_val) >= 8, "Generated password too short"
        assert pwd_val == cpw_val, "Generated passwords don't match"


# ══════════════════════════════════════════════════════════════════════════════
# Login tests
# ══════════════════════════════════════════════════════════════════════════════
class TestLogin:

    def test_login_success_student(self, isolated_driver, base_url, student_credentials):
        """Student with correct credentials lands on dashboard."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(student_credentials["email"], student_credentials["password"])
        page.wait_for_url("/dashboard")
        assert "/dashboard" in isolated_driver.current_url, \
            f"Expected dashboard after login, got: {isolated_driver.current_url}"

    def test_login_success_teacher(self, isolated_driver, base_url, teacher_credentials):
        """Teacher with correct credentials lands on dashboard."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(teacher_credentials["email"], teacher_credentials["password"])
        page.wait_for_url("/dashboard")
        assert "/dashboard" in isolated_driver.current_url

    def test_login_jwt_stored_in_localstorage(self, isolated_driver, base_url, student_credentials):
        """JWT token and user object must be written to localStorage on login."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(student_credentials["email"], student_credentials["password"])
        page.wait_for_url("/dashboard")
        token = isolated_driver.execute_script("return localStorage.getItem('token');")
        user  = isolated_driver.execute_script("return localStorage.getItem('user');")
        assert token, "Token missing from localStorage"
        assert user,  "User missing from localStorage"

    def test_login_wrong_password_shows_error(self, isolated_driver, base_url, student_credentials):
        """Entering the wrong password should show an error message."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(student_credentials["email"], "WrongPassword999!")
        error = page.error_message()
        assert error, "No error message shown for wrong password"
        assert "/dashboard" not in isolated_driver.current_url, \
            "Dashboard loaded despite wrong password"

    def test_login_nonexistent_email_shows_error(self, isolated_driver, base_url):
        """A non-registered email should trigger an error."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(unique_email("ghost"), strong_password())
        error = page.error_message()
        assert error, "No error for non-existent user"

    @pytest.mark.xfail(strict=False, reason="Backend may normalise email on write but not on lookup")
    def test_login_case_insensitive_email(self, isolated_driver, base_url, student_credentials):
        """Login should succeed with upper-cased email variant (xfail if backend is case-sensitive)."""
        page = LoginPage(isolated_driver, base_url).load()
        page.login(student_credentials["email"].upper(), student_credentials["password"])
        page.wait_for_url("/dashboard")
        assert "/dashboard" in isolated_driver.current_url, \
            "Case-insensitive email login failed"

    def test_password_visibility_toggle_shows_text(self, isolated_driver, base_url):
        """Clicking the eye icon should toggle password input type."""
        page = LoginPage(isolated_driver, base_url).load()
        # Check initial type BEFORE any interaction — the PO's enter_password()
        # sets type=text for automation purposes, so we must not call it here.
        initial_type = page.password_input_type()
        assert initial_type == "password", "Password field should start as type=password"
        # Type directly (no type-override hack) then toggle.
        page.type_into(page.PASSWORD_INPUT, "MyS3cr3t!")
        page.toggle_password_visibility()
        new_type = page.password_input_type()
        assert new_type == "text", f"Expected type=text after toggle, got: {new_type!r}"

    def test_login_with_empty_fields_stays_on_page(self, isolated_driver, base_url):
        """Submitting empty form should not navigate away from /login."""
        page = LoginPage(isolated_driver, base_url).load()
        page.submit()
        # HTML5 required validation or JS check — should stay on login
        assert "/login" in isolated_driver.current_url or "/dashboard" not in isolated_driver.current_url

    def test_back_to_home_link_works(self, isolated_driver, base_url):
        """Login page should have a Back to Home link that works."""
        page = LoginPage(isolated_driver, base_url).load()
        page.click(page.BACK_HOME_LINK)
        assert "/login" not in isolated_driver.current_url, \
            "Back to Home link did not navigate away from login"

    def test_signup_link_on_login_page(self, isolated_driver, base_url):
        """Login page should have a link to the signup page."""
        page = LoginPage(isolated_driver, base_url).load()
        assert page.is_visible(page.SIGNUP_LINK, timeout=5), \
            "No signup link found on login page"

    def test_protected_route_redirects_unauthenticated_user(self, isolated_driver, base_url):
        """Accessing /dashboard without auth should redirect to /login."""
        isolated_driver.execute_script("localStorage.clear();")
        isolated_driver.get(f"{base_url}/dashboard")
        import time; time.sleep(2)  # Allow React Router to redirect
        assert "/login" in isolated_driver.current_url or "/dashboard" not in isolated_driver.current_url, \
            f"Unauthenticated access to dashboard was not redirected. URL: {isolated_driver.current_url}"


# ══════════════════════════════════════════════════════════════════════════════
# Logout tests
# ══════════════════════════════════════════════════════════════════════════════
class TestLogout:

    def test_logout_clears_session_and_redirects(self, isolated_driver, base_url,
                                                   api, student_credentials):
        """After logout, localStorage should be cleared and user redirected."""
        from conftest import _inject_auth
        _inject_auth(isolated_driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)
        from pages.dashboard_page import DashboardPage
        dash = DashboardPage(isolated_driver, base_url)
        dash.wait_for_load()
        dash.logout()
        import time; time.sleep(1)
        token = isolated_driver.execute_script("return localStorage.getItem('token');")
        assert not token, "JWT token still present after logout"
        assert "/dashboard" not in isolated_driver.current_url, \
            f"Still on dashboard after logout: {isolated_driver.current_url}"
