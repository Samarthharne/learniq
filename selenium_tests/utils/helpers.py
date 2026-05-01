"""
utils/helpers.py
─────────────────────────────────────────────────────────────────────────────
Shared utilities: dynamic data generation, API bootstrap helpers, custom
wait conditions, screenshot capture, and retry logic.
"""
from __future__ import annotations

import logging
import os
import time
import uuid
from datetime import datetime
from typing import Callable

import requests
from faker import Faker
from selenium.common.exceptions import (
    NoSuchElementException,
    StaleElementReferenceException,
    TimeoutException,
)
from selenium.webdriver.remote.webdriver import WebDriver
from selenium.webdriver.remote.webelement import WebElement
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

log = logging.getLogger(__name__)
fake = Faker()

# ──────────────────────────────────────────────────────────────────────────────
# Dynamic test-data factories
# ──────────────────────────────────────────────────────────────────────────────

def unique_email(prefix: str = "user") -> str:
    """Return a universally unique e-mail address."""
    return f"{prefix}_{uuid.uuid4().hex[:8]}@learniq-test.dev"


def strong_password() -> str:
    """Return a password that satisfies learnIQ validation rules."""
    return f"SeleniumTest1{uuid.uuid4().hex[:6]}!"


def unique_full_name() -> str:
    return fake.name()


def classroom_payload() -> dict:
    subject = fake.random_element(["Algorithms", "Data Structures", "Web Dev",
                                   "Machine Learning", "Operating Systems", "Networks"])
    return {
        "name": f"{subject} {fake.word().capitalize()} {uuid.uuid4().hex[:4]}",
        "description": fake.sentence(nb_words=12),
    }


def assignment_payload() -> dict:
    titles = [
        "Reverse a Linked List",
        "Binary Search Implementation",
        "Fibonacci with Memoisation",
        "Two Sum Problem",
        "Valid Parentheses Checker",
        "Merge Sorted Arrays",
    ]
    difficulties = ["Easy", "Medium", "Hard"]
    return {
        "title": f"{fake.random_element(titles)} [{uuid.uuid4().hex[:4]}]",
        "description": (
            "## Problem\n\nImplement the following function:\n\n"
            "```python\ndef solve(nums): pass\n```\n\n"
            f"{fake.paragraph(nb_sentences=3)}"
        ),
        "difficulty": fake.random_element(difficulties),
        "time_limit": fake.random_element([30, 45, 60, 90]),
        "points": fake.random_element([10, 20, 50, 100]),
        "language": "python",
        "test_cases": [
            {"input": "[1, 2, 3]", "expected_output": "[3, 2, 1]"},
            {"input": "[4, 5]", "expected_output": "[5, 4]"},
        ],
    }


# ──────────────────────────────────────────────────────────────────────────────
# REST API bootstrap (seed data via the backend API without using the UI)
# ──────────────────────────────────────────────────────────────────────────────

class ApiClient:
    """Thin HTTP client to bootstrap test data through the backend REST API."""

    def __init__(self, base_url: str):
        self.base = base_url.rstrip("/")
        self._session = requests.Session()
        self._token: str | None = None

    # ── auth ──────────────────────────────────────────────────────────────────
    def register(self, email: str, password: str, full_name: str, role: str) -> dict:
        r = self._session.post(
            f"{self.base}/api/auth/register",
            json={"email": email, "password": password,
                  "full_name": full_name, "role": role},
            timeout=10,
        )
        r.raise_for_status()
        data = r.json()
        self._token = data["token"]
        self._session.headers.update({"Authorization": f"Bearer {self._token}"})
        return data

    def login(self, email: str, password: str) -> dict:
        r = self._session.post(
            f"{self.base}/api/auth/login",
            json={"email": email, "password": password},
            timeout=10,
        )
        r.raise_for_status()
        data = r.json()
        self._token = data["token"]
        self._session.headers.update({"Authorization": f"Bearer {self._token}"})
        return data

    # ── classrooms ────────────────────────────────────────────────────────────
    def create_classroom(self, name: str, description: str = "") -> dict:
        r = self._session.post(
            f"{self.base}/api/classrooms",
            json={"name": name, "description": description},
            timeout=10,
        )
        r.raise_for_status()
        return r.json()

    # ── batches ───────────────────────────────────────────────────────────────
    def create_batch(self, classroom_id: int, name: str, description: str = "") -> dict:
        r = self._session.post(
            f"{self.base}/api/batches/classrooms/{classroom_id}",
            json={"name": name, "description": description},
            timeout=10,
        )
        r.raise_for_status()
        return r.json()

    def join_batch(self, join_code: str) -> dict:
        r = self._session.post(
            f"{self.base}/api/batches/join",
            json={"join_code": join_code},
            timeout=10,
        )
        r.raise_for_status()
        return r.json()

    # ── assignments ───────────────────────────────────────────────────────────
    def create_assignment(self, classroom_id: int, payload: dict) -> dict:
        body = {**payload, "classroom_id": classroom_id}
        r = self._session.post(
            f"{self.base}/api/assignments",
            json=body,
            timeout=10,
        )
        r.raise_for_status()
        return r.json()

    # ── submissions ───────────────────────────────────────────────────────────
    def submit_code(self, assignment_id: int, code: str, language: str,
                    replay_log: dict | None = None) -> dict:
        """Submit code for an assignment, optionally attaching a replay_log."""
        import json as _json
        body: dict = {"assignment_id": assignment_id, "code": code, "language": language}
        if replay_log is not None:
            body["replay_log"] = _json.dumps(replay_log)
        r = self._session.post(
            f"{self.base}/api/submissions/submit",
            json=body,
            timeout=60,   # code execution may take a moment
        )
        r.raise_for_status()
        return r.json()

    def get_assignment_submissions(self, assignment_id: int) -> list[dict]:
        """Get all submissions for an assignment (teacher-only endpoint)."""
        r = self._session.get(
            f"{self.base}/api/submissions/assignment/{assignment_id}",
            timeout=10,
        )
        r.raise_for_status()
        return r.json()

    # ── health ────────────────────────────────────────────────────────────────
    def is_alive(self) -> bool:
        try:
            r = self._session.get(f"{self.base}/api/auth/me", timeout=5)
            return r.status_code in (200, 401)
        except Exception:
            return False


# ──────────────────────────────────────────────────────────────────────────────
# Custom WebDriver wait utilities
# ──────────────────────────────────────────────────────────────────────────────

class WaitFor:
    """Wrapper around WebDriverWait with sensible defaults."""

    DEFAULT_TIMEOUT = 15
    POLL_FREQUENCY = 0.3

    def __init__(self, driver: WebDriver, timeout: int = DEFAULT_TIMEOUT):
        self._wait = WebDriverWait(
            driver, timeout,
            poll_frequency=self.POLL_FREQUENCY,
            ignored_exceptions=[NoSuchElementException, StaleElementReferenceException],
        )
        self._driver = driver

    def element_visible(self, locator: tuple) -> WebElement:
        return self._wait.until(EC.visibility_of_element_located(locator))

    def element_clickable(self, locator: tuple) -> WebElement:
        return self._wait.until(EC.element_to_be_clickable(locator))

    def element_present(self, locator: tuple) -> WebElement:
        return self._wait.until(EC.presence_of_element_located(locator))

    def text_in_element(self, locator: tuple, text: str) -> bool:
        return self._wait.until(EC.text_to_be_present_in_element(locator, text))

    def url_contains(self, fragment: str) -> bool:
        return self._wait.until(EC.url_contains(fragment))

    def url_to_be(self, url: str) -> bool:
        return self._wait.until(EC.url_to_be(url))

    def element_invisible(self, locator: tuple) -> bool:
        return self._wait.until(EC.invisibility_of_element_located(locator))

    def staleness_of(self, element: WebElement) -> bool:
        return self._wait.until(EC.staleness_of(element))

    def any_of(self, *conditions) -> bool:
        return self._wait.until(EC.any_of(*conditions))

    def custom(self, condition: Callable) -> any:
        return self._wait.until(condition)


# ──────────────────────────────────────────────────────────────────────────────
# Screenshot helper
# ──────────────────────────────────────────────────────────────────────────────

def take_screenshot(driver: WebDriver, name: str = "screenshot") -> str:
    """Save a screenshot to reports/screenshots/ and return the path."""
    directory = os.path.join(os.path.dirname(__file__), "..", "reports", "screenshots")
    os.makedirs(directory, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    path = os.path.join(directory, f"{name}_{ts}.png")
    driver.save_screenshot(path)
    log.info("Screenshot saved: %s", path)
    return path


# ──────────────────────────────────────────────────────────────────────────────
# Retry decorator for flaky interactions
# ──────────────────────────────────────────────────────────────────────────────

def retry(times: int = 3, delay: float = 0.5, exceptions=(Exception,)):
    """Decorator: retry a function up to *times* on given exceptions."""
    def decorator(fn):
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return fn(*args, **kwargs)
                except exceptions as exc:
                    log.warning("Attempt %d/%d failed: %s", attempt, times, exc)
                    if attempt == times:
                        raise
                    time.sleep(delay)
        return wrapper
    return decorator
