"""
pages/base_page.py
─────────────────────────────────────────────────────────────────────────────
BasePage: shared driver interactions, logging, and screenshot on failure.
Every page object inherits from this class.
"""
from __future__ import annotations

import logging
import os
import time

from selenium.common.exceptions import NoSuchElementException
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.remote.webdriver import WebDriver
from selenium.webdriver.remote.webelement import WebElement
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

from utils.helpers import WaitFor, take_screenshot

log = logging.getLogger(__name__)


class BasePage:
    """Container for low-level driver wrappers shared by all page objects."""

    def __init__(self, driver: WebDriver, base_url: str):
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.wait = WaitFor(driver)

    # ── Slow-motion delay ─────────────────────────────────────────────────────
    def _pause(self, multiplier: float = 1.0):
        """Honour SELENIUM_SLOW_MO (milliseconds) set by --delay or the panel."""
        ms = float(os.getenv("SELENIUM_SLOW_MO", "0"))
        if ms > 0:
            time.sleep(ms / 1000.0 * multiplier)

    def _char_delay(self) -> float:
        """Per-keystroke delay in seconds: slow-mo / 20 (so typing feels natural)."""
        ms = float(os.getenv("SELENIUM_SLOW_MO", "0"))
        return (ms / 20.0) / 1000.0 if ms > 0 else 0.0

    # ── Navigation ────────────────────────────────────────────────────────────
    def goto(self, path: str = "") -> "BasePage":
        url = f"{self.base_url}{path}"
        log.info("Navigate → %s", url)
        self.driver.get(url)
        self._pause(1.5)   # extra dwell so the page render is visible
        return self

    @property
    def current_url(self) -> str:
        return self.driver.current_url

    @property
    def title(self) -> str:
        return self.driver.title

    def back(self):
        self.driver.back()

    def refresh(self):
        self.driver.refresh()

    # ── Element interactions ───────────────────────────────────────────────────
    def find(self, locator: tuple) -> WebElement:
        return self.wait.element_visible(locator)

    def find_all(self, locator: tuple) -> list[WebElement]:
        WebDriverWait(self.driver, 15).until(
            EC.presence_of_all_elements_located(locator)
        )
        return self.driver.find_elements(*locator)

    def click(self, locator: tuple) -> "BasePage":
        el = self.wait.element_clickable(locator)
        log.debug("Click: %s", locator)
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
        time.sleep(0.2)   # brief pause so the element is visible before click
        el.click()
        time.sleep(0.2)   # brief pause so the click is visible
        self._pause()
        return self

    def slow_click(self, locator: tuple) -> "BasePage":
        """Click then pause twice as long — use for form submits."""
        el = self.wait.element_clickable(locator)
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
        time.sleep(0.3)   # brief pause so button is visible before click
        el.click()
        time.sleep(0.5)   # minimum dwell so the click is visible
        self._pause(2.0)   # extra dwell when slow-mo is enabled
        return self

    def type_into(self, locator: tuple, text: str, clear: bool = True) -> "BasePage":
        el = self.wait.element_visible(locator)
        # Always scroll into view so every interaction is visible on screen
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
        time.sleep(0.3)   # brief pause so the scroll is visible to the viewer
        if clear:
            # Use keyboard sequence instead of el.clear() so React's onChange fires
            # and the component state is properly cleared before we start typing.
            el.click()
            el.send_keys(Keys.CONTROL + "a")
            el.send_keys(Keys.DELETE)
        delay = self._char_delay()
        if delay > 0:
            for ch in text:
                el.send_keys(ch)
                time.sleep(delay)
        else:
            el.send_keys(text)
        log.debug("Type into %s: %r", locator, text[:20])
        time.sleep(0.3)   # brief pause so the typed value is visible
        self._pause()
        return self

    def clear_and_type(self, locator: tuple, text: str) -> "BasePage":
        return self.type_into(locator, text, clear=True)

    def get_text(self, locator: tuple) -> str:
        return self.find(locator).text.strip()

    def get_value(self, locator: tuple) -> str:
        return self.find(locator).get_attribute("value") or ""

    def is_visible(self, locator: tuple, timeout: int = 5) -> bool:
        try:
            WaitFor(self.driver, timeout).element_visible(locator)
            return True
        except Exception:
            return False

    def is_present(self, locator: tuple) -> bool:
        try:
            self.driver.find_element(*locator)
            return True
        except NoSuchElementException:
            return False

    def scroll_to(self, locator: tuple) -> "BasePage":
        el = self.wait.element_present(locator)
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
        return self

    def js_click(self, locator: tuple) -> "BasePage":
        el = self.wait.element_present(locator)
        self.driver.execute_script("arguments[0].click();", el)
        return self

    def hover(self, locator: tuple) -> "BasePage":
        el = self.find(locator)
        ActionChains(self.driver).move_to_element(el).perform()
        return self

    # ── Waits ─────────────────────────────────────────────────────────────────
    def wait_for_url(self, fragment: str, timeout: int = 15):
        WaitFor(self.driver, timeout).url_contains(fragment)

    def wait_for_text(self, locator: tuple, text: str, timeout: int = 15):
        WaitFor(self.driver, timeout).text_in_element(locator, text)

    def wait_for_element_gone(self, locator: tuple, timeout: int = 10):
        WaitFor(self.driver, timeout).element_invisible(locator)

    # ── Diagnostics ───────────────────────────────────────────────────────────
    def screenshot(self, name: str = "page") -> str:
        return take_screenshot(self.driver, name)

    def page_source_contains(self, text: str) -> bool:
        return text in self.driver.page_source
