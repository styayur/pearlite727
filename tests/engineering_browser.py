"""Exercise the public route, all four designs, recovery, reports and transfer.

python tests/engineering_browser.py URL OUT [chrome|edge|firefox|webkit]
"""
from pathlib import Path
import json
import os
import sys
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1].rstrip('/') + '/'
output = Path(sys.argv[2])
output.mkdir(exist_ok=True, parents=True)


def check(browser, engine, mobile):
    name = engine + ('-touch' if mobile else '-desktop')
    page = browser.new_page(viewport={'width': 360 if mobile else 1366, 'height': 800 if mobile else 768},
                            has_touch=mobile, reduced_motion='reduce', device_scale_factor=2 if mobile else 1)
    errors, evidence = [], []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('response', lambda r: errors.append([r.status, r.url]) if r.status >= 400 else None)
    page.on('requestfailed', lambda r: errors.append([r.url, r.failure]))
    page.set_default_timeout(16000)
    loc = page.locator

    def snap(kind, target='#engineering-verdict'):
        loc(target).first.evaluate("a=>a.scrollIntoView({block:'start'})")
        assert loc('article').evaluate('e=>e.scrollWidth<=e.clientWidth+1'), (name, kind)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if not mobile:
            assert not loc('article').evaluate("e=>/\\p{Script=Han}/u.test(e.innerText)"), (name, kind)
        assert not errors, errors
        page.screenshot(path=output / (name + '-' + kind + '.png'))

    def click(selector):
        if mobile:
            loc(selector).first.tap()
        else:
            loc(selector).first.click()

    def state(value):
        expect(loc('#engineering-verdict')).to_have_attribute('data-state', value)

    def action(key):
        click('[data-action=' + key + ']')

    def group(key):
        loc('#engineering-group').select_option(key)

    response = page.goto(url + '?lang=' + ('zh' if mobile else 'en') + '#guide/engineering')
    assert response and response.ok
    # The guide and the engineering route are dynamically imported after load.
    loc('#engineering-verdict').wait_for(state='visible')
    ready_ms = round(page.evaluate('performance.now()'))
    assert not errors, errors
    state('pass')
    cases = [('shaft', 'loading', 'torque', 'End'),
             ('gear', 'cutting', 'trim', 'End'),
             ('bearing', 'loading', 'riseShaft', 'End'),
             ('base', 'foundry', 'feed', 'Home')]
    for case, panel, key, direction in cases:
        loc('#engineering-case').select_option(case)
        state('pass')
        group(panel)
        target = loc('#eng-' + key)
        before = target.input_value()
        section = loc('.eng-image svg').get_attribute('aria-label')
        assert section and loc('.eng-route button').count() >= 7
        snap(case)
        target.press(direction)
        state('fail')
        after = target.input_value()
        assert before != after
        problems = loc('.eng-validation li').all_text_contents()
        assert problems and loc('.eng-validation .ds-diagnosis details').count() >= 1
        if case == 'bearing':
            assert loc('.eng-values').inner_text().find(' W') == -1
        action('snapshot')
        assert loc('.eng-comparison tbody tr').count() == 2
        action('undo')
        state('pass')
        assert target.input_value() == before
        action('redo')
        state('fail')
        action('reset')
        state('pass')
        action('remove')
        state('fail')
        loc('#engineering-insert').select_option('service')
        action('insert')
        state('pass')
        loc('#engineering-stage').select_option('1')
        state('review')
        action('final')
        state('pass')
        action('snapshot')
        assert loc('.eng-comparison tbody tr').count() == 3
        evidence.append(dict(case=case, section=section, input=key, before=before, after=after,
                             issues=problems, before_state='pass', after_state='fail', corrected_state='pass'))
    # Replaying can be interrupted. Review its first timed transition.
    action('replay')
    expect(loc('#engineering-stage')).to_have_value('1')
    action('final')
    state('pass')
    loc('#engineering-plot').select_option('sn')
    picker = loc('[name=plotX]')
    picker.press('End')
    assert '0.45' in picker.get_attribute('aria-valuetext')
    group('fatigue')
    for seq in ['countA', 'countB']:
        loc('#eng-' + seq).press('End')
    assert '2000000' in loc('.eng-chart svg').text_content()
    assert loc('.eng-chart svg text').evaluate_all(
        'labels=>labels.every(l=>{const b=l.getBBox();return b.x>=0 && b.x+b.width<=500})')
    group('tension')
    loc('[name=plotX]').press('End')
    assert ('rupture' if not mobile else '断裂') in loc('.eng-probe').inner_text().lower()
    group('indentation')
    old = loc('.eng-coupons').inner_text()
    loc('#eng-diagonal').press('End')
    assert old != loc('.eng-coupons').inner_text()
    action('compare')
    expect(loc('[data-record=pick]')).to_have_value('8')
    assert loc('[data-record=pick] option').count() == 8
    snap('records', '[data-record=pick]')
    with page.expect_download() as dl:
        click('[data-export=json]')
    data = json.loads(dl.value.path().read_text(encoding='utf8'))
    assert data['record']['id'] == 'base' and data['run']['pass']
    assert data['run']['trace'][-1] == [0.2, 375]
    model = page.evaluate("async () => (await import('./engineering-input.js')).version")
    assert model and data['run']['model'] == data['record']['model'] == model
    assert data['run']['workpieceId'] == 'trial-base-727-r8'
    assert data['run']['sources'] and data['run']['steps'][-1]['op'] == 'service'
    loc('[data-record=pick]').select_option('1')
    click('[data-record=fork]')
    state('fail')
    expect(loc('#engineering-case')).to_have_value('shaft')
    group('loading')
    expect(loc('#eng-torque')).to_have_value('400')
    loc('.pg-head [data-language]').select_option('bi')
    assert '扭矩' in loc('.eng-fields').inner_text() and 'Torque' in loc('.eng-fields').inner_text()
    loc('.pg-head [data-language]').select_option('zh' if mobile else 'en')
    action('compare')
    loc('[data-record=workpiece]').select_option('p1')
    click('[data-record=clone]')
    expect(loc('#eng-material')).to_have_value('source')
    state('pass')
    confirmations = []

    def handle(dialog):
        confirmations.append(dialog.message)
        if len(confirmations) == 1:
            dialog.dismiss()
        else:
            dialog.accept()
    page.on('dialog', handle)
    click('#engineering-apply')
    expect(loc('#engineering-apply')).to_be_enabled()
    click('#engineering-apply')
    expect(loc('#engineering-apply')).to_be_disabled()
    assert len(confirmations) == 2
    action('compare')
    expect(loc('[data-record=pick]')).to_have_value('9')
    with page.expect_download() as dl:
        click('[data-export=json]')
    applied = json.loads(dl.value.path().read_text(encoding='utf8'))
    assert applied['record']['committed'] and applied['run']['initial']['source'] == 'p1'
    assert [row['op'] for row in applied['run']['operations']] == ['forge', 'harden', 'temper']
    assert not errors, errors
    summary = dict(name=name, version=browser.version, route_ready_ms=ready_ms, trials=evidence, errors=errors,
                   records=9, confirmations=2, lifecycle='copy, cancel, apply, export')
    (output / (name + '.json')).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps(summary, ensure_ascii=False), flush=True)
    page.close()


with sync_playwright() as playwright:
    edge_path = os.getenv('PRAXIS_EDGE_PATH')
    edge_options = dict(executable_path=edge_path) if edge_path else dict(channel='msedge')
    for name, engine, options in [('chrome', playwright.chromium, dict(channel='chrome')),
                                  ('edge', playwright.chromium, edge_options),
                                  ('firefox', playwright.firefox, {}), ('webkit', playwright.webkit, {})]:
        if len(sys.argv) > 3 and sys.argv[3] != name:
            continue
        with engine.launch(**options) as instance:
            for mobile in [False, True]:
                check(instance, name, mobile)
