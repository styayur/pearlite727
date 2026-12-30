"""Local or Pages user workflows for Empiria. Python Playwright + openpyxl."""
from io import BytesIO
from pathlib import Path
import argparse
import json
import os
import subprocess
import sys
import tempfile
import zipfile

from openpyxl import Workbook
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def workbook():
    buf = BytesIO()
    book = Workbook()
    first = book.active
    first.title = 'Metadata'
    first.merge_cells('A1:B1')
    first['A1'] = 'Test only'
    first['A2'] = '=1+2'
    second = book.create_sheet('Reading')
    second.append(['i', 'D (mm)', 'Y (mm)', 'u (mm)'])
    for i, d in enumerate([20, 19.99, 20.01, 20]):
        second.append([i+1, d, d+.02, .01])
    book.save(buf)
    return buf.getvalue()


def exercise(browser, args, engine):
    out = args.directory / engine
    out.mkdir(exist_ok=True, parents=True)
    errors, results = [], {'browser': browser.version}
    site = args.url.rstrip('/')+'/research.html?lang=en#personal'
    context = browser.new_context(viewport={'width': 1366, 'height': 768})
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.set_default_timeout(12000)
    page.goto(site, wait_until='domcontentloaded')
    page.wait_for_selector('[data-ready=personal]')

    def el(name, where=''):
        return page.locator(where+f' [data-pl="{name}"]')

    def fold(name):
        host = page.locator(f'details[data-fold="{name}"]')
        if not host.evaluate('d=>d.open'):
            host.locator(':scope > summary').click()

    def shot(name):
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), name
        if engine in ['chrome', 'chromium']:
            page.screenshot(path=out/(name+'.png'))

    def download(name):
        with page.expect_download() as event:
            el(name).click()
        return event.value.path().read_bytes()

    def file(name, raw):
        el('file').set_input_files({'name': name, 'mimeType': 'application/octet-stream', 'buffer': raw})

    def confirm():
        el('confirm').click()
        expect(el('import')).to_be_visible()

    def export():
        el('report').click()
        return json.loads(download('export-json'))

    def validate_python(report, name):
        with tempfile.TemporaryDirectory(dir=out) as directory:
            path = Path(directory)/'personal-report.json'
            path.write_text(json.dumps(report), encoding='utf8')
            record = subprocess.check_output([sys.executable, '-I', str(ROOT/'scripts/personal_reference.py'), str(path)])
            results[name] = json.loads(record)['maximum_abs_error']
            return path.read_bytes()

    shot('start')
    el('import').press('Enter')
    file('broken.xlsx', b'PKbad zip')
    expect(page.locator('.pl-import [role=alert]').first).to_contain_text('Unable to read')
    file('repeat.xlsx', workbook())
    expect(page.locator('.pl-import')).to_contain_text('Formula cells skipped')
    expect(page.locator('.pl-import')).to_contain_text('Merged cells')
    el('sheet').select_option('1')
    expect(page.locator('.pl-import .pl-scroll')).to_contain_text('D (mm)')
    el('overlay', '.pl-import').select_option('2')
    el('error', '.pl-import').select_option('3')
    shot('sheet')
    confirm()
    fold('stats')
    el('uB').fill('0.003')
    el('uncertainty').click()
    expect(page.locator('.pl-estimate')).to_contain_text('(20.000 ± 0.010)')
    el('kind').select_option('errors')
    page.locator('.pl-chart svg').press('End')
    expect(page.locator('.pl-read')).to_contain_text('#5')
    el('exclude').click()
    expect(page.locator('.pl-data .pl-warn')).to_contain_text('Excluded')
    el('undo').click()
    el('redo').click()
    el('exclude').click()
    fold('process')
    el('op-value').fill('20.02')
    el('record').click()
    fold('audit')
    script = download('script')
    el('report').click()
    el('notes-title').fill('Diameter <script>bad</script>')
    report = export()
    assert report['experiment']['raw'][-1][1] == '20'
    assert report['result']['points'][-1]['y'] == 20.02
    assert report['result']['points'][0]['error'] == .01
    assert len(report['result']['extra']) == 4
    validate_python(report, 'xlsx_error')
    with tempfile.TemporaryDirectory(dir=out) as directory:
        prefix = Path(directory)
        (prefix/'personal-report.json').write_text(json.dumps(report))
        (prefix/'personal-replay.mjs').write_bytes(script)
        table = json.loads(subprocess.check_output(['node', 'personal-replay.mjs', 'personal-report.json'], cwd=prefix))
        assert table['rows'][-1]['cells'][1] == '20.02'
    for kind in ('csv', 'raw', 'values', 'md', 'html'):
        data = download('export-'+kind)
        assert data
        if kind == 'html':
            assert b'<script>' not in data
            if engine in ('chrome', 'chromium'):
                printed = context.new_page()
                printed.set_content(data.decode())
                assert printed.locator('svg').count() == 1
                pdf = printed.pdf(format='A4')
                assert pdf.startswith(b'%PDF-')
                (out/'report.pdf').write_bytes(pdf)
                printed.close()
    assert b'<svg' in download('svg')
    assert download('png').startswith(b'\x89PNG')
    results['plots'] = []
    for key in ['line', 'scatter', 'bars', 'hist', 'box', 'errors', 'residual', 'semi', 'log']:
        el('kind').select_option(key)
        expect(page.locator('.pl-chart svg')).to_be_visible()
        results['plots'].append(key)
    results['templates'] = []
    for key in ['measure', 'tension', 'compression', 'torsion', 'bending', 'resistance', 'expansion', 'hardness', 'metallography', 'rosette']:
        el('example').select_option(key)
        expect(page.locator('.pl-chart svg')).to_be_visible()
        results['templates'].append(key)
    el('row-3').click()
    expect(page.locator('.pl-values').first).to_contain_text('θ₁')
    page.evaluate('window.scrollTo(0,0)')
    shot('mohr')
    el('example').select_option('measure')
    el('import').click()
    fold('options')
    el('decimal').select_option(',')
    fold('paste')
    el('paste').fill('i;D (mm)\n1;2,5\n2;3,5')
    el('read-paste').click()
    confirm()
    assert export()['result']['stats']['mean'] == 3
    for name, content in [('x.csv', b'D (mm)\n2.5\n3.5'), ('x.tsv', b'i\td\n1\t2.5\n2\t3.5'),
                          ('x.txt', b'i d\n1 2.5\n2 3.5'), ('x.json', b'[{"i":1,"d":2.5},{"i":2,"d":3.5}]')]:
        el('import').click()
        file(name, content)
        confirm()
        assert export()['result']['stats']['mean'] == 3
    el('import').click()
    fold('options')
    el('encoding').select_option('gb18030')
    file('legacy.csv', '编号,直径 (mm)\n1,2.5\n2,3.5'.encode('gb18030'))
    expect(page.locator('.pl-import .pl-scroll')).to_contain_text('直径')
    el('cancel-import').click()
    el('import').click()
    file('large.csv', b'i,d\n'+b'1,1000000000000000.1\n'*90000)
    el('abort').click(force=True)
    expect(page.locator('.pl-import [role=alert]').first).to_contain_text('Cancelled')
    el('cancel-import').click()
    assert export()['result']['stats']['mean'] == 3
    nist = json.loads((ROOT/'dist/nist-tension.json').read_bytes())
    el('import').click()
    file('nist.json', json.dumps(nist).encode())
    el('origin').select_option('public')
    el('template-preview').select_option('tension')
    for key, value in [('A0', nist['width']*nist['thickness']), ('L0', nist['gauge']), ('fitMin', .0004), ('fitMax', .002)]:
        el(key, '.pl-import').fill(str(value))
    confirm()
    page.evaluate('scrollTo(0,0)')
    shot('nist')
    el('elastic').click()
    expect(page.locator('.pl-chart svg')).to_contain_text('Elastic detail')
    shot('elastic')
    el('elastic').click()
    report = export()
    assert len(report['result']['points']) == len(nist['rows'])-1 and report['result']['proof']
    validate_python(report, 'nist_error')
    results['Rm_MPa'] = report['result']['values']['Rₘ / MPa']
    page.locator('#projects').click()
    for checkbox in page.locator('#drawer input[type=checkbox]').all()[:3]:
        checkbox.check()
    with page.expect_download() as event:
        page.get_by_role('button', name='Export ZIP').click()
    package = event.value.path()
    with zipfile.ZipFile(package) as archive:
        assert archive.testzip() is None and 'data/personal.json' in archive.namelist()
        results['zip_bytes'] = package.stat().st_size
    mobile = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, reduced_motion='reduce')
    page = mobile.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)
    page.goto(site.replace('lang=en', 'lang=zh'))
    page.locator('#projects').tap()
    page.locator('#import-project').set_input_files(package)
    expect(page.locator('.pl-values').first).to_contain_text('817.22')
    shot('mobile')
    page.locator('#locale').select_option('both')
    page.set_viewport_size({'width': 360, 'height': 800})
    page.wait_for_selector('[data-ready=personal]')
    page.locator('#info').tap()
    page.keyboard.press('Escape')
    expect(page.locator('#drawer')).not_to_be_visible()
    shot('bilingual')
    mobile.close()
    context.close()
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(site.replace('#personal', '#datasets'), wait_until='domcontentloaded')
    page.locator('[data-open-lab=tension]').click()
    expect(el('L0', '.pl-import')).to_have_value('3')
    expect(el('fitMin', '.pl-import')).to_have_value('0.0004')
    confirm()
    doc = export()
    assert doc['experiment']['origin'] == 'public'
    assert doc['experiment']['sha256'] == nist['sha256']
    assert doc['experiment']['raw'] == nist['rows']
    assert doc['result']['values']['A / %'] is None
    validate_python(doc, 'catalogue_error')
    page.close()
    results['errors'] = errors
    (out/'browser.json').write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf8')
    assert not errors, errors
    print(engine, results, flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('url')
    p.add_argument('directory', type=Path)
    p.add_argument('engines', nargs='*', default=['chromium'])
    opts = p.parse_args()
    with sync_playwright() as pw:
        for name in opts.engines:
            launch = 'chromium' if name in ('chrome', 'msedge') else name
            exe = os.environ.get('PERSONAL_'+name.upper())
            args = {'executable_path': exe} if exe else ({'channel': name} if name != launch else {})
            with getattr(pw, launch).launch(**args) as browser:
                exercise(browser, opts, name)
