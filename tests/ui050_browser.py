"""Real browser inputs. The injected probe only reads scene, picking and resources."""
import json
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/') + '/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':1100,'height':730})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('requestfailed', lambda request: errors.append(f'{request.url} {request.failure}'))
    page.on('response', lambda response: errors.append(f'{response.status} {response.url}') if response.status >= 400 else None)
    def expose(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + "\nwindow.inspection={world,bench,physics};")
    page.route('**/app.js', expose)
    page.goto(base + '#guide/metallogenesis', wait_until='networkidle')
    page.reload(wait_until='networkidle')
    expect(page.locator('#reader h1')).to_contain_text('材料内部')
    page.keyboard.press('Escape')
    def click(name):
        page.get_by_role('button', name=name, exact=True).click()
    def state():
        return page.evaluate('inspection.world.scene')
    def item(id):
        return next(p for p in state()['items'] if p['id'] == id)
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
    def speed(value):
        scene()
        click('时间与力度')
        page.get_by_label('模拟速度', exact=True).select_option(str(value))
        click('应用')
    def supply(name, tools=False):
        dismiss()
        page.keyboard.press('b')
        click('工具' if tools else '材料')
        click(name)
        return state()['items'][-1]['id']
    def heat(id, mode, target, wait=True):
        choose(id)
        click('热处理')
        click(mode)
        page.get_by_label('目标温度（°C）', exact=True).fill(str(target))
        click('开始' + mode)
        if wait:
            page.wait_for_function("id=>!inspection.world.scene.items.find(p=>p.id===id).thermal.process", arg=id, timeout=90000)
    def observe(id):
        choose(id)
        click('进入材料内部')
        expect(page.get_by_role('dialog', name='材料内部', exact=True)).to_be_visible()
    def selection():
        return page.locator('.micro-selection').evaluate('(p)=>({...p.dataset})')
    def pick():
        canvas = page.locator('.micro-panel canvas')
        bounds = canvas.bounding_box()
        for fx, fy in [(.5,.5),(.45,.5),(.6,.55),(.35,.6),(.65,.6)]:
            page.mouse.click(bounds['x'] + bounds['width']*fx, bounds['y'] + bounds['height']*fy)
            if selection().get('coordinate'):
                return selection()
        raise AssertionError('No material point could be picked through the canvas')
    def rotate():
        bounds = page.locator('.micro-panel canvas').bounding_box()
        x, y = bounds['x'] + bounds['width']*.5, bounds['y'] + bounds['height']*.5
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+105,y+45,steps=12)
        page.mouse.up()
        page.mouse.wheel(0,-120)
    def leave():
        page.keyboard.press('Escape')
        expect(page.locator('#micro-reader')).to_be_hidden()
    def save():
        scene()
        click('保存与载入')
        click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        return page.evaluate("async () => (await import('./browser-save.js')).load()")

    speed(4)
    iron = supply('纯铁')
    page.keyboard.press('Space')
    heat(iron,'加热',1600)
    assert item(iron)['thermal']['solidFraction'] == 0
    observe(iron)
    liquid = pick()
    assert liquid['phase'] == 'liquid' and not liquid['grain'], liquid
    leave()
    speed(1)
    heat(iron,'缓冷',20,wait=False)
    observe(iron)
    page.wait_for_function("id=>{const t=inspection.world.scene.items.find(p=>p.id===id).thermal;return t.solidFraction>.06&&t.solidFraction<.95}", arg=iron, timeout=90000)
    click('暂停热过程')
    growth = item(iron)['thermal']
    assert growth['front'] and growth['nuclei'] > 0 and 0 < growth['solidFraction'] < 1
    click('继续热过程')
    page.wait_for_function("id=>inspection.world.scene.items.find(p=>p.id===id).thermal.solidFraction===1", arg=iron, timeout=90000)
    click('暂停热过程')
    selected = pick()
    assert selected['grain']
    rotate()
    assert selection()['coordinate'] == selected['coordinate']
    assert selection()['grain'] == selected['grain']
    for axis in ('0','1','2'):
        page.get_by_label('剖面方向', exact=True).select_option(axis)
        assert selection()['grain'] == selected['grain']
    click('热过程曲线')
    expect(page.locator('#reader')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#micro-reader')).to_be_visible()
    page.keyboard.press('b')
    expect(page.locator('#inventory')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#micro-reader')).to_be_visible()
    page.keyboard.press('i')
    expect(page.locator('#reader h1')).to_contain_text('材料内部')
    page.keyboard.press('Escape')
    click('继续热过程')
    leave()

    # A custom eutectoid specimen makes both pearlite phases accessible.
    speed(4)
    dismiss()
    page.keyboard.press('b')
    click('材料')
    click('配置配方')
    page.get_by_label('碳含量（wt%）', exact=True).fill('0.76')
    click('取用并保留配方')
    pearl = state()['items'][-1]['id']
    page.keyboard.press('Space')
    heat(pearl,'加热',850)
    heat(pearl,'缓冷',20)
    observe(pearl)
    page.get_by_label('观察尺度', exact=True).select_option('grain')
    phases = []
    for phase in ('alpha','cementite'):
        page.get_by_label('观察相', exact=True).select_option(phase)
        result = pick()
        assert result['phase'] == phase, result
        phases.append(result)
    page.get_by_label('观察尺度', exact=True).select_option('cell')
    for cell in ('bcc','fcc','hcp','substitution','interstitial','compound'):
        page.get_by_label('晶胞模型', exact=True).select_option(cell)
        rotate()
    expect(page.locator('.micro-explanation')).to_contain_text('真实正交晶胞坐标未知')
    click('强化机制')
    for mechanism in ('boundary','solution','particle','work'):
        page.get_by_label('强化机制', exact=True).select_option(mechanism)
        control = page.get_by_label('推进位错（示意）', exact=True)
        control.focus()
        page.keyboard.press('End')
        assert control.input_value() == '100'
    leave()

    steel = supply('中碳钢')
    page.keyboard.press('Space')
    heat(steel,'加热',850)
    heat(steel,'淬火',20)
    observe(steel)
    assert pick()['phase'] == 'martensite'
    leave()
    heat(steel,'回火',600)
    observe(steel)
    expect(page.locator('.micro-legend')).to_contain_text('碳化物')
    page.get_by_label('观察尺度', exact=True).select_option('phase')
    page.get_by_label('观察相', exact=True).select_option('carbide')
    assert pick()['phase'] == 'carbide'
    leave()

    heat(steel,'缓冷',20)
    assert item(steel)['thermal']['structure'] == 'tempered'
    # Keep the same treated steel through physical processing and persistence.
    press = supply('平面压具',tools=True)
    for _ in range(10):
        page.keyboard.press('PageUp')
    page.wait_for_timeout(650)
    choose(steel)
    click('查看')
    click('放大观察')
    page.wait_for_timeout(400)
    coordinate = page.evaluate("""id=>{
      let best=null,score=Infinity;
      for(let y=40;y<innerHeight-30;y+=5)for(let x=30;x<innerWidth-30;x+=5){
        const h=inspection.bench.pick(x,y,true);
        if(h?.id!==id||h.surface!=='top')continue;
        const value=Math.abs(h.u-.5)+Math.abs(h.v-.5);
        if(value<score){score=value;best=[x,y]}
      }
      return best;
    }""",steel)
    assert coordinate
    page.mouse.click(*coordinate)
    page.wait_for_timeout(1700)
    assert item(steel)['plastic']['revision'] == 1
    for _ in range(10):
        page.keyboard.press('PageUp')
    page.wait_for_timeout(650)
    page.mouse.move(1040,660)
    page.wait_for_timeout(800)
    page.keyboard.press('Space')
    observe(steel)
    click('强化机制')
    page.get_by_label('强化机制', exact=True).select_option('work')
    expect(page.locator('.micro-explanation')).to_contain_text('局部累计加工')
    assert item(steel)['thermal']['coldWork'] > 0
    work = page.locator('.micro-explanation').inner_text()
    leave()
    choose(steel)
    click('剖视')
    observe(steel)
    selected = pick()
    field = page.locator('.micro-panel').get_attribute('data-field')
    leave()
    assert state()['section'] == steel
    choose(steel)
    click('成形与装配')
    click('切开')
    click('分成两件')
    children = [p for p in state()['items'] if p['origin'] == steel]
    assert len(children) == 2
    assert all(child['thermal']['structure'] == 'tempered' for child in children)
    assert all(child['thermal']['coldWork'] > 0 for child in children)
    for child in children:
        observe(child['id'])
        assert page.locator('.micro-panel').get_attribute('data-field') == field
        pick()
        leave()
    saved = save()
    page.reload(wait_until='networkidle')
    scene()
    click('保存与载入')
    click('恢复保存')
    page.get_by_text('已恢复现场', exact=True).wait_for()
    for child in children:
        assert item(child['id'])['micro'] == child['micro']
        assert item(child['id'])['plastic'] == child['plastic']
        observe(child['id'])
        assert page.locator('.micro-panel').get_attribute('data-field') == field
        leave()
    counts = []
    for _ in range(8):
        observe(children[0]['id'])
        leave()
        counts.append(page.evaluate("""async()=>({
          ...((await import('./micro-view.js')).microViewResources()),
          ...((await import('./metallogenesis.js')).microResources())
        })"""))
    assert all(c['views']==c['voxels']==c['faces']==c['fields']==c['sites']==0 for c in counts), counts

    mobile = browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    mobile.on('pageerror',lambda e:errors.append(str(e)))
    mobile.on('requestfailed',lambda request:errors.append(f'{request.url} {request.failure}'))
    mobile.on('response',lambda response:errors.append(f'{response.status} {response.url}') if response.status>=400 else None)
    mobile.goto(base,wait_until='networkidle')
    cdp = mobile.context.new_cdp_session(mobile)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':25,'y':30}]})
    mobile.wait_for_timeout(600)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    mobile.get_by_role('button',name='选择物品',exact=True).tap()
    mobile.get_by_role('button',name=' · p1',exact=False).tap()
    mobile.get_by_role('button',name='进入材料内部',exact=True).tap()
    mobile.get_by_label('剖面方向',exact=True).select_option('0')
    mobile.get_by_role('button',name='解释 · i',exact=True).tap()
    mobile.get_by_role('button',name='返回现场',exact=True).tap()
    mobile.get_by_role('button',name='返回原剖面',exact=True).tap()
    expect(mobile.locator('#micro-reader')).to_be_hidden()
    if len(sys.argv)>2:
        meta=page.evaluate("async()=>(await fetch('./version.json',{cache:'no-store'})).json()")
        assert (meta['version'],meta['commit'],meta['modified']) == ('0.5.0',sys.argv[2],False),meta
    assert not errors, errors
    print(json.dumps({'chrome':browser.version,'iron':iron,'growth':{
        key:growth[key] for key in ('temperature','solidFraction','nuclei')},
        'pearlitePhases':phases,'steel':steel,'workReadout':work,'children':[p['id'] for p in children],
        'resources':counts[-1],'touch':'390x844','errors':errors},ensure_ascii=False),flush=True)
    browser.close()
