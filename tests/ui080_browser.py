"""Kinetics reference-steel track through real browser input; instrumentation only reads state.

Usage: python tests/ui080_browser.py site [chrome|firefox|webkit]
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

        scene()
        click('取材')
        click('另取实验参考钢 MC-2-2（含实测贝氏体等温曲线）')
        rid = state()['held']
        assert rid
        page.keyboard.press('Space')
        ref = item(rid)
        assert ref['reference'] == {'steel': 'MC-2-2', 'version': 'kinetics-1'}
        assert ref['kinetics']['phase'] == 'austenitized'
        assert ref['kinetics']['seconds'] == 0 and ref['kinetics']['holdT'] is None
        assert ref.get('thermal') is None and ref.get('recipe') is None and not ref['marks']
        assert ref['micro']['version'] == 'metallogenesis-1'
        assert ref['micro']['initialization'] == 'kinetics'

        choose(rid)
        assert not page.get_by_role('button', name='热处理', exact=True).is_visible()
        click('等温贝氏体处理')
        click('开始等温保温')
        options = page.get_by_label('等温温度（实测温点）', exact=True)
        option_text = ' '.join(options.locator('option').all_inner_texts())
        assert '540' in option_text and '未转变对照' in option_text
        options.select_option('475')
        page.get_by_label('回放倍率（实验时间加速）', exact=True).select_option('120')
        click('开始保温')
        assert item(rid)['kinetics']['phase'] == 'holding'
        assert item(rid)['kinetics']['playback'] == 120

        page.wait_for_function("""id=>{
          const p=inspection.world.scene.items.find(p=>p.id===id);
          return p.kinetics.phase==='holding' && p.kinetics.seconds>60;
        }""", arg=rid, timeout=60000)
        holding = item(rid)['kinetics']
        assert holding['seconds'] > 0

        choose(rid)
        click('等温贝氏体处理')
        click('暂停保温')
        paused = item(rid)['kinetics']
        assert paused['phase'] == 'paused'
        page.wait_for_timeout(600)
        assert item(rid)['kinetics']['seconds'] == paused['seconds']
        choose(rid)
        click('等温贝氏体处理')
        click('继续保温')
        page.wait_for_function("""({id,seconds})=>inspection.world.scene.items.find(p=>p.id===id).kinetics.seconds>seconds""",
                               arg={'id': rid, 'seconds': paused['seconds']}, timeout=30000)
        assert item(rid)['kinetics']['phase'] == 'holding'

        choose(rid)
        click('查看')
        expect(page.get_by_text('实验钢种', exact=True)).to_be_visible()
        expect(page.get_by_text('MC-2-2', exact=False).first).to_be_visible()
        page.keyboard.press('Escape')
        choose(rid)
        click('进入材料内部')
        dialog = page.get_by_role('dialog', name='材料内部', exact=True)
        expect(dialog).to_be_visible()
        readout = page.locator('.micro-status').inner_text()
        assert 'measured' in readout and '475 °C' in readout
        page.keyboard.press('Escape')
        choose(rid)
        click('等温贝氏体处理')
        click('实验曲线与数据')
        expect(page.get_by_role('heading', name='贝氏体等温动力学 · 实验参考钢', exact=True)).to_be_visible()
        figure = page.locator('figure svg')
        expect(figure).to_be_visible()
        assert figure.get_attribute('aria-label') == 'MC-2-2 实测等温转变曲线族'
        page.locator('figure .pg-select select').select_option('cct')
        assert figure.get_attribute('aria-label') == 'MC-2-2 实测连续冷却参考曲线'
        page.keyboard.press('Escape')

        scene()
        click('保存与载入')
        click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        saved = item(rid)['kinetics']
        page.reload(wait_until='networkidle')
        scene()
        click('保存与载入')
        click('恢复保存')
        page.get_by_text('已恢复现场', exact=True).wait_for()
        assert page.locator('#menu').is_hidden(), page.locator('#notice').inner_text()
        restored = item(rid)
        assert restored['kinetics']['phase'] == saved['phase']
        assert restored['kinetics']['holdT'] == saved['holdT']
        assert restored['kinetics']['playback'] == saved['playback']
        assert restored['kinetics']['seconds'] >= saved['seconds']
        assert restored['reference'] == {'steel': 'MC-2-2', 'version': 'kinetics-1'}
        assert restored['micro']['initialization'] == 'kinetics'

        assert not errors, errors
        print(json.dumps({'browser': name, 'version': browser.version,
                          'reference': rid, 'kinetics': saved,
                          'errors': errors}), flush=True)
        browser.close()
