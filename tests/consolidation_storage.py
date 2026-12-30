"""Test real Empiria IDB and ZIP migration on a fresh, isolated origin.
python tests/consolidation_storage.py /path/to/v0.16.0/dist OUT [old-full.zip]
"""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
old, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
assert 'pearlite-project/1' in (old / 'project.js').read_text(encoding='utf8')


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/':
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.end_headers()
            self.wfile.write(b'<input type="file">')
            return
        if self.path.startswith('/old/'):
            self.directory = str(old)
            self.path = self.path[4:]
        return super().do_GET()

    def log_message(self, *args):
        pass


@contextmanager
def origin():
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=root / 'dist')) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield 'http://127.0.0.1:' + str(server.server_port)
        finally:
            server.shutdown()
            thread.join()


with origin() as base, sync_playwright() as pw, pw.chromium.launch(executable_path=os.getenv('CHROME_PATH', '/usr/bin/chromium')) as browser:
    page = browser.new_page()
    page.goto(base)
    if len(sys.argv) > 3:
        page.locator('input').set_input_files(sys.argv[3])
    result = page.evaluate("""async () => {
        const old=await import('/old/project.js'),api=await import('/project.js');
        const check=(ok,msg)=>{if(!ok)throw Error(msg)};
        const legacy=old.fresh('Legacy'),{registry}=await import('/old/datasets.js'),d=registry[0];
        old.record(legacy,'datasets',{model:'empiria-sources-1',id:d.id,version:d.edition,sha256:d.sha256});
        const hash=await old.persist(legacy,null),id=legacy.id;
        const r=await api.restore(id),p=r.project;
        check(r.hash===hash&&p.schema==='pearlite-project/2'&&p.specimens.length===1&&
            p.id===id&&p.records.datasets.id===legacy.records.datasets.id,'migration');
        check((await old.restore(id)).hash===hash,'read-only upgrade');
        api.addSpecimen(p,'A',{from:p.specimen});
        const q=await api.importTables(p,[new File(['i,D (mm)\\n1,1\\n2,3'],'A.csv')]);
        const latest=await api.persist(q,hash);
        const rollback=await old.restore(id,true);
        check(rollback.project.schema==='pearlite-project/1'&&rollback.project.parent===id,'legacy rollback');
        const stale=await api.persist(p,hash).then(()=>null,e=>e.message);
        check(stale?.includes('Changed in another tab'),'stale write');
        const before=(await api.restore(id)).project;
        check(before.specimens.length===2&&before.records.personal.state.summary.stats.mean===2,'replay');
        const real=IDBObjectStore.prototype.put;
        let quota;
        try {
            IDBObjectStore.prototype.put=function(...args){
                if(this.name==='index')throw new DOMException('Test quota','QuotaExceededError');
                return real.apply(this,args);
            };
            q.title='must roll back';
            quota=await api.persist(q,latest).then(()=>null,e=>e.message);
        }finally{IDBObjectStore.prototype.put=real}
        check(quota?.includes('QuotaExceededError')&&(await api.restore(id)).hash===latest&&
            (await api.restore(id,true)).project.specimens.length===1,'quota rollback');
        const restored=await api.restore(id);
        const damaged={raw:'broken',hash:latest};
        await new Promise((resolve,reject)=>{
            const open=indexedDB.open('pearlite727.empiria',1);
            open.onsuccess=()=>{
                const db=open.result,tx=db.transaction(['data'],'readwrite');
                tx.objectStore('data').put(damaged,id);
                tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error);
            };
        });
        const blocked=await api.persist(q,latest).then(()=>null,e=>e.message);
        const recovered=await api.restore(id);
        check(blocked?.includes('Corrupted record')&&recovered.recovered&&recovered.hash===null&&
            recovered.project.id!==id&&recovered.project.parent===id&&recovered.project.specimens.length===1,'recovery');
        const file=document.querySelector('input').files[0]??await old.pack(legacy);
        const migrated=await api.unpack(file);
        const full=await api.pack(migrated.project,{raw:true,metadata:true,annotations:true});
        const redone=(await api.unpack(full)).project;
        const labs=Object.keys(redone.records);
        check(!migrated.incomplete.length&&labs.length===(file.name?6:1),'legacy ZIP');
        const legacyHash=await import('/archive.js').then(async a=>a.digest(await file.arrayBuffer()));
        return {id,hash,latest,stale,quota,blocked,legacyHash,labs,legacyFile:file.name??'generated',
            beforeSchema:legacy.schema,afterSchema:restored.project.schema,
            afterSpecimens:restored.project.specimens.length,rollbackSchema:rollback.project.schema,
            recovered:recovered.project.id,estimate:await api.capacity(q),zipBytes:full.size};
    }""")
    result.update(browser=browser.version)
    print(json.dumps(result, ensure_ascii=False))
    (out / 'storage.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
