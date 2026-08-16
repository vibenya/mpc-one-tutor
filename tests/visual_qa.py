from pathlib import Path
from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parent.parent
OUTPUTS = ROOT / "outputs"
OUTPUTS.mkdir(exist_ok=True)
BASE_URL = "http://localhost:3000"


def check_library(page, viewport_name: str):
    page.goto(BASE_URL)
    page.wait_for_load_state("networkidle")

    assert page.title() == "MPC One Tutor"
    assert page.get_by_test_id("lesson-library").is_visible()
    assert page.get_by_role("heading", name="Выберите урок").is_visible()
    assert page.locator("[data-testid^='lesson-card-']").count() >= 8
    assert page.get_by_role("button", name="Lo-fi hip-hop").is_visible()
    assert page.get_by_role("button", name="Акустический Looper").is_visible()
    assert page.get_by_role("button", name="Открыть LIVE-тренера").is_visible()
    assert page.get_by_test_id("mpc-device").count() == 0
    assert page.locator(".hero, .agent-strip, footer").count() == 0

    body_widths = page.evaluate(
        """() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth })"""
    )
    assert body_widths["document"] <= body_widths["viewport"] + 1
    page.screenshot(path=OUTPUTS / f"{viewport_name}-library.png", full_page=True)


def check_live_mode(page, viewport_name: str):
    page.get_by_role("button", name="Открыть LIVE-тренера").click()
    assert page.get_by_role("heading", name="Живой тренер").is_visible()
    assert page.get_by_role("button", name="Начать разговор").is_visible()
    assert page.get_by_test_id("mpc-device").is_visible()

    page.evaluate(
        """() => window.MPCTutor.liveCue({
          title: 'Откройте Looper',
          instruction: 'Удерживайте SHIFT и нажмите SAMPLER.',
          controls: ['shift', 'sampler'],
          action: 'hold'
        })"""
    )
    assert page.get_by_text("Откройте Looper", exact=True).is_visible()
    assert page.locator('[data-control-id="shift"]').get_attribute("aria-current") == "step"
    assert page.locator('[data-control-id="sampler"]').get_attribute("aria-current") == "step"

    body_widths = page.evaluate(
        """() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth })"""
    )
    assert body_widths["document"] <= body_widths["viewport"] + 1
    page.screenshot(path=OUTPUTS / f"{viewport_name}-live.png", full_page=True)
    page.get_by_role("button", name="Все уроки").click()


def open_first_lesson(page, viewport_name: str):
    page.get_by_role("button", name="Экскурсия по панели").click()
    assert page.get_by_test_id("mpc-device").is_visible()
    assert page.locator("[data-control-id]").count() >= 50
    assert page.locator("[data-control-id].is-active").get_attribute("data-control-id") == "screen"
    assert page.get_by_role("button", name="Все уроки").is_visible()

    size = page.get_by_test_id("mpc-device").bounding_box()
    assert size is not None
    assert abs(size["width"] - size["height"]) < 2

    body_widths = page.evaluate(
        """() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth })"""
    )
    assert body_widths["document"] <= body_widths["viewport"] + 1

    page.screenshot(path=OUTPUTS / f"{viewport_name}-lesson.png", full_page=True)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    desktop = browser.new_page(viewport={"width": 1440, "height": 1100}, device_scale_factor=1)
    console_errors = []
    desktop.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    desktop.on("pageerror", lambda error: console_errors.append(str(error)))
    check_library(desktop, "desktop")
    check_live_mode(desktop, "desktop")
    open_first_lesson(desktop, "desktop")

    desktop.get_by_role("button", name="Наложение").click()
    desktop.wait_for_timeout(250)
    assert "view-overlay" in desktop.get_by_test_id("mpc-device").get_attribute("class")
    desktop.screenshot(path=OUTPUTS / "alignment-overlay.png", full_page=False)

    desktop.get_by_role("button", name="Все уроки").click()
    assert desktop.get_by_test_id("lesson-library").is_visible()
    desktop.get_by_role("button", name="Сочетания с Shift").click()
    assert desktop.locator('[data-control-id="shift"]').get_attribute("aria-current") == "step"
    assert desktop.locator('[data-control-id="browse"]').get_attribute("aria-current") == "step"

    desktop.get_by_role("button", name="JSON / YAML").click()
    editor = desktop.get_by_label("Сценарий в формате YAML")
    assert editor.is_visible()
    editor.fill("title: broken\nsteps: []")
    desktop.get_by_role("button", name="Запустить сценарий").click()
    assert desktop.get_by_role("alert").is_visible()

    desktop.get_by_role("button", name="Пример").click()
    desktop.get_by_role("button", name="Запустить сценарий").click()
    assert desktop.get_by_text("Сценарий от агента", exact=True).is_visible()
    assert desktop.evaluate("() => window.MPCTutor.controls().length") >= 50
    desktop.evaluate(
        """() => window.MPCTutor.load({
          schemaVersion: 1,
          title: 'API smoke',
          summary: 'Loaded through handle',
          steps: [{ title: 'Redo', instruction: 'Shift + Undo', control: 'redo', action: 'hold' }]
        })"""
    )
    assert desktop.locator('[data-control-id="shift"]').get_attribute("aria-current") == "step"
    assert desktop.locator('[data-control-id="undo"]').get_attribute("aria-current") == "step"
    assert not console_errors, f"Browser console errors: {console_errors}"

    missing_key = desktop.request.post(f"{BASE_URL}/api/realtime/session")
    assert missing_key.status == 503
    assert missing_key.json()["code"] == "live_not_configured"

    mobile = browser.new_page(
        viewport={"width": 390, "height": 844},
        device_scale_factor=1,
        is_mobile=True,
        has_touch=True,
    )
    check_library(mobile, "mobile")
    check_live_mode(mobile, "mobile")
    open_first_lesson(mobile, "mobile")
    mobile.get_by_role("button", name="Увеличить").click()
    viewport = mobile.locator(".device-viewport")
    widths = viewport.evaluate(
        """el => ({ client: el.clientWidth, scroll: el.scrollWidth, body: document.documentElement.scrollWidth, viewport: innerWidth })"""
    )
    assert widths["scroll"] > widths["client"]
    assert widths["body"] <= widths["viewport"] + 1
    mobile.screenshot(path=OUTPUTS / "mobile-zoom.png", full_page=False)

    browser.close()

print("Visual QA passed: library, LIVE, overlay, YAML/API, mobile, and zoom.")
