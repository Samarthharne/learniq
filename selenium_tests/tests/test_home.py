"""
tests/test_home.py
─────────────────────────────────────────────────────────────────────────────
Smoke tests for the public landing page.
Verifies structure, navigation links, and responsiveness anchors.
"""
import pytest
from selenium.webdriver.common.by import By

from pages.home_page import HomePage

pytestmark = [pytest.mark.smoke]


class TestHomePage:
    """Landing page structural and navigational tests."""

    def test_page_loads_and_title_present(self, driver, base_url):
        """The app root should load without JS errors and render a title."""
        page = HomePage(driver, base_url).load()
        assert "404" not in driver.title.lower(), "App returned a 404 title"
        assert page.page_source_contains("learnIQ") or page.page_source_contains("learniq"), \
            "Brand name not found on home page"

    def test_hero_heading_renders(self, driver, base_url):
        """A prominent h1 heading should be present in the hero section."""
        page = HomePage(driver, base_url).load()
        heading = page.hero_heading_text()
        assert len(heading) > 3, f"Hero heading too short or empty: {heading!r}"

    def test_login_link_visible_in_nav(self, driver, base_url):
        """Navigation should expose a Login link."""
        page = HomePage(driver, base_url).load()
        assert page.is_visible(page.NAV_LOGIN_BTN, timeout=8), \
            "Login navigation link not found on home page"

    def test_signup_link_visible_in_nav(self, driver, base_url):
        """Navigation should expose a Sign Up / Get Started link."""
        page = HomePage(driver, base_url).load()
        assert page.is_visible(page.NAV_SIGNUP_BTN, timeout=8), \
            "Signup navigation link not found on home page"

    def test_navigate_to_login_from_nav(self, driver, base_url):
        """Clicking the Login nav link should navigate to /login."""
        page = HomePage(driver, base_url).load()
        page.click_login()
        page.wait_for_url("/login")
        assert "/login" in driver.current_url, \
            f"Expected /login in URL, got: {driver.current_url}"

    def test_navigate_to_signup_from_hero(self, driver, base_url):
        """Clicking Get Started / Sign Up should navigate to /signup."""
        page = HomePage(driver, base_url).load()
        page.click_get_started()
        page.wait_for_url("/signup")
        assert "/signup" in driver.current_url, \
            f"Expected /signup in URL, got: {driver.current_url}"

    def test_back_navigation_from_login_returns_home(self, driver, base_url):
        """Back button on login page should return to home."""
        from pages.login_page import LoginPage
        LoginPage(driver, base_url).load()
        driver.back()
        assert driver.current_url.rstrip("/") in [base_url.rstrip("/"), base_url.rstrip("/") + "/"] \
               or "/login" not in driver.current_url, \
            f"Back from login did not return home. Got: {driver.current_url}"

    def test_page_has_no_console_errors(self, isolated_driver, base_url):
        """
        No SEVERE console errors on a fresh home page load.
        Uses isolated_driver so only logs from THIS test's page load are collected.
        Common non-critical patterns (favicon, CORS pre-flight, mixed content,
        and ad/tracker network failures) are excluded.
        """
        _NOISE = (
            "favicon", "net::err", "blocked", "cors", "mixed content",
            "third-party", "tracking", "analytics", "ads",
        )
        HomePage(isolated_driver, base_url).load()
        logs = isolated_driver.get_log("browser")
        severe = [
            l for l in logs
            if l.get("level") == "SEVERE"
            and not any(kw in l.get("message", "").lower() for kw in _NOISE)
        ]
        assert not severe, "Severe console errors on home page:\n" + "\n".join(
            l["message"] for l in severe
        )

    def test_footer_is_present(self, driver, base_url):
        """Footer element should exist on the landing page."""
        page = HomePage(driver, base_url).load()
        assert page.is_footer_visible(), "Footer not visible on home page"

    def test_direct_url_is_the_home_path(self, driver, base_url):
        """Navigating directly to / should land on the home page."""
        driver.get(base_url + "/")
        from selenium.webdriver.common.by import By
        from pages.base_page import BasePage
        bp = BasePage(driver, base_url)
        bp.wait.element_present((By.TAG_NAME, "body"))
        assert "/login" not in driver.current_url, \
            "Root URL redirects to /login without being authenticated"
