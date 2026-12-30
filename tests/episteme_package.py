"""Run the old and new web zips on the same cacheable subpath. OLD.zip NEW.zip OUTPUT [engine]"""
import sys,os,json,threading,mimetypes
from zipfile import ZipFile
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

old,new,dest=map(Path,sys.argv[1:4])
engine=sys.argv[4] if len(sys.argv)>4 else 'chrome'
dest.mkdir(exist_ok=True,parents=True)
class Static(ThreadingHTTPServer):
    request_queue_size=256

class Portal(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):
            # Browsers may drop idle connections at navigation.
            pass
    def log_message(self,*args):pass
    def do_GET(self):
        parsed=urlsplit(self.path)
        if not parsed.path.startswith('/pearlite727/'):return self.send_error(404)
        key=parsed.path.removeprefix('/pearlite727/') or 'index.html'
        received.append(self.path)
        if key not in files:return self.send_error(404)
        if key in fail:
            fail.remove(key)
            self.send_response(503)
            self.send_header('Content-Length','0')
            self.end_headers()
            return
        data=files[key]
        mime=mimetypes.guess_type(key)[0]
        if key.endswith(('.js','.mjs')):mime='text/javascript'
        self.send_response(200)
        self.send_header('Content-Type',mime or 'application/octet-stream')
        self.send_header('Cache-Control','public,max-age=600')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
def unzip(path):
    with ZipFile(path) as z:return {p:z.read(p) for p in z.namelist()}

files=unzip(old)
before=json.loads(files['version.json'])['version']
assert before in ('0.14.1','0.15.0')
received=[]; fail=set()
with Static(('127.0.0.1',0),Portal) as srv,sync_playwright() as pw:
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_port}/pearlite727/'
    kind,options={'chrome':(pw.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),
        'edge':(pw.chromium,dict(executable_path=os.environ['PRAXIS_EDGE_PATH']) if os.getenv('PRAXIS_EDGE_PATH') else dict(channel='msedge')),
        'firefox':(pw.firefox,{}),'webkit':(pw.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))}[engine]
    with kind.launch(**options) as browser:
        page=browser.new_page(viewport={'width':1280,'height':820})
        page.set_default_timeout(14000)
        errors=[]; warnings=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:warnings.append(m.text[:200]) if m.type in ('warning','error') else None)
        loc=page.locator
        def ready():
            loc('#bench[data-ready=true]').wait_for()
            return loc('meta[name=application-version]').get_attribute('content')
        page.goto(url)
        assert ready().startswith('v'+before)
        loc('#learn-mode').select_option('laboratory')
        page.goto(url+'#guide/atlas-3')
        loc('.at-topic').first.wait_for()
        warmed=len(received)
        files=unzip(new)
        version=json.loads(files['version.json'])
        revision=version['commit']
        page.reload()
        assert ready().startswith('v'+version['version'])
        expect(loc('#learn-mode')).to_have_value('laboratory')
        loc('.tb-practice').wait_for(state='attached')
        def goto(route,selector):
            page.goto(url+'#guide/'+route)
            loc(selector).first.wait_for()
        goto('thermodynamics','.td-state')
        for module,route,selector in [('marine-cases.json','marine','#sea-case'),
            ('microstructure-lab.css','crystal','figure.ep-lab:not([aria-busy])'),
            ('grains-view.js','grains','figure.ep-lab:not([aria-busy])'),
            ('textbook-8.json','atlas-8','.at-topic')]:
            print(engine,'inject',module,flush=True)
            fail.add(module)
            goto(route,'.pg-retry')
            assert not fail
            loc('.pg-retry').click()
            loc(selector).first.wait_for()
        for route in ('diffusion','grains','continuity','curriculum','validation'):
            goto(route,'figure.ep-lab:not([aria-busy])')
        loc('.ev-inspect summary').click()
        try:
            loc('.ev-inspect input').wait_for()
        except Exception:
            print(warnings,received[-12:])
            raise
        goto('engineering','#engineering-case')
        goto('dossier','.ds-workbench')
        page.goto(url+'guide.html?lang=en#guide/atlas-1/topic-2')
        loc('.at-topic').first.wait_for()
        unknown=[p for p in received[warmed:] if urlsplit(p).path.endswith(('.js','.json','.css','.mjs'))
            and 'rev='+revision not in p]
        report=dict(version=version,engine=engine,browser=browser.version,requests=received,warmed=warmed,errors=errors,
                    warnings=warnings,unbound=unknown)
        (dest/(engine+'-cache.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
        print(engine,len(received),warmed,unknown,errors,flush=True)
        assert not errors and not unknown
        assert len([p for p in received[warmed:] if 'app.js?rev='+revision in p])>0
    srv.shutdown()
