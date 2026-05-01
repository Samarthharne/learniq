"""
conftest.py
─────────────────────────────────────────────────────────────────────────────
Session-scoped Chrome + runtime ChromeDriver bootstrap, plus reusable
fixtures for auth state, seeded users, and page objects.

ChromeDriver is installed automatically at runtime via webdriver-manager.
No manual driver installation is needed.
"""
from __future__ import annotations

import logging
import os
import sys
import time
from pathlib import Path

import pytest
import requests

# ── Ensure project root is on sys.path ────────────────────────────────────────
ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT))

# ── Selenium / webdriver-manager imports ─────────────────────────────────────
from selenium import webdriver
from selenium.webdriver.chrome.options import Options as ChromeOptions
from selenium.webdriver.chrome.service import Service as ChromeService
from webdriver_manager.chrome import ChromeDriverManager

# ── App page objects ──────────────────────────────────────────────────────────
from pages.home_page      import HomePage
from pages.login_page     import LoginPage
from pages.signup_page    import SignupPage
from pages.dashboard_page import DashboardPage
from pages.solve_page     import SolvePage
from utils.helpers        import (
    ApiClient, unique_email, strong_password, unique_full_name,
    classroom_payload, assignment_payload, take_screenshot,
)

log = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# Configuration
# ══════════════════════════════════════════════════════════════════════════════
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")
BACKEND_URL  = os.getenv("BACKEND_URL",  "http://localhost:8001")


# ══════════════════════════════════════════════════════════════════════════════
# Pre-flight: verify the stack is up before spending time on tests
# ══════════════════════════════════════════════════════════════════════════════
def _wait_for_service(url: str, label: str, retries: int = 6, delay: float = 5.0):
    """Block until the service responds or raise a clear error."""
    log.info("Waiting for %s at %s …", label, url)
    for attempt in range(1, retries + 1):
        try:
            r = requests.get(url, timeout=5)
            if r.status_code < 500:
                log.info("%s is ready (status=%d)", label, r.status_code)
                return
        except Exception as exc:
            log.warning("[%d/%d] %s not reachable: %s", attempt, retries, label, exc)
        time.sleep(delay)
    pytest.exit(
        f"\n❌  {label} is NOT running at {url}\n"
        f"    Start the stack first (e.g. `./run_all.sh` or docker-compose)\n"
        f"    then re-run the Selenium tests.\n",
        returncode=3,
    )


def pytest_sessionstart(session):
    # Skip pre-flight during collection-only runs (syntax checks, CI dry-runs)
    if getattr(session.config.option, "collectonly", False):
        return
    _wait_for_service(FRONTEND_URL, "Frontend (React)")
    _wait_for_service(f"{BACKEND_URL}/api/auth/me", "Backend (Flask)")


# ══════════════════════════════════════════════════════════════════════════════
# CLI option: --headed / --headless  (default: headed)
# ══════════════════════════════════════════════════════════════════════════════
def pytest_addoption(parser):
    parser.addoption(
        "--headless", action="store_true", default=False,
        help="Run Chrome in headless mode (default: headed/visible)",
    )
    parser.addoption(
        "--delay", type=int, default=0, metavar="MS",
        help="Slow-motion delay in milliseconds between each browser action (e.g. --delay 800)",
    )


def pytest_configure(config):
    """Set SELENIUM_SLOW_MO as early as possible so every driver fixture sees it."""
    import os as _os
    # --delay flag takes priority; fall back to whatever the env already has
    # (the panel passes SELENIUM_SLOW_MO directly in the subprocess environment)
    delay = 0
    try:
        delay = int(config.getoption("--delay") or 0)
    except (ValueError, AttributeError):
        pass
    if delay:
        _os.environ["SELENIUM_SLOW_MO"] = str(delay)
        log.info("Slow-motion mode: %d ms between actions", delay)
    elif _os.getenv("SELENIUM_SLOW_MO"):
        log.info("Slow-motion mode: %s ms (from env)", _os.getenv("SELENIUM_SLOW_MO"))


# ══════════════════════════════════════════════════════════════════════════════
# ChromeDriver  —  auto-installed at runtime via webdriver-manager
# ══════════════════════════════════════════════════════════════════════════════
def _build_driver(headless: bool = False) -> webdriver.Chrome:
    opts = ChromeOptions()

    # ── Visual / windowed mode ────────────────────────────────────────────────
    if headless:
        opts.add_argument("--headless=new")

    # ── Stability flags (required in many Linux/Docker environments) ──────────
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    opts.add_argument("--disable-gpu")
    opts.add_argument("--disable-extensions")
    opts.add_argument("--window-size=1920,1080")
    if not headless:
        opts.add_argument("--start-fullscreen")

    # ── Performance ───────────────────────────────────────────────────────────
    opts.add_argument("--disable-blink-features=AutomationControlled")
    opts.add_experimental_option("excludeSwitches", ["enable-automation"])
    opts.add_experimental_option("useAutomationExtension", False)

    # ── Logging ───────────────────────────────────────────────────────────────
    opts.set_capability("goog:loggingPrefs", {"browser": "ALL", "performance": "ALL"})

    # ── Auto-install ChromeDriver matching the installed Chrome version ───────
    log.info("Installing / resolving ChromeDriver via webdriver-manager …")
    service = ChromeService(ChromeDriverManager().install())

    driver = webdriver.Chrome(service=service, options=opts)
    driver.implicitly_wait(0)   # We use explicit waits everywhere
    driver.set_page_load_timeout(30)
    driver.set_script_timeout(30)
    if not headless:
        driver.fullscreen_window()
    return driver


# ══════════════════════════════════════════════════════════════════════════════
# Session-scoped driver  (one browser for the whole session for speed)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="session")
def driver(request):
    headless = request.config.getoption("--headless")
    delay    = int(os.getenv("SELENIUM_SLOW_MO", "0"))
    drv = _build_driver(headless=headless)
    log.info("Chrome WebDriver started (headless=%s, delay=%dms)", headless, delay)
    yield drv
    drv.quit()
    log.info("Chrome WebDriver terminated.")


# ══════════════════════════════════════════════════════════════════════════════
# Function-scoped driver  (fresh browser per test — for isolation-sensitive tests)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="function")
def isolated_driver(request):
    headless = request.config.getoption("--headless")
    drv = _build_driver(headless=headless)
    yield drv
    # Pause BEFORE quitting so the viewer can see the final state.
    # (The autouse _pause_after_test fixture tears down AFTER this one
    #  due to LIFO ordering, so its sleep would run on a closed browser.)
    time.sleep(2)
    drv.quit()


# ══════════════════════════════════════════════════════════════════════════════
# Class-scoped driver  (one browser shared across all tests in a class —
#                        for sequential flow tests that build on each other)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="class")
def flow_driver(request):
    headless = request.config.getoption("--headless")
    drv = _build_driver(headless=headless)
    log.info("Flow driver started (headless=%s)", headless)
    yield drv
    time.sleep(2)
    drv.quit()
    log.info("Flow driver terminated.")


# ══════════════════════════════════════════════════════════════════════════════
# URLs
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="session")
def base_url():
    return FRONTEND_URL


@pytest.fixture(scope="session")
def api_url():
    return BACKEND_URL


# ══════════════════════════════════════════════════════════════════════════════
# Page object factories  (session-scoped, re-used across tests)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="session")
def home(driver, base_url):
    return HomePage(driver, base_url)


@pytest.fixture(scope="session")
def login_page(driver, base_url):
    return LoginPage(driver, base_url)


@pytest.fixture(scope="session")
def signup_page(driver, base_url):
    return SignupPage(driver, base_url)


@pytest.fixture(scope="session")
def dashboard(driver, base_url):
    return DashboardPage(driver, base_url)


@pytest.fixture(scope="session")
def solve_page(driver, base_url):
    return SolvePage(driver, base_url)


# ══════════════════════════════════════════════════════════════════════════════
# API client helper  (creates / authenticates users programmatically)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="session")
def api(api_url):
    return ApiClient(api_url)


# ══════════════════════════════════════════════════════════════════════════════
# Seeded users  (created via API so tests are independent of UI signup)
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(scope="session")
def teacher_credentials(api):
    """Register a teacher account and return (email, password, user_data)."""
    email    = unique_email("teacher")
    password = strong_password()
    name     = unique_full_name()
    data     = api.register(email, password, name, "teacher")
    return {"email": email, "password": password, "name": name, "user": data["user"]}


@pytest.fixture(scope="session")
def student_credentials(api):
    """Register a student account and return (email, password, user_data)."""
    email    = unique_email("student")
    password = strong_password()
    name     = unique_full_name()
    data     = api.register(email, password, name, "student")
    return {"email": email, "password": password, "name": name, "user": data["user"]}


@pytest.fixture(scope="session")
def seeded_classroom(api, teacher_credentials):
    """
    Create a classroom (via API) owned by the session teacher.
    Returns the classroom dict (unwrapped from the API response envelope).
    """
    api.login(teacher_credentials["email"], teacher_credentials["password"])
    payload = classroom_payload()
    resp = api.create_classroom(payload["name"], payload["description"])
    # API returns {"classroom": {...}, "message": "..."}
    return resp.get("classroom", resp)


@pytest.fixture(scope="session")
def seeded_batch(api, teacher_credentials, seeded_classroom):
    """Create a batch inside seeded_classroom and return batch dict (unwrapped)."""
    api.login(teacher_credentials["email"], teacher_credentials["password"])
    name = f"Batch {unique_email('b')[:8]}"
    resp = api.create_batch(seeded_classroom["id"], name)
    # API returns {"batch": {...}, "message": "..."}
    return resp.get("batch", resp)


@pytest.fixture(scope="session")
def seeded_assignment(api, teacher_credentials, seeded_classroom):
    """Create an assignment inside seeded_classroom and return assignment dict (unwrapped)."""
    api.login(teacher_credentials["email"], teacher_credentials["password"])
    payload = assignment_payload()
    resp = api.create_assignment(seeded_classroom["id"], payload)
    # API returns {"assignment": {...}, "message": "..."} or flat dict
    return resp.get("assignment", resp)


# ══════════════════════════════════════════════════════════════════════════════
# Browser auth helpers  (inject JWT into localStorage so UI skips login form)
# ══════════════════════════════════════════════════════════════════════════════
def _inject_auth(driver: webdriver.Chrome, base_url: str,
                 email: str, password: str, api_client: ApiClient) -> dict:
    """Log in via API, inject JWT + user into localStorage, reload to /dashboard."""
    data  = api_client.login(email, password)
    token = data["token"]
    user  = data["user"]

    # Navigate to the app first (localStorage is origin-scoped)
    driver.get(base_url)
    driver.execute_script(
        "localStorage.setItem('token', arguments[0]);"
        "localStorage.setItem('user',  arguments[1]);",
        token,
        __import__("json").dumps(user),
    )
    driver.get(f"{base_url}/dashboard")
    return data


@pytest.fixture(scope="function")
def browser_as_teacher(driver, base_url, api, teacher_credentials):
    """Set up the browser session as the session teacher."""
    _inject_auth(driver, base_url,
                 teacher_credentials["email"], teacher_credentials["password"], api)
    yield teacher_credentials
    # Cleanup: clear auth on teardown
    driver.execute_script("localStorage.clear();")


@pytest.fixture(scope="function")
def browser_as_student(driver, base_url, api, student_credentials):
    """Set up the browser session as the session student."""
    _inject_auth(driver, base_url,
                 student_credentials["email"], student_credentials["password"], api)
    yield student_credentials
    driver.execute_script("localStorage.clear();")


# ══════════════════════════════════════════════════════════════════════════════
# Post-test pause: 2 seconds after every test so results are visible
# ══════════════════════════════════════════════════════════════════════════════
@pytest.fixture(autouse=True)
def _pause_after_test():
    """Wait 2 seconds after each test so the viewer can see the result."""
    yield
    time.sleep(2)


# ══════════════════════════════════════════════════════════════════════════════
# Failure hook: capture screenshot on test failure
# ══════════════════════════════════════════════════════════════════════════════
@pytest.hookimpl(tryfirst=True, hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    rep = outcome.get_result()
    if rep.when == "call" and rep.failed:
        drv = item.funcargs.get("driver") or item.funcargs.get("isolated_driver")
        if drv:
            path = take_screenshot(drv, f"FAILED_{item.name}")
            log.error("Test FAILED — screenshot: %s", path)
