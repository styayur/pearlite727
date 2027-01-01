"""Run after geometry-transfer-fixtures.mjs. Arguments: site, output, fixture directory, browser."""
from pathlib import Path
import hashlib,json,os,sys,time,platform
from zipfile import ZipFile
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1].rstrip('/')+'/'
out,fixtures=map(Path,sys.argv[2:4])
engine=sys.argv[4]
out.mkdir(parents=True,exist_ok=True)
results={'engine':engine,'host':platform.platform(),'events':[],'errors':[]}
clock=time.monotonic()
def log(event,**data):
    print(event,flush=True)
    results['events'].append({'event':event,'elapsedMs':round((time.monotonic()-clock)*1000),**data})
    (out/'browser.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def action(name):return p.locator('[data-action="'+name+'"]')
def tab(name):
    p.locator('[data-tab='+name+']').click()
    p.locator('body[data-ready='+name+']').wait_for()
def save(name):p.screenshot(path=out/(name+'.png'))
def download(button,name):
    with p.expect_download() as wait:button.click()
    dest=out/name
    wait.value.save_as(dest)
    return dest
def packet(name):
    f=download(action('transfer-file'),name+'.json')
    data=json.loads(f.read_bytes())
    assert data['type']=='workpiece' and data['packet']['version']=='geometry-transfer/1'
    return data['packet']
def project(name):
    f=download(action('export'),name+'.zip')
    with ZipFile(f) as archive:
        assert archive.testzip() is None
        for row in archive.read('SHA256SUMS').decode().splitlines():
            h,k=row.split()
            assert hashlib.sha256(archive.read(k)).hexdigest()==h
        return json.loads(archive.read('project.json'))
def screen(name,models=1):
    dialog=p.locator('dialog.geometry-transfer[open]')
    expect(dialog.locator('canvas')).to_have_count(models)
    p.wait_for_function("""n=>{
      const a=document.querySelectorAll('dialog.geometry-transfer[open] canvas');
      return a.length===n && [...a].every(c=>c.width!==300 && c.height!==150)
    }""",arg=models)
    sizes=dialog.evaluate("""d=>[d,d.querySelector('.gt-body'),d.querySelector('footer')].map(x=>[x.clientWidth,x.scrollWidth,x.clientHeight,x.scrollHeight])""")
    assert all(abs(x-y)<=1 for x,y,_,_ in sizes),sizes
    contrast=dialog.locator('[aria-pressed=true]').evaluate("""b=>{
        function luminance(css){
          const rgb=css.match(/[0-9.]+/g).map(Number).slice(0,3).map(v=>v/255);
          const a=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
          return .2126*a[0]+.7152*a[1]+.0722*a[2];
        }
        const style=getComputedStyle(b),f=luminance(style.color),background=luminance(style.backgroundColor);
        return (Math.max(f,background)+.05)/(Math.min(f,background)+.05);
    }""")
    assert contrast>=4.5,contrast
    save(name)
    log(name,sizes=sizes,selectedViewContrast=contrast,viewport=p.viewport_size,text=dialog.inner_text()[:1500])
def open_copy(name='transfer-accept'):
    with c.expect_page() as popup:action(name).click()
    page=popup.value
    page.locator('dialog.geometry-transfer[open] [data-action=transfer-accept]').wait_for()
    assert 'copy=' not in page.url
    return page
def context(width=1366,height=768,touch=False):
    x=b.new_context(viewport={'width':width,'height':height},device_scale_factor=2 if touch else 1,
        has_touch=touch,accept_downloads=True,reduced_motion='reduce')
    x.set_default_timeout(26000)
    def attach(page):
        page.on('pageerror',lambda e:results['errors'].append(str(e)))
        page.on('dialog',lambda d:d.accept())
    x.on('page',attach)
    return x
def scene_menu():
    p.keyboard.press('Control+s')
    p.locator('#menu button:visible').filter(has_text='Save in browser').first.wait_for()
def item_menu(name):
    return p.locator('#menu button:visible').filter(has_text=name).first

def exercise():
    global p,c
    c=context()
    p=c.new_page()
    p.goto(base+'?lang=en',wait_until='domcontentloaded')
    p.locator('#bench[data-ready=true]').wait_for()
    scene_menu()
    item_menu('Import scene JSON').click()
    p.locator('#menu form input[type=file]').set_input_files(fixtures/'stepped.json')
    p.locator('#menu form button.apply').click()
    expect(p.locator('#menu')).to_be_hidden()
    p.mouse.move(10,140)
    p.keyboard.press('ArrowRight')
    p.keyboard.press('e')
    item_menu('Copy to manufacturing workshop').click()
    screen('01-source')
    expect(p.locator('.gt-label')).to_contain_text('Turned profile')
    expect(p.locator('.geometry-transfer h3')).to_have_text('Medium-carbon steel')
    original=p
    p=open_copy()
    action('transfer-accept').click()
    expect(p.locator('#identity')).to_contain_text('r0')
    tab('process')
    p.locator('[data-process=type]').select_option('finish')
    p.locator('[data-process=x1]').fill('30')
    p.locator('[data-process=diameter]').fill('23.5')
    p.locator('[data-process=apply]').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    tab('store')
    action('to-sandbox').click()
    action('transfer-section').click()
    screen('02-section')
    before=packet('fresh')
    part=before['part']
    assert part['source']['id']=='p1' and part['source']['kind']=='sandbox'
    assert [s['d0'] for s in part['actual']['sections']]==[23.5,19.992]
    assert part['chips']>0 and part['revision']==1
    workshop=p
    p=open_copy()
    screen('03-incoming')
    action('transfer-accept').click()
    op=p.locator('[data-transfer=operation]')
    value=p.locator('[data-transfer=value]')
    op.wait_for()
    p.set_viewport_size({'width':390,'height':844})
    op.select_option('face')
    value.fill('999')
    expect(action('transfer-cut')).to_be_disabled()
    value.fill('2')
    expect(action('transfer-cut')).to_be_enabled()
    screen('04-face')
    action('transfer-cut').click()
    action('transfer-undo').wait_for()
    after=packet('faced')['part']
    assert after['actual']['length']==78 and after['revision']==2
    assert after['mass']<part['mass'] and after['chips']>part['chips']
    action('transfer-undo').click()
    expect(action('transfer-undo')).to_have_count(0)
    assert packet('restored')==before
    log('Undo retained the complete previous snapshot',before=part['mass'],after=after['mass'])
    op.select_option('face')
    value.fill('2')
    action('transfer-cut').click()
    action('transfer-undo').wait_for()
    p.set_viewport_size({'width':1366,'height':768})
    bench=p
    p=open_copy('transfer-back')
    screen('05-return')
    action('transfer-accept').click()
    expect(p.locator('#identity')).to_contain_text('r2')
    tab('store')
    proj=project('returned')
    q=proj['parts'][-1]
    for k in ('actual','material','surface','mass','chips','structure','design'):
        assert q[k]==after[k],k
    assert q['id']!=part['id'] and q['parent']['id']==part['id']
    assert q['source']['projectId']==before['projectId'] and q['source']['partId']==part['id']
    assert q['source']['revision']==2
    assert q['source']['origin']['id']=='p1'
    expect(workshop.locator('#identity')).to_contain_text('r1')
    log('Independent project and part identities',source=q['source']['id'],origin=part['id'],result=q['id'],revision=q['revision'])
    p=bench
    save('06-bench')
    scene_menu()
    saved=download(item_menu('Export scene JSON'),'retained.json')
    scene=json.loads(saved.read_bytes())['scene']
    assert len(scene['items'])>1 and scene['items'][-1]['transfer']['part']['actual']==after['actual']
    p=original
    p.keyboard.press('Escape')
    scene_menu()
    prior=download(item_menu('Export scene JSON'),'original.json')
    assert json.loads(prior.read_bytes())['scene']['items'][0]['fabrication']==json.loads((fixtures/'stepped.json').read_bytes())['scene']['items'][0]['fabrication']
    log('Original retained. Sandbox scene contains both example items and the new part')
    c.close()

    c=context(390,844,True)
    p=c.new_page()
    p.goto(base+'techne.html?lang=bi#store')
    load=p.locator('#scene-file')
    for name in ('hole','marked'):
        load.set_input_files(fixtures/(name+'.json'))
        launch=action('scene-copy').first
        launch.focus()
        launch.press('Enter')
        expect(action('transfer-accept')).to_be_disabled()
        expect(action('transfer-cancel')).to_be_focused()
        if name=='hole':action('transfer-side').tap()
        screen('07-'+name,2)
        consent=p.locator('[data-transfer=consent]')
        consent.scroll_into_view_if_needed()
        if name=='marked':expect(p.locator('.gt-body')).to_contain_text('0.32611')
        screen('08-'+name,2)
        if name=='hole':
            p.keyboard.press('Escape')
            expect(launch).to_be_focused()
            expect(p.locator('#part option')).to_have_count(1)
            p.set_viewport_size({'width':320,'height':700})
            continue
        consent.check()
        action('transfer-accept').tap()
        expect(p.locator('#part option')).to_have_count(2)
    tab('process')
    expect(p.locator('[data-process=type]')).to_have_value('plane')
    p.locator('[data-process=depth]').fill('1')
    p.locator('[data-process=apply]').tap()
    expect(p.locator('#identity')).to_contain_text('r1')
    tab('store')
    doc=json.loads((out/'faced.json').read_bytes())
    doc['packet']['part']['mass']=0
    load.set_input_files({'name':'tampered.json','mimeType':'application/json','buffer':json.dumps(doc).encode()})
    expect(p.locator('#warning')).to_be_visible()
    expect(p.locator('#warning')).to_contain_text('checksum')
    expect(p.locator('#part option')).to_have_count(2)
    action('clear-warning').tap()
    load.set_input_files(out/'faced.json')
    action('transfer-accept').tap()
    expect(p.locator('#part option')).to_have_count(3)
    load.set_input_files(out/'retained.json')
    action('scene-copy').last.tap()
    action('transfer-accept').tap()
    expect(p.locator('#part option')).to_have_count(4)
    z=project('reimported')
    for i in [-1,-2]:
        assert z['parts'][i]['actual']==after['actual'] and z['parts'][i]['revision']==2
    assert z['parts'][1]['actual']['relief'] and z['parts'][1]['chips']>0
    log('Touch, keyboard cancellation, approximation consent, milling, corruption rejection and two import paths')
    c.close()

    c=context()
    p=c.new_page()
    p.goto(base+'?lang=en')
    p.locator('#bench[data-ready=true]').wait_for()
    scene_menu()
    with p.expect_file_chooser() as ask:item_menu('Import workpiece JSON').click()
    ask.value.set_files(out/'faced.json')
    action('transfer-accept').click()
    action('transfer-cut').wait_for()
    assert packet('imported-on-bench')['part']==after
    log('Workpiece JSON on a clean bench')
    assert not results['errors'],results['errors']
    c.close()

with sync_playwright() as pw:
    expect.set_options(timeout=24000)
    kind={'chrome':'chromium','edge':'chromium'}.get(engine,engine)
    exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
    opts={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
    b=getattr(pw,kind).launch(**opts)
    results['version']=b.version
    try:
        exercise()
        log('PASS')
    except Exception as e:
        log('FAILED',exception=str(e))
        if 'p' in globals() and not p.is_closed():
            save('error')
            print(p.locator('body').inner_text()[-820:],flush=True)
        raise
    finally:b.close()
