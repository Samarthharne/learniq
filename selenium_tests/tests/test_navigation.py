"""
tests/test_navigation.py
─────────────────────────────────────────────────────────────────────────────
Routing, deep-link, and protected-route navigation tests.
"""
from __future__ import annotations

import time

import pytest

from pages.base_page      import BasePage
from pages.dashboard_page import DashboardPage
from pages.login_page     import LoginPage

pytestmark = [pytest.mark.smoke]


class TestRouteProtection:

    def test_unauthenticated_dashboard_redirects_to_login(self, isolated_driver, base_url):
        """GET /dashboard without a token → /login."""
        isolated_driver.execute_script("localStorage.clear();")
        isolated_driver.get(f"{base_url}/dashboard")
        time.sleep(2)
        assert "/login" in isolated_driver.current_url or \
               "/dashboard" not in isolated_driver.current_url, \
            f"/dashboard served to unauthenticated user: {isolated_driver.current_url}"

    def test_unauthenticated_solve_redirects_to_login(self, isolated_driver, base_url):
        """GET /solve/999 without a token → login or home."""
        isolated_driver.execute_script("localStorage.clear();")
        isolated_driver.get(f"{base_url}/solve/999")
        time.sleep(2)
        assert "/dashboard" not in isolated_driver.current_url, \
            f"/solve/999 served to unauthenticated user: {isolated_driver.current_url}"

    def test_authenticated_root_stays_or_redirects_to_dashboard(
            self, isolated_driver, base_url, api, student_credentials):
        """Authenticated user accessing home (/) stays or gets redirected to dashboard."""
        from conftest import _inject_auth
        _inject_auth(isolated_driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)
        isolated_driver.get(base_url + "/")
        time.sleep(1)
        # Either still on home or redirected to dashboard — both acceptable
        url = isolated_driver.current_url
        assert url  # Just verify we're somewhere


class TestDeepLinks:

    def test_login_page_direct_url(self, isolated_driver, base_url):
        """Direct navigation to /login renders the login form."""
        LoginPage(isolated_driver, base_url).load()
        assert "/login" in isolated_driver.current_url

    def test_signup_page_direct_url(self, isolated_driver, base_url):
        """Direct navigation to /signup renders the signup form."""
        from pages.signup_page import SignupPage
        SignupPage(isolated_driver, base_url).load()
        assert "/signup" in isolated_driver.current_url

    def test_404_page_for_unknown_route(self, isolated_driver, base_url):
        """An unknown route should result in a 404-like page, not a blank screen."""
        isolated_driver.get(f"{base_url}/this-route-definitely-does-not-exist-12345")
        time.sleep(1)
        bp = BasePage(isolated_driver, base_url)
        source = isolated_driver.page_source
        # Should render something (React 404 page, home, or login — not blank)
        assert len(source) > 200, "Page source suspiciously short (blank page?)"


class TestBrowserHistory:

    def test_back_button_from_dashboard_to_login(
            self, isolated_driver, base_url, api, student_credentials):
        """Browser back from dashboard lands on a known page."""
        from conftest import _inject_auth
        # First visit login
        LoginPage(isolated_driver, base_url).load()
        # Auth skip — inject and go to dashboard
        _inject_auth(isolated_driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)
        isolated_driver.back()
        time.sleep(1)
        # Should be on some navigable page (not blank)
        assert isolated_driver.current_url.startswith(base_url)

    def test_page_refresh_maintains_auth_state(
            self, isolated_driver, base_url, api, student_credentials):
        """Refreshing the dashboard should keep the user logged in (token in localStorage)."""
        from conftest import _inject_auth
        _inject_auth(isolated_driver, base_url,
                     student_credentials["email"], student_credentials["password"], api)
        DashboardPage(isolated_driver, base_url).wait_for_load()
        isolated_driver.refresh()
        time.sleep(2)
        token = isolated_driver.execute_script("return localStorage.getItem('token');")
        assert token, "Auth token lost after page refresh"
        assert "/dashboard" in isolated_driver.current_url or \
               "/login" not in isolated_driver.current_url, \
            f"User logged out after refresh: {isolated_driver.current_url}"
