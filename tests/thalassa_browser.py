"""End-to-end Thalassa checks on a built site, with independent browser contexts."""
import json
import hashlib
import os
import sys
import time
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

url,folder,engine=sys.argv[1:4]
base=url.rstrip('/')+'/'
out=Path(folder)
out.mkdir(exist_ok=True,parents=True)
kind='chromium' if engine in ['chrome','edge'] else engine
exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
options={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
errors=[]
runs=[]
def watch(p):
    p.set_default_timeout(30000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    p.on('dialog',lambda d:d.accept())

def save():
    (out/'result.json').write_text(json.dumps(dict(browser=b.version,engine=engine,base=url,runs=runs,errors=errors),indent=2,ensure_ascii=False))

def action(key):
    return page.locator('[data-action="'+key+'"]').first

def lab(target,reset=False):
    start=time.monotonic()
    if reset:
        page.goto(base+'thalassa.html?lang=en#'+target)
    else:
        page.evaluate('s=>{location.hash=s}',target)
    key=target.split('/')[0]
    page.locator('[data-lab='+('courses' if key=='read' else key)+'][data-ready]').wait_for()
    if key=='fem':
        page.locator('[data-solution='+target.split('/')[1]+']').wait_for()
    if key=='failure':
        page.locator('h2').first.filter(has_text=target.split('/')[1]).wait_for()
    if key=='read':
        page.locator('.tc-test').first.wait_for()
    runs.append(dict(target=target,ms=round((time.monotonic()-start)*1000,2)))
    save()

def get(name,file):
    with page.expect_download() as received:
        action(name).click()
    received.value.save_as(out/file)
    return out/file

def keep():
    page.locator('#logbook').click()
    action('archive').click()
    page.locator('#dismiss').click()

def read(file):
    with ZipFile(file) as z:
        assert z.testzip() is None
        for item in z.read('SHA256SUMS').decode().strip().splitlines():
            h,key=item.split('  ',1)
            assert hashlib.sha256(z.read(key)).hexdigest()==h
        return json.loads(z.read('records.json'))

expect.set_options(timeout=30000)
with sync_playwright() as pw, getattr(pw,kind).launch(**options) as b:
    page=b.new_page(viewport={'width':1280,'height':800},accept_downloads=True)
    watch(page)
    lab('read/mat-gibbs',True)
    primary=page.locator('.tc-test').first
    num=primary.locator('[data-field=answer]')
    unit=primary.locator('[data-field=unit]')
    button=primary.locator('[type=submit]')
    num.fill('80.0')
    unit.fill('Pa')
    button.click()
    expect(primary.locator('output')).to_contain_text('unit')
    unit.fill('MJ/m³')
    num.fill('80')
    button.click()
    expect(primary.locator('output')).to_contain_text('significant')
    num.fill('80.0')
    button.click()
    expect(primary.locator('output')).to_contain_text('Meets')
    keep()
    lab('materials')
    before=page.locator('.tf-aside output').inner_text()
    page.locator('[data-field=metal]').select_option('Zn')
    page.locator('[data-field=exposed]').fill('10')
    page.locator('[data-field=exposed]').press('Tab')
    assert before!=page.locator('.tf-aside output').inner_text()
    expect(page.locator('.tf')).to_contain_text('Transfer fails')
    keep()
    lab('evidence')
    page.locator('[data-field=coefficient]').select_option('KQ')
    csv=get('csv','observations.csv')
    assert len(csv.read_text().splitlines())==14
    keep()
    lab('evidence/compare')
    page.locator('[data-field=quantity]').select_option('KQ')
    for k,v in dict(axis='J / 1',source='SVA Potsdam 3752, Barkmann 2011',conditions='VP1304 15 r/s',rights='SVA - cite source').items():
        page.locator('[data-field='+k+']').fill(v)
    file=page.locator('#pairs')
    file.set_input_files(csv)
    compare=json.loads(get('export-pairs','pairs.json').read_text())
    assert compare['outputs']['n']==13 and abs(compare['outputs']['rmse']-.00164308812299)<1e-11
    file.set_input_files(dict(name='bad.csv',mimeType='text/csv',buffer=csv.read_bytes().replace(b',1\n',b',MPa\n')))
    expect(page.locator('.tf [role=alert]')).to_contain_text('No replacement')
    assert json.loads(get('export-pairs','recovered.json').read_text())==compare
    keep()
    for key in ['fits','drawing','stress/rosette','fem/bar','fem/plate','bearing','shaft','diesel','flow/propeller']:
        lab(key)
        assert page.locator('#experiment').inner_text().strip()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        keep()
    for i in range(1,9):
        if i in (1,2):
            dest='bearing' if i==1 else 'shaft'
            lab(dest)
            action('marine-use').click()
            diameter=page.locator('[data-marine=diameter]')
            expect(diameter).to_be_disabled()
            bound=diameter.input_value()
        lab('failure/F'+str(i))
        expect(page.locator('.tf output').first).to_contain_text('Inconclusive')
        for check in ([2,0,1] if i%2 else [1,0,2]):
            action('check-'+str(check)).click()
        page.locator('[data-reason="0"]').check()
        page.locator('.tf textarea').fill('Test alternatives under the same duty.')
        action('proposal').click()
        action('rerun').click()
        r=json.loads(get('case-report','F'+str(i)+'.json').read_text())
        a=r['outputs']
        assert len(a['checks'])==3 and len(a['runs'])==1
        assert a['runs'][0]['output']['value']!=a['baseline']['value']
        keep()
        if i in (1,2):
            action('experiment').click()
            expect(diameter).to_be_enabled()
            expect(diameter).to_have_value('80' if i==1 else '100')
            action('marine-return').click()
            expect(diameter).to_be_disabled()
            expect(diameter).to_have_value(bound)
    lab('voyage')
    for n in range(2):
        for i in range(9):
            action('next').click()
        assert page.locator('#proposal').input_value()==''
        assert page.locator('[data-obs]:checked').count()==0
        for j in range(3):
            page.locator('[data-obs="'+str(j)+'"]').check()
        page.locator('#proposal').fill('Measure gap at operating temperature. Recheck support loads at 0.020 mm offset.')
        action('next').click()
    r=json.loads(get('voyage-report','voyage.json').read_text())
    a,b2=r['outputs']
    assert len(a['log'])==len(b2['log'])==10 and len({a['shaft'],b2['shaft'],a['bush'],b2['bush']})==4
    assert a['line']['hot']<0<b2['line']['hot'] and a['line']['unloaded'] and not b2['line']['unloaded']
    assert b2['line']['film']>0 and all(q['pass'] for run in [a,b2] for q in run['measures'])
    page.screenshot(path=out/'voyage.png')
    get('workshop-zip','workshop.zip')
    keep()
    page.locator('#logbook').click()
    archive=get('backup','Thalassa.zip')
    records=read(archive)
    assert len(records)==22,len(records)
    page.close()
    page=b.new_page(viewport={'width':360,'height':800},has_touch=True,accept_downloads=True)
    watch(page)
    lab('materials',True)
    page.locator('#logbook').tap()
    file=page.locator('#open-project')
    broken=bytearray(archive.read_bytes())
    broken[len(broken)//2]^=1
    file.set_input_files(dict(name='broken.zip',mimeType='application/zip',buffer=bytes(broken)))
    expect(page.locator('#inside [role=alert]')).not_to_be_empty()
    assert action('accept').count()==0
    file.set_input_files(archive)
    action('accept').tap()
    expect(page.locator('#part option')).to_have_count(5)
    lab('voyage')
    expect(action('restart')).to_be_visible()
    assert json.loads(get('voyage-report','restored.json').read_text())==r
    page.locator('#station').select_option('materials')
    page.locator('[data-field=exposed]').focus()
    page.keyboard.press('Alt+i')
    expect(page.locator('#folio')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('[data-field=exposed]')).to_be_focused()
    expect(page.locator('[data-field=exposed]')).to_have_value('10')
    page.screenshot(path=out/'touch.png')
    page.close()
    page=b.new_page()
    watch(page)
    page.goto(base+'techne.html?lang=en#store')
    with page.context.expect_page() as target:
        action('to-thalassa').click()
    copy=target.value
    copy.locator('[data-lab=shaft][data-ready]').wait_for()
    assert 'copy=' not in copy.url
    assert page.locator('#part').input_value()==copy.locator('#part').input_value()
    save()
    assert not errors,errors[:10]
    print(engine,b.version,len(runs),'routes',len(records),'records',len(r['outputs']),'manufacturing runs')
