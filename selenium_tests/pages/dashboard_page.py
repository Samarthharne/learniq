"""
pages/dashboard_page.py
─────────────────────────────────────────────────────────────────────────────
Page Object for /dashboard — covers both teacher and student views.
"""
from __future__ import annotations

import logging

from selenium.webdriver.common.by import By

from pages.base_page import BasePage

log = logging.getLogger(__name__)


class DashboardPage(BasePage):
    # ── Shared locators ───────────────────────────────────────────────────────
    LOGOUT_BTN        = (By.XPATH, "//button[contains(.,'Terminate Session') or contains(.,'Logout') or contains(.,'Sign out') or contains(.,'Log out')] | //button[.//*[local-name()='svg' and @class[contains(.,'lucide-log-out')]]]")
    LOGOUT_ICON_BTN   = (By.XPATH, "//button[.//*[local-name()='svg']][contains(@class,'text-foreground/20') and contains(@class,'hover:text-red')]")
    USER_NAME_DISPLAY = (By.XPATH, "//*[contains(@class,'user') or contains(@class,'profile') or contains(@class,'avatar')]")
    STATS_CARDS       = (By.XPATH, "//*[contains(@class,'stat') or contains(@class,'card') or contains(@class,'metric')]")
    LOADING_SPINNER   = (By.XPATH, "//*[contains(@class,'spin') or contains(@class,'loading') or contains(@class,'skeleton')]")

    # ── Teacher-specific locators ─────────────────────────────────────────────
    CREATE_CLASSROOM_BTN   = (By.XPATH, "//button[contains(.,'Initialize') or contains(.,'Classroom') or contains(.,'Create') and (contains(.,'class') or contains(.,'Class'))]")
    CLASSROOM_NAME_INPUT   = (By.XPATH, "//input[@name='name' or @placeholder[contains(.,'name') or contains(.,'Name') or contains(.,'classroom') or contains(.,'Module') or contains(.,'Sector')]]")
    CLASSROOM_DESC_INPUT   = (By.XPATH, "//textarea[@name='description' or @placeholder[contains(.,'description') or contains(.,'Description') or contains(.,'mission') or contains(.,'objectives')]]")
    MODAL_SUBMIT_BTN       = (By.XPATH, "//button[@type='submit' or contains(.,'Construct Sector') or contains(.,'Initialize Link') or (contains(.,'Create') and not(contains(.,'Assignment')))]")
    CLASSROOM_CARDS        = (By.XPATH, "//*[contains(@class,'classroom') or (contains(@class,'card') and .//h2 or .//h3)]")
    CLASSROOM_TITLES       = (By.XPATH, "//h2[ancestor::*[contains(@class,'card') or contains(@class,'classroom')]] | //h3[ancestor::*[contains(@class,'card') or contains(@class,'classroom')]]")
    DELETE_BTN             = (By.XPATH, "//button[.//*[local-name()='svg'] and (contains(@title,'delete') or contains(@class,'delete') or contains(@aria-label,'delete') or contains(.,'Delete'))]")
    CONFIRM_DELETE_BTN     = (By.XPATH, "//button[contains(.,'Delete') or contains(.,'Confirm') or contains(.,'Yes')]")

    # Batch
    CREATE_BATCH_BTN       = (By.XPATH, "//button[contains(.,'Batch') or contains(.,'Add Batch')]")
    BATCH_NAME_INPUT       = (By.XPATH, "//input[@name='name' or @placeholder[contains(.,'batch') or contains(.,'Batch') or contains(.,'Unit')]]")
    BATCH_CARDS            = (By.XPATH, "//*[contains(@class,'batch')]")

    # Assignments (teacher)
    CREATE_ASSIGNMENT_BTN  = (By.XPATH, "//button[contains(.,'Assignment') and (contains(.,'New') or contains(.,'Create') or contains(.,'Add'))]")
    ASSIGNMENT_TITLE_INPUT = (By.XPATH, "//input[@placeholder[contains(.,'title') or contains(.,'Title') or contains(.,'assignment')]]")
    ASSIGNMENT_DESC_AREA   = (By.XPATH, "//textarea")
    ASSIGNMENT_CARDS       = (By.XPATH, "//*[contains(@class,'assignment') or contains(@data-testid,'assignment')]")

    # ── Student-specific locators ─────────────────────────────────────────────
    JOIN_CLASS_BTN      = (By.XPATH, "//button[contains(.,'Join') or contains(.,'Enroll') or contains(.,'Link Sector')]")
    JOIN_CODE_INPUT     = (By.XPATH, "//input[@name='join_code' or @placeholder[contains(.,'code') or contains(.,'Code') or contains(.,'join') or contains(.,'000000')]]")
    ENROLLED_CLASSROOMS = (By.XPATH, "//*[contains(@class,'enrolled') or contains(@class,'classroom')]//h2 | //*[contains(@class,'enrolled') or contains(@class,'classroom')]//h3")
    SOLVE_BTN           = (By.XPATH, "//button[contains(.,'Solve') or contains(.,'Start') or contains(.,'Open')]")

    # ── Actions ───────────────────────────────────────────────────────────────
    def wait_for_load(self) -> "DashboardPage":
        """Wait until the loading spinner disappears and content is visible."""
        try:
            self.wait_for_element_gone(self.LOADING_SPINNER, timeout=20)
        except Exception:
            pass  # Spinner may not exist
        self.wait.element_present((By.TAG_NAME, "main"))
        log.info("Dashboard loaded at: %s", self.current_url)
        return self

    def logout(self) -> "DashboardPage":
        """Click the logout/terminate-session button.
        Tries the text-based button first (header dropdown), then the icon-only
        sidebar button, then falls back to clearing localStorage manually."""
        try:
            self.click(self.LOGOUT_BTN)
            return self
        except Exception:
            pass
        try:
            self.click(self.LOGOUT_ICON_BTN)
            return self
        except Exception:
            pass
        # Last resort — manually clear auth and navigate away
        self.driver.execute_script("localStorage.clear(); sessionStorage.clear();")
        self.driver.get(self.base_url + "/login")
        return self

    # ── Teacher actions ───────────────────────────────────────────────────────
    def create_classroom(self, name: str, description: str = "") -> "DashboardPage":
        self.click(self.CREATE_CLASSROOM_BTN)
        self.type_into(self.CLASSROOM_NAME_INPUT, name)
        if description:
            self.type_into(self.CLASSROOM_DESC_INPUT, description)
        self.click(self.MODAL_SUBMIT_BTN)
        return self

    def get_classroom_titles(self) -> list[str]:
        try:
            cards = self.find_all(self.CLASSROOM_TITLES)
            return [c.text.strip() for c in cards if c.text.strip()]
        except Exception:
            return []

    def click_classroom_by_name(self, name: str) -> "DashboardPage":
        locator = (By.XPATH, f"//*[contains(text(),'{name}')]")
        self.click(locator)
        return self

    def create_batch(self, name: str) -> "DashboardPage":
        self.click(self.CREATE_BATCH_BTN)
        self.type_into(self.BATCH_NAME_INPUT, name)
        self.click(self.MODAL_SUBMIT_BTN)
        return self

    def get_join_code_for_batch(self) -> str:
        code_el = (By.XPATH, "//*[contains(@class,'code') or contains(@class,'join') or contains(text(),'Join code') or contains(@data-testid,'join-code')]")
        if self.is_visible(code_el, timeout=5):
            return self.get_text(code_el)
        # Fallback: look for a short alphanumeric string that looks like a code
        code_el2 = (By.XPATH, "//*[string-length(normalize-space())=8 and not(contains(normalize-space(),' '))]")
        if self.is_visible(code_el2, timeout=3):
            return self.get_text(code_el2)
        return ""

    # ── Student actions ───────────────────────────────────────────────────────
    def join_classroom_by_code(self, code: str) -> "DashboardPage":
        self.click(self.JOIN_CLASS_BTN)
        self.type_into(self.JOIN_CODE_INPUT, code)
        self.click(self.MODAL_SUBMIT_BTN)
        return self

    def get_enrolled_classroom_titles(self) -> list[str]:
        try:
            items = self.find_all(self.ENROLLED_CLASSROOMS)
            return [i.text.strip() for i in items if i.text.strip()]
        except Exception:
            return []

    def click_solve_assignment(self) -> "DashboardPage":
        self.click(self.SOLVE_BTN)
        return self

    # ── Stats ─────────────────────────────────────────────────────────────────
    def stat_values(self) -> list[str]:
        try:
            return [c.text.strip() for c in self.find_all(self.STATS_CARDS)]
        except Exception:
            return []
