"""Chrome acceptance through actual input. Probe reads state and visible picking only."""
import json
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/') + '/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1100, 'height': 730})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    notices = []
    def expose(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + '\nwindow.inspection={world,bench,physics};')
    page.route('**/app.js', expose)
    page.goto(base + '#guide/foundry', wait_until='networkidle')
    page.reload(wait_until='networkidle')
    expect(page.locator('#reader h1')).to_have_text('坩埚、分流与脱模')
    page.keyboard.press('Escape')
    page.expose_function('recordNotice', lambda text: notices.append(text))
    def watch_notices():
        page.evaluate("""() => new MutationObserver(() => window.recordNotice(
          document.querySelector('#notice').textContent)).observe(
          document.querySelector('#notice'), {childList:true})""")
    watch_notices()
    def click(name):
        page.get_by_role('button', name=name, exact=True).click()
    def state():
        return page.evaluate('inspection.world.scene')
    def item(id):
        return next(p for p in state()['items'] if p['id'] == id)
    def batch(id):
        return next(iter(item(id)['container']['batches']), None)
    def dismiss():
        for _ in range(8):
            if page.locator('#menu').is_hidden():
                break
            page.keyboard.press('Escape')
    def scene():
        dismiss()
        page.keyboard.press('ArrowRight')
        page.keyboard.press('e')
        button = page.get_by_role('button', name='台面', exact=True)
        if button.is_visible():
            button.click()
    def choose(id):
        scene()
        click('选择物品')
        page.get_by_role('button', name=' · ' + id, exact=False).click()
    def supply(name, tools=False):
        dismiss()
        page.keyboard.press('b')
        click('工具' if tools else '材料')
        page.locator('#inventory .inv-card').filter(
            has=page.get_by_text(name, exact=True)).click()
        id = state()['held']
        assert id
        page.keyboard.press('Space')
        return id
    def load(container, stock):
        choose(container)
        click('装入材料')
        page.get_by_role('button', name=' · ' + stock, exact=False).click()
        assert batch(container)
    def heat(id, mode, target, container=True):
        choose(id)
        click('批次热处理' if container else '热处理')
        click(mode)
        page.get_by_label('目标温度（°C）', exact=True).fill(str(target))
        click('开始' + mode)
        page.wait_for_function("""({id,container})=>{
          const p=inspection.world.scene.items.find(p=>p.id===id);
          return !(container?p.container.batches[0]:p).thermal.process;
        }""", arg={'id': id, 'container': container}, timeout=90000)
    def take(id):
        choose(id)
        click('拿起')
        assert state()['held'] == id
    def pour(source, target):
        choose(source)
        click('浇注到…')
        page.get_by_role('button', name=' · ' + target, exact=False).click()
        click('开始浇注')
    def wait_mass(id, minimum):
        try:
            page.wait_for_function("""({id,minimum})=>
              inspection.world.scene.items.find(p=>p.id===id).container.batches[0]?.flow.mass>minimum
            """, arg={'id': id, 'minimum': minimum}, timeout=30000)
        except Exception:
            print(json.dumps({'notices': notices, 'errors': errors, 'held': state()['held'],
                'containers': [{'id': p['id'], 'motion': p['motion'], 'mass': sum(
                    b['flow']['mass'] for b in p['container']['batches'])}
                    for p in state()['items'] if 'container' in p]}, ensure_ascii=False), flush=True)
            raise
    def cancel():
        page.keyboard.press('Escape')
    def save():
        scene()
        click('保存与载入')
        click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
    def restore():
        page.reload(wait_until='networkidle')
        watch_notices()
        scene()
        click('保存与载入')
        click('恢复保存')
        page.wait_for_function("!document.querySelector('#notice').textContent.includes('正在读取')")
        if page.locator('#menu').is_visible():
            diagnostics = page.evaluate("""async()=>{
              try{return {source:JSON.stringify(await (await import('./browser-save.js')).load())}}
              catch(error){return {source:null,error:error.stack}}
            }""")
            Path('artifacts/v060/failed-save.json').write_text(
                diagnostics['source'] or 'null', encoding='utf8')
            raise AssertionError('Restore failed: ' + str(diagnostics.get('error')) +
                                 ' / ' + page.locator('#notice').inner_text())
    def upright():
        for _ in range(4):
            page.keyboard.press('Shift+r')
        page.wait_for_timeout(700)
    def observe(id, container=False):
        choose(id)
        click('观察批次内部' if container else '进入材料内部')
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
    source = supply('坩埚', True)
    a = supply('方锭模', True)
    b = supply('长条模', True)
    stock = supply('纯铁')
    load(source, stock)
    mass = batch(source)['flow']['mass']
    heat(source, '加热', 1600)
    assert batch(source)['thermal']['solidFraction'] == 0
    take(source)
    pour(source, a)
    wait_mass(a, mass * .24)
    cancel()
    committed = batch(a)['flow']['mass']
    page.wait_for_timeout(450)
    assert batch(a)['flow']['mass'] == committed
    save()
    saved_batch = batch(a)
    restore()
    assert batch(a) == saved_batch
    assert state()['held'] == source
    page.wait_for_timeout(450)
    assert batch(a)['flow']['mass'] == committed
    # Continue the first receiver at its existing field, then choose another mold.
    pour(source, a)
    wait_mass(a, mass * .40)
    cancel()
    fields = [batch(a)['micro']['owner']]
    upright()
    pour(source, b)
    page.wait_for_function("id=>inspection.world.scene.items.find(p=>p.id===id).container.batches.length===0",
                           arg=source, timeout=30000)
    fields.append(batch(b)['micro']['owner'])
    assert fields[0] != fields[1]
    assert abs(batch(a)['flow']['mass'] + batch(b)['flow']['mass'] - mass) < 1e-7
    page.keyboard.press('Space')
    casts = []
    for mold in (a, b):
        heat(mold, '缓冷', 20)
        field = observe(mold, True)
        choose(mold)
        click('脱模')
        cast = state()['items'][-1]
        assert cast['provenance']['sources'][0]['item'] == stock
        assert observe(cast['id']) == field
        casts.append(cast)
    assert abs(sum(p['provenance']['sources'][0]['mass'] for p in casts) - mass) < 1e-7
    # Actual contact on one of the two independent castings.
    tool = supply('平面压具', True)
    take(tool)
    for _ in range(12):
        page.keyboard.press('PageUp')
    page.wait_for_timeout(700)
    cast_id = casts[0]['id']
    choose(cast_id)
    click('查看')
    click('放大观察')
    page.wait_for_timeout(550)
    coordinate = page.evaluate("""id=>{
      let best=null,score=Infinity;
      for(let y=40;y<innerHeight-30;y+=5)for(let x=30;x<innerWidth-30;x+=5){
        const h=inspection.bench.pick(x,y,true);
        if(h?.id!==id||h.surface!=='top')continue;
        const value=Math.abs(h.u-.5)+Math.abs(h.v-.5);
        if(value<score){score=value;best=[x,y]}
      }
      return best;
    }""", cast_id)
    assert coordinate
    page.mouse.click(*coordinate)
    page.wait_for_function("id=>inspection.world.scene.items.find(p=>p.id===id).plastic?.revision>0",
                           arg=cast_id, timeout=12000)
    for _ in range(12):
        page.keyboard.press('PageUp')
    page.wait_for_timeout(650)
    page.mouse.move(1050, 660)
    page.wait_for_timeout(650)
    page.keyboard.press('Space')
    choose(cast_id)
    click('剖视')
    observe(cast_id)
    # A sibling casting can be split while conserving its source contributions.
    choose(casts[1]['id'])
    click('成形与装配')
    click('切开')
    click('分成两件')
    children = [p for p in state()['items'] if p.get('origin') == casts[1]['id']]
    assert len(children) == 2
    assert all(p['micro'] == casts[1]['micro'] for p in children)
    assert abs(sum(s['mass'] for p in children for s in p['provenance']['sources']) -
               sum(s['mass'] for s in casts[1]['provenance']['sources'])) < 1e-7
    before = item(cast_id)
    heat(cast_id, '加热', 1600, False)
    assert item(cast_id)['thermal']['solidFraction'] == 0
    assert 'plastic' not in item(cast_id)
    assert item(cast_id)['micro']['generation'] == before['micro']['generation'] + 1
    load(source, cast_id)
    assert batch(source)['flow']['sources'][0]['item'] == stock
    # Other claimed presets use the same visible entry points.
    verified = ['iron']
    for name, target in [('铜', 1150), ('铝', 850), ('低碳钢', 1600), ('中碳钢', 1600), ('高碳钢', 1600)]:
        c = supply('坩埚', True)
        m = supply('平板模', True)
        p = supply(name)
        load(c, p)
        heat(c, '加热', target)
        take(c)
        pour(c, m)
        page.wait_for_function("id=>!inspection.world.scene.items.find(p=>p.id===id).container.batches.length",
                               arg=c, timeout=30000)
        page.keyboard.press('Space')
        heat(m, '缓冷', 20)
        grams = batch(m)['flow']['mass']
        choose(m)
        click('脱模')
        result = state()['items'][-1]
        assert result['thermal']['solidFraction'] == 1
        assert abs(sum(s['mass'] for s in result['provenance']['sources']) - grams) < 1e-7
        verified.append(result['recipe']['id'])
        for id in (c, m, result['id']):
            choose(id)
            click('移位与收纳')
            click('回收原件（含部件）')
    save()
    restore()
    for child in children:
        assert item(child['id'])['provenance'] == child['provenance']
    if len(sys.argv) > 2:
        metadata = page.evaluate("async()=>(await fetch('./version.json',{cache:'no-store'})).json()")
        expected_version = sys.argv[3] if len(sys.argv) > 3 else '0.6.0'
        assert (metadata['version'], metadata['commit'], metadata['modified']) == (expected_version, sys.argv[2], False), metadata
    mobile = browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    mobile.on('pageerror', lambda e: errors.append(str(e)))
    mobile.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
    mobile.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    mobile.goto(base, wait_until='networkidle')
    cdp = mobile.context.new_cdp_session(mobile)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':25,'y':30}]})
    mobile.wait_for_timeout(650)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    mobile.get_by_role('button', name='物品栏 · B', exact=True).tap()
    mobile.get_by_role('button', name='工具', exact=True).tap()
    crucible = mobile.locator('#inventory .inv-card').filter(has=mobile.get_by_text('坩埚', exact=True))
    bounds = crucible.bounding_box()
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{
        'x':bounds['x']+bounds['width']/2, 'y':bounds['y']+bounds['height']/2}]})
    mobile.wait_for_timeout(650)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    expect(mobile.locator('#reader h1')).to_have_text('坩埚、分流与脱模')
    mobile.get_by_role('button', name='返回现场', exact=True).tap()
    crucible.tap()
    expect(mobile.locator('#inventory')).to_be_hidden()
    assert not errors, errors
    print(json.dumps({'chrome': browser.version, 'mass': mass, 'cancelledMass': committed,
                      'castings': [{'id': p['id'], 'micro': p['micro'], 'sources': p['provenance']} for p in casts],
                      'verifiedMaterials': verified, 'touch':'390x844', 'errors': errors}, ensure_ascii=False), flush=True)
    browser.close()
