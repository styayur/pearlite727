"""Real Chrome inputs with a read-only scene/picking probe. Usage: site [expected-sha]."""
import json
import sys
from playwright.sync_api import expect, sync_playwright

base=sys.argv[1].rstrip('/')+'/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':1100,'height':730})
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda response:errors.append(f'{response.status} {response.url}') if response.status>=400 else None)
    def expose(route):
        response=route.fetch()
        route.fulfill(response=response,body=response.text()+"\nwindow.inspection={world,bench,physics};")
    page.route('**/app.js',expose)
    page.goto(base+'#guide/plasticity',wait_until='networkidle')
    page.reload(wait_until='networkidle')
    expect(page.locator('#reader h1')).to_contain_text('压扁')
    page.keyboard.press('Escape')
    def click(name):page.get_by_role('button',name=name,exact=True).click()
    def scene():
        page.keyboard.press('ArrowRight');page.keyboard.press('e')
        button=page.get_by_role('button',name='台面',exact=True)
        if button.is_visible():button.click()
    def choose(id):
        scene();click('选择物品')
        page.get_by_role('button',name=' · '+id,exact=False).click()
    def state():return page.evaluate('inspection.world.scene')
    def item(id):return next(p for p in state()['items'] if p['id']==id)
    def dismiss():
        for _ in range(8):
            if page.locator('#menu').is_hidden():break
            page.keyboard.press('Escape')
    def supply(name):
        page.keyboard.press('b');click('工具');click(name)
        return state()['items'][-1]['id']
    def hit(id,surface='top',cancel=False):
        dismiss()
        coordinate=page.evaluate("""({id,surface})=>{
          let best=null,score=Infinity;
          for(let y=40;y<innerHeight-30;y+=5)for(let x=30;x<innerWidth-30;x+=5){
            const h=inspection.bench.pick(x,y,true);
            if(h?.id!==id || h.surface!==surface)continue;
            const value=Math.abs(h.u-.5)+Math.abs(h.v-.5);
            if(value<score){score=value;best=[x,y]}
          }
          return best;
        }""",{'id':id,'surface':surface})
        assert coordinate,(id,surface,item(id)['motion'])
        page.mouse.click(*coordinate)
        if cancel:page.keyboard.press('Escape')
        page.wait_for_timeout(1700)
    def mode(id,name):
        choose(id);click('加工方式');click(name)
    def lift_clear(id):
        assert state()['held']==id,('tool unavailable',id,state()['held'])
        for _ in range(10):page.keyboard.press('PageUp')
        page.wait_for_timeout(650)
        assert state()['held']==id,('lift obstructed',id)
    def park(id,x=1040):
        lift_clear(id)
        page.mouse.move(x,660)
        page.wait_for_timeout(800)
        assert state()['held']==id,('transfer obstructed',id)
        page.keyboard.press('Space')
        page.wait_for_function("id=>inspection.world.scene.items.find(p=>p.id===id).motion.sleeping",arg=id)
    def save():
        scene();click('保存与载入');click('保存到浏览器')
        page.get_by_text('现场已保存并验证', exact=True).wait_for()
        return page.evaluate("async () => (await import('./browser-save.js')).load()")

    press=supply('平面压具')
    hit('p2',cancel=True)
    assert 'plastic' not in item('p2')
    hit('p2')
    assert item('p2')['plastic']['revision']==1,(state(),page.locator('#notice').inner_text())
    hit('p2')
    assert item('p2')['plastic']['revision']==2
    assert item(press)['plastic']['revision']==2
    park(press)
    punch=supply('平端压头')
    hit('p1','side')
    assert item('p1').get('plastic',{}).get('revision')==1,page.locator('#notice').inner_text()
    park(punch,60)
    choose('p2');click('拿起')
    page.keyboard.press('r');page.mouse.wheel(0,-120);page.wait_for_timeout(400)
    assert state()['held']=='p2'
    page.keyboard.press('Space')
    page.wait_for_timeout(500)
    choose('p2');click('剖视');page.wait_for_timeout(350)
    choose('p2');click('合上剖面')
    support=supply('弯折支承');page.keyboard.press('Space');page.wait_for_timeout(900)
    choose('p3');click('成形与装配');click('放到弯折支承')
    page.get_by_role('button',name=' · '+support,exact=False).click()
    page.wait_for_timeout(900)
    choose(press);click('拿起');mode(press,'支承弯折')
    lift_clear(press)
    choose('p3');click('查看');click('放大观察');page.wait_for_timeout(400)
    hit('p3')
    assert item('p3').get('plastic',{}).get('revision')==1,(page.locator('#notice').inner_text(),state())
    hit('p3')
    assert item('p3')['plastic']['revision']==2,page.locator('#notice').inner_text()
    park(press)
    choose('p3');click('拿起');page.keyboard.press('q');page.mouse.wheel(0,-100)
    page.wait_for_timeout(300)
    assert state()['held']=='p3'
    page.keyboard.press('Space');page.wait_for_timeout(900)
    choose('p3');click('剖视');page.wait_for_timeout(300)
    choose('p3');click('成形与装配');click('切开');click('分成两件')
    page.wait_for_timeout(800)
    saved=save()
    children=[p for p in saved['items'] if p['origin']=='p3']
    assert len(children)==2 and all(p['plastic']['ancestor']=='p3' for p in children)
    page.reload(wait_until='networkidle');scene();click('保存与载入');click('恢复保存')
    page.get_by_text('已恢复现场', exact=True).wait_for()
    restored=save()
    for child in children:
        assert next(p for p in restored['items'] if p['id']==child['id'])['plastic']==child['plastic']
    comparisons=[]
    for material,treated in [('铜',False),('中碳钢',False),('中碳钢',True)]:
        page.goto(base,wait_until='networkidle')
        if treated:
            scene();click('时间与力度')
            page.get_by_label('模拟速度',exact=True).select_option('4');click('应用')
            choose('p1');click('热处理');click('加热')
            page.get_by_label('目标温度（°C）',exact=True).fill('850');click('开始加热')
            page.wait_for_function("!inspection.world.scene.items.find(p=>p.id==='p1').thermal.process",timeout=60000)
            choose('p1');click('热处理');click('淬火');click('开始淬火')
            page.wait_for_function("!inspection.world.scene.items.find(p=>p.id==='p1').thermal.process",timeout=60000)
        dismiss();page.keyboard.press('b');click('材料');click(material)
        tool_id=state()['items'][-1]['id']
        page.keyboard.press('Space')
        choose(tool_id);click('成形与装配');click('制成压头')
        choose(tool_id);click('拿起');mode(tool_id,'压扁')
        hit('p1')
        target=item('p1');head=item(tool_id)
        assert target.get('plastic',{}).get('revision')==1,page.locator('#notice').inner_text()
        comparisons.append({'tool':material,'quenched':treated,'size':head['size'],
            'targetDose':target['plastic']['events'][0]['amount'],
            'toolDose':head['plastic']['events'][0]['amount'],
            'targetThicknessRatio':target['plastic']['scale'][1]})
    soft,hard,quenched=comparisons
    assert soft['size']==hard['size']==quenched['size']
    assert soft['targetDose']<hard['targetDose'] and soft['toolDose']>hard['toolDose']
    assert quenched['targetDose']<hard['targetDose'] and quenched['toolDose']>hard['toolDose']
    page.goto(base,wait_until='networkidle')
    collision_press=supply('平面压具');hit('p2');park(collision_press)
    choose('p2');click('拿起');page.wait_for_timeout(450)
    assert state()['held']=='p2'
    page.keyboard.press('q')
    for _ in range(3):page.keyboard.press('PageDown')
    page.wait_for_timeout(480)
    assert state()['held']=='p2'
    obstacle=page.evaluate("""()=>{
        const bench=inspection.bench;
        const [ox,oz]=bench.ground(0,0),[xx,xz]=bench.ground(1,0),[yx,yz]=bench.ground(0,1);
        const dx=-5-ox,dz=1-oz,a=xx-ox,b=yx-ox,c=xz-oz,d=yz-oz,det=a*d-b*c;
        return [(dx*d-b*dz)/det,(a*dz-dx*c)/det];
    }""")
    page.mouse.move(*obstacle)
    expect(page.locator('#notice')).to_contain_text('脱手')
    page.wait_for_function("!inspection.world.scene.held && inspection.world.scene.items.find(p=>p.id==='p2').motion.sleeping")
    assert item('p2')['plastic']['revision']==1
    mobile=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    mobile.on('pageerror',lambda e:errors.append(str(e)))
    mobile.goto(base+'#guide/plasticity',wait_until='networkidle')
    expect(mobile.locator('#reader h1')).to_contain_text('压扁')
    mobile.get_by_role('button',name='返回现场',exact=True).tap()
    cdp=mobile.context.new_cdp_session(mobile)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':25,'y':30}]})
    mobile.wait_for_timeout(600)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    mobile.get_by_role('button',name='物品栏 · B',exact=True).tap()
    mobile.get_by_role('button',name='工具',exact=True).tap()
    mobile.get_by_role('button',name='平面压具',exact=True).tap()
    expect(mobile.locator('#inventory')).to_be_hidden()
    if len(sys.argv)>2:
        meta=page.evaluate("async()=> (await fetch('./version.json',{cache:'no-store'})).json()")
        assert (meta['version'],meta['commit'],meta['modified'])==('0.4.0',sys.argv[2],False),meta
    assert not errors,errors
    print(json.dumps({'chrome':browser.version,'press':press,'support':support,
        'targetRevisions':2,'sideContact':punch,'bendRevisions':2,'children':[p['id'] for p in children],
        'comparisons':comparisons,'deformedCollision':'dropped-and-settled',
        'touch':'390x844','errors':errors},ensure_ascii=False))
    browser.close()
