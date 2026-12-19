"""Real input consolidation checks in Chrome, Firefox and Playwright WebKit.

Usage: python tests/ui061_browser.py site
The probe only reads material state and rendered hit locations.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
with sync_playwright() as pw:
    engines = [('chrome', pw.chromium, {'channel': 'chrome'}),
               ('firefox', pw.firefox, {}), ('webkit', pw.webkit, {})]
    for name, engine, options in engines:
        browser = engine.launch(**options)
        for width, height in [(1100, 730), (800, 600), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
            page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)

            def expose(route):
                response = route.fetch()
                route.fulfill(response=response, body=response.text() + '\nwindow.inspection={world,bench};')
            page.route('**/app.js', expose)
            page.goto(base, wait_until='networkidle')

            def click(label):
                page.get_by_role('button', name=label, exact=True).click()

            def state():
                return page.evaluate('inspection.world.scene')

            def scene_menu():
                for _ in range(8):
                    if page.locator('#menu').is_hidden():
                        break
                    page.keyboard.press('Escape')
                page.keyboard.press('ArrowRight')
                page.keyboard.press('e')
                if page.get_by_role('button', name='台面', exact=True).is_visible():
                    click('台面')

            def choose(id):
                scene_menu()
                click('选择物品')
                page.get_by_role('button', name=' · ' + id, exact=False).click()

            page.keyboard.press('b')
            click('工具')
            cards = page.locator('#inventory .inv-card')
            for title in ['坩埚', '方锭模', '长条模', '平板模', '接收托盘']:
                image = cards.filter(has=page.get_by_text(title, exact=True)).locator('img')
                expect(image).to_be_visible()
                assert image.evaluate('(i)=>i.complete && i.naturalWidth===144')
            if name == 'chrome' and width == 1100:
                Path('artifacts/v061').mkdir(parents=True, exist_ok=True)
                page.screenshot(path='artifacts/v061/inventory-after.png')
            crucible = cards.filter(has=page.get_by_text('坩埚', exact=True))
            icon = crucible.locator('img').get_attribute('src')
            crucible.hover()
            page.keyboard.press('i')
            expect(page.locator('#reader h1')).to_have_text('坩埚、分流与脱模')
            page.keyboard.press('Escape')
            crucible.click()
            container = state()['held']
            page.keyboard.press('Space')
            choose(container)
            click('移位与收纳')
            click('收起')
            page.keyboard.press('b')
            click('个人收藏')
            stored = cards.filter(has=page.get_by_text('坩埚', exact=True))
            assert stored.locator('img').get_attribute('src') == icon
            stored.click()
            assert state()['held'] == container
            page.keyboard.press('Space')

            page.keyboard.press('b')
            click('材料')
            cards.filter(has=page.get_by_text('铜', exact=True)).click()
            copper = state()['held']
            page.keyboard.press('q')
            page.keyboard.press('PageUp')
            page.keyboard.press('Space')
            choose(copper)
            click('热处理')
            click('加热')
            page.get_by_label('目标温度（°C）', exact=True).fill('200')
            click('开始加热')
            page.wait_for_function('id=>!inspection.world.scene.items.find(p=>p.id===id).thermal.process',
                                   arg=copper, timeout=30000)
            choose(copper)
            click('剖视')
            choose(copper)
            click('进入材料内部')
            expect(page.get_by_role('dialog', name='材料内部', exact=True)).to_be_visible()
            identity = page.locator('.micro-panel').get_attribute('data-field')
            for axis in ('0', '1', '2'):
                page.get_by_label('剖面方向', exact=True).select_option(axis)
                assert page.locator('.micro-panel').get_attribute('data-field') == identity
            page.keyboard.press('Escape')
            choose(copper)
            click('移位与收纳')
            click('回收原件（含部件）')
            scene_menu()
            click('撤销最近回收')
            scene_menu()
            click('保存与载入')
            click('保存到浏览器')
            page.get_by_text('现场已保存并验证', exact=True).wait_for()
            before = next(p for p in state()['items'] if p['id'] == copper)
            page.reload(wait_until='networkidle')
            scene_menu()
            click('保存与载入')
            click('恢复保存')
            page.get_by_text('已恢复现场', exact=True).wait_for()
            after = next(p for p in state()['items'] if p['id'] == copper)
            for key in ('micro', 'thermal', 'recipe', 'size'):
                assert before[key] == after[key], key
            page.goto(base + '#guide/foundry', wait_until='networkidle')
            expect(page.locator('#reader h1')).to_have_text('坩埚、分流与脱模')
            page.wait_for_load_state('networkidle')
            page.reload(wait_until='networkidle')
            expect(page.locator('#reader h1')).to_have_text('坩埚、分流与脱模')
            assert not errors, errors
            print(json.dumps({'browser': name, 'version': browser.version,
                              'viewport': [width, height], 'materialField': identity,
                              'errors': errors}), flush=True)
            page.close()
        browser.close()
