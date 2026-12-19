"""Release acceptance using ordinary input. Arguments: site, served v0.3.0 web ZIP, optional expected commit."""
import json
import sys
from playwright.sync_api import expect, sync_playwright

base,baseline=sys.argv[1:3]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':1100,'height':730})
    errors=[]
    def watch(p):
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
        p.set_default_navigation_timeout(90000)
    watch(page)
    page.goto(baseline,wait_until='networkidle')
    full=page.evaluate("""async ()=>{
      const metadata=await (await fetch('./version.json')).json();
      if(metadata.version!=='0.3.0' || metadata.modified)throw Error('expected v0.3.0');
      const {Workshop,applyCommand}=await import('./workshop.js');
      const {encodeScene}=await import('./storage.js');
      const s=new Workshop().scene;
      for(let i=0;i<128;i++){
        const id=applyCommand(s,'supply',{hold:false,position:[20,20]});applyCommand(s,'store',{id});
      }
      for(let i=0;i<61;i++)applyCommand(s,'supply',{hold:false,size:[1,1,1],
        position:[-32+2*(i%12),-32+2*Math.floor(i/12)]});
      return encodeScene(s);
    }""")
    page.goto(base.rstrip('/')+'/#guide/storage',wait_until='networkidle')
    page.reload(wait_until='networkidle')
    expect(page.locator('#reader h1')).to_contain_text('收起')
    search=page.get_by_role('searchbox')
    search.fill('回收');expect(page.locator('.pg-list a').first).to_be_visible()
    page.locator('.pg-list a').first.click()
    page.keyboard.press('Escape')
    # Click the default rod itself, then change its grip height and orientation.
    from math import cos, sin
    scale=min(1100/23,730/15)
    x,z=1,-4.1+.35
    rod_x=550+(cos(.48)*x-sin(.48)*z)*scale
    rod_y=365+(sin(.48)*sin(.57)*x-cos(.57)*(.65-.7)+cos(.48)*sin(.57)*z)*scale
    page.mouse.click(rod_x,rod_y)
    expect(page.locator('#notice')).to_contain_text('Q / R')
    page.mouse.move(rod_x+8,rod_y+3);page.mouse.wheel(0,-100)
    page.keyboard.press('r');page.wait_for_timeout(280);page.keyboard.press('Space')
    def button(p,name):return p.get_by_role('button',name=name,exact=True)
    def click(name):button(page,name).click()
    def scene():
        page.keyboard.press('ArrowRight');page.keyboard.press('e')
        if button(page,'台面').is_visible():click('台面')
    def save():
        scene();click('保存与载入');click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        return page.evaluate("async () => (await import('./browser-save.js')).load()")
    def personal():
        page.keyboard.press('b');click('个人收藏')
    def choose(name):
        scene();click('选择物品');click(name)
    page.keyboard.press('b');click('形状');page.get_by_role('button',name='方棒').click()
    page.keyboard.press('q');page.keyboard.press('r');page.mouse.wheel(0,-110)
    page.wait_for_timeout(450);page.keyboard.press('Space')
    page.keyboard.press('b');click('工具');click('组合锤')
    first=save()
    hammer=first['held']
    parts=next(p['parts'] for p in first['items'] if p['id']==hammer)
    group=set([hammer,*parts])
    original={p['id']:(p['history'],p['parts'],p['parent']) for p in first['items'] if p['id'] in group}
    choose('组合锤 · '+hammer);click('移位与收纳');click('回收原件（含部件）')
    removed=save()
    assert removed['held'] is None and not group.intersection(p['id'] for p in removed['items'])
    personal();click('撤销最近回收')
    restored=save()
    assert original=={p['id']:(p['history'],p['parts'],p['parent']) for p in restored['items'] if p['id'] in group}
    personal();page.get_by_label('台面物品').select_option(hammer);click('收起')
    personal();slot=page.locator('.inv-slot').filter(has=page.get_by_text(hammer,exact=True))
    button(slot,'回收原件').click();personal();click('撤销最近回收')
    personal();page.get_by_role('button',name='组合锤 '+hammer).click()
    assert save()['held']==hammer
    page.reload(wait_until='networkidle');scene();click('保存与载入');click('恢复保存')
    page.get_by_text('已恢复现场', exact=True).wait_for()
    assert save()['held']==hammer
    scene();click('保存与载入');click('导入现场 JSON')
    page.get_by_label('选择 JSON 文件').set_input_files({'name':'v030.json','mimeType':'application/json','buffer':full.encode()})
    click('读取');expect(page.locator('#menu')).to_be_hidden()
    page.keyboard.press('b');click('材料');click('铜')
    expect(page.locator('.inv-error')).to_contain_text('64')
    click('个人收藏');page.get_by_label('台面物品').select_option('p1')
    button(page.locator('.inv-manage'),'回收原件').click()
    page.keyboard.press('b');click('材料');click('铜')
    after=save()
    assert len(after['items'])==192 and sum(p['stored'] for p in after['items'])==128
    assert after['held']=='p193' and all(p['id']!='p1' for p in after['items'])
    mobile=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    watch(mobile);mobile.goto(base,wait_until='networkidle')
    cdp=mobile.context.new_cdp_session(mobile)
    def touch(kind,points):cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':points})
    def press(x,y):
        touch('touchStart',[{'x':x,'y':y}]);mobile.wait_for_timeout(650);touch('touchEnd',[])
    touch('touchStart',[{'x':24,'y':30}]);touch('touchCancel',[])
    mobile.wait_for_timeout(560);expect(mobile.locator('#menu')).to_be_hidden()
    press(24,30);button(mobile,'物品栏 · B').tap()
    card=button(mobile,'铜');b=card.bounding_box()
    press(b['x']+b['width']/2,b['y']+b['height']/2)
    expect(mobile.locator('#reader')).to_contain_text('取用铜')
    button(mobile,'目录与搜索').tap()
    mobile.get_by_role('searchbox').fill('回收');mobile.locator('.pg-list a').first.tap()
    button(mobile,'返回现场').tap();expect(card).to_be_focused()
    card.tap();expect(mobile.locator('#inventory')).to_be_hidden()
    if len(sys.argv)>3:
        meta=page.evaluate("async()=> (await fetch('./version.json',{cache:'no-store'})).json()")
        assert (meta['version'],meta['commit'],meta['modified'])==('0.3.1',sys.argv[3],False),meta
    assert not errors,errors
    print(json.dumps(dict(browser=browser.version,hammer=hammer,parts=parts,fullActive=64,fullStored=128,
        nextHeld=after['held'],touch='390x844',errors=errors)))
    browser.close()
