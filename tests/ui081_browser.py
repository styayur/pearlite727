"""v0.8.1 empiricism browser path: 540 no-transformation control, parallel
reference items, continuous internal observation, pause + reload with two
items, and internal-view resource release.

Usage: python tests/ui081_browser.py site [chrome|firefox|webkit]
"""
import json
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
with sync_playwright() as pw:
    engines = [('chrome', pw.chromium, {'channel': 'chrome'}),
               ('firefox', pw.firefox, {}), ('webkit', pw.webkit, {})]
    for name, engine, options in engines:
        if len(sys.argv) > 2 and name != sys.argv[2]:
            continue
        browser = engine.launch(**options)
        page = browser.new_page(viewport={'width': 1100, 'height': 730})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
        def expose(route):
            response = route.fetch()
            route.fulfill(response=response, body=response.text() +
                          '\nwindow.inspection={world,bench,physics};')
        page.route('**/app.js', expose)
        page.goto(base, wait_until='networkidle')
        def click(text):
            page.get_by_role('button', name=text, exact=True).click()
        def state():
            return page.evaluate('inspection.world.scene')
        def refs():
            return [p for p in state()['items'] if p.get('reference')]
        def item(id):
            return next(p for p in state()['items'] if p['id'] == id)
        def dismiss():
            for _ in range(8):
                if page.locator('#menu').is_hidden():
                    return
                page.keyboard.press('Escape')
        def scene():
            dismiss()
            page.keyboard.press('ArrowRight')
            page.keyboard.press('e')
            b = page.get_by_role('button', name='台面', exact=True)
            if b.is_visible():
                b.click()
        def choose(id):
            scene()
            click('选择物品')
            page.get_by_role('button', name=' · ' + id, exact=False).click()
        def supply_ref():
            scene()
            click('取材')
            click('另取实验参考钢 MC-2-2（含实测贝氏体等温曲线）')
            rid = state()['held']
            page.keyboard.press('Space')
            return rid

        a = supply_ref()
        b = supply_ref()
        assert a and b and a != b
        assert len(refs()) == 2

        # Two reference items hold isothermally in parallel: A transforms at
        # 475 °C, B runs the measured 540 °C no-transformation control.
        choose(a)
        click('等温贝氏体处理')
        click('开始等温保温')
        options = page.get_by_label('等温温度（实测温点）', exact=True)
        option_text = ' '.join(options.locator('option').all_inner_texts())
        assert '540' in option_text and '未转变对照' in option_text
        options.select_option('475')
        page.get_by_label('回放倍率（实验时间加速）', exact=True).select_option('120')
        click('开始保温')
        choose(b)
        click('等温贝氏体处理')
        click('开始等温保温')
        page.get_by_label('等温温度（实测温点）', exact=True).select_option('540')
        page.get_by_label('回放倍率（实验时间加速）', exact=True).select_option('120')
        click('开始保温')
        assert item(a)['kinetics']['holdT'] == 475
        assert item(b)['kinetics']['holdT'] == 540
        assert item(a)['kinetics']['phase'] == item(b)['kinetics']['phase'] == 'holding'

        page.wait_for_function("""({a,b})=>{
          const items=inspection.world.scene.items;
          return items.find(p=>p.id===a).kinetics.seconds>120 &&
                 items.find(p=>p.id===b).kinetics.seconds>120;
        }""", arg={'a': a, 'b': b}, timeout=60000)
        ka, kb = item(a)['kinetics'], item(b)['kinetics']
        assert ka['seconds'] > 120 and kb['seconds'] > 120

        # The 540 °C control stays at a zero measured fraction while A's
        # readout keeps advancing: internal observation is the user-visible
        # source of truth for both.
        choose(b)
        click('进入材料内部')
        dialog = page.get_by_role('dialog', name='材料内部', exact=True)
        expect(dialog).to_be_visible()
        readout_b = page.locator('.micro-status').inner_text()
        assert 'measured' in readout_b and '540 °C 等温' in readout_b
        page.wait_for_timeout(1200)
        assert '贝氏体 0.0%（measured）' in page.locator('.micro-status').inner_text()
        page.keyboard.press('Escape')

        choose(a)
        click('进入材料内部')
        expect(page.get_by_role('dialog', name='材料内部', exact=True)).to_be_visible()
        first = page.locator('.micro-status').inner_text()
        page.wait_for_timeout(1500)
        second = page.locator('.micro-status').inner_text()
        assert 'measured' in first and '475 °C' in first
        assert first != second, 'internal readout must keep advancing while observed'
        page.keyboard.press('Escape')

        # Pause the control, save, reload and restore: both items resume
        # exactly per the archive contract.
        choose(b)
        click('等温贝氏体处理')
        click('暂停保温')
        assert item(b)['kinetics']['phase'] == 'paused'
        scene()
        click('保存与载入')
        click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        saved_a, saved_b = item(a)['kinetics'], item(b)['kinetics']
        page.reload(wait_until='networkidle')
        scene()
        click('保存与载入')
        click('恢复保存')
        page.get_by_text('已恢复现场', exact=True).wait_for()
        assert page.locator('#menu').is_hidden(), page.locator('#notice').inner_text()
        ra, rb = item(a), item(b)
        assert ra['kinetics']['phase'] == 'holding'
        assert ra['kinetics']['holdT'] == 475
        assert ra['kinetics']['seconds'] >= saved_a['seconds']
        assert rb['kinetics']['phase'] == 'paused'
        assert rb['kinetics']['holdT'] == 540
        assert abs(rb['kinetics']['seconds'] - saved_b['seconds']) < 1e-9
        assert ra['reference'] == rb['reference'] == {'steel': 'MC-2-2', 'version': 'kinetics-1'}

        # Resource release: repeated internal view entry/exit on the active
        # hold must not leak (JS heap, Chrome only) and must stay error-free.
        if name == 'chrome':
            before = page.evaluate('performance.memory.usedJSHeapSize')
        for _ in range(5):
            choose(a)
            click('进入材料内部')
            page.wait_for_timeout(200)
            page.keyboard.press('Escape')
            page.wait_for_timeout(100)
        if name == 'chrome':
            after = page.evaluate('performance.memory.usedJSHeapSize')
            growth = after - before
            assert growth < 50 * 1024 * 1024, growth
        else:
            growth = None

        choose(b)
        click('等温贝氏体处理')
        click('终止保温')
        assert item(b)['kinetics']['phase'] == 'stopped'
        assert item(b)['kinetics']['seconds'] == saved_b['seconds']

        assert not errors, errors
        print(json.dumps({'browser': name, 'version': browser.version,
                          'itemA': a, 'itemB': b,
                          'savedA': saved_a, 'savedB': saved_b,
                          'heapGrowthBytes': growth,
                          'errors': errors}), flush=True)
        browser.close()
