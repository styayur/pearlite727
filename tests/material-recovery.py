"""Qualify real material identity, interrupted promotion and recovery in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root/'dist'))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/storage.js'
with TemporaryDirectory() as profile, sync_playwright() as pw:
    def launch():
        context = pw.chromium.launch_persistent_context(profile, headless=True)
        page = context.pages[0]
        page.goto(url)
        page.evaluate("""async()=>{
          window.storage=await import('/browser-save.js')
          window.codec=await import('/storage.js')
          window.check=(v,label)=>{if(!v)throw Error(label)}
          window.digest=async scene=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(codec.encodeScene(scene))))).map(n=>n.toString(16).padStart(2,'0')).join('')
        }""")
        return context,page

    context,page=launch()
    proof=page.evaluate("""async()=>{
      const {Workshop,byId,tick,inventoryUsage,collectionLimit,activeLimit}=await import('/workshop.js')
      const {batchOf}=await import('/material-flow.js')
      const {stockMass}=await import('/contact.js')
      const {fieldIdentity}=await import('/metallogenesis.js')
      const w=new Workshop()
      const treat=(mode,target)=>{
        w.run(mode,{id:'p1',options:{target}})
        for(let i=0;i<3000&&byId(w.scene,'p1').thermal.process;i++)tick(w.scene)
        check(!byId(w.scene,'p1').thermal.process,mode)
      }
      treat('heat',850);treat('quench',20)
      const tool=w.run('supply',{kind:'punch',material:'medium',position:[-15,0]})
      w.run('workMode',{id:tool,mode:'press'})
      w.run('strike',{id:'p2',u:.5,v:.5})
      check(byId(w.scene,'p2').plastic.revision>0,'plasticity')
      const supply=options=>w.run('supply',{...options,hold:false})
      const crucible=supply({kind:'container',container:'crucible'})
      const mold=supply({kind:'container',container:'block'})
      const source=supply({material:'iron',temperature:1600})
      const mass=stockMass(byId(w.scene,source))
      w.run('load',{id:crucible,other:source})
      w.run('transfer',{id:crucible,other:mold,mass:mass*.45})
      const metals=['copper','iron','medium','high','aluminium']
      while(inventoryUsage(w.scene).stored<collectionLimit){
        const id=supply({material:metals[w.scene.next%metals.length]});w.run('store',{id})
      }
      while(inventoryUsage(w.scene).active<activeLimit)supply({material:metals[w.scene.next%metals.length]})
      const bytes=raw=>new Blob([raw]).size
      const first=codec.encodeScene(w.scene),previous=await digest(w.scene)
      const start=performance.now()
      await storage.save(first)
      w.run('transfer',{id:crucible,other:mold,mass:mass*.05})
      const second=codec.encodeScene(w.scene),active=await digest(w.scene)
      check(previous!==active,'distinct states')
      await storage.save(second)
      const committed=performance.now()-start
      w.run('transfer',{id:crucible,other:mold,mass:mass*.03})
      const third=codec.encodeScene(w.scene)
      const put=IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put=function(row,k){
        if(k==='active')throw new DOMException('full','QuotaExceededError')
        return put.call(this,row,k)
      }
      let rejected=false
      try{await storage.save(third)}catch(e){rejected=e.message.includes('空间不足')}finally{IDBObjectStore.prototype.put=put}
      check(rejected,'false success')
      const req=indexedDB.open('pearlite727.workshop')
      const db=await new Promise(resolve=>req.onsuccess=()=>resolve(req.result))
      const tx=db.transaction('scenes')
      const pending=['previous','active','pending'].map(key=>tx.objectStore('scenes').get(key))
      await new Promise(resolve=>tx.oncomplete=resolve)
      db.close()
      const actual=pending.map(r=>r.result.raw)
      check(actual[0]===first&&actual[1]===second&&actual[2]===third,'wrong generations')
      const estimate=await navigator.storage.estimate()
      const batch=batchOf(byId(w.scene,mold))
      check(Math.abs(batch.flow.mass-mass*.53)<1e-6,'flow mass')
      return {active,previous,usage:inventoryUsage(w.scene),mass:batch.flow.mass,field:fieldIdentity(batch),
        bytes:actual.map(bytes),logicalPeak:actual.map(bytes).reduce((a,b)=>a+b),usageEstimate:estimate.usage,committed}
    }""")
    print(proof,flush=True)
    context.close()
    context,page=launch()
    page.evaluate("""async proof=>{
      check(await digest(await storage.load())===proof.active,'active mismatch')
      check(await digest(await storage.backup())===proof.previous,'previous mismatch')
      await storage.save(codec.encodeScene(await storage.backup()))
      check(await digest(await storage.load())===proof.previous,'restore failed')
      check(await digest(await storage.backup())===proof.active,'previous rolled incorrectly')
    }""",proof)
    print('PASS: committed and previous scenes restored after browser restart')
    context.close()
server.shutdown()
