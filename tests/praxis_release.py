"""Fresh profile, public menu import, export, subpath, reload and build provenance."""
import argparse,json,re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
parser=argparse.ArgumentParser()
parser.add_argument('url')
parser.add_argument('revision')
parser.add_argument('fixture',type=Path)
parser.add_argument('dest',type=Path)
package=Path(__file__).resolve().parents[1]/'package.json'
parser.add_argument('--version',default=json.loads(package.read_text(encoding='utf8'))['version'])
args=parser.parse_args()
url=args.url.rstrip('/')+'/'
rev=args.revision
fixture=args.fixture.resolve()
dest=args.dest
dest.mkdir(exist_ok=True,parents=True)
old=json.loads(fixture.read_text(encoding='utf8'))['scene']
with sync_playwright() as pw, pw.chromium.launch(channel='chrome') as b:
    page=b.new_page(viewport={'width':1280,'height':800},accept_downloads=True)
    page.set_default_timeout(30000)
    seen=[]
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda req:seen.append(req.url))
    page.on('response',lambda res:errors.append([res.status,res.url]) if res.status>=400 else None)
    loc=page.locator
    def load():
        page.wait_for_selector('#bench[data-ready=true]',timeout=60000)
        meta=page.evaluate("""async()=>Promise.all(['default','reload','no-store'].map(async cache=>{
            const r=await fetch('./version.json',{cache});return r.json()}))""")
        assert all(m==meta[0] for m in meta)
        m=meta[0]
        assert m['commit']==rev and m['version']==args.version and m['modified'] is False,m
        if args.version not in ('0.14.0','0.14.1'):
            expect(loc('meta[name=application-version]')).to_have_attribute('content',re.compile(r'^v'+re.escape(args.version)+' · .+'))
            assert any('/app.js?rev='+rev in req for req in seen)
            stale=[s for s in seen if urlsplit(s).path.endswith(('.js','.mjs','.css','.json'))
                   and not s.endswith(('/version.json','/source-info.json')) and 'rev='+rev not in s]
            assert not stale,stale
        return m
    page.goto(url,wait_until='domcontentloaded')
    meta=load()
    old_ids=[p['id'] for p in old['items']]
    assert old_ids
    for mode in ('discovery','laboratory','sandbox'):
        loc('#learn-mode').select_option(mode)
        expect(loc('html')).to_have_attribute('data-learning',mode)
    def save_menu(action):
        page.mouse.click(25,100)
        loc('#menu .choices button[data-help="save"]').first.click()
        loc('#menu .choices button[data-help="'+action+'"]').first.click()
    save_menu('import')
    loc('#menu input[type=file]').set_input_files(fixture)
    loc('#menu button.apply').click()
    expect(loc('#menu')).to_be_hidden()
    with page.expect_download() as dl:
        save_menu('export')
    copy=dest/'restored.json'
    dl.value.save_as(copy)
    scene=json.loads(copy.read_text(encoding='utf8'))['scene']
    assert [p['id'] for p in scene['items']]==old_ids
    for src,item in zip(old['items'],scene['items']):
        for field in ['recipe','origin','lineage','field','size','marks','history']:
            assert item.get(field)==src.get(field),field
    assert old.get('milestones')==scene.get('milestones')
    if 'casebook' in old:
        assert scene.get('casebook')==old['casebook']
    page.keyboard.press('Escape')
    page.goto(url+'?lang=en#guide/dossier',wait_until='domcontentloaded')
    expect(loc('.ds-workbench')).to_be_visible(timeout=60000)
    page.reload(wait_until='domcontentloaded')
    assert load()==meta
    expect(loc('.ds-workbench')).to_be_visible(timeout=60000)
    page.screenshot(path=dest/'reload.png')
    check=None
    if urlsplit(url).hostname=='styayur.github.io':
        check=page.evaluate("async()=>(await fetch('./source-info.json',{cache:'no-store'})).json()")
        assert check['commit']==rev
        expect(loc('a[href="./source-info.html"]')).to_be_visible()
        if args.version=='0.14.0':
            assert loc('#model-info').count()==0
        else:
            expect(loc('a[data-source-label]')).to_contain_text('Source')
    if args.version!='0.14.0':
        page.keyboard.press('Escape')
        loc('#model-info').click()
        expect(loc('.pg-context')).to_contain_text(args.version)
        page.keyboard.press('Escape')
        expect(loc('#model-info')).to_be_focused()
    outside=[s for s in seen if s.startswith(('https:','http:')) and not s.startswith(url)]
    assert not outside and not errors,(outside,errors)
    result=dict(url=url,version=meta,pages=check,engine=b.version,anonymous=True,
                controls=['discovery','laboratory','sandbox'],cache=['default','reload','no-store'],
                source=fixture.name,ids=old_ids,snapshots=len(old.get('milestones',[])),
                requests=len(seen),external=outside,errors=errors)
    (dest/'verification.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    print(result)
