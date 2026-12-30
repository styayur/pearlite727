"""Run python tests/phase_browser.py http://127.0.0.1:8000/ [chrome|firefox|webkit]."""
import os
import json
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
output = Path('artifacts/phase')
output.mkdir(parents=True, exist_ok=True)


def check(browser, name, mobile):
    page = browser.new_page(viewport={'width': 390 if mobile else 1100, 'height': 844 if mobile else 730},
                            has_touch=mobile, device_scale_factor=2 if mobile else 1)
    page.set_default_timeout(9000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append((r.url, r.failure)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    page.on('crash', lambda _: errors.append('crash'))
    # Module evaluation sets data-ready before dynamically importing the guide.
    # Network idle alone observes neither the bench nor the active chapter.
    def ready():
        expect(page.locator('#bench')).to_have_attribute('data-ready', 'true')
        assert not errors, errors

    def reload():
        page.reload(wait_until='domcontentloaded')
        ready()

    page.goto(base + '#guide/phase-diagram', wait_until='domcontentloaded')
    ready()
    svg = page.locator('.pd-plot svg')
    expect(svg).to_be_visible()
    reload()
    expect(svg).to_be_visible()
    result = page.locator('.pg-readout')
    title = page.locator('article h1')
    temp = page.locator('.pd-sliders input[type=range]').nth(1)
    carbon = page.locator('.pd-sliders input[type=range]').first
    preset = page.locator('.pd-bar select')

    def click(label):
        button = page.get_by_role('button', name=label, exact=True)
        if mobile:
            button.tap()
        else:
            button.click()

    def region(id):
        expect(result).to_have_attribute('data-region', id)

    def bounds():
        return list(map(float, svg.get_attribute('data-view').split(',')))

    def no_overflow():
        assert page.locator('article').evaluate('(n)=>n.scrollWidth <= n.clientWidth+1')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def snap(step):
        page.screenshot(path=output / f"{name}-{'touch' if mobile else 'desktop'}-{step}.png")

    no_overflow()
    snap('full')
    for field,value in zip(page.locator('.pd-sliders input[type=number]').all(), ['6','1200']):
        field.fill(value)
        field.press('Enter')
    region('liquid+cementite')
    expect(result).to_contain_text('渗碳体')
    expect(svg.locator('[data-edge="CD"]')).to_have_count(1)
    for label, key, high, low in [('包晶转变','peritectic','delta+liquid','gamma'),
                                  ('共晶转变','eutectic','liquid','gamma+cementite'),
                                  ('共析转变','eutectoid','gamma','alpha+cementite')]:
        click(label)
        region(key+'-invariant')
        expect(result).to_contain_text('未定')
        click('高 1 °C')
        region(high)
        click('低 1 °C')
        click('低 1 °C')
        region(low)
        expect(svg.locator('.pd-tie')).to_have_count(int('+' in low))
        if '+' in low:
            expect(page.locator('.pd-detail')).to_contain_text('系线')
    expect(page.locator('.pd-slow')).to_contain_text('珠光体 100%')
    expect(result).not_to_contain_text('珠光体')
    click('EN')
    expect(title).to_have_text('Following a cooling path')
    expect(temp).to_have_value('726')
    expect(result).to_contain_text('Cementite')
    reload()
    expect(title).to_have_text('Following a cooling path')
    click('Peritectic')
    preset.select_option('peritectic')
    click('+1 °C')
    region('delta+liquid')
    expect(page.locator('.pd-detail')).to_contain_text('Tie line')
    no_overflow()
    snap('peritectic')
    click('中文')
    expect(temp).to_have_value('1494')
    click('全图')
    assert bounds() == [0,6.67,20,1600]
    svg.scroll_into_view_if_needed()
    box = svg.bounding_box()
    # Invert the actual SVG plotting rectangle. The right and bottom
    # margins include tick labels and must not be counted in the plot.
    rect = svg.locator(':scope > rect').bounding_box()

    def pos(u,v):
        return round(rect['x']+u*rect['width']),round(rect['y']+v*rect['height'])

    x,y = pos(.38,.42)
    if mobile:
        page.touchscreen.tap(x,y)
    else:
        page.mouse.click(x,y)
    c,t = float(carbon.input_value()),float(temp.input_value())
    assert abs(c-6.67*.38)<.035 and abs(t-(1600-.42*1580))<10,(c,t,box)
    if mobile and name == 'chrome':
        cdp = page.context.new_cdp_session(page)

        def touch(kind, points):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touch'+kind,
                     'touchPoints': [{'x': px, 'y': py, 'id': i} for i,(px,py) in enumerate(points)]})
            page.wait_for_timeout(50)
        touch('Start', [(x-22,y),(x+22,y)])
        for d in (33,44,55):
            touch('Move', [(x-d,y),(x+d,y)])
        touch('End', [])
    else:
        page.mouse.move(x,y)
        page.mouse.wheel(0,-410)
    page.wait_for_function("Number(document.querySelector('.pd-plot svg').dataset.view.split(',')[1])<5.5")
    a,b,l,h = bounds()
    assert abs(a+.38*(b-a)-c)<.035 and abs(h-.42*(h-l)-t)<10
    assert float(carbon.input_value())==c and float(temp.input_value())==t
    if mobile and name == 'chrome':
        touch('Start',[(x,y)])
        touch('Move',[(x+19,y+12)])
        touch('Move',[(x+39,y+19)])
        touch('End',[])
    else:
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+39,y+19,steps=5)
        page.mouse.up()
    assert bounds()[0]<a and bounds()[2]>l, (bounds(),a,l)
    assert float(carbon.input_value())==c and float(temp.input_value())==t
    a,b,l,h = bounds()
    x,y = pos(.55,.62)
    if mobile:
        page.touchscreen.tap(x,y)
    else:
        page.mouse.click(x,y)
    assert abs(float(carbon.input_value())-(a+.55*(b-a)))<.025
    assert abs(float(temp.input_value())-(h-.62*(h-l)))<8
    click('全图')
    preset.select_option('ferrite')
    expect(svg).to_contain_text('α')
    click('共晶转变')
    click('高 1 °C')
    click('连续冷却')
    region('eutectic-invariant')
    click('暂停')
    assert carbon.input_value()=='4.3'
    paused = temp.input_value()
    page.wait_for_timeout(300)
    assert temp.input_value()==paused
    click('连续冷却')
    region('gamma+cementite')
    click('暂停')
    no_overflow()
    if mobile:
        page.set_viewport_size({'width':320,'height':680})
        no_overflow()
    page.keyboard.press('Escape')
    expect(svg).to_have_count(0)
    if not mobile:
        def scene():
            for _ in range(8):
                if page.locator('#menu').is_hidden():
                    break
                page.keyboard.press('Escape')
            expect(page.locator('#menu')).to_be_hidden()
            expect(page.locator('#reader')).to_be_hidden()
            page.locator('#bench').focus()
            page.keyboard.press('ArrowRight')
            page.keyboard.press('e')
            desk = page.get_by_role('button', name='台面', exact=True)
            items = page.get_by_role('button', name='选择物品', exact=True)
            expect(desk.or_(items)).to_be_visible()
            if desk.is_visible():
                click('台面')
            expect(items).to_be_visible()

        def steel():
            scene()
            click('选择物品')
            page.get_by_role('button', name=' · p1', exact=False).click()

        steel()
        click('查看')
        click('铁碳相图')
        expect(carbon).to_have_value('0.45')
        expect(temp).to_have_value('20')
        click('共析转变')
        click('定位现场')
        expect(carbon).to_have_value('0.45')
        click('返回现场')
        steel()
        click('进入材料内部')
        canvas = page.locator('.micro-panel canvas')
        canvas.click()
        selection = page.locator('.micro-selection')
        expect(selection).to_have_attribute('data-coordinate', re.compile(r'^\['))
        grain = selection.get_attribute('data-grain')
        point = selection.get_attribute('data-coordinate')
        assert grain
        click('铁碳相图')
        expect(page.locator('.pd-probe [data-grain]')).to_have_attribute('data-grain',grain)
        expect(page.locator('.pd-probe [data-phase]')).to_have_attribute('data-phase',selection.get_attribute('data-phase'))
        click('共晶转变')
        expect(page.locator('.pd-probe')).to_contain_text('暂停对照')
        page.locator('.pd-probe canvas').click()
        snap('grain')
        click('返回现场')
        expect(selection).to_have_attribute('data-coordinate',point)
        expect(selection).to_have_attribute('data-grain',grain)
        click('返回原剖面')
        scene()
        click('保存与载入')
        click('保存到浏览器')
        expect(page.locator('#notice')).to_have_text('现场已保存并验证')
        expect(page.locator('#menu')).to_be_hidden()

        # Read the committed scene from a separate IndexedDB connection.
        def stored_scene():
            return page.evaluate("""async () => {
                const request = indexedDB.open('pearlite727.workshop')
                return new Promise((resolve, reject) => {
                    request.onerror = () => reject(request.error)
                    request.onsuccess = () => {
                        const db = request.result
                        const tx = db.transaction('scenes', 'readonly')
                        const row = tx.objectStore('scenes').get('active')
                        tx.oncomplete = () => { db.close(); resolve(row.result) }
                        tx.onabort = () => { db.close(); reject(tx.error) }
                    }
                })
            }""")

        saved = stored_scene()
        assert saved['version'] == 1 and saved['raw']
        reload()
        assert stored_scene() == saved
        scene()
        click('保存与载入')
        click('恢复保存')
        expect(page.locator('#notice')).to_have_text('已恢复现场')
        expect(page.locator('#menu')).to_be_hidden()
        steel()
        click('查看')
        click('铁碳相图')
        expect(carbon).to_have_value('0.45')
        expect(temp).to_have_value('20')
    assert not errors, errors
    print(json.dumps(dict(browser=name,version=browser.version,mobile=mobile,errors=errors,
                          pinch=mobile and name=='chrome',grain_and_save=not mobile)),flush=True)
    page.close()


with sync_playwright() as pw:
    for name,engine,kwargs in [('chrome',pw.chromium,{'executable_path':os.environ['CHROME_PATH']} if os.getenv('CHROME_PATH') else {'channel':'chrome'}),('firefox',pw.firefox,{}),('webkit',pw.webkit,{'executable_path':os.getenv('WEBKIT_PATH')})]:
        if len(sys.argv)>2 and sys.argv[2]!=name:
            continue
        with engine.launch(**kwargs) as browser:
            for touch in (False,True):
                check(browser,name,touch)
