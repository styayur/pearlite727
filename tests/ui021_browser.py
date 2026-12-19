"""Run with Python Playwright and installed Chrome: python tests/ui021_browser.py"""
import functools
import json
import math
import os
import shutil
import subprocess
import tempfile
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


@contextmanager
def chrome(pw):
    # Playwright normally forces every page to stay focused/visible. Attach to
    # the default context of a disposable Chrome profile with that override off.
    exe = os.environ.get("CHROME_PATH") or shutil.which("google-chrome") or shutil.which("chrome")
    if not exe:
        exe = Path(os.environ["ProgramFiles"]) / "Google/Chrome/Application/chrome.exe"
    with tempfile.TemporaryDirectory() as profile:
        process = subprocess.Popen([str(exe), "--headless", "--no-first-run", "--remote-debugging-port=0",
            "--user-data-dir="+profile, "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            port = Path(profile) / "DevToolsActivePort"
            for _ in range(200):
                try:
                    lines = port.read_text().splitlines()
                except (FileNotFoundError, PermissionError):
                    # Chrome can briefly hold this file while publishing its port.
                    lines = []
                if lines and lines[0].isdigit():
                    break
                time.sleep(.05)
            else:
                raise TimeoutError("Chrome did not publish its debugging port")
            downloads = Path(profile) / "downloads"
            downloads.mkdir()
            browser = pw.chromium.connect_over_cdp("http://127.0.0.1:"+lines[0],
                no_defaults=True, artifacts_dir=downloads)
            try:
                browser.new_browser_cdp_session().send("Browser.setDownloadBehavior", {
                    "behavior":"allowAndName", "downloadPath":str(downloads), "eventsEnabled":True})
                yield browser
            finally:
                browser.new_browser_cdp_session().send("Browser.close")
        finally:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


class Site(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return super().translate_path(path.removeprefix("/pearlite727"))

    def log_message(self, *args):
        pass


def install_probes(page):
    # Instrument only responses in this isolated browser. The original renderer,
    # command, picker, audio nodes and input handlers all execute normally.
    def probe_app(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + "\nwindow.ui={world,bench};")

    def probe_raster(route):
        response = route.fetch()
        source = response.text()
        hook = "function paint(body,project,eye,hover) {"
        assert source.count(hook) == 1
        route.fulfill(response=response, body=source.replace(hook, hook + """
          if(body.held && (!body.part || body.part===uiHead())) {
            window.toolTip=body.world(-body.item.size[0]/2,0,0);
            window.toolPixel=project(...toolTip);
          }
          function uiHead() {
            return window.ui?.world.scene.items.find(p=>p.id===body.id)?.parts[0];
          }
        """))

    page.route("**/app.js", probe_app)
    page.route("**/bench-raster.js", probe_raster)
    page.add_init_script("""window.sounds=0;
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...args){start.apply(this,args);sounds++};
    """)


def button(page, label):
    return page.locator("#menu").get_by_role("button", name=label, exact=True)


def choose(page, label):
    button(page, label).click(force=True)


def find_top(page, item):
    return page.evaluate("""id=>{
      let best=null;
      for(let y=4;y<innerHeight;y+=5)for(let x=4;x<innerWidth;x+=5){
        const h=ui.bench.pick(x,y);
        if(h?.surface!=='top' || (h.part||h.id)!==id)continue;
        const d=Math.hypot(h.u-.5,h.v-.5);
        if(!best || best.d>d)best={x,y,d,...h};
      }
      if(!best)throw Error('No exposed top for '+id);
      return best;
    }""", item)


def open_at(page, x, y):
    page.mouse.move(x, y)
    page.keyboard.press("e")


def scene_option(page, *labels):
    open_at(page, 15, 15)
    for label in labels:
        choose(page, label)


def state(page):
    return page.evaluate("({items:ui.world.scene.items,held:ui.world.scene.held})")


def bounds(page):
    r = page.locator("#menu").bounding_box()
    size = page.viewport_size
    assert r and r["x"] >= 7 and r["y"] >= 7
    assert r["x"] + r["width"] <= size["width"] - 7
    assert r["y"] + r["height"] <= size["height"] - 7


def long_press(cdp, page, x, y):
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    page.wait_for_timeout(680)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


def menu_checks(page, touch):
    cdp = page.context.new_cdp_session(page) if touch else None

    def select(label):
        b = button(page, label)
        b.tap() if touch else b.click()

    def open_head():
        h = find_top(page, "p1")
        if touch:
            long_press(cdp, page, h["x"], h["y"])
        else:
            open_at(page, h["x"], h["y"])

    def explain(label, carbon):
        b = button(page, label)
        camera = page.evaluate("ui.bench.getCamera()")
        if touch:
            rect = b.bounding_box()
            long_press(cdp, page, rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
        else:
            b.hover()
            page.keyboard.press("i")
        aside = page.locator(".pg-context")
        assert carbon + " wt%C" in aside.inner_text()
        assert "20 °C" in aside.inner_text()
        chapter = {"热处理":"heating","开始加热":"heating","查看":"section","读懂这条曲线":"cooling-curves"}[label]
        assert page.url.endswith("#guide/"+chapter)
        if touch:
            page.get_by_role("button", name="返回现场").tap()
        else:
            page.keyboard.press("Escape")
        assert b.evaluate("b=>document.activeElement===b"), label
        assert page.evaluate("ui.bench.getCamera()") == camera
        bounds(page)

    if touch:
        long_press(cdp, page, 384, 838)
        bounds(page)
        page.touchscreen.tap(10, 10)
    open_head()
    select("成形与装配")
    select("装配锤柄")
    candidate = page.locator("#menu button").filter(has_text="p3")
    candidate.tap() if touch else candidate.click()
    open_head()
    select("锤与部件")
    handle = page.locator("#menu button").filter(has_text="柄 · ")
    handle.tap() if touch else handle.click()
    assert "p3" in page.locator("#menu .heading").inner_text()
    explain("热处理", "0.18")
    explain("查看", "0.18")
    select("热处理")
    select("加热")
    explain("开始加热", "0.18")
    select("‹ 返回")
    select("‹ 返回")
    select("查看")
    select("热过程曲线")
    explain("读懂这条曲线", "0.18")
    for _ in range(3):
        select("‹ 返回")
    assert handle.evaluate("b=>document.activeElement===b")
    select("‹ 返回")
    explain("查看", "0.45")
    print(("touch 390x844" if touch else "desktop 960x640"), "p1 > p3 > guide/heat/curve > p1; focus, bounds, camera OK", flush=True)
    if not touch:
        # Apply a real treatment to the handle, then read while it is running.
        select("锤与部件")
        handle.click()
        select("热处理")
        select("加热")
        select("开始加热")
        open_head()
        select("锤与部件")
        handle.click()
        button(page, "热处理").hover()
        page.keyboard.press("i")
        page.locator(".pg-guide").wait_for()
        tick = "ui.world.scene.items.find(p=>p.id==='p3').thermal.tick"
        during = page.evaluate(tick)
        assert page.evaluate("ui.world.scene.items.find(p=>p.id==='p1').thermal.tick") == 0
        page.wait_for_timeout(240)
        assert page.evaluate(tick) == during
        page.keyboard.press("Escape")
        page.wait_for_function(f"{tick}>{during}")
        # Fault injection: replace the selected handle while its guide is open.
        page.keyboard.press("i")
        page.locator(".pg-guide").wait_for()
        page.evaluate("""ui.world.run('replace',{id:'p4',index:1,other:'p2'});ui.bench.draw(ui.world.scene)""")
        page.keyboard.press("Escape")
        assert page.locator("#menu").is_hidden() and page.locator("#bench").evaluate("b=>b===document.activeElement")
        h = find_top(page, "p3")
        open_at(page, h["x"], h["y"])
        page.evaluate("""ui.world.run('cut',{id:'p3',fraction:.5});ui.bench.draw(ui.world.scene)""")
        page.keyboard.press("i")
        assert page.locator("#menu").is_hidden() and page.locator("#reader").is_hidden()
        print("handle heating only; reader suspended and resumed thermal steps; replacement/cut invalidated context", flush=True)


def prepare_tool(page, kind):
    h = find_top(page, "p1")
    open_at(page, h["x"], h["y"])
    choose(page, "成形与装配")
    if kind == "hammer":
        choose(page, "装配锤柄")
        page.locator("#menu button").filter(has_text="p3").click(force=True)
    else:
        choose(page, "制成压头")
    h = find_top(page, "p1")
    open_at(page, h["x"], h["y"])
    choose(page, "拿起")
    scene_option(page, "时间与力度")
    page.get_by_label("模拟时间", exact=True).select_option("pause")
    page.get_by_label("模拟速度").select_option("4")
    page.get_by_label("接触提示音").select_option("on")
    choose(page, "应用")


def strike_checks(page, kind):
    prepare_tool(page, kind)
    h = find_top(page, "p2")
    x, y = h["x"], h["y"]
    before = state(page)
    baseline = next(p for p in before["items"] if p["id"] == "p2")
    # The camera-independent tip of the tool must reach the original surface.
    l, height, w = baseline["size"]
    px, pz = baseline["position"]
    tip = [px+(h["u"]-.5)*l, height, pz+(h["v"]-.5)*w]
    page.clock.pause_at(datetime(2025, 1, 1, 0, 1, tzinfo=timezone.utc))

    def strike():
        page.mouse.click(x, y)
        assert page.evaluate("ui.bench.striking")

    def clear():
        page.clock.fast_forward(1200)
        assert state(page) == before and page.evaluate("sounds") == 0
        assert not page.evaluate("ui.bench.striking")

    strike()
    page.clock.run_for(32)
    page.mouse.dblclick(x, y)
    page.keyboard.press("Escape")
    clear()
    strike()
    page.keyboard.press("i")
    page.locator(".pg-guide").wait_for()
    page.clock.fast_forward(1200)
    page.keyboard.press("Escape")
    clear()
    strike()
    scene_option(page, "保存与载入", "保存到浏览器")
    page.get_by_text('现场已保存并验证', exact=True).wait_for()
    clear()
    strike()
    with page.expect_download() as result:
        scene_option(page, "保存与载入", "导出现场 JSON")
    exported = result.value.path().read_bytes()
    assert json.loads(exported)["scene"]["items"] == before["items"]
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    clear()
    strike()
    scene_option(page, "保存与载入", "恢复保存")
    page.get_by_text('已恢复现场', exact=True).wait_for()
    clear()
    strike()
    scene_option(page, "重新摆台", "恢复初始三件材料")
    assert state(page)["held"] is None
    page.clock.fast_forward(1200)
    scene_option(page, "保存与载入", "恢复保存")
    page.get_by_text('已恢复现场', exact=True).wait_for()
    clear()
    strike()
    other = page.context.new_page()
    other.bring_to_front()
    assert page.evaluate("document.hidden && !ui.bench.striking")
    page.bring_to_front()
    assert page.evaluate("!document.hidden")
    other.close()
    clear()
    strike()
    page.mouse.dblclick(x, y)
    page.clock.run_for(48)
    assert state(page) == before and page.evaluate("sounds") == 0
    page.mouse.move(60, 50)
    page.mouse.down()
    page.mouse.move(85, 55)
    page.mouse.up()
    # Jump over the entire nominal duration. The first late frame must still
    # display the contact pose, issue one sound and commit exactly one mark.
    page.clock.fast_forward(1800)
    landed = state(page)
    actual = next(p for p in landed["items"] if p["id"] == "p2")
    mark, = actual["marks"]
    assert mark["tool"] == kind and (mark["u"], mark["v"]) == (h["u"], h["v"])
    assert actual["thermal"]["coldWork"] > baseline["thermal"]["coldWork"]
    assert len(actual["history"]) == len(baseline["history"]) + 1
    assert page.evaluate("sounds") == 1 and page.evaluate("ui.bench.striking")
    assert math.dist(page.evaluate("toolTip"), tip) < 1e-7
    covered = page.evaluate("ui.bench.pick(toolPixel[0],toolPixel[1])")
    assert covered and covered["id"] == before["held"]
    page.mouse.dblclick(*page.evaluate("toolPixel.slice(0,2)"))
    page.keyboard.press("Escape")
    page.clock.fast_forward(1200)
    assert state(page) == landed and page.evaluate("sounds") == 1
    scene_option(page, "撤销")
    assert state(page) == before
    # Normal foreground animation can run again after all cancellations.
    scene_option(page, "时间与力度")
    page.get_by_label("模拟时间", exact=True).select_option("run")
    page.get_by_label("模拟速度").select_option("0.25")
    choose(page, "应用")
    h = find_top(page, "p2")
    page.mouse.click(h["x"], h["y"])
    page.mouse.down()  # second press outlives recovery
    for elapsed in range(16, 850, 16):
        page.clock.run_for(16)
        marks, sounds = page.evaluate("[ui.world.scene.items.find(p=>p.id==='p2').marks.length,sounds]")
        assert marks == sounds - 1
        if marks:
            expected = [px+(h["u"]-.5)*l,height,pz+(h["v"]-.5)*w]
            assert math.dist(page.evaluate("toolTip"), expected) < 1e-7
            break
    else:
        raise AssertionError("regular frames failed to reach contact")
    page.clock.run_for(1000)
    page.mouse.up()
    assert not page.evaluate("ui.bench.striking") and page.evaluate("sounds") == 2
    marked = state(page)
    scene_option(page, "保存与载入", "保存到浏览器")
    page.get_by_text('现场已保存并验证', exact=True).wait_for()
    scene_option(page, "重新摆台", "恢复初始三件材料")
    scene_option(page, "保存与载入", "恢复保存")
    page.get_by_text('已恢复现场', exact=True).wait_for()
    assert state(page) == marked and not page.evaluate("ui.bench.striking")
    # Import pre-contact state over a marked scene, keeping the same IDs.
    page.mouse.click(h["x"], h["y"])
    assert page.evaluate("ui.bench.striking")
    scene_option(page, "保存与载入", "导入现场 JSON")
    page.locator('input[type=file]').set_input_files({
        "name":"scene.json","mimeType":"application/json","buffer":exported})
    choose(page, "读取")
    page.locator("#menu").wait_for(state="hidden")
    page.clock.fast_forward(1200)
    assert state(page) == before and page.evaluate("sounds") == 2
    print(f"{kind}: at 48ms 0 marks/0 sounds; late contact 1/1; regular contact {elapsed}ms; tip error <1e-7 cm; "
          "Esc/guide/save/load/JSON/reset/visibility/double-click/undo/restrike OK", flush=True)


def main():
    root = Path(__file__).resolve().parents[1] / "dist"
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Site, directory=root))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/pearlite727/"
    try:
        with sync_playwright() as pw, chrome(pw) as browser:
            print("Chrome", browser.version, flush=True)
            for case in ["desktop", "touch", "hammer", "punch"]:
                touch = case == "touch"
                size = {"width":390,"height":844} if touch else {"width":960,"height":640}
                test_tool = case in ["hammer", "punch"]
                context = browser.contexts[0] if test_tool else browser.new_context(has_touch=touch, is_mobile=touch, viewport=size)
                page = context.new_page()
                page.set_viewport_size(size)
                page.bring_to_front()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                install_probes(page)
                if test_tool:
                    page.clock.install(time=datetime(2025, 1, 1, tzinfo=timezone.utc))
                page.goto(url, wait_until="networkidle")
                if case in ["desktop", "touch"]:
                    menu_checks(page, touch)
                else:
                    strike_checks(page, case)
                assert not errors, errors
                if test_tool:
                    page.close()
                else:
                    context.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
