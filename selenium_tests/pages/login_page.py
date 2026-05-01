"""
pages/login_page.py
─────────────────────────────────────────────────────────────────────────────
Page Object for /login.
"""
from __future__ import annotations

from selenium.webdriver.common.by import By

from pages.base_page import BasePage


class LoginPage(BasePage):
    # ── Locators ──────────────────────────────────────────────────────────────
    EMAIL_INPUT    = (By.ID, "email")
    PASSWORD_INPUT = (By.ID, "password")
    SUBMIT_BTN     = (By.XPATH, "//button[@type='submit']")
    ERROR_BANNER   = (By.XPATH, "//*[contains(@class,'red') or contains(@class,'error') or contains(@class,'danger')]")
    SHOW_PWD_BTN   = (By.XPATH, "//button[.//*[local-name()='svg']][@type='button']")
    BACK_HOME_LINK = (By.XPATH, "//a[contains(.,'Back') or contains(.,'Home')]")
    SIGNUP_LINK    = (By.XPATH, "//a[contains(@href,'/signup') or contains(text(),'Sign up') or contains(text(),'Register') or contains(text(),'Create')]")

    # ── Actions ───────────────────────────────────────────────────────────────
    def load(self) -> "LoginPage":
        self.goto("/login")
        self.wait.element_visible(self.EMAIL_INPUT)
        return self

    def enter_email(self, email: str) -> "LoginPage":
        self.type_into(self.EMAIL_INPUT, email)
        return self

    def enter_password(self, password: str) -> "LoginPage":
        # Make password visible while automation types it
        el = self.wait.element_visible(self.PASSWORD_INPUT)
        self.driver.execute_script("arguments[0].setAttribute('type','text')", el)
        self.type_into(self.PASSWORD_INPUT, password)
        return self

    def submit(self) -> "LoginPage":
        self.slow_click(self.SUBMIT_BTN)
        return self

    def login(self, email: str, password: str) -> "LoginPage":
        return self.enter_email(email).enter_password(password).submit()

    def error_message(self) -> str:
        if self.is_visible(self.ERROR_BANNER, timeout=6):
            return self.get_text(self.ERROR_BANNER)
        return ""

    def is_submit_disabled(self) -> bool:
        el = self.find(self.SUBMIT_BTN)
        return el.get_attribute("disabled") is not None

    def toggle_password_visibility(self) -> "LoginPage":
        self.click(self.SHOW_PWD_BTN)
        return self

    def password_input_type(self) -> str:
        return self.find(self.PASSWORD_INPUT).get_attribute("type") or ""
