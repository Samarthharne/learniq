"""
pages/home_page.py
─────────────────────────────────────────────────────────────────────────────
Page Object for the public landing page ( / ).
"""
from __future__ import annotations

from selenium.webdriver.common.by import By

from pages.base_page import BasePage


class HomePage(BasePage):
    # ── Locators ──────────────────────────────────────────────────────────────
    BRAND_NAME      = (By.XPATH, "//*[contains(text(),'learnIQ') or contains(text(),'learniq') or contains(text(),'learn') and contains(text(),'IQ')]")
    NAV_LOGIN_BTN   = (By.XPATH, "//a[contains(@href,'/login') or contains(text(),'Login') or contains(text(),'Sign In')]")
    NAV_SIGNUP_BTN  = (By.XPATH, "//a[contains(@href,'/signup') or contains(text(),'Sign up') or contains(text(),'Get Started') or contains(text(),'Register')]")
    HERO_HEADING    = (By.TAG_NAME, "h1")
    FEATURES_SECTION = (By.XPATH, "//*[contains(@class,'feature') or contains(text(),'Feature')]")
    FOOTER          = (By.TAG_NAME, "footer")

    # ── Actions ───────────────────────────────────────────────────────────────
    def load(self) -> "HomePage":
        self.goto("/")
        # wait until React hydrates
        self.wait.element_present((By.TAG_NAME, "body"))
        return self

    def click_login(self) -> "HomePage":
        self.click(self.NAV_LOGIN_BTN)
        return self

    def click_get_started(self) -> "HomePage":
        self.click(self.NAV_SIGNUP_BTN)
        return self

    def hero_heading_text(self) -> str:
        return self.get_text(self.HERO_HEADING)

    def is_footer_visible(self) -> bool:
        return self.is_visible(self.FOOTER, timeout=10)
