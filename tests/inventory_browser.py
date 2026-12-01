"""Run against a served dist directory with Python Playwright and installed Chrome."""
import json
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def exercise(browser, base):
    page = browser.new_page(viewport={"width": 1100, "height": 730})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base, wait_until="networkidle")
    drawer = page.get_by_role("dialog", name="创造物品栏")
    canvas = page.locator("#bench")

    def open_drawer():
        page.keyboard.press("b")
        expect(drawer).to_be_visible()

    def closed():
        expect(drawer).to_be_hidden()
        assert not canvas.evaluate("node => node.inert")
        assert not page.locator("#menu").evaluate("node => node.inert")

    def save_menu():
        page.mouse.move(15, 18)
        page.keyboard.press("e")
        menu = page.locator("#menu")
        bench = menu.get_by_role("button", name="台面", exact=True)
        if bench.is_visible():
            bench.click()
        menu.get_by_role("button", name="保存与载入").click()
        return menu

    def read_save():
        menu = save_menu()
        menu.get_by_role("button", name="保存到浏览器").click()
        return page.evaluate("""() => Object.values(localStorage).map(v => JSON.parse(v))
            .find(record => record.type === 'scene').scene""")

    def import_save(document):
        menu = save_menu()
        menu.get_by_role("button", name="导入现场 JSON").click()
        menu.get_by_label("选择 JSON 文件").set_input_files({
            "name": "bench.json", "mimeType": "application/json",
            "buffer": json.dumps(document, ensure_ascii=False).encode("utf8")
        })
        menu.get_by_role("button", name="读取").click()
        expect(menu).to_be_hidden()

    open_drawer()
    copper = drawer.get_by_role("button", name="铜", exact=True)
    copper.hover()
    page.keyboard.press("i")
    expect(page.locator("#reader")).to_contain_text("取用铜")
    page.keyboard.press("Escape")
    expect(copper).to_be_focused()
    copper.click()
    closed()
    first = read_save()
    assert len(first["items"]) == 4
    open_drawer()
    copper.hover()
    page.mouse.down()
    page.mouse.move(30, 40, steps=12)
    page.mouse.up()
    closed()
    second = read_save()
    assert len(second["items"]) == 5
    assert second["items"][-2]["id"] != second["items"][-1]["id"]

    open_drawer()
    drawer.get_by_role("button", name="配置配方").click()
    drawer.get_by_label("碳含量（wt%）").fill("0.51")
    drawer.get_by_label("形状").select_option("sheet")
    drawer.get_by_label("取出温度（°C）").fill("500")
    drawer.get_by_role("button", name="取用并保留配方").click()
    closed()
    third = read_save()
    assert third["recipes"][0]["temperature"] == 500
    assert third["items"][-1]["recipe"]["carbon"] == .51
    open_drawer()
    drawer.get_by_role("button", name="自配铁碳 · 0.51").click()
    closed()
    current = read_save()
    assert len(current["items"]) == 7

    # Reuse the same IDs, shape and starting pose with opposite velocities.
    # Saving after physics steps observes the solved direction in each load.
    current["held"] = None
    item = current["items"][0]
    item["motion"].update(position=[0, 30, 25], linear=[40, 0, 0], sleeping=False)
    document = {"application": current["application"], "version": current["version"],
                "model": current["modelVersion"], "type": "scene", "scene": current}
    import_save(document)
    page.wait_for_timeout(180)
    observed = read_save()["items"][0]["motion"]
    assert observed["position"][0] > 1 and observed["position"][1] < 29, observed
    item["motion"]["linear"] = [-40, 0, 0]
    import_save(document)
    page.wait_for_timeout(180)
    solved = read_save()["items"][0]["motion"]["position"]
    assert solved[0] < -1 and solved[1] < 29, solved

    fixture = json.loads(Path(__file__).with_name("workshop-v021-fixture.json").read_text(encoding="utf8"))
    import_save(fixture["scene"])
    migrated = read_save()
    for original, item in zip(fixture["scene"]["scene"]["items"], migrated["items"], strict=True):
        for key in ["id", "parts", "parent", "origin", "marks", "stored", "history"]:
            assert item[key] == original[key], key
        assert len(item["motion"]["rotation"]) == 4

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mobile.on("pageerror", lambda error: errors.append(str(error)))
    mobile.goto(base, wait_until="networkidle")
    mobile.keyboard.press("b")
    panel = mobile.locator(".inv-panel").bounding_box()
    assert panel and 0 <= panel["x"] <= 390 - panel["width"]
    mobile.get_by_role("button", name="工具", exact=True).tap()
    mobile.get_by_role("button", name="组合锤", exact=True).tap()
    expect(mobile.locator("#inventory")).to_be_hidden()
    assert not mobile.locator("#bench").evaluate("node => node.inert")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            exercise(browser, sys.argv[1])
            print("Inventory click, drag, focus, recipe replay, physics reload, v0.2.1 import and touch passed in Chrome", browser.version)
        finally:
            browser.close()
