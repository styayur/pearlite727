"""Integrated workflow. URL OUT [chrome|edge|firefox|webkit] [commit] [legacy-observations-dir]."""
import re
import hashlib
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from zipfile import ZipFile
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1].rstrip('/')+'/'
dest=Path(sys.argv[2])
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
revision=sys.argv[4] if len(sys.argv)>4 and sys.argv[4]!='-' else None
previous=Path(sys.argv[5]) if len(sys.argv)>5 else None
dest.mkdir(parents=True,exist_ok=True)
info=dict(url=base,browser=engine,revision=revision)
errors=[];requests=[]
def record():
    info.update(errors=errors,requests=len(requests))
    (dest/'result.json').write_text(json.dumps(info,ensure_ascii=False,indent=2))
def attach(pg):
    pg.set_default_timeout(60000)
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('response',lambda res:errors.append([res.status,res.url]) if res.status>=400 else None)
    pg.on('request',lambda res:requests.append(res.url))
    pg.on('dialog',lambda d:d.accept())
def download(locator,path):
    with pg.expect_download() as out:locator.click()
    out.value.save_as(dest/path)
    return dest/path
def lab(key):
    pg.locator(f'#work[data-ready="{key}"]').wait_for()
    if key=='datasets':pg.locator('[data-open-lab=tension]').wait_for()
def go(key):
    pg.locator('#labs a[href="#'+key+'"]').click()
    lab(key)
def study(kind):
    pg.locator('#cal-model').select_option(kind)
    pg.locator('#cal-role').select_option('hold')
    expect(pg.locator('[data-metrics]')).to_have_attribute('data-metrics','hold')
    pg.locator('#cal-role').select_option('shift')
    if kind=='fatigue':
        pg.locator('#cal-scale').select_option('linear')
        expect(pg.locator('.cal .problem')).to_contain_text('Transfer failed')
        pg.screenshot(path=dest/'linear.png')
        pg.locator('#cal-scale').select_option('log')
    out=download(pg.get_by_role('button',name='Export results'),'validation-'+kind+'.json')
    data=json.loads(out.read_bytes())
    info[kind]=data['groups']
    if kind=='fatigue':
        assert data['groups']['shift']['outside']==5
        assert all(p['residual']>0 for p in data['points'] if p['role']=='shift')
    pg.screenshot(path=dest/(kind+'.png'))
    pg.locator('.cal details summary').first.click()
    assert sum(int(v.split(' / ')[0]) for v in pg.locator('.cal-bins div span:last-child').all_text_contents())==data['groups']['shift']['n']
def wait_save():
    pg.keyboard.press('Control+s')
    pg.wait_for_selector('#projects:not([data-dirty])')
def project():
    pg.locator('#projects').click()
    pg.locator('#drawer[open]').wait_for()
def restore(target):
    project()
    pg.locator('#import-project').set_input_files(target)
    pg.locator('#drawer:not([open])').wait_for(state='attached')
def validate_requests():
    outside=[r for r in requests if r.startswith(('https:','http:')) and not r.startswith(base)]
    unbound=[r for r in requests if revision and urlsplit(r).path.endswith(('.js','.json','.css','.mjs'))
         and parse_qs(urlsplit(r).query).get('rev')!=[revision] and not r.endswith(('/source-info.json','/version.json'))]
    info.update(outside=outside,unbound=unbound);record()
    assert not outside and not errors and not unbound,info

def background_failure(b):
    # Fail a transitive bench dependency after a guide chapter becomes usable.
    ctx=b.new_context(viewport={'width':320,'height':744},accept_downloads=True)
    page=ctx.new_page()
    attach(page)
    pattern=re.compile(r'/tech-geometry-mesh\.js(?:\?.*)?$')
    aborted=[]
    def abort(route):
        aborted.append(route.request.url)
        route.abort()
    page.route(pattern,abort)
    page.goto(base+'?lang=en#guide/phase-diagram',wait_until='domcontentloaded')
    page.locator('.pd-plot svg').first.wait_for()
    page.locator('#bench-offline').wait_for(state='attached')
    assert aborted
    expect(page.locator('#bench-offline')).to_be_hidden()
    page.keyboard.press('Escape')
    retry=page.locator('#bench-offline a')
    expect(retry).to_be_focused()
    assert retry.evaluate('e=>e.closest("section").scrollWidth<=e.closest("section").clientWidth+1')
    with page.expect_download() as wait:
        page.locator('#bench-offline button').click()
    copy=dest/'backup.json'
    wait.value.save_as(copy)
    assert json.loads(copy.read_bytes())['scene']['items']
    # The original document has a failed module in its module map. End the
    # simulated outage after the backup, then activate the new tab as a user
    # would. Still require the actual bench in a different document.
    page.unroute(pattern,abort)
    with ctx.expect_page() as new:retry.click()
    recovered=new.value
    attach(recovered)
    recovered.bring_to_front()
    try:
        recovered.locator('#bench[data-ready=true]').wait_for()
    except Exception:
        info['recoveryFailure']=recovered.evaluate('''()=>({
            url:location.href,visibility:document.visibilityState,
            ready:document.readyState,offline:!!document.querySelector('#bench-offline'),
            marks:performance.getEntriesByType('mark').map(e=>e.name)
        })''')
        raise
    assert recovered!=page and not page.is_closed()
    expect(page.locator('#bench-offline')).to_be_visible()
    info['benchRecovery']=dict(aborted=aborted,retained=True,opened=recovered.url)
    validate_requests()
    ctx.close()

def run(b):
    global pg
    info['version']=b.version
    ctx=b.new_context(viewport={'width':1366,'height':768},accept_downloads=True)
    info['initialCookies']=len(ctx.cookies())
    bench=ctx.new_page();attach(bench)
    bench.goto(base,wait_until='domcontentloaded')
    bench.locator('#bench[data-ready=true]').wait_for()
    version=bench.locator('meta[name=application-version]').get_attribute('content')
    expected=os.getenv('EXPECTED_VERSION') or json.loads((Path(__file__).resolve().parents[1]/'package.json').read_text())['version']
    assert version.split()[0]=='v'+expected,version
    assert not any('nist-tension' in q or 'research.js' in q or 'fields-view' in q or 'guide.js' in q for q in requests)
    info['root']=version
    bench.screenshot(path=dest/'home.png')
    bench.locator('#bench-language').select_option('en')
    with ctx.expect_page() as new:
        bench.locator('#research-link').click()
    pg=new.value;attach(pg)
    lab('datasets');expect(pg.locator('#locale')).to_have_value('en')
    pg.screenshot(path=dest/'observations.png')
    search=pg.get_by_role('searchbox')
    search.fill('Benzing')
    pg.locator('#info').click()
    pg.keyboard.press('Escape')
    expect(search).to_be_focused()
    search.fill('')
    for key in ('creep','impact','hardness','ttt','cooling','corrosion','thermal','metal','tension'):
        pg.locator('[data-dataset="'+key+'"]').click()
        pg.locator('[data-open-lab="'+key+'"]').wait_for()
        if key=='creep':
            expect(pg.locator('.db-note')).to_contain_text('Reference only')
        if key=='impact':
            assert b'10.24435' in download(pg.get_by_role('button',name='RIS'),'impact.ris').read_bytes()
    expect(pg.locator('.db-note')).to_contain_text('12848')
    pg.locator('[data-open-lab=tension]').click()
    lab('personal')
    pg.locator('[data-pl=confirm]').click()
    expect(pg.locator('.pl-values').first).to_contain_text('817.22')
    pg.screenshot(path=dest/'analysis.png')
    pg.locator('[data-pl=report]').click()
    report=download(pg.locator('[data-pl=export-json]'),'personal-report.json')
    doc=json.loads(report.read_bytes());result=doc['result']
    assert len(doc['experiment']['raw'])==12849 and result['proof'] and doc['experiment']['origin']=='public'
    info.update(values=result['values'],sampleCount=len(result['points']),nElastic=result['fit']['n'],origin=doc['experiment']['sha256'])
    record()
    go('calibration')
    for kind in ['thermal','fatigue']:study(kind)
    go('fields')
    pg.locator('[data-field-action=steps]').click()
    go('reliability');pg.locator('#reliability-case').select_option('stern')
    go('metal');pg.locator('[data-metal=demo]').click()
    pg.locator('[data-metal=remove]:enabled').wait_for()
    pg.locator('[data-metal=tab-mask]').click()
    pg.locator('.mt-progress').wait_for(state='hidden')
    pg.locator('[data-metal=threshold]').click()
    masked=pg.locator('[data-reading=mask]').inner_text()
    info['mask']=masked
    project()
    pg.locator('#drawer input[type=text]').first.fill('Reproduction')
    for box in pg.locator('#drawer input[type=checkbox]').all():box.check()
    package=download(pg.get_by_role('button',name='Export ZIP'),'full.zip')
    with ZipFile(package) as z:
        assert z.testzip() is None
        for line in z.read('SHA256SUMS').decode().splitlines():
            digest,path=line.split('  ');assert hashlib.sha256(z.read(path)).hexdigest()==digest
        m=json.loads(z.read('manifest.json'))
        assert len(m['records'])==6 and len(z.read('figures/view.png'))>2000
        info.update(zipBytes=package.stat().st_size,entries=z.namelist())
    pg.keyboard.press('Escape');wait_save()
    validate_requests()
    ctx.close()
    # Entirely new profile. Import first, without serving any private data.
    ctx=b.new_context(viewport={'width':1366,'height':768})
    pg=ctx.new_page();attach(pg)
    pg.goto(base+'research.html?lang=en#datasets')
    lab('datasets')
    restore(package);lab('datasets')
    go('personal')
    expect(pg.locator('.pl-values').first).to_contain_text('817.22')
    pg.locator('[data-pl=report]').click()
    redone=json.loads(download(pg.locator('[data-pl=export-json]'),'recomputed.json').read_bytes())
    assert redone['result']==result
    go('fields');go('calibration')
    expect(pg.locator('#cal-model')).to_have_value('fatigue')
    go('metal');pg.locator('[data-metal=remove]:enabled').wait_for()
    pg.locator('[data-metal=tab-mask]').click()
    expect(pg.locator('[data-reading=mask]')).to_have_text(masked)
    info['replayed']=True
    pg.screenshot(path=dest/'replayed.png')
    wait_save()
    bad=bytearray(package.read_bytes());bad[120]^=1
    project()
    pg.locator('#import-project').set_input_files({'name':'damaged.zip','mimeType':'application/zip','buffer':bytes(bad)})
    pg.locator('#dialog-risk:not([hidden])').wait_for()
    pg.keyboard.press('Escape')
    expect(pg.locator('[data-reading=mask]')).to_have_text(masked)
    info['corruptRejected']=True
    if previous:
        for kind in ['fatigue','thermal']:
            file=previous/('chrome-1366-en-'+kind+'.json')
            restore(file);lab('calibration')
            expect(pg.locator('#cal-model')).to_have_value(kind)
            expect(pg.locator('#cal-role')).to_have_value('hold')
            wait_save()
        info['legacyObservations']=True
    for url,selector in [('index.html?lang=en','#bench[data-ready=true]'),('?lang=en#guide/phase-diagram','.pd-plot svg'),
                         ('guide.html?lang=en#guide/atlas-1/topic-2','.at-topic'),('?lang=zh#guide/thermodynamics','.td-state')]:
        pg.goto(base+url,wait_until='domcontentloaded')
        pg.locator(selector).first.wait_for()
        info.setdefault('entriesTested',[]).append(url)
    validate_requests()
    ctx.close()
    background_failure(b)
    print(engine,b.version,info['sampleCount'],info['zipBytes'],info['mask'],len(requests),errors,flush=True)

with sync_playwright() as pw:
    kind={'chrome':'chromium','edge':'chromium'}.get(engine,engine)
    exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
    options={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
    with getattr(pw,kind).launch(**options) as browser:
        try:run(browser)
        finally:record()
