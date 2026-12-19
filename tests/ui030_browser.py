"""Black-box playthrough with installed Chrome. Use a served directory or public Pages URL.
python tests/ui030_browser.py http://127.0.0.1:8000/ [expected-commit]
"""
from math import cos, sin
import json
import sys
from playwright.sync_api import expect, sync_playwright
from ui021_browser import chrome as chrome_session

base = sys.argv[1].rstrip('/')+'/'
with sync_playwright() as pw, chrome_session(pw) as chrome:
    context=chrome.contexts[0]
    page=context.pages[0]
    page.set_viewport_size({'width':1100,'height':730})
    page.set_default_timeout(4500)
    page.set_default_navigation_timeout(60000)
    errors, resources = [], set()
    def watch(p):
        p.on('pageerror',lambda e: errors.append(str(e)))
        def response(r):
            resources.add(r.url)
            if r.status >= 400: errors.append(str(r.status)+' '+r.url)
        p.on('response',response)
    page.add_init_script("""(() => {
      const start=OscillatorNode.prototype.start;
      window.playedTones=[];
      OscillatorNode.prototype.start=function(...args) {
        window.playedTones.push(performance.now());return start.apply(this,args);
      };
    })()""")
    watch(page)
    page.goto(base+'#guide/handling',wait_until='networkidle')
    page.reload(wait_until='networkidle')
    expect(page.locator('#reader h1')).to_be_visible()
    assert page.url.endswith('#guide/handling')
    page.keyboard.press('Escape')
    def button(s):return page.get_by_role('button',name=s,exact=True)
    def click(s):button(s).click()
    def scene():
        page.mouse.move(28,28)
        page.keyboard.press('e')
        if button('台面').is_visible(): click('台面')
        expect(button('选择物品')).to_be_visible()
    def choose(s):
        scene();click('选择物品');click(s)
    def save():
        scene();click('保存与载入');click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        return page.evaluate("async () => (await import('./browser-save.js')).load()")
    def at(x,y,z):
        scale=min(1100/23,730/15);z+=.35;y-=.7
        return (round(550+(cos(.48)*x-sin(.48)*z)*scale),
                round(365+(sin(.48)*sin(.57)*x-cos(.57)*y+cos(.48)*sin(.57)*z)*scale))
    def dismiss():
        for _ in range(9):
            if not page.locator('#menu').is_visible():break
            page.keyboard.press('Escape')
    choose('铜 · p2');click('热处理');button('加热').hover();page.keyboard.press('i')
    expect(page.locator('#reader h1')).to_contain_text('铜')
    page.keyboard.press('Escape')
    expect(button('加热')).to_be_focused()
    dismiss()
    choose('中碳钢 · p1');click('成形与装配');click('装配锤柄');click('低碳钢 · p3')
    page.wait_for_timeout(550)
    choose('组合锤 · p4');click('锤与部件');click('柄 · 低碳钢 · p3')
    button('热处理').hover();page.keyboard.press('i')
    expect(page.locator('.pg-context')).to_contain_text('0.18 wt%C')
    page.keyboard.press('Escape');expect(button('热处理')).to_be_focused()
    dismiss()
    scene();click('时间与力度')
    page.get_by_label('接触提示音').select_option('on');click('应用')
    choose('组合锤 · p4');click('拿起')
    page.wait_for_timeout(450)
    before=page.evaluate('playedTones.length')
    other=page.context.new_page()
    page.bring_to_front()
    page.mouse.click(*at(4.8,.75,2))
    other.bring_to_front()
    assert page.evaluate('document.hidden')
    page.bring_to_front();other.close()
    page.wait_for_timeout(350)
    assert page.evaluate('playedTones.length')==before
    page.mouse.click(*at(4.8,.75,2))
    page.keyboard.press('i')
    expect(page.locator('#reader h1')).to_be_visible()
    page.keyboard.press('Escape')
    page.wait_for_timeout(300)
    assert page.evaluate('playedTones.length')==before
    page.mouse.click(*at(4.8,.75,2))
    page.keyboard.press('Escape')
    page.wait_for_timeout(600)
    assert page.evaluate('playedTones.length')==before
    page.mouse.click(*at(4.8,.75,2))
    page.wait_for_timeout(1400)
    assert page.evaluate('playedTones.length')==before+1
    state=save()
    copper=next(o for o in state['items'] if o['id']=='p2')
    assert len(copper['marks'])==1,(state['held'],copper['marks'],page.locator('#notice').inner_text())
    assert sum(e['action']=='敲击' for e in copper['history'])==1
    page.keyboard.press('Space');page.wait_for_timeout(650)
    choose('铜 · p2');click('剖视')
    assert save()['section']=='p2'
    choose('铜 · p2');click('移位与收纳');click('收起')
    page.keyboard.press('b')
    inventory=page.locator('.inventory')
    expect(inventory).to_be_visible()
    tab=inventory.get_by_role('button',name='个人收藏',exact=True)
    tab.hover();page.keyboard.press('i')
    expect(page.locator('#reader h1')).to_be_visible()
    page.keyboard.press('Escape');expect(tab).to_be_focused()
    tab.click()
    inventory.get_by_role('button',name='铜',exact=False).first.click()
    page.wait_for_timeout(450)
    page.keyboard.press('r');page.wait_for_timeout(450)
    page.keyboard.press('Space');page.wait_for_timeout(1000)
    retrieved=next(p for p in save()['items'] if p['id']=='p2')
    assert not retrieved['stored'] and retrieved['marks']==copper['marks']
    page.reload(wait_until='networkidle');scene();click('保存与载入');click('恢复保存')
    page.get_by_text('已恢复现场', exact=True).wait_for()
    restored=next(p for p in save()['items'] if p['id']=='p2')
    assert restored['marks']==retrieved['marks'] and restored['history']==retrieved['history']
    choose('铜 · p2');click('成形与装配');click('切开');click('分成两件')
    children=[p for p in save()['items'] if p['origin']=='p2']
    assert len(children)==2 and all(p['motion'] for p in children)
    page.keyboard.press('b')
    inventory.get_by_role('button',name='材料',exact=True).click()
    inventory.get_by_role('button',name='配置配方',exact=True).click()
    inventory.get_by_label('材料',exact=True).select_option('copper')
    inventory.get_by_label('取出温度（°C）').fill('1200')
    inventory.get_by_role('button',name='取用并保留配方').click()
    page.keyboard.press('Space')
    choose('铜 · p7');click('浇入模具');button('长条模 · 10 × 2 × 3 cm').click()
    casting=next(p for p in save()['items'] if p['id']=='p7')
    assert casting['shape']=='rod' and casting['size'][0]==10 and casting['size'][2]==2
    assert casting['history'][-1]['action']=='浇铸' and not casting['marks']
    scene();click('重新摆台');click('恢复初始三件材料')
    choose('铜 · p2');click('拿起')
    page.wait_for_timeout(450)
    page.keyboard.press('q')
    for _ in range(3):page.keyboard.press('PageDown')
    page.wait_for_timeout(480)
    page.mouse.move(*at(-5,0,1))
    expect(page.locator('#notice')).to_contain_text('脱手')
    page.wait_for_timeout(2600)
    dropped=save()
    sheet=next(p for p in dropped['items'] if p['id']=='p2')
    assert dropped['held'] is None and sheet['motion']['sleeping'] and not sheet['marks'],sheet['motion']
    touch=chrome.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    touch.set_default_timeout(4500)
    touch.set_default_navigation_timeout(60000)
    watch(touch);touch.goto(base,wait_until='networkidle')
    cdp=touch.context.new_cdp_session(touch)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':32,'y':54}]})
    touch.wait_for_timeout(620)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    touch.get_by_role('button',name='物品栏 · B',exact=True).tap()
    box=touch.locator('.inventory').bounding_box()
    assert box and box['width']<=390 and box['x']>=0,box
    touch.locator('.inventory').get_by_role('button',name='工具',exact=True).tap()
    touch.locator('.inventory').get_by_role('button',name='压头',exact=False).first.tap()
    expect(touch.locator('.inventory')).to_be_hidden()
    assert any(s.endswith('/rapier.mjs') for s in resources)
    meta=None
    if len(sys.argv)>2:
        meta=page.evaluate("async()=> (await fetch('./version.json',{cache:'no-store'})).json()")
        assert meta['commit']==sys.argv[2] and meta['version']=='0.3.0' and not meta['modified'],meta
    assert not errors,errors
    print(json.dumps({'base':base,'browser':chrome.version,'metadata':meta,'assets':len(resources),
                      'copperMarks':len(copper['marks']),'cut':[p['id'] for p in children],
                      'touchWidth':box['width'],'errors':errors},ensure_ascii=False))
