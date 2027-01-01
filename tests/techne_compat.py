"""Restore a Chrome engineering package, an old Research ZIP and old bench fixtures in fresh browser contexts."""
import hashlib,json,os,subprocess,sys,time
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright,expect
root=sys.argv[1].rstrip('/')+'/'
out,source,old,scenes=map(Path,sys.argv[2:6])
out.mkdir(exist_ok=True,parents=True)
engine=sys.argv[6] if len(sys.argv)>6 else 'firefox'
rows=[];errors=[]
def store():
    (out/'compatibility.json').write_text(json.dumps(dict(rows=rows,errors=errors),indent=2))
def record(k,**v):
    print(k,flush=True);rows.append(dict(step=k,**v));store()
def fresh(route):
    p=b.new_page(accept_downloads=True,viewport={'width':1024,'height':768})
    assert not p.context.cookies()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.set_default_timeout(55000)
    p.goto(root+route,wait_until='domcontentloaded')
    return p
def read(z):
    with ZipFile(z) as f:return json.loads(f.read('project.json'))
def action(k):return p.locator('[data-action='+k+']')
with sync_playwright() as pw:
    expect.set_options(timeout=50000)
    kind={'chrome':'chromium','edge':'chromium'}.get(engine,engine)
    exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
    opts={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
    b=getattr(pw,kind).launch(**opts)
    p=fresh('techne.html?lang=en#store')
    p.locator('body[data-ready=store]').wait_for()
    d=read(source)
    start=time.monotonic()
    p.locator('#project-file').set_input_files(source)
    expect(p.locator('#part option')).to_have_count(len(d['parts']))
    elapsed=(time.monotonic()-start)*1000
    with p.expect_download() as download:action('export').click()
    download.value.save_as(out/'roundtrip.zip')
    e=read(out/'roundtrip.zip')
    for k in ['parts','assemblies','missions','studies','routes','active']:assert d[k]==e[k],k
    record('cross-browser copy',browser=engine,version=b.version,elapsedMs=elapsed,bytes=source.stat().st_size,
           source=hashlib.sha256(source.read_bytes()).hexdigest(),parts=len(e['parts']),studies=len(e['studies']))
    p.context.close()
    p=fresh('research.html?lang=en#metal')
    p.locator('#projects').click()
    p.locator('#import-project').set_input_files(old)
    expect(p.locator('#specimens')).to_contain_text('Steel-3')
    record('v0.16.1 Research import',source=hashlib.sha256(old.read_bytes()).hexdigest())
    p.context.close()
    p=fresh('techne.html?lang=en#store')
    fixtures=json.loads((scenes/'fixtures.json').read_bytes())
    assert len(fixtures)>=6
    for i,f in enumerate(fixtures):
        path=scenes/f['file']
        assert hashlib.sha256(path.read_bytes()).hexdigest()==f['sha256']
        p.locator('#scene-file').set_input_files(path)
        action('scene-copy').first.click()
        expect(p.locator('.geometry-transfer canvas')).to_be_visible()
        action('transfer-accept').click()
        expect(p.locator('#part option')).to_have_count(2+i)
        expect(p.locator('#warning')).to_be_hidden()
        record('copy solid from scene',tag=f['version'],commit=f['commit'],sha256=f['sha256'])
    # Historical unformed stock is a rectangular bar. Cut its real top face.
    p.locator('[data-tab=process]').click()
    expect(p.locator('[data-process=type]')).to_have_value('plane')
    p.locator('[data-process=depth]').fill('1')
    p.locator('[data-process=apply]').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    p.locator('[data-tab=store]').click()
    # Exercise the old turning check on a real Sandbox profile, generated
    # through the corresponding scene commands from the latest fixture.
    subprocess.run(['node',str(Path(__file__).with_name('geometry-transfer-fixtures.mjs')),str(path),str(out)],check=True)
    p.locator('#scene-file').set_input_files(out/'shaft.json')
    action('scene-copy').first.click()
    action('transfer-accept').click()
    expect(p.locator('#part option')).to_have_count(len(fixtures)+2)
    p.locator('[data-tab=process]').click()
    p.locator('[data-process=diameter]').fill('15')
    p.locator('[data-process=apply]').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    p.locator('[data-tab=store]').click()
    p.locator('#save').click()
    expect(action('open')).to_have_count(1)
    p.reload()
    action('open').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    with p.expect_download() as download:action('export').click()
    download.value.save_as(out/'continued.zip')
    e=read(out/'continued.zip')
    assert len(e['parts'])==len(fixtures)+2 and all(v['source']['kind']=='sandbox' for v in e['parts'][1:])
    assert e['parts'][-2]['actual']['block'] and e['parts'][-2]['chips']>0
    assert e['parts'][-1]['actual']['sections'][0]['d0']==15
    assert e['parts'][-1]['chips']>0
    record('S20 working copy after cut and restore',chips=e['parts'][-1]['chips'],mass=e['parts'][-1]['mass'])
    p.screenshot(path=out/'restored.png')
    b.close()
    assert not errors,errors
