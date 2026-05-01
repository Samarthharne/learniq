"""
pages/signup_page.py
─────────────────────────────────────────────────────────────────────────────
Page Object for /signup.
"""
from __future__ import annotations

from selenium.webdriver.common.by import By

from pages.base_page import BasePage


class SignupPage(BasePage):
    # ── Locators ──────────────────────────────────────────────────────────────
    FULL_NAME_INPUT    = (By.XPATH, "//input[@name='fullName' or @id='fullName' or @placeholder[contains(.,'name') or contains(.,'Name')]]")
    EMAIL_INPUT        = (By.ID, "email")
    PASSWORD_INPUT     = (By.XPATH, "//input[@name='password' and not(@name='confirmPassword') and not(@id='confirmPassword')]")
    CONFIRM_PWD_INPUT  = (By.XPATH, "//input[@name='confirmPassword' or @id='confirmPassword']")
    # The radio <input>s have sr-only (visually hidden) – target the parent <label> instead
    ROLE_STUDENT       = (By.XPATH, "//label[.//input[@value='student']]")
    ROLE_EDUCATOR      = (By.XPATH, "//label[.//input[@value='educator' or @value='teacher']]")
    GENERATE_PWD_BTN   = (By.XPATH, "//button[.//*[local-name()='svg']][not(@type='submit')]")
    SUBMIT_BTN         = (By.XPATH, "//button[@type='submit']")
    ERROR_BANNER       = (By.XPATH, "//*[contains(@class,'red') or contains(@class,'error') or contains(@class,'danger')]")
    LOGIN_LINK         = (By.XPATH, "//a[contains(@href,'/login') or contains(text(),'Sign in') or contains(text(),'Log in')]")

    # ── Actions ───────────────────────────────────────────────────────────────
    def load(self) -> "SignupPage":
        self.goto("/signup")
        self.wait.element_visible(self.FULL_NAME_INPUT)
        return self

    def enter_full_name(self, name: str) -> "SignupPage":
        self.type_into(self.FULL_NAME_INPUT, name)
        return self

    def enter_email(self, email: str) -> "SignupPage":
        self.type_into(self.EMAIL_INPUT, email)
        return self

    def enter_password(self, pwd: str) -> "SignupPage":
        # Make password visible while automation types it
        el = self.wait.element_visible(self.PASSWORD_INPUT)
        self.driver.execute_script("arguments[0].setAttribute('type','text')", el)
        self.type_into(self.PASSWORD_INPUT, pwd)
        return self

    def enter_confirm_password(self, pwd: str) -> "SignupPage":
        # Make confirm-password visible while automation types it
        el = self.wait.element_visible(self.CONFIRM_PWD_INPUT)
        self.driver.execute_script("arguments[0].setAttribute('type','text')", el)
        self.type_into(self.CONFIRM_PWD_INPUT, pwd)
        return self

    def select_role(self, role: str) -> "SignupPage":
        """role can be 'student' or 'educator'."""
        if role == "student":
            self.click(self.ROLE_STUDENT)
        else:
            self.click(self.ROLE_EDUCATOR)
        return self

    def generate_password(self) -> "SignupPage":
        self.click(self.GENERATE_PWD_BTN)
        return self

    def submit(self) -> "SignupPage":
        self.slow_click(self.SUBMIT_BTN)
        return self

    def register(self, full_name: str, email: str, password: str,
                 role: str = "student", confirm: str | None = None) -> "SignupPage":
        confirm = confirm or password
        return (
            self.enter_full_name(full_name)
                .enter_email(email)
                .select_role(role)
                .enter_password(password)
                .enter_confirm_password(confirm)
                .submit()
        )

    def error_message(self) -> str:
        if self.is_visible(self.ERROR_BANNER, timeout=6):
            return self.get_text(self.ERROR_BANNER)
        return ""

    def is_submit_disabled(self) -> bool:
        el = self.find(self.SUBMIT_BTN)
        # React sets aria-disabled or attribute disabled when loading
        disabled = el.get_attribute("disabled")
        return disabled is not None
