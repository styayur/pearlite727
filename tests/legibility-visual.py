"""Exercise visible controls and record reading, input and print geometry.

Usage: python tests/legibility-visual.py URL OUTPUT [--baseline]
Use --baseline for observations on older releases without enforcing new styles.
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('url')
parser.add_argument('output', type=Path)
parser.add_argument('--baseline', action='store_true')
args = parser.parse_args()
folder = args.output
folder.mkdir(parents=True, exist_ok=True)


def check(browser, width, height):
    mobile = width < 761
    page = browser.new_page(viewport=dict(width=width, height=height),
                            has_touch=mobile, reduced_motion='reduce')
    page.set_default_timeout(45000)
    loc = page.locator
    errors, records = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append([r.status, r.url]) if r.status >= 400 else None)
    page.goto(args.url.rstrip('/')+'/?lang='+('bi' if mobile else 'zh'),
              wait_until='domcontentloaded')
    loc('#bench[data-ready=true]').wait_for(timeout=90000)

    def record(name, picture=False):
        page.evaluate('document.fonts.ready')
        row = page.evaluate("""()=> {
          const visible = el => el && el.getClientRects().length;
          const size = s => [...document.querySelectorAll(s)].filter(visible)
            .map(el=>Math.round(el.getBoundingClientRect().height));
          const first = s => [...document.querySelectorAll(s)].find(visible);
          const select = first('select'), summary=first('summary');
          const article = first('article');
          const mode = first('#learning'), language = first('#bench-language');
          const r = e=>e.getBoundingClientRect();
          return {pageOverflow:document.documentElement.scrollWidth-innerWidth,
              articleOverflow:article ? article.scrollWidth-article.clientWidth : null,
              toolbarGap: mode && language ? r(language).left-r(mode).right : null,
              sliders:size('input[type=range]'), math:size('math'),
              focus:document.activeElement.tagName,
              selectAppearance:select && getComputedStyle(select).appearance,
              selectBackground:select && getComputedStyle(select).backgroundImage!=='none',
              chevron:summary && getComputedStyle(summary,'::before').content,
              marker:summary && getComputedStyle(summary).listStyleType,
              articleScrollbar:article && getComputedStyle(article).scrollbarWidth,
              reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,
              forced:matchMedia('(forced-colors:active)').matches};
        }""")
        records.append(dict(name=name, **row))
        if picture:
            page.screenshot(path=folder/f'{width}-{name}.png')

    def click(selector):
        target = loc(selector).first
        if mobile:
            target.tap()
        else:
            target.click()

    def chapter(name):
        if mobile:
            click('[data-contents]')
        click(f'.pg-list [data-chapter="{name}"]')
        expect(loc('article')).to_have_attribute('data-topic', name)
        expect(loc('article h1')).to_be_visible()

    record('bench', True)
    page.keyboard.press('b')
    expect(loc('#inventory')).to_be_visible()
    record('inventory', True)
    page.keyboard.press('Escape')
    loc('#learn-mode').select_option('sandbox')
    click('#learn-go')
    expect(loc('.pg-list')).to_be_visible()
    record('directory', True)
    search = loc('.pg-nav input')
    search.fill('TTT')
    if not args.baseline:
        expect(loc('.pg-match').first).to_be_visible()
    record('search', True)
    search.fill('')
    page.keyboard.press('Escape')
    if loc('article').is_visible():
        page.keyboard.press('Escape')
    loc('#learn-mode').select_option('discovery')
    click('#learn-go')
    loc('.lexicon summary').first.press('Enter')
    expect(loc('.lexicon details').first).to_have_attribute('open', '')
    record('dictionary', True)
    page.keyboard.press('Escape')
    loc('#learn-mode').select_option('laboratory')
    click('#learn-go')
    loc('#experiment').wait_for()
    click('#run')
    expect(loc('.lab-result')).to_be_visible()
    record('lab', True)
    chapter('phase-diagram')
    loc('.pd-plot svg').wait_for()
    loc('.pd-sliders input[type=number]').first.focus()
    page.keyboard.press('ArrowUp')
    record('phase-input')
    # Apply a grayscale display filter to the entire reader, including SVG and canvas.
    gray = page.add_style_tag(content='.pg-guide {filter:grayscale(1)}')
    record('gray-phase', True)
    gray.evaluate('e=>e.remove()')
    page.emulate_media(forced_colors='active')
    record('forced-input', True)
    if not args.baseline and mobile:
        boxes = loc('.pd-sliders input[type=number]').evaluate_all(
            'fields=>fields.map(e=>e.getBoundingClientRect().toJSON())')
        assert boxes[1]['top'] > boxes[0]['bottom'] and boxes[0]['width'] >= 100
    page.emulate_media(forced_colors='none')
    for n in range(1, 13):
        chapter(f'atlas-{n}')
        loc('.at-bar button').nth(2).click()
        expect(loc('.at-equation math').first).to_be_visible()
        loc('.at-equation math').first.focus()
        page.keyboard.press('Tab')
        expect(loc('.at-equation button').first).to_be_focused()
        record(f'atlas-{n}', n in (1, 3, 11))
        if n == 3 and not mobile:
            page.emulate_media(media='print')
            page.pdf(path=folder/'atlas-print.pdf', format='A4')
            record('print')
            if not args.baseline:
                expect(loc('.at-cite button').first).to_be_visible()
                expect(loc('.at-plot input').first).to_be_hidden()
                assert loc('.atlas').evaluate('e=>getComputedStyle(e).breakInside') == 'auto'
            page.emulate_media(media='screen')
    chapter('measurement')
    for key in ['caliper', 'micrometer', 'dial', 'plug', 'ring', 'cmm']:
        loc('#instrument').select_option(key)
        click('#zero')
        click('#load-part')
        for _ in range(3 if key == 'cmm' else 2 if key in ['plug', 'ring'] else 1):
            click('#contact')
        expect(loc('#record')).to_be_enabled()
        record(key, key == 'micrometer')
        click('#record')
    chapter('fits')
    loc('input[name=offset]').press('ArrowRight')
    record('fits')
    chapter('geometry')
    for key in ['flat', 'round', 'position', 'rough']:
        loc('#feature').select_option(key)
        if loc('#datum').count():
            click('#datum')
        loc('[name=tolerance]').press('Home')
        record(key, key == 'rough')
    chapter('precision')
    loc('#seed').fill('-1')
    expect(loc('#machine')).to_be_disabled()
    if not args.baseline:
        expect(loc('#seed')).to_have_attribute('aria-describedby', 'seed-error')
        expect(loc('#seed')).to_have_attribute('aria-invalid', 'true')
        expect(loc('#seed-error')).to_contain_text('4294967295')
        loc('.pg-head select').select_option('en')
        expect(loc('#seed')).to_have_value('-1')
        expect(loc('#seed-error')).to_contain_text('integer seed')
        expect(loc('#machine')).to_be_disabled()
        loc('.pg-head select').select_option('bi' if mobile else 'zh')
        loc('#seed').focus()
    loc('#seed').evaluate("e=>e.scrollIntoView({block:'center'})")
    record('invalid', True)
    loc('#seed').fill('727')
    if not args.baseline:
        expect(loc('#seed')).to_have_attribute('aria-invalid', 'false')
        expect(loc('#seed-error')).to_be_hidden()
        expect(loc('#machine')).to_be_enabled()
    for op in ['machine', 'inspect', 'assemble']:
        click('#'+op)
    record('batch')
    chapter('engineering')
    for part in ['shaft', 'gear', 'bearing', 'base']:
        loc('#engineering-case').select_option(part)
        if part == 'shaft':
            loc('#engineering-group').select_option('loading')
            loc('#eng-torque').press('End')
            verdict = loc('#engineering-verdict')
            expect(verdict).to_have_attribute('data-state', 'fail')
            verdict.evaluate("e=>e.scrollIntoView({block:'start'})")
            gray = page.add_style_tag(content='.pg-guide {filter:grayscale(1)}')
            record('gray-failure', True)
            gray.evaluate('e=>e.remove()')
            click('[data-action=undo]')
            expect(verdict).to_have_attribute('data-state', 'pass')
        click('#engineering-save')
        loc('#engineering-verdict').evaluate("e=>e.scrollIntoView({block:'start'})")
        record(part, part == 'shaft')
    click('[data-action=compare]')
    loc('.ds-scroll').wait_for()
    loc('.ds-scroll').evaluate("e=>e.scrollIntoView({block:'start'})")
    record('dossier', True)
    with page.expect_download() as report:
        click('[data-export=json]')
    assert json.loads(report.value.path().read_text(encoding='utf8'))['record']['id']=='base'
    loc('.pg-head select').select_option('en')
    expect(loc('.ds-workbench')).to_contain_text('Experiment notes')
    page.keyboard.press('Escape')
    expect(loc('#reader')).to_be_hidden()
    (folder/f'{width}-geometry.json').write_text(json.dumps(dict(
        chrome=browser.version, viewport=[width, height], errors=errors, cases=records),
        ensure_ascii=False, indent=2), encoding='utf8')
    page.close()
    print(width, len(records), 'views', 'errors', errors, flush=True)
    assert not errors
    if not args.baseline:
        for row in records:
            assert row['reduced'] and row['pageOverflow'] <= 1, row
            assert (row['articleOverflow'] or 0) <= 1, row
            assert (row['toolbarGap'] or 0) >= 0, row
            if row['forced']:
                assert row['selectAppearance'] == 'auto' and not row['selectBackground'], row
            elif row.get('selectAppearance') and row['name'] != 'print':
                assert row['selectAppearance'] == 'none' and row['selectBackground'], row
            if row.get('marker') and row['name'] != 'print':
                assert row['marker'] == 'none' and row['chevron'] != 'none', row
            assert all(h >= 24 for h in row['sliders']), row
            if row['name'].startswith('atlas-'):
                assert all(h >= (44 if mobile else 32) for h in row['sliders']), row


with sync_playwright() as pw, pw.chromium.launch(channel='chrome') as chrome:
    for viewport in [(1366, 768), (360, 800)]:
        check(chrome, *viewport)
