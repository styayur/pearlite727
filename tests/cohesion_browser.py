"""Verify two sampling positions, continued analysis and a separate-profile fork.
Usage: python tests/cohesion_browser.py URL OUT [chrome|edge|chromium|firefox|webkit]
All inputs are generated in the application.
"""
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright,expect
import os,sys,json,hashlib

base=sys.argv[1].rstrip('/')+'/'
dest=Path(sys.argv[2])
dest.mkdir(exist_ok=True,parents=True)
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
kind='chromium' if engine in ('chrome','edge') else engine
exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
options={'executable_path':exe} if exe else {'channel':engine} if engine!=kind else {}
expect.set_options(timeout=40000)
errors=[]
events=[]
def watch(page):
    page.on('dialog',lambda d:d.accept())
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    page.set_default_timeout(45000)
def open_store(b):
    ctx=b.new_context(accept_downloads=True)
    assert not ctx.cookies()
    ctx.on('page',watch)
    page=ctx.new_page()
    page.goto(base+'techne.html?lang=en#store',wait_until='domcontentloaded')
    page.locator('body[data-ready=store]').wait_for()
    return ctx,page
def tab(k):
    p.locator('[data-tab='+k+']').click()
    p.locator('body[data-ready='+k+']').wait_for()
def act(k):
    return p.locator('[data-action='+k+']')
def send(n,where=None,copy=True):
    if where is not None:
        tab('structure')
        p.locator('[data-structure=location]').evaluate("(v,x)=>{v.value=x;v.dispatchEvent(new Event('input'))}",where)
    tab('research')
    with ctx.expect_page() as pop:
        act('transfer' if where is not None else 'study-resume').first.click()
    q=pop.value
    q.locator('#engineering-record').wait_for()
    q.locator('[data-metal=remove]:enabled').wait_for()
    assert 'study=' not in q.url
    q.locator('[data-metal=tab-mask]').click()
    if where is None:
        # Restored prior mask must exist before taking a new reading.
        expect(q.locator('[data-reading=mask]')).to_contain_text('%')
        reading=q.locator('[data-reading=mask]')
        old=reading.inner_text()
        q.locator('[data-metal=invert]').click()
        expect(reading).not_to_have_text(old)
    else:
        q.locator('[data-metal=threshold]').click()
    expect(q.locator('[data-reading=mask]')).to_contain_text('%')
    q.locator('#engineering-record summary').click()
    q.locator('#study-note').fill('simulation '+str(n))
    expect(q.locator('#study-raw')).not_to_be_checked()
    if copy:q.locator('#study-raw').check()
    q.locator('#send-study').click()
    expect(q.locator('#send-study')).to_be_disabled()
    expect(act('study')).to_have_count(n)
    q.close()
    events.append({'study':n,'newPosition':where,'raw':copy})
def collect(name):
    tab('store')
    with p.expect_download() as saved:act('export').click()
    path=dest/name
    saved.value.save_as(path)
    with ZipFile(path) as z:
        for line in z.read('SHA256SUMS').decode().splitlines():
            h,k=line.split()
            assert h==hashlib.sha256(z.read(k)).hexdigest()
        index=json.loads(z.read('report.json'))['index']
        p1=json.loads(z.read('project.json'))
        assert index['projectId']==p1['id'] and index['schema']=='engineering-index/1'
        assert len(index['analyses'])==len(p1['studies'])
    return p1
with sync_playwright() as pw, getattr(pw,kind).launch(**options) as browser:
    ctx,p=open_store(browser)
    tab('process')
    p.locator('[data-process=diameter]').fill('22.4')
    p.locator('[data-process=apply]').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    send(1,.21)
    send(2,.67,False)
    original=collect('two-samples.zip')
    ctx.close()
    ctx,p=open_store(browser)
    p.locator('#project-file').set_input_files(dest/'two-samples.zip')
    expect(p.locator('#identity')).to_contain_text('r1')
    send(3)
    fork=collect('continued.zip')
    a,b,c=fork['studies']
    assert fork['parent']==original['id'] and fork['id']!=original['id']
    assert [a,b]==original['studies'] and 'archive' not in b
    assert a['link']['location']==.21 and b['link']['location']==.67
    assert a['summary']['specimen']==c['summary']['specimen']!=b['summary']['specimen']
    assert c['link']['previous']==a['id'] and c['summary']['parent']==a['summary']['research']
    assert a['summary']['research']!=c['summary']['research'] and c['link']['projectId']==fork['id']
    fractions=[r['summary']['observations'][0]['values'][0]['fraction'] for r in [a,c]]
    assert abs(sum(fractions)-1)<1e-9, fractions
    assert a['link']['stateSha256']==b['link']['stateSha256']==c['link']['stateSha256']
    p.get_by_text('Project lineage and specimens',exact=True).click()
    with p.expect_download() as saved:act('index').click()
    saved.value.save_as(dest/'index.json')
    with ZipFile(dest/'continued.zip') as z:
        assert json.loads((dest/'index.json').read_text())==json.loads(z.read('report.json'))['index']
    act('passport').first.click()
    p.screenshot(path=dest/'lineage.png')
    ctx.close()
    assert not errors,errors
    result=dict(url=base,engine=engine,version=browser.version,events=events,errors=errors)
    (dest/'result.json').write_text(json.dumps(result,indent=2))
    print(result)
