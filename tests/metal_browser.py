"""Headless microscopy acceptance. Synthetic fixtures only in exported screenshots.

python tests/metal_browser.py URL OUT chrome msedge firefox webkit [--source CACHE]
Set METAL_CHROME, METAL_MSEDGE or METAL_CHROMIUM to custom executable paths.
"""
import argparse
import json
import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from PIL import Image
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def run(browser, engine, args):
    dest = args.out / engine
    dest.mkdir(exist_ok=True, parents=True)
    base = args.url.rstrip('/')+'/research.html?lang=en#metal'
    errors, external, flows = [], [], []
    result = {'browser': engine, 'version': browser.version, 'checks': flows, 'errors': errors}

    def start(width=1366, height=768, touch=False):
        p = browser.new_page(viewport={'width': width, 'height': height}, has_touch=touch, accept_downloads=True)
        p.set_default_timeout(15000)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('request', lambda req: external.append(req.url) if urlsplit(req.url).netloc
             and urlsplit(req.url).netloc != urlsplit(base).netloc else None)
        p.goto(base)
        p.wait_for_selector('#work[data-ready=metal]')
        return p

    def btn(key):
        return page.locator('[data-metal="'+key+'"]')

    def click(key):
        btn(key).click()

    def settle():
        page.locator('.mt-progress').wait_for(state='hidden')
        page.evaluate("() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0))))")
        assert not page.locator('.mt-error:visible').count(), page.locator('.mt-error').inner_text()

    def size_ok():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    def capture(name):
        settle()
        size_ok()
        page.screenshot(path=dest/(name+'.png'), full_page=True)

    def mark(x, y, w=960, h=600, touch=False):
        surface = page.locator('.mt-image canvas')
        b = surface.bounding_box()
        k = min(b['width']/w, b['height']/h)
        pos = {'x': b['width']/2+(x-w/2)*k, 'y': b['height']/2+(y-h/2)*k}
        (surface.tap if touch else surface.click)(position=pos)

    def download(key):
        with page.expect_download() as event:
            click(key)
        return event.value.path().read_bytes()

    def chart():
        return page.locator('[data-reading=mask]').inner_text()

    def upload(files):
        page.locator('.mt-bar input[type=file]').set_input_files(files)

    def package(full):
        page.locator('#projects').click()
        controls = page.locator('#drawer input[type=checkbox]')
        if full:
            for k in range(3):
                controls.nth(k).check()
        with page.expect_download() as event:
            page.get_by_role('button', name='Export ZIP').click()
        path = dest/('geometry.zip' if full else 'reduced.zip')
        event.value.save_as(path)
        page.locator('#dismiss').click()
        return path

    page = start()
    if engine == args.engines[0]:
        capture('start')
    click('demo')
    page.locator('.mt-image canvas').wait_for()
    settle()
    assert 'pixels only' in page.locator('.mt-summary').inner_text()
    click('bar')
    mark(60, 541)
    mark(260, 541)
    btn('length').fill('100')
    click('set-scale')
    assert 'µm/px' in page.locator('.mt-summary').inner_text()
    btn('tool').select_option('grain')
    btn('pending').fill('PRIVATE-LABEL')
    for pt in [(598, 130), (798, 130), (798, 230), (598, 230)]:
        mark(*pt)
    click('finish')
    assert 'µm²' in page.locator('[data-reading]').inner_text()
    btn('tool').select_option('lamella')
    btn('count').fill('10')
    mark(591, 372)
    mark(791, 372)
    assert 'µm' in page.locator('[data-reading]').inner_text()
    png = download('png')
    assert Image.open(BytesIO(png)).size == (960, 600)
    if engine == args.engines[0]:
        (dest/'annotations.png').write_bytes(png)
        capture('measured')
    # Focus restoration and raw-coordinate keyboard edits.
    btn('help').focus()
    btn('help').press('Enter')
    page.keyboard.press('Escape')
    expect(btn('help')).to_be_focused()
    btn('tool').select_option('line')
    canvas = page.locator('.mt-image canvas')
    canvas.press('Enter')
    canvas.press('Shift+ArrowLeft')
    canvas.press('Enter')
    expect(page.locator('[data-reading]')).to_contain_text('#3')
    click('undo')
    expect(page.locator('[data-reading]')).to_contain_text('#2')
    click('redo')
    expect(page.locator('[data-reading]')).to_contain_text('#3')
    click('tab-view')
    btn('brightness').fill('-20')
    btn('mono').check()
    click('tone')
    gray = Image.open(BytesIO(download('png'))).convert('RGB').getpixel((1, 1))
    assert gray[0] == gray[1] == gray[2] and gray[0] < 50, gray
    click('undo')
    btn('compare').select_option('original')
    click('rotate')
    click('actual')
    click('fit')
    btn('loupe').check()
    click('undo')
    btn('compare').select_option('')
    settle()
    flows.append('S02 synthetic scale, grain, pitch, PNG, keyboard, compare, rotation')

    click('tab-mask')
    settle()
    click('threshold')
    settle()
    before = chart()
    btn('label').fill('PRIVATE-MASK')
    btn('label').blur()
    click('tool-paint')
    btn('brush').fill('15')
    btn('brush').blur()
    mark(510, 320)
    settle()
    after = chart()
    assert before != after
    click('undo')
    settle()
    assert chart() == before
    click('redo')
    settle()
    assert chart() == after
    click('watershed')
    settle()
    click('undo')
    settle()
    assert chart() == after
    click('window')
    mark(570, 100)
    mark(830, 250)
    settle()
    click('threshold')
    settle()
    ratio = float(chart().split('%')[0])
    assert 49 < ratio < 54, ratio
    click('undo')
    settle()
    click('undo')
    settle()
    assert chart() == after
    result['croppedAreaPercent'] = ratio
    result['selection'] = [before, after]
    if engine == args.engines[0]:
        capture('corrected')
    flows.append('S03 Otsu, correction, undo, redo, watershed')
    click('tab-log')
    redacted = download('report')
    assert b'PRIVATE' not in redacted and b'originalBase64' not in redacted and b'"steps"' not in redacted
    btn('include-marks').check()
    report_bytes = download('report')
    report = json.loads(report_bytes)
    marks = report['fields'][0]['results']
    assert abs(marks[0]['value']-5000) < 200 and abs(marks[1]['value']-10) < .3
    assert abs(marks[2]['value']-5) < .15
    (dest/'geometry.json').write_bytes(report_bytes)
    result['measurements'] = marks
    reduced = package(False)
    with ZipFile(reduced) as archive:
        assert 'data/metal.json' not in archive.namelist()
        assert b'PRIVATE' not in b''.join(archive.read(n) for n in archive.namelist())
    full = package(True)
    for ext in ('zip', 'json'):
        subprocess.run([sys.executable, str(ROOT/'scripts/metal_reference.py'), str(dest/('geometry.'+ext)),
                        '--out', str(dest/('recomputed-'+ext+'.json'))], check=True)
    flows.append('ZIP/JSON privacy and independent Python replay')
    page.close()

    page = start(390, 844, True)
    page.locator('#projects').tap()
    page.locator('#import-project').set_input_files(full)
    page.locator('.mt-image canvas').wait_for()
    settle()
    btn('tab-mask').tap()
    settle()
    assert chart() == after
    if engine == args.engines[0]:
        capture('touch')
    btn('tool').select_option('line')
    mark(598, 130, touch=True)
    mark(798, 130, touch=True)
    expect(page.locator('[data-reading]')).to_contain_text('#4')
    page.locator('#locale').select_option('both')
    page.wait_for_selector('.mt-image canvas')
    settle()
    for w, h in [(360, 800), (768, 1024), (1024, 768), (1280, 720), (1536, 864), (1920, 1080)]:
        page.set_viewport_size({'width': w, 'height': h})
        size_ok()
        if w == 360 and engine == args.engines[0]:
            capture('bilingual')
    flows.append('S13 clean profile ZIP recovery, S17 emulated touch and bilingual viewports')
    page.close()

    page = start()
    # Decode supported formats with native decoders and a baseline TIFF reader.
    files = []
    for i, fmt in enumerate(['PNG', 'JPEG', 'WEBP', 'TIFF']):
        target = Image.new('L', (321+i, 221), color=128)
        buf = BytesIO()
        target.save(buf, fmt)
        files.append(dict(name='image.'+fmt.lower(), mimeType='image/'+fmt.lower(), buffer=buf.getvalue()))
    upload(files)
    page.wait_for_function("document.querySelectorAll('[data-metal=field] option').length===4")
    settle()
    upload(dict(name='damaged.tif', mimeType='image/tiff', buffer=b'damaged'))
    page.locator('.mt-error').wait_for()
    assert btn('field').locator('option').count() == 4
    flows.append('S16 native PNG/JPEG/WebP, TIFF, corrupt import rollback')
    if args.source:
        # Do not retain photographs or screenshots. These are geometry checks only.
        upload([args.source/'micrograph251.tif', args.source/'micrograph130.tif'])
        page.wait_for_function("document.querySelectorAll('[data-metal=field] option').length===6")
        settle()
        click('actual')
        click('bar')
        surface = page.locator('.mt-image canvas')
        box = surface.bounding_box()
        assert box['height'] >= 500
        for x in (279, 408):
            surface.click(position={'x': box['width']/2+x-645/2, 'y': box['height']/2+492-522/2})
        btn('length').fill('1')
        click('set-scale')
        btn('tool').select_option('grain')
        for x,y in ((60, 90), (90, 85), (95, 120), (62, 127)):
            surface.click(position={'x': box['width']/2+x-645/2, 'y': box['height']/2+y-522/2})
        click('finish')
        btn('tool').select_option('lamella')
        btn('count').fill('3')
        for x in (129, 196):
            surface.click(position={'x': box['width']/2+x-645/2, 'y': box['height']/2-80})
        assert Image.open(BytesIO(download('png'))).size == (645,522)
        click('tab-log')
        r = json.loads(download('report'))['fields'][-1]
        assert abs(r['scaleUmPerPixel']-1/129) < .0001
        assert len(r['results']) == 2
        result['uiScaleUmPerPixel'] = r['scaleUmPerPixel']
        flows.append('S02 real UHCS TIFF scale, geometry and PNG, no feature identity claim')
    assert not errors and not external, (errors, external)
    result['externalRequests'] = external
    (dest/'acceptance.json').write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding='utf8')
    print(engine, result['version'], 'OK', result['selection'])
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('out', type=Path)
    parser.add_argument('engines', nargs='*', default=['chromium'])
    parser.add_argument('--source', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        for engine in args.engines:
            path = os.environ.get('METAL_'+engine.upper())
            opts = {'executable_path': path} if path else {}
            kind = 'chromium' if engine in ('chrome', 'msedge') else engine
            if engine != kind and not path:
                opts['channel'] = engine
            b = getattr(pw, kind).launch(**opts)
            try:
                run(b, engine, args)
            finally:
                b.close()
