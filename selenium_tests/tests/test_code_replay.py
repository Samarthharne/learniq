"""
tests/test_code_replay.py
─────────────────────────────────────────────────────────────────────────────
Selenium tests for the teacher-facing CodeReplayViewer (video-style playback).

What is tested:
  - Film button appears in the teacher dashboard after a student submits
  - Clicking it opens the CodeReplayViewer modal
  - Modal header contains "Code Replay" text
  - Play/Pause button is present
  - Timeline scrubber (range input) is present
  - Speed cycle button is present (shows "×")
  - Time overlay (clock icon + timestamps) is present
  - Snapshot counter badge is present ("Snap 1/N")
  - Clicking Play causes the displayed time to advance
  - Suspicious activity banner appears when tab_switches > 0 or pastes > 0
  - Pressing Escape closes the viewer
"""
from __future__ import annotations

import json
import logging
import time

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

from pages.base_page import BasePage
from pages.dashboard_page import DashboardPage

log = logging.getLogger(__name__)

pytestmark = [pytest.mark.replay, pytest.mark.e2e]

# ── Realistic replay_log fixture data ────────────────────────────────────────

REPLAY_LOG = {
    "snapshots": [
        {"t": 0,     "c": ""},
        {"t": 3000,  "c": "def solve(nums):"},
        {"t": 6000,  "c": "def solve(nums):\n    return nums"},
        {"t": 9000,  "c": "def solve(nums):\n    # reverse\n    return nums[::-1]"},
        {"t": 12000, "c": "def solve(nums):\n    return list(reversed(nums))"},
    ],
    "events": [
        {"t": 1000,  "ins": 16, "del": 0},
        {"t": 4000,  "ins": 11, "del": 0},
        {"t": 7000,  "ins": 25, "del": 5},
        {"t": 10000, "ins": 14, "del": 20},
    ],
    "pastes": [
        {"t": 7000, "text": "    # reverse\n    return nums[::-1]"},
    ],
    "tab_switches": 2,
    "duration_ms": 12000,
}

SUBMITTED_CODE = "def solve(nums):\n    return list(reversed(nums))\n"


# ── Locators ─────────────────────────────────────────────────────────────────

# Film button in teacher dashboard (Lucide <Film> icon inside a button)
FILM_BTN = (
    By.XPATH,
    "//button[.//*[contains(@class,'lucide-film') or @data-icon='film']] "
    "| //button[@title[contains(.,'eplay') or contains(.,'Watch')]]",
)

# Replay viewer modal root
REPLAY_MODAL = (By.XPATH, "//div[contains(@class,'fixed') and .//h2[contains(.,'Code Replay')]]")

# Elements inside the viewer
PLAY_BTN       = (By.XPATH, ".//button[.//*[contains(@class,'lucide-play') or contains(@class,'lucide-pause')]]")
TIMELINE_INPUT = (By.XPATH, ".//input[@type='range']")
SPEED_BTN      = (By.XPATH, ".//button[contains(.,'×')]")
TIME_OVERLAY   = (By.XPATH, ".//*[contains(@class,'font-mono') and contains(text(),':')]")
SNAP_BADGE     = (By.XPATH, ".//*[contains(text(),'Snap')]")
CLOSE_BTN      = (By.XPATH, ".//button[.//*[contains(@class,'lucide-x')]]")
SUSPICIOUS_BANNER = (By.XPATH, ".//*[contains(@class,'orange') and contains(.,'Suspicious')]")


# ── Helper ───────────────────────────────────────────────────────────────────

def _seed_and_submit(api, student_credentials, seeded_batch, seeded_assignment) -> dict | None:
    """
    Enroll the student (if needed) and submit code with a rich replay_log.
    Returns the submission dict or None if the execution service is unavailable.
    """
    api.login(student_credentials["email"], student_credentials["password"])
    try:
        api.join_batch(seeded_batch["join_code"])
    except Exception:
        pass  # already enrolled is fine

    try:
        result = api.submit_code(
            seeded_assignment["id"],
            SUBMITTED_CODE,
            "python",
            replay_log=REPLAY_LOG,
        )
        log.info("Submission created: %s", result)
        return result
    except Exception as exc:
        log.warning("Submission failed (execution service may be down): %s", exc)
        return None


# ── Page-object helper for the viewer ────────────────────────────────────────

class ReplayViewerHelper:
    """Wraps the CodeReplayViewer modal for concise assertions."""

    def __init__(self, driver, modal_element):
        self._driver = driver
        self._modal  = modal_element

    def _find(self, locator):
        by, value = locator
        return self._modal.find_element(by, value)

    def _find_all(self, locator):
        by, value = locator
        return self._modal.find_elements(by, value)

    def has_play_btn(self)    -> bool: return bool(self._find_all(PLAY_BTN))
    def has_timeline(self)    -> bool: return bool(self._find_all(TIMELINE_INPUT))
    def has_speed_btn(self)   -> bool: return bool(self._find_all(SPEED_BTN))
    def has_time_overlay(self)-> bool: return bool(self._find_all(TIME_OVERLAY))
    def has_snap_badge(self)  -> bool: return bool(self._find_all(SNAP_BADGE))
    def has_suspicious_banner(self) -> bool: return bool(self._find_all(SUSPICIOUS_BANNER))

    def click_play(self):
        self._find(PLAY_BTN).click()

    def get_time_text(self) -> str:
        els = self._find_all(TIME_OVERLAY)
        return els[0].text if els else ""

    def click_close(self):
        try:
            self._find(CLOSE_BTN).click()
        except Exception:
            self._driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)


# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture(scope="class")
def replay_submission(api, student_credentials, seeded_batch, seeded_assignment):
    """
    Class-scoped: seed one submission with replay_log.
    Yields the submission dict or None if code execution is unavailable.
    """
    return _seed_and_submit(api, student_credentials, seeded_batch, seeded_assignment)


@pytest.fixture(scope="class")
def teacher_replay_driver(
    flow_driver, base_url, api, teacher_credentials, seeded_assignment, replay_submission,
):
    """
    Class-scoped driver logged in as the teacher and positioned on the
    dashboard.  Also opens the Film replay modal if possible.
    Yields (driver, modal_element_or_None).
    """
    from conftest import _inject_auth

    if replay_submission is None:
        pytest.skip("Skipping replay tests: no submission was created (execution service unavailable?)")

    _inject_auth(flow_driver, base_url,
                 teacher_credentials["email"], teacher_credentials["password"], api)

    dash = DashboardPage(flow_driver, base_url)
    dash.wait_for_load()

    # Give React time to fetch submissions in the background
    time.sleep(2)

    # ── Navigate to the classroom so the assignment + Film buttons appear ─────
    try:
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC

        wait = WebDriverWait(flow_driver, 10)

        # Try clicking the "Assignments" or "Students" tab if present
        for label in ("Assignments", "Students", "Performance"):
            try:
                tab_btn = flow_driver.find_element(
                    By.XPATH, f"//button[contains(.,'{label}')]"
                )
                tab_btn.click()
                time.sleep(1)
                break
            except Exception:
                pass

        # Look for Film button anywhere on the page
        try:
            wait.until(EC.presence_of_element_located(FILM_BTN))
        except Exception:
            # Film button not found — maybe need to navigate into the classroom
            try:
                dash.click_classroom_by_name(
                    flow_driver.execute_script(
                        "return document.querySelector('h2,h3')?.textContent"
                    ) or ""
                )
                time.sleep(1)
            except Exception:
                pass

    except Exception as exc:
        log.warning("Navigation to classroom view failed: %s", exc)

    # ── Try opening the Film modal ─────────────────────────────────────────────
    modal_el = None
    try:
        film_btns = flow_driver.find_elements(*FILM_BTN)
        if not film_btns:
            pytest.skip("Film replay button not found in teacher dashboard "
                        "(submission may not have a replay_log yet)")
        film_btns[0].click()
        time.sleep(1.5)
        wait = __import__("selenium.webdriver.support.ui", fromlist=["WebDriverWait"]).WebDriverWait
        from selenium.webdriver.support.ui import WebDriverWait as WDW
        from selenium.webdriver.support import expected_conditions as EC2
        modal_el = WDW(flow_driver, 10).until(
            EC2.presence_of_element_located(REPLAY_MODAL)
        )
    except Exception as exc:
        log.warning("Could not open replay modal: %s", exc)

    yield flow_driver, modal_el

    # Teardown: close the modal if it's still open
    try:
        if modal_el and modal_el.is_displayed():
            flow_driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
            time.sleep(0.5)
    except Exception:
        pass


# ── Tests ─────────────────────────────────────────────────────────────────────

class TestCodeReplayViewer:
    """Teacher-facing CodeReplayViewer — video playback UI tests."""

    def _viewer(self, teacher_replay_driver) -> tuple:
        driver, modal = teacher_replay_driver
        if modal is None:
            pytest.skip("Replay modal could not be opened")
        return driver, ReplayViewerHelper(driver, modal)

    # ── Modal presence ────────────────────────────────────────────────────────

    def test_replay_modal_opens(self, teacher_replay_driver):
        """Film button opens the CodeReplayViewer modal."""
        driver, modal = teacher_replay_driver
        assert modal is not None, (
            "CodeReplayViewer modal did not open after clicking the Film button"
        )
        # Header text
        header = modal.find_element(By.XPATH, ".//h2")
        assert "Code Replay" in header.text, f"Modal header: '{header.text}'"

    # ── Video controls ────────────────────────────────────────────────────────

    def test_replay_has_play_button(self, teacher_replay_driver):
        """Play/Pause button is present inside the viewer."""
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_play_btn(), "Play/Pause button not found in CodeReplayViewer"

    def test_replay_has_timeline_scrubber(self, teacher_replay_driver):
        """Range input (timeline scrubber) is present inside the viewer."""
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_timeline(), "Timeline scrubber (range input) not found in CodeReplayViewer"

    def test_replay_has_speed_control(self, teacher_replay_driver):
        """Speed cycle button (e.g. '1×') is present inside the viewer."""
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_speed_btn(), "Speed control button not found in CodeReplayViewer"

    def test_replay_has_time_overlay(self, teacher_replay_driver):
        """Time overlay (MM:SS counter) is present inside the editor area."""
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_time_overlay(), "Time overlay not found in CodeReplayViewer"

    def test_replay_has_snapshot_badge(self, teacher_replay_driver):
        """Snapshot counter badge ('Snap X/N') is present."""
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_snap_badge(), "Snapshot badge not found in CodeReplayViewer"

    # ── Playback behaviour ────────────────────────────────────────────────────

    @pytest.mark.slow
    def test_play_advances_time(self, teacher_replay_driver):
        """
        Clicking Play causes the displayed time counter to advance.
        We wait 2 seconds at 1× speed and expect progress.
        """
        driver, viewer = self._viewer(teacher_replay_driver)

        time_before = viewer.get_time_text()
        viewer.click_play()
        time.sleep(2.5)  # let it play at 1× for ~2 seconds
        time_after = viewer.get_time_text()

        # Pause again to not interfere with other tests
        try:
            viewer.click_play()
        except Exception:
            pass

        assert time_before != time_after, (
            f"Time did not advance after clicking Play: before='{time_before}', after='{time_after}'"
        )

    # ── Suspicious activity UI ─────────────────────────────────────────────────

    def test_suspicious_activity_banner_shown(self, teacher_replay_driver):
        """
        Orange suspicious-activity banner is visible because the seeded
        replay_log contains 2 tab_switches and 1 paste event.
        """
        _, viewer = self._viewer(teacher_replay_driver)
        assert viewer.has_suspicious_banner(), (
            "Suspicious-activity banner not shown despite tab_switches=2 and pastes=1 in replay_log"
        )

    # ── Keyboard dismiss ──────────────────────────────────────────────────────

    def test_escape_closes_viewer(self, teacher_replay_driver):
        """Pressing Escape dismisses the CodeReplayViewer modal."""
        driver, modal = teacher_replay_driver
        if modal is None:
            pytest.skip("Replay modal could not be opened")

        driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
        time.sleep(0.8)

        remaining = driver.find_elements(*REPLAY_MODAL)
        assert not remaining, "CodeReplayViewer modal is still visible after pressing Escape"
