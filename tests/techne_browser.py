"""Use packaged site in a fresh profile. URL OUT [engine] [commit] [real microscopy TIFF].
Only send synthetic fixtures to the archive. Never photograph an external micrograph.
"""
import os,sys,json,hashlib,time
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import sync_playwright,expect
from PIL import Image
root=sys.argv[1].rstrip('/')+'/'
dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
sha=sys.argv[4] if len(sys.argv)>4 and sys.argv[4]!='-' else None
photo=Path(sys.argv[5]) if len(sys.argv)>5 else None
expect.set_options(timeout=45000)
errors=[];events=[];requests=[]
record={'root':root,'engine':engine,'sha':sha,'errors':errors,'events':events}
def log(step,**kw):
    events.append({'step':step,**kw})
    print(step,flush=True)
    (dest/'result.json').write_text(json.dumps(record,ensure_ascii=False,indent=2))
def attach(p):
    p.set_default_timeout(50000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    p.on('request',lambda r:requests.append(r.url))
def ready(key):
    p.locator('body[data-ready="'+key+'"]').wait_for()
    expect(p.locator('#warning')).to_be_hidden()
def tab(k):
    p.locator('[data-tab='+k+']').click()
    ready(k)
def action(k):return p.locator('[data-action="'+k+'"]')
def export(k,name):
    with p.expect_download() as download:action(k).click()
    download.value.save_as(dest/name)
    return dest/name
def read(path):
    with ZipFile(path) as z:
        assert z.testzip() is None
        for row in z.read('SHA256SUMS').decode().splitlines():
            h,n=row.split()
            assert hashlib.sha256(z.read(n)).hexdigest()==h
        return json.loads(z.read('project.json'))
def seek(k):
    return "[data-metal="+k+"]"
def open_workshop(br):
    ctx=br.new_context(viewport={'width':1366,'height':768},accept_downloads=True)
    page=ctx.new_page();attach(page)
    assert not ctx.cookies()
    page.goto(root+'?lang=en',wait_until='domcontentloaded')
    page.locator('#bench[data-ready=true]').wait_for()
    with ctx.expect_page() as pop:page.locator('#techne-link').click()
    window=pop.value;attach(window)
    window.locator('body[data-ready=design]').wait_for()
    if sha:
        assert 'rev='+sha in window.url
    return ctx,window
def exercise(b):
    global p
    ctx,p=open_workshop(b)
    log('clean origin and workshop entry',url=p.url)
    p.screenshot(path=dest/'design.png')
    p.locator('[data-geo=land]').fill('35')
    p.locator('[data-geo=design]').click()
    expect(p.locator('#identity')).to_contain_text('r1')
    tab('process')
    p.locator('[data-process=diameter]').fill('20.4')
    p.locator('[data-process=apply]').click()
    expect(p.locator('#identity')).to_contain_text('r2')
    expect(p.locator('#readings')).to_contain_text('20.4')
    tab('measure')
    p.locator('[data-tm=instrument]').select_option('cmm')
    p.locator('[data-tm=record]').click()
    ready('measure')
    log('S22 edit drawing, remove stock and record CMM',readings=p.locator('#readings').inner_text())
    tab('record')
    tab('missions')
    for i in range(6):
        p.locator('#mission').select_option(str(i))
        expect(p.locator('#mission')).to_have_value(str(i))
        action('fault').click()
        expect(p.locator('[data-outcome]')).to_have_attribute('data-outcome','fail')
        p.screenshot(path=dest/f'M{i+1}-fail.png')
        action('make').click()
        expect(p.locator('[data-outcome]')).to_have_attribute('data-outcome','pass')
        report=export('case-report','M'+str(i+1)+'.json')
        result=json.loads(report.read_bytes())['run']
        assert result['result']['pass'] and len(result['ids'])==(2 if i<3 else 1)
        log('M'+str(i+1)+' failure, new stock and corrected run',ids=result['ids'],metrics=result['metrics'],outcome=result['result'])
        if i==0:
            tab('assembly')
            expect(p.locator('[data-ta=stats]')).to_contain_text('0.032 mm')
            p.locator('[data-ta=temperature]').fill('240')
            expect(p.locator('[data-ta=start]')).to_be_disabled()
            p.locator('[data-ta=temperature]').fill('20')
            p.locator('[data-ta=step]').click()
            log('S22 fit, hot interference and rotation',readings=p.locator('[data-ta=stats]').inner_text())
            tab('missions')
        if i==2 or i>=4:p.screenshot(path=dest/f'M{i+1}-pass.png')
    tab('store')
    path=export('export','missions.zip')
    project=read(path)
    assert project['parts'][0]['measurements'] and project['parts'][0]['design']['sections'][0]['x1']==35
    assert len(project['parts'])==19 and len(project['missions'])==12 and len(project['assemblies'])==6
    assert [m['result']['pass'] for m in project['missions']]==[False,True]*6
    assert all(abs(a['mass']+a['chips']-a['stockMass'])<=a['stockMass']*1e-7 for a in project['parts'])
    log('balance for all 19 pieces',size=path.stat().st_size)
    target=project['missions'][7]['ids'][0]
    p.locator('#part').select_option(target)
    tab('structure')
    p.locator('[data-structure=field]').first.wait_for()
    tab('research')
    expect(action('transfer')).to_be_enabled()
    with ctx.expect_page() as pop:action('transfer').click()
    q=pop.value;attach(q)
    q.locator('#engineering-record').wait_for()
    q.wait_for_selector(seek('remove')+':enabled')
    assert 'study=' not in q.url
    expect(q.locator('.mt-summary')).to_contain_text('Simulated')
    q.screenshot(path=dest/'simulated.png')
    q.locator(seek('tab-mask')).click()
    q.locator(seek('threshold')).click()
    area=q.locator('[data-reading=mask]')
    expect(area).to_contain_text('%')
    log('S16 segment synthetic micrograph',mask=area.inner_text())
    # Import a synthetic hardness series in the same specimen. This replaces
    # the in-memory project in one transaction, preserving persistent IDs.
    q.locator('#specimens').click()
    q.locator('.specimen-sheet details summary').first.click()
    q.locator('#batch-tables').set_input_files({'name':'synthetic-HV.csv','mimeType':'text/csv',
        'buffer':b'i,Hardness (HV)\n1,195\n2,201\n3,204'})
    q.get_by_role('button',name='Add to ',exact=False).last.click()
    expect(q.locator('#active-experiment')).to_contain_text('synthetic-HV.csv')
    q.locator('#labs a[href="#metal"]').click()
    q.wait_for_selector(seek('remove')+':enabled')
    q.locator(seek('tab-mask')).click()
    expect(q.locator('[data-reading=mask]')).to_contain_text('%')
    # Send both synthetic records before adding an external photo.
    q.locator('#engineering-record summary').click()
    q.locator('#study-note').fill('Teaching simulation, no specimen calibration.')
    q.locator('#study-raw').check()
    q.locator('#send-study').click()
    expect(q.locator('#send-study')).to_be_disabled()
    expect(action('study-archive')).to_be_visible()
    log('S16 return a workpiece study and ZIP')
    if photo:
        pic=photo
    else:
        buf=BytesIO();Image.new('L',(360,200),114).save(buf,format='PNG')
        pic={'name':'synthetic-user.png','mimeType':'image/png','buffer':buf.getvalue()}
    q.locator('.mt-lab input[type=file]').first.set_input_files(pic)
    q.wait_for_function("document.querySelectorAll('[data-metal=field] option').length===2")
    q.locator(seek('tab-view')).click()
    q.locator(seek('compare')).select_option(index=2)
    legend=q.locator('[data-provenance=comparison]')
    expect(legend).to_contain_text('User image');expect(legend).to_contain_text('Simulation')
    log('S17 comparison',legend=legend.inner_text(),fixture='external microscopy' if photo else 'user-upload control',sha256=hashlib.sha256(photo.read_bytes()).hexdigest() if photo else None)
    if not photo:q.screenshot(path=dest/'comparison.png')
    q.close()
    p.locator('[data-field=alpha]').fill('11.4')
    action('study-fork').click()
    expect(p.locator('#part')).not_to_have_value(target)
    tab('store')
    p.locator('#save').click()
    expect(action('open').first).to_be_visible()
    final=export('export','complete.zip')
    before=read(final)
    assert len(before['studies'])==1 and before['studies'][0]['archive']
    assert abs(before['parts'][-1]['material']['alpha']-11.4e-6)<1e-12
    assert before['parts'][-1]['parent']['id']==target and before['parts'][-2]['id']!=before['active']
    observed={a['lab']:a for a in before['studies'][0]['summary']['observations']}
    assert observed['metal']['values'][0]['source']=='synthetic'
    assert observed['metal']['values'][0]['fraction']>0
    assert observed['personal']['values']['stats']['mean']==200
    log('S16 matched synthetic control and metal fields',origins=[a['source'] for a in observed.values()],meanHV=200)
    ctx.close()
    p=b.new_page(viewport={'width':390,'height':844},has_touch=True,accept_downloads=True)
    attach(p);p.goto(root+'techne.html?lang=en#store');ready('store')
    expect(action('open')).to_have_count(0)
    p.locator('#project-file').set_input_files(final)
    expect(p.locator('#part option')).to_have_count(20)
    p.locator('#save').click()
    expect(action('open')).to_have_count(1)
    after=read(export('export','imported.zip'))
    for key in ['parts','missions','assemblies','studies','route','routes','active']:
        assert before[key]==after[key],key
    assert before['id']==after['parent'] and before['id']!=after['id']
    p.locator('#project-file').set_input_files({'name':'bad.zip','mimeType':'application/zip','buffer':b'PKbroken'})
    expect(p.locator('#warning')).to_be_visible()
    expect(p.locator('#part option')).to_have_count(20)
    log('S18 S21 clean profile copy and corrupt import rejection',bytes=final.stat().st_size)
    p.screenshot(path=dest/'rejected.png')
    p.close()
    assert not [r for r in requests if r.startswith('http') and not r.startswith(root)]
    assert not errors,errors
    log('S22 project round trip',requests=len(requests))
with sync_playwright() as pw:
    kind={'chrome':'chromium','edge':'chromium'}.get(engine,engine)
    exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
    options={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
    with getattr(pw,kind).launch(**options) as b:
        record['version']=b.version
        try:exercise(b)
        except Exception:
            log('failed',warning=p.locator('#warning').inner_text(timeout=2000) if 'p' in globals() and not p.is_closed() else None)
            raise
