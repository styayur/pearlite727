"""Check contextual reading in installed Chrome. Run python tests/guide_browser.py."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic

from playwright.sync_api import expect, sync_playwright
from ui021_browser import Site, long_press


class GuideServer(ThreadingHTTPServer):
    # A module graph opens concurrent connections, including speculative ones.
    request_queue_size = 128


def open_copper_menu(page):
    for _ in range(4):
        page.keyboard.press("ArrowRight")
        if page.locator("#hover").text_content() == "铜":
            break
    expect(page.locator("#hover")).to_have_text("铜")
    page.keyboard.press("e")


def check(page, base, touch):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(base + "guide.html#guide/copper-thermal", wait_until="networkidle")
    title = page.get_by_role("heading", name="铜的加热与凝固")
    expect(title).to_be_visible()
    page.reload(wait_until="networkidle")
    expect(title).to_be_visible()
    page.get_by_role("button", name="返回现场").click()
    page.wait_for_load_state("networkidle")
    # Module loading and the asynchronous physics initialisation can outlive
    # a network-idle event. Assert readiness before sending the first key.
    expect(page.locator("#bench")).to_have_attribute("data-ready", "true", timeout=40000)
    assert not errors, errors
    open_copper_menu(page)
    heat = page.get_by_role("button", name="热处理", exact=True)
    if touch:
        rect = heat.bounding_box()
        long_press(page.context.new_cdp_session(page), page, rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
    else:
        heat.hover()
        page.keyboard.press("i")
    expect(title).to_be_visible()
    expect(page.locator(".pg-intro")).to_contain_text("铜片当前为 20 °C，完全固态")
    if touch:
        page.get_by_role("button", name="返回现场").tap()
    else:
        page.keyboard.press("Escape")
    expect(heat).to_be_focused()
    page.keyboard.press("Escape")
    page.keyboard.press("b")
    card = page.get_by_role("button", name="铜", exact=True)
    card.hover()
    page.keyboard.press("i")
    expect(page.locator(".pg-context")).to_contain_text("物品栏 · 铜")
    expect(page.locator(".pg-intro")).to_contain_text("取用铜")
    page.keyboard.press("Escape")
    expect(card).to_be_focused()
    page.keyboard.press("Escape")
    expect(card).to_be_hidden()

    open_copper_menu(page)
    heat.click()
    page.get_by_role("button", name="加热", exact=True).click()
    page.get_by_label("目标温度", exact=False).fill("1150")
    page.get_by_role("button", name="开始加热", exact=True).click()
    # Wait via the item/guide UI so this exercises thermal playback and menu
    # snapshots with real input, independently of the internal model clock.
    pour = page.get_by_role("button", name="浇入模具", exact=True)
    deadline = monotonic() + 20
    while True:
        open_copper_menu(page)
        if pour.is_visible():
            pour.hover()
            page.keyboard.press("i")
            intro = page.locator(".pg-intro")
            expect(intro).to_contain_text("完全液态")
            ready = "1150 °C" in intro.inner_text() and "目标温度" not in intro.inner_text()
            page.keyboard.press("Escape")
            if ready:
                break
        assert monotonic() < deadline, "Copper did not reach the selected melt temperature"
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
    pour.click()
    page.get_by_role("button", name="长条模", exact=False).click()
    open_copper_menu(page)
    page.get_by_role("button", name="查看", exact=True).click()
    info = page.locator("#menu")
    # 6.2 x 0.75 x 4.4 cm of copper in a 10 x 2 cm cavity.
    expect(info).to_contain_text("10.00 × 1.02 × 2.00 cm")
    expect(info).to_contain_text("183.32 g")
    expect(info).to_contain_text("浇铸")
    assert not errors, errors


if __name__ == "__main__":
    dist = Path(__file__).resolve().parents[1] / "dist"
    with GuideServer(("127.0.0.1", 0), partial(Site, directory=dist)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel="chrome", headless=True)
                try:
                    for width, height, touch in [(960, 640, False), (390, 844, True)]:
                        page = browser.new_page(viewport={"width":width, "height":height}, has_touch=touch)
                        check(page, f"http://127.0.0.1:{server.server_port}/pearlite727/", touch)
                        page.close()
                        print(f"Chrome {browser.version} {width}x{height} guide, focus, heating and casting passed")
                finally:
                    browser.close()
        finally:
            server.shutdown()
