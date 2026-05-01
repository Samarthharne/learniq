"""
pages/solve_page.py
─────────────────────────────────────────────────────────────────────────────
Page Object for /solve/:id  — the code editor + submission page.
"""
from __future__ import annotations

import logging

from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

from pages.base_page import BasePage

log = logging.getLogger(__name__)

# Sample solutions keyed by assignment type hint (used in tests)
_SAMPLE_CODE = {
    "python": 'def solve(nums):\n    return sum(nums)\n',
    "hello": 'print("Hello, World!")\n',
}


class SolvePage(BasePage):
    # ── Locators ──────────────────────────────────────────────────────────────
    PROBLEM_TITLE     = (By.XPATH, "//h1 | //h2[1]")
    DIFFICULTY_BADGE  = (By.XPATH, "//*[contains(@class,'badge') or contains(@class,'difficulty') or contains(@class,'tag')]")
    CODE_EDITOR       = (By.XPATH, "//div[contains(@class,'monaco') or contains(@class,'editor')]")
    EDITOR_TEXTAREA   = (By.XPATH, "//textarea[@data-gramm='false' or ancestor::*[contains(@class,'monaco')]]")
    RUN_BTN           = (By.XPATH, "//button[contains(.,'Run') or contains(.,'Test')]")
    SUBMIT_BTN        = (By.XPATH, "//button[contains(.,'Submit') or contains(.,'Submit Code')]")
    OUTPUT_PANEL      = (By.XPATH, "//*[contains(@class,'output') or contains(@class,'result') or contains(@class,'console')]")
    TEST_RESULTS      = (By.XPATH, "//*[contains(@class,'test') and (contains(@class,'pass') or contains(@class,'fail') or contains(@class,'result'))]")
    LANGUAGE_SELECT   = (By.XPATH, "//select | //button[contains(@class,'lang') or contains(.,'Python') or contains(.,'language')]")
    BACK_BTN          = (By.XPATH, "//button[contains(.,'Back') or contains(.,'Return')]")
    TIMER             = (By.XPATH, "//*[contains(@class,'timer') or contains(@class,'countdown')]")
    AI_HINT_BTN       = (By.XPATH, "//button[contains(.,'Hint') or contains(.,'AI') or contains(.,'Gemini')]")

    # ── Actions ───────────────────────────────────────────────────────────────
    def wait_for_editor(self) -> "SolvePage":
        self.wait.element_visible(self.CODE_EDITOR, )
        log.info("Code editor visible at: %s", self.current_url)
        return self

    def get_problem_title(self) -> str:
        return self.get_text(self.PROBLEM_TITLE)

    def type_code(self, code: str) -> "SolvePage":
        """Type code into the Monaco editor via the hidden textarea."""
        # Select all existing code and replace
        editor = self.wait.element_clickable(self.CODE_EDITOR)
        editor.click()
        try:
            textarea = self.driver.find_element(*self.EDITOR_TEXTAREA)
            textarea.send_keys(Keys.CONTROL + "a")
            textarea.send_keys(Keys.DELETE)
            textarea.send_keys(code)
        except Exception:
            # Fallback: JS injection directly into Monaco model
            self.driver.execute_script(
                "monaco.editor.getModels()[0].setValue(arguments[0]);", code
            )
        log.info("Typed code into editor (%d chars)", len(code))
        return self

    def run_code(self) -> "SolvePage":
        self.click(self.RUN_BTN)
        return self

    def submit_code(self) -> "SolvePage":
        self.click(self.SUBMIT_BTN)
        return self

    def output_text(self) -> str:
        if self.is_visible(self.OUTPUT_PANEL, timeout=20):
            return self.get_text(self.OUTPUT_PANEL)
        return ""

    def wait_for_output(self, timeout: int = 30) -> str:
        from utils.helpers import WaitFor
        WaitFor(self.driver, timeout).element_visible(self.OUTPUT_PANEL)
        return self.get_text(self.OUTPUT_PANEL)

    def is_timer_running(self) -> bool:
        return self.is_visible(self.TIMER, timeout=3)

    def back_to_dashboard(self) -> "SolvePage":
        if self.is_visible(self.BACK_BTN, timeout=3):
            self.click(self.BACK_BTN)
        else:
            self.driver.back()
        return self
