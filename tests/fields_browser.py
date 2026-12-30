"""Exercise the Empiria numerical experiments in their actual research shell."""
from pathlib import Path
import argparse
import os
import json
import zipfile
from playwright.sync_api import sync_playwright


def run(browser, base, directory, engine):
    out = directory / engine
    out.mkdir(exist_ok=True, parents=True)
    errors = []
    def page_for(context):
        page = context.new_page()
        page.set_default_timeout(8000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base.rstrip('/')+'/research.html?lang=en#fields')
        page.wait_for_selector('#work[data-ready="fields"]')
        return page

    context = browser.new_context(viewport={'width': 1366, 'height': 768})
    page = page_for(context)
    def button(name):
        return page.locator('[data-field-action="'+name+'"]')
    def input_for(name):
        return page.locator('[data-field="'+name+'"]:not([type=range])')
    def capture(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.screenshot(path=out/(name+'.png'), full_page=True)
    def summary():
        return page.locator('.fd-summary').inner_text()

    capture('start')
    input_for('n').fill('2')
    assert button('play').is_disabled()
    input_for('n').fill('32')
    input_for('cfl').fill('.45')
    input_for('T').fill('1100')
    input_for('boundary').select_option('periodic')
    input_for('tool').select_option('high')
    canvas = page.locator('.fd-map canvas')
    canvas.click(position={'x': 15, 'y': 15})
    canvas.press('ArrowRight')
    canvas.press('Space')
    assert '9 kg/m³' in page.locator('.fd-reading').inner_text()
    button('step').click()
    assert 'Step 1' in summary()
    button('steps').click()
    first = summary()
    assert 'Step 33' in first
    button('play').click()
    page.wait_for_function("!document.querySelector('.fd-summary').innerText.includes('Step 33')")
    button('cancel').click()
    assert summary() == first
    button('pin').click()
    button('steps').click()
    assert 'Reference' in page.locator('.fd-reference').inner_text()
    assert 'Step 65' in summary()
    with page.expect_download() as event:
        button('export').click()
    event.value.save_as(out/'diffusion.csv')
    assert len((out/'diffusion.csv').read_text().splitlines()) == 32*32+1

    button('heat').click()
    input_for('dimension').select_option('1')
    button('steps').click()
    input_for('dimension').select_option('2')
    for _ in range(5):
        button('steps').click()
    heat = summary()
    assert 'Step 160' in heat
    capture('heat')
    button('phase').click()
    for _ in range(3):
        button('steps').click()
    phase = summary()
    capture('phase')
    page.locator('details summary').first.click()
    button('replay').click()
    page.wait_for_selector('[data-field-action=step]:enabled')
    assert summary() == phase
    button('equilibrium').click()
    before = summary()
    input_for('T').fill('1260')
    input_for('omega').fill('2400')
    assert summary() != before
    button('invariant').click()
    assert 'indeterminate' in summary()
    input_for('mode').select_option('eutectoid')
    capture('equilibrium')
    page.locator('details summary').last.click()
    external = page.locator('.fd-lab input[type=file]')
    external.set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{}'})
    page.wait_for_selector('.fd-preview:has-text("Check provenance")')
    data = dict(format='binary-equilibrium-1',engine='example',version='1',license='CC0',sha256='a'*64,
                components=['A','B'],rows=[dict(T_K=1000,xB=.4,G_J_mol=0,phase='L')])
    external.set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    page.wait_for_selector('.fd-preview td')
    button('diffusion').click()
    assert input_for('n').input_value() == '32' and 'Step 65' in summary()
    page.locator('#projects').click()
    with page.expect_download() as event:
        page.get_by_role('button', name='Export ZIP').click()
    package = out/'fields.zip'
    event.value.save_as(package)
    with zipfile.ZipFile(package) as z:
        assert not z.testzip()
        state = z.read('processed/fields.json')
    (out/'fields.json').write_bytes(state)
    assert len(json.loads(state)['records']) == 4
    context.close()
    other = browser.new_context(viewport={'width':390, 'height':844},has_touch=True,reduced_motion='reduce')
    page = page_for(other)
    page.locator('#projects').tap()
    page.locator('#import-project').set_input_files(package)
    page.wait_for_selector('.fd-summary:has-text("Step 65")')
    assert input_for('n').input_value() == '32'
    button('heat').tap()
    assert summary() == heat
    button('phase').tap()
    assert summary() == phase
    page.locator('#locale').select_option('zh')
    page.wait_for_selector('.fd-summary:has-text("步")')
    capture('mobile')
    page.set_viewport_size({'width':360,'height':800})
    page.locator('#locale').select_option('both')
    page.wait_for_selector('.fd-summary:has-text("Step")')
    button('equilibrium').tap()
    capture('both')
    page.locator('#info').tap()
    page.keyboard.press('Escape')
    page.wait_for_selector('#drawer',state='hidden')
    assert not errors, errors
    other.close()
    (out/'browser.json').write_text(json.dumps(dict(engine=engine,heat=heat,phase=phase,
        flow='S07–S09, ZIP, new context, touch emulation',errors=errors),ensure_ascii=False,indent=2))
    print(engine, heat, phase, 'ok')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('directory', type=Path)
    parser.add_argument('engines', nargs='*',default=['chromium'])
    args = parser.parse_args()
    with sync_playwright() as p:
        for e in args.engines:
            path = os.environ.get('FIELDS_' + e.upper())
            options = {'executable_path':path} if path else {}
            engine = 'chromium' if e in ('chrome','msedge') else e
            if e != engine and not path:
                options['channel'] = e
            browser = getattr(p,engine).launch(**options)
            try:
                run(browser,args.url,args.directory,e)
            finally:
                browser.close()
