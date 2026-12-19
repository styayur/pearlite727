"""Alloying through real browser input; instrumentation only reads state/picking.

Usage: python tests/ui070_browser.py site [chrome|firefox|webkit]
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
        def batch(id):
            return next(iter(item(id)['container']['batches']), None)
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
        def supply(tool=None, material=None, grams=None):
            dismiss()
            page.keyboard.press('b')
            click('工具' if tool else '材料')
            if tool:
                page.locator('#inventory .inv-card').filter(
                    has=page.get_by_text(tool, exact=True)).click()
            else:
                click('配置配方')
                page.get_by_label('材料', exact=True).select_option(material)
                page.get_by_label('取材依据', exact=True).select_option('mass')
                page.get_by_label('取材质量（g）', exact=True).fill(str(grams))
                click('取用并保留配方')
            id = state()['held']
            assert id
            page.keyboard.press('Space')
            return id
        def heat(id, mode, T, container=True):
            choose(id)
            click('批次热处理' if container else '热处理')
            click(mode)
            page.get_by_label('目标温度（°C）', exact=True).fill(str(T))
            click('开始' + mode)
            page.wait_for_function("""({id,container})=>{
              const p=inspection.world.scene.items.find(p=>p.id===id);
              return !(container?p.container.batches[0]:p).thermal.process;
            }""", arg={'id': id, 'container': container}, timeout=90000)
        def load(vessel, stock):
            choose(vessel)
            click('装入材料')
            page.get_by_role('button', name=' · ' + stock, exact=False).click()
            assert batch(vessel)
        def take(id):
            choose(id)
            click('拿起')
        def pour(source, target, grams=None):
            choose(source)
            click('浇注到…')
            page.get_by_role('button', name=' · ' + target, exact=False).click()
            if grams is not None:
                page.get_by_label('浇注量', exact=True).select_option('mass')
                page.get_by_label('浇注质量（g）', exact=True).fill(str(grams))
            click('开始浇注')
        def wait_mass(id, mass):
            page.wait_for_function("""({id,mass})=>Math.abs(
              inspection.world.scene.items.find(p=>p.id===id).container.batches[0]?.flow.mass-mass)<1e-7
            """, arg={'id': id, 'mass': mass}, timeout=45000)
        def upright():
            for _ in range(4):
                page.keyboard.press('Shift+r')
            page.wait_for_timeout(700)
        def save_restore():
            scene()
            click('保存与载入')
            click('保存到浏览器')
            page.get_by_text('现场已保存并验证', exact=True).wait_for()
            page.reload(wait_until='networkidle')
            scene()
            click('保存与载入')
            click('恢复保存')
            page.get_by_text('已恢复现场', exact=True).wait_for()
            assert page.locator('#menu').is_hidden(), page.locator('#notice').inner_text()
        def observe(id):
            choose(id)
            click('进入材料内部')
            expect(page.get_by_role('dialog', name='材料内部', exact=True)).to_be_visible()
            field = page.locator('.micro-panel').get_attribute('data-field')
            for axis in ('0', '1', '2'):
                page.get_by_label('剖面方向', exact=True).select_option(axis)
                assert page.locator('.micro-panel').get_attribute('data-field') == field
            page.keyboard.press('Escape')
            return field
        scene()
        click('时间与力度')
        page.get_by_label('模拟速度', exact=True).select_option('4')
        click('应用')
        low, high = supply('坩埚'), supply('坩埚')
        molds = [supply('方锭模'), supply('长条模')]
        low_id = supply(material='low', grams=150)
        high_id = supply(material='high', grams=90)
        load(low, low_id)
        load(high, high_id)
        masses = [batch(low)['flow']['mass'], batch(high)['flow']['mass']]
        expected = (masses[0] * .18 + masses[1] * .9) / sum(masses)
        for id in (low, high):
            heat(id, '加热', 1600)
        take(high)
        pour(high, low)
        wait_mass(low, sum(masses))
        assert abs(batch(low)['recipe']['carbon'] - expected) < 1e-10
        assert len(batch(low)['flow']['sources']) == 2
        page.keyboard.press('Space')
        choose(low)
        click('查看')
        expect(page.get_by_text('铁 / 碳质量', exact=True)).to_be_visible()
        take(low)
        pour(low, molds[0], 100)
        wait_mass(molds[0], 100)
        # The quota must stop even while source remains held and aligned.
        page.wait_for_timeout(500)
        assert abs(batch(molds[0])['flow']['mass'] - 100) < 1e-7
        page.keyboard.press('Escape')
        save_restore()
        assert abs(batch(molds[0])['flow']['mass'] - 100) < 1e-7
        upright()
        pour(low, molds[1])
        wait_mass(molds[1], sum(masses) - 100)
        page.keyboard.press('Space')
        casts = []
        for mold in molds:
            heat(mold, '缓冷', 20)
            choose(mold)
            click('脱模')
            casts.append(state()['items'][-1])
        assert casts[0]['micro']['owner'] != casts[1]['micro']['owner']
        for cast in casts:
            assert abs(cast['recipe']['carbon'] - expected) < 1e-10
            assert {p['item'] for p in cast['provenance']['sources']} == {low_id, high_id}
        cast_id = casts[0]['id']
        heat(cast_id, '加热', 850, False)
        assert item(cast_id)['thermal']['structure'] == 'austenite'
        heat(cast_id, '淬火', 20, False)
        assert item(cast_id)['thermal']['structure'] == 'martensite'
        heat(cast_id, '回火', 500, False)
        assert item(cast_id)['thermal']['structure'] == 'tempered'
        tool = supply('平面压具')
        take(tool)
        for _ in range(12):
            page.keyboard.press('PageUp')
        page.wait_for_timeout(700)
        choose(cast_id)
        click('查看')
        click('放大观察')
        page.wait_for_timeout(550)
        coordinate = page.evaluate("""id=>{
          let best=null,score=Infinity;
          for(let y=40;y<innerHeight-30;y+=4)for(let x=30;x<innerWidth-30;x+=4){
            const h=inspection.bench.pick(x,y,true);
            if(h?.id!==id||h.surface!=='top')continue;
            const value=Math.abs(h.u-.5)+Math.abs(h.v-.5);
            if(value<score){score=value;best=[x,y]}
          }return best;
        }""", cast_id)
        assert coordinate
        page.mouse.click(*coordinate)
        page.wait_for_function("id=>inspection.world.scene.items.find(p=>p.id===id).plastic?.revision>0",
                               arg=cast_id, timeout=12000)
        for _ in range(12):
            page.keyboard.press('PageUp')
        page.wait_for_timeout(700)
        page.keyboard.press('Space')
        choose(cast_id)
        click('剖视')
        field = observe(cast_id)
        save_restore()
        assert item(cast_id)['plastic']['revision'] > 0
        assert observe(cast_id) == field
        assert not errors, errors
        print(json.dumps({'browser': name, 'version': browser.version, 'inputMasses': masses,
                          'carbon': expected, 'casts': [c['micro']['owner'] for c in casts],
                          'temperProgress': item(cast_id)['thermal']['temperProgress'],
                          'plasticRevision': item(cast_id)['plastic']['revision'],
                          'errors': errors}), flush=True)
        browser.close()
