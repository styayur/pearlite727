"""S02. Exercise controls in a real browser, persist, close and reimport on a clean origin profile.
Usage: python tests/consolidation_browser.py URL OUT [chromium|chrome|edge|firefox|webkit]
"""
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from zipfile import ZipFile
from PIL import Image
from playwright.sync_api import sync_playwright, expect

url, out = sys.argv[1].rstrip('/')+'/research.html?lang=en#personal', Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
name = sys.argv[3] if len(sys.argv)>3 else 'chromium'
engine = 'chromium' if name in ('chrome','edge') else name
exe = os.getenv('PRAXIS_EDGE_PATH' if name=='edge' else name.upper()+'_PATH')
errors = []
log = dict(engine=name, errors=errors, steps=[])
expect.set_options(timeout=40000)

def record(step):
    log['steps'].append(step)
    (out/'result.json').write_text(json.dumps(log,ensure_ascii=False,indent=2))
    print(step,flush=True)

def capture(page, label):
    page.screenshot(path=out/(label+'.png'))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert page.locator('#drawer').evaluate('e=>e.scrollWidth<=e.clientWidth+1')

def start(browser,width):
    tab=browser.new_page()
    tab.set_viewport_size(dict(width=width,height=844))
    tab.set_default_timeout(60000)
    tab.on('pageerror',lambda e:errors.append(str(e)))
    tab.on('dialog',lambda d:d.accept())
    tab.goto(url)
    tab.wait_for_selector('#work[data-ready=personal]')
    return tab

def table(i,j):
    return dict(name=f's{i}-{j}.csv',mimeType='text/csv',
                buffer=f'i,D (mm)\n1,{i*10+j}\n2,{i*10+j+2}\n'.encode())

def picture(i,j):
    f=BytesIO()
    # Known synthetic fixture, no third-party micrographs in browser evidence.
    im=Image.new('L',(96,72),i*40+j*15)
    im.paste(210,(12,11,60,31+j))
    im.save(f,format='PNG')
    return dict(name=f'synthetic-{i}-{j}.png',mimeType='image/png',buffer=f.getvalue())

def download(page, filename):
    with page.expect_download() as result:
        page.get_by_role('button',name='Export ZIP',exact=True).click()
    result.value.save_as(out/filename)
    with ZipFile(out/filename) as z:
        assert z.testzip() is None
        return json.loads(z.read('manifest.json'))

def compare(page):
    page.locator('#compare').click()
    for side,filename in [('a','s1-1.csv'),('b','s3-2.csv')]:
        el=page.locator('#compare-'+side)
        # The workbook mounts asynchronously. Require all three pairs of
        # tables and three metal experiments, plus B's empty choice.
        options=el.locator('option')
        expect(options).to_have_count(9+(side=='b'))
        match=options.filter(has_text=filename)
        expect(match).to_have_count(1)
        el.select_option(value=match.get_attribute('value'))
    row=page.locator('#results-pair tr').filter(has_text='Mean (Y)')
    assert row.locator('td').all_text_contents()==['12','33'],row.inner_text()

def close(page):
    page.keyboard.press('Escape')
    expect(page.locator('#drawer')).not_to_be_visible()

def run(b):
    log['version']=b.version
    original=b.new_context(has_touch=True)
    page=start(original,1366)
    el=page.locator
    page.locator('#projects').click()
    el('#drawer input[type=text]').first.fill('Three coupons')
    close(page)
    for i in (1,2,3):
        if i>1:
            el('#specimens').click();el('#specimen-new').click()
            expect(el('#specimens')).to_contain_text('S0'+str(i))
        el('#specimens').click()
        el('#specimen-code').fill('Steel-'+str(i))
        el('#specimen-status').fill('ready')
        el('#specimen-treatment').fill(str(300+i*100)+' °C')
        el('#specimen-tags').fill('group-'+str(i))
        el('#save-specimen').click()
        expect(el('#specimens')).to_contain_text('Steel-'+str(i))
        if i==3:
            el('#specimen-filter').fill('group-2')
            expect(el('[data-specimen]')).to_have_count(1)
            el('#specimen-filter').fill('')
            capture(page,'directory')
        el('.specimen-sheet details summary').first.click()
        el('#batch-tables').set_input_files([table(i,1),table(i,2)])
        page.get_by_role('button',name='Add to Steel-'+str(i)).click()
        expect(el('#active-experiment')).to_contain_text(f's{i}-2.csv')
        el('#labs a[href="#metal"]').click()
        el('.mt-bar input[type=file]').set_input_files([picture(i,1),picture(i,2)])
        expect(el('[data-metal=field] option')).to_have_count(2)
        page.keyboard.press('Control+s')
        el('#projects:not([data-dirty])').wait_for()
        record(f'Steel-{i}: 2 tables and 2 PNGs')
    compare(page);capture(page,'compare');close(page)
    page.close()
    page=start(original,390)
    page.locator('#projects').tap()
    page.get_by_role('button',name='Open',exact=True).first.click()
    expect(page.locator('#specimens')).to_contain_text('Steel-3')
    compare(page);capture(page,'mobile-compare');close(page)
    page.locator('#projects').tap()
    for box in page.locator('#drawer input[type=checkbox]').all()[:3]:box.check()
    full=download(page,'three.zip')
    assert full['schema']=='pearlite-project/2' and len(full['specimens'])==3
    for key in ['metal','personal']:
        assert sum(x.startswith(key) for x in full['records'])==(3 if key=='metal' else 6)
    page.locator('#zip-scope').select_option(label='Steel-1')
    single=download(page,'one.zip')
    assert [s['code'] for s in single['specimens']]==['Steel-1']
    assert 'Steel-2' not in json.dumps(single)
    page.context.close()
    record('new tab reopened IDB, compared means, exported all and one')
    page=start(b.new_context(has_touch=True),320)
    page.locator('#projects').tap()
    page.locator('#import-project').set_input_files(out/'three.zip')
    expect(page.locator('#specimens')).to_contain_text('Steel-3')
    compare(page);capture(page,'narrow-compare');close(page)
    page.locator('#small-labs').select_option('metal')
    expect(page.locator('[data-metal=field] option')).to_have_count(2)
    page.locator('#locale').select_option('both')
    page.wait_for_selector('#work[data-ready=metal]')
    page.locator('#specimens').tap()
    expect(page.locator('#specimen-code')).to_have_value('Steel-3')
    capture(page,'narrow-directory')
    page.locator('[data-sheet=records]').tap()
    capture(page,'narrow-records')
    close(page)
    assert not errors,errors
    record('clean profile replay, 320px touch and bilingual directory')
    page.context.close()

with sync_playwright() as pw, getattr(pw,engine).launch(**({'executable_path':exe} if exe else {})) as browser:
    try:run(browser)
    except Exception:
        for ctx in browser.contexts:
            for page in ctx.pages:page.screenshot(path=out/'failure.png')
        record('failure')
        raise
