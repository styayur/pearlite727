"""Run with Python Playwright and its installed Chromium."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = json.loads((root / "tests/workshop-v020-fixture.json").read_text())["scene"]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root / "dist"))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as pw, TemporaryDirectory() as profile:
    def launch():
        context = pw.chromium.launch_persistent_context(profile, headless=True)
        page = context.pages[0]
        page.goto(url + "storage.js")
        page.evaluate("""async()=>{window.api=await import('/browser-save.js');
          window.codec=await import('/storage.js');window.key=codec.saveKey}""")
        return context, page

    context, page = launch()
    print(page.evaluate("""async fixture=>{
      const raw=JSON.stringify(fixture), check=v=>{if(!v)throw Error('mismatch')};
      localStorage.setItem(key,raw);
      const fail=async(fn,pattern)=>{try{await fn()}catch(e){if(pattern.test(e.message))return;throw e}throw Error('no failure')};
      const original=indexedDB.open;
      indexedDB.open=()=>{throw new DOMException('denied','SecurityError')};
      await fail(api.migrate,/denied/);indexedDB.open=original;
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,k){
        if(k==='active')this.transaction.abort();else return put.call(this,row,k)
      };
      await fail(api.migrate,/失败/);IDBObjectStore.prototype.put=put;
      const start=performance.now();
      check(await api.migrate());const init=performance.now()-start;
      check(!(await api.migrate()));
      const expected=codec.encodeScene(codec.decodeScene(raw));
      check(codec.encodeScene(await api.load())===expected);
      const metrics=[];
      for(const bytes of [expected.length,2000000,32000000]){
        const text=expected+' '.repeat(Math.max(0,bytes-new Blob([expected]).size));
        const time=()=>performance.now();
        let t=time(),write,read;
        try{localStorage.setItem('bench',text);write=time()-t;t=time();codec.decodeScene(localStorage.getItem('bench'));read=time()-t}
        catch(e){write=e.name}finally{localStorage.removeItem('bench')}
        t=time();await api.save(text);const commit=time()-t;t=time();
        const scene=await api.load();const restore=time()-t;
        check(codec.encodeScene(scene)===expected);
        metrics.push({bytes:new Blob([text]).size,write,read,commit,restore});
      }
      IDBObjectStore.prototype.put=()=>{throw new DOMException('full','QuotaExceededError')};
      await fail(()=>api.save(raw),/空间不足/);IDBObjectStore.prototype.put=put;
      check(localStorage.getItem(key)===raw);
      return {init,metrics}
    }""", fixture))
    context.close()
    context, page = launch()
    page.evaluate("""async()=>{
      const expected=codec.encodeScene(codec.decodeScene(localStorage.getItem(key)));
      if(codec.encodeScene(await api.load())!==expected)throw Error('restart');
    }""")
    page.goto(url + "?lang=zh", wait_until="networkidle")
    page.keyboard.press("Escape")
    page.mouse.move(45, 300)
    page.keyboard.press("e")
    page.get_by_text("保存与载入", exact=True).first.click(timeout=5000)
    page.get_by_text("恢复保存", exact=True).first.click()
    page.get_by_text("已恢复现场", exact=True).first.wait_for(timeout=5000)
    page.goto(url + "storage.js")
    page.evaluate("""async()=>{
      const api=await import('/browser-save.js');
      await new Promise(resolve=>{
        const r=indexedDB.open('pearlite727.workshop');
        r.onsuccess=()=>{const tx=r.result.transaction('scenes','readwrite');
        tx.objectStore('scenes').put({version:1,raw:'bad'},'active');
        tx.oncomplete=()=>{r.result.close();resolve()}}
      });
      for(const fn of [api.load,()=>api.save(localStorage.getItem('pearlite727.workshop.v2'))]){
        let rejected=false;try{await fn()}catch{rejected=true}
        if(!rejected)throw Error('corruption ignored')
      }
      await api.backup()
    }""")
    context.close()
server.shutdown()
