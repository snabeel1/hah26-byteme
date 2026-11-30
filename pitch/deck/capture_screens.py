"""Capture crisp screenshots of the running app for the pitch deck.

Needs the backend (port 8000) and the Vite dev server (port 5173) running, and Playwright:
    pip install playwright==1.49.1     (uses the installed Microsoft Edge; no browser download)
    python pitch/deck/capture_screens.py
Never clicks "Check in", so no phone call is placed.
"""
from __future__ import annotations

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173"
OUT = Path(__file__).resolve().parent / "assets"
OUT.mkdir(exist_ok=True)


def set_range(page, index: int, value: float) -> None:
    """React-friendly way to move a range slider: native setter + input event."""
    page.evaluate(
        """([i, v]) => {
            const el = document.querySelectorAll('input[type=range]')[i];
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(el, String(v));
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }""", [index, value])


def card(page, title: str):
    return page.locator(".card", has=page.locator("h3", has_text=title)).first


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2,
                                  color_scheme="dark")
        page = ctx.new_page()

        # 1. Professor dashboard
        page.goto(f"{BASE}/?course=CS+F342&nochat=1")
        page.wait_for_selector("text=Heavy window ahead")
        page.wait_for_timeout(800)
        page.screenshot(path=OUT / "dashboard.png", clip={"x": 0, "y": 0, "width": 1440, "height": 900})
        page.locator("table").screenshot(path=OUT / "risk_table.png")
        page.locator(".card", has_text="Heavy window ahead").first.screenshot(path=OUT / "clash_alert.png")

        # 2. Aisha's page
        page.goto(f"{BASE}/?course=CS+F342&student=s01&nochat=1")
        page.wait_for_selector("text=What the midsem tells us")
        page.wait_for_selector("text=Compre marks at stake")
        page.wait_for_timeout(1200)
        card(page, "What the midsem tells us").screenshot(path=OUT / "student_reasons.png")
        page.screenshot(path=OUT / "student_page.png", clip={"x": 0, "y": 0, "width": 1440, "height": 900})

        # what-if: a realistic plan for the next three weeks
        set_range(page, 0, 95)   # attendance
        set_range(page, 1, 75)   # next quiz
        set_range(page, 2, 75)   # LMS x1.5
        page.wait_for_timeout(1500)
        card(page, "What-if simulator").screenshot(path=OUT / "whatif.png")
        card(page, "Compre marks at stake").screenshot(path=OUT / "marks_at_stake.png")
        card(page, "Grade forecaster").screenshot(path=OUT / "forecaster.png")
        card(page, "AI check-in call").screenshot(path=OUT / "checkin_idle.png")
        card(page, "Self-Advocate").locator("button").click()
        page.wait_for_selector("textarea", timeout=60000)
        page.wait_for_timeout(500)
        card(page, "Self-Advocate").screenshot(path=OUT / "self_advocate.png")

        # 3. Radar Assistant (live Groq answer)
        page.goto(f"{BASE}/?course=CS+F342&student=s01")
        page.wait_for_selector("text=What the midsem tells us")
        page.get_by_role("button", name="Open Radar Assistant").click()
        page.get_by_role("button", name="Which topics cost the most marks in the compre?").click()
        page.wait_for_selector("text=/Groq|offline assistant/", timeout=60000)
        page.wait_for_timeout(600)
        page.locator(".fixed.card").screenshot(path=OUT / "chat.png")

        browser.close()
    for f in sorted(OUT.glob("*.png")):
        print(f.name)


if __name__ == "__main__":
    sys.exit(main())
