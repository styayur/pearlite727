"""S21 workshop fault regressions. Use an isolated profile with synthetic records.

Run python tests/techne_storage.py URL OUT [chromium|firefox|webkit|edge].
No real browser profile, production data, external services or filesystem
fixtures are needed. The quota estimate and IDB abort are explicit injections.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

MIB = 1024**2
IDB = """async ({id,patch})=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('pearlite727.techne',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('projects',patch?'readwrite':'readonly');
    const store=tx.objectStore('projects'),read=id?store.get(id):store.getAll();
    read.onsuccess=()=>{if(patch)store.put({...read.result,...patch})};
    tx.oncomplete=()=>{db.close();resolve(read.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
  };
})"""


def database(page, key=None, patch=None):
    return page.evaluate(IDB, dict(id=key,patch=patch))


def unpack(record):
    raw=record['raw'].encode('utf8')
    assert hashlib.sha256(raw).hexdigest()==record['hash']
    return json.loads(raw)


def action(page, key):
    return page.locator('[data-action="'+key+'"]')


def open_row(page, name):
    action(page,'open').filter(has_text=name+' · ').first.click()


def rename(page, name):
    page.locator('[data-field=project]').fill(name)
    action(page,'name').click()
    expect(page.locator('#status')).to_contain_text(name+' · Unsaved')


def save(page):
    page.locator('#save').click()
    expect(page.locator('#status')).to_contain_text('Saved locally')
    expect(page.locator('#save')).to_be_enabled()


def tab(page, name):
    page.locator('[data-tab='+name+']').click()
    page.locator('body[data-ready='+name+']').wait_for()


def witness(page, out, key, text=None):
    warning=page.locator('#warning')
    expect(warning).to_be_visible()
    if text:
        expect(warning).to_contain_text(text)
    page.screenshot(path=out/(key+'.png'))
    message=warning.inner_text()
    action(page,'clear-warning').click()
    return message


def snapshot(page, out, tag):
    tab(page,'store')
    dest=out/(tag+'.zip')
    with page.expect_download() as event:
        action(page,'export').click()
    event.value.save_as(dest)
    with ZipFile(dest) as archive:
        assert archive.testzip() is None
        for row in archive.read('SHA256SUMS').decode().splitlines():
            sha,path=row.split()
            assert hashlib.sha256(archive.read(path)).hexdigest()==sha
        return archive.read('project.json')


class Audit:
    def __init__(self, context, args, version):
        self.context=context
        self.url=args.url.rstrip('/')+'/techne.html?lang=en#store'
        self.out=args.out
        self.record=dict(scenario='S21',url=self.url,browser=args.browser,version=version,
                         pages=[],dialogs=[],events=[],errors=[],passed=False)

    def write(self):
        (self.out/'review.json').write_text(json.dumps(self.record,ensure_ascii=False,indent=2),encoding='utf8')

    def log(self, case, **facts):
        self.record['events'].append(dict(case=case,**facts))
        self.write()
        print(case,flush=True)

    def page(self):
        p=self.context.new_page()
        self.current=p
        self.record['pages'].append(len(self.record['pages'])+1)
        p.set_default_timeout(30000)
        def accept(d):
            self.record['dialogs'].append(dict(type=d.type,message=d.message))
            d.accept()
        p.on('dialog',accept)
        p.on('pageerror',lambda e:self.record['errors'].append(str(e)))
        p.goto(self.url)
        p.locator('body[data-ready=store]').wait_for()
        return p

    def concurrent(self):
        a=self.page()
        rename(a,'S21-original')
        save(a)
        first,=database(a)
        key=first['id']
        b=self.page()
        open_row(b,'S21-original')
        expect(b.locator('#status')).to_contain_text('S21-original · Saved locally')
        rename(b,'S21-second')
        rename(a,'S21-first')
        save(a)
        winner=database(a,key)
        assert unpack(winner)['name']=='S21-first'
        assert unpack(winner['previous'])==unpack(first)
        b.locator('#save').click()
        text=witness(b,self.out,'write-conflict','Changed in another tab')
        assert database(b,key)==winner
        expect(b.locator('#status')).to_contain_text('S21-second · Unsaved')
        action(b,'fork').click()
        save(b)
        sibling,=[v for v in database(a) if v['id']!=key]
        second=unpack(sibling)
        assert second['parent']==key and second['name'].startswith('S21-second')
        assert database(a,key)==winner
        self.log('two-page optimistic write and explicit fork',id=key,original=first['hash'],
                 winner=winner['hash'],warning=text,fork=sibling['id'])
        database(a,key,dict(raw='truncated-test-record'))
        broken=database(a,key)
        c=self.page()
        open_row(c,'S21-first')
        message=witness(c,self.out,'recovered','Restored the previous snapshot')
        expect(c.locator('#status')).to_contain_text('S21-original')
        expect(c.locator('#status')).to_contain_text('Unsaved')
        save(c)
        recovered,=[v for v in database(c) if v['id'] not in {key,sibling['id']}]
        restored=unpack(recovered)
        assert restored['parts']==unpack(first)['parts'] and restored['parent']==key
        assert database(c,key)==broken
        self.log('broken current recovered as a new copy',warning=message,restored=recovered['id'],
                 intactBackup=broken['previous']['hash'],originalStillBroken=database(a,key)['raw']==broken['raw'])
        # A stale page still owns the expected digest. The damaged bytes must
        # never become the only backup, even if this valid save is accepted.
        rename(a,'S21-repaired')
        save(a)
        repaired=database(a,key)
        assert unpack(repaired['previous'])==unpack(first)
        save(a)
        assert unpack(database(a,key)['previous'])==unpack(first)
        self.log('healthy backup survives corrupt current and duplicate save',backup=first['hash'])
        # All editing pages have synthetic data. Corrupt both copies of one
        # fork only, keeping the loaded workpiece in the other page unchanged.
        database(b,sibling['id'],dict(raw='bad',previous=dict(raw='bad',hash='missing')))
        c.bring_to_front()
        c.reload()
        c.locator('body[data-ready=store]').wait_for()
        name=c.locator('[data-field=project]').input_value()
        action(c,'open').filter(has_text='S21-second').first.click()
        alert=witness(c,self.out,'unrecoverable')
        assert c.locator('[data-field=project]').input_value()==name
        assert database(c,key)==repaired
        self.log('both snapshots unreadable; currently open project kept',warning=alert)
        # An unusable index value may not make other valid projects invisible.
        metadata_id=sorted(v['id'] for v in database(a))[0]
        database(a,metadata_id,dict(updated=None,name=None))
        c.reload()
        expect(action(c,'open')).to_have_count(3)
        self.log('damaged listing metadata isolated',visible=action(c,'open').all_text_contents())
        b.close()
        c.close()
        self.current=a
        return a,key

    def capacity(self, p, key):
        old=database(p,key)
        rename(p,'S21-space')
        p.evaluate("""()=>Object.defineProperty(navigator,'storage',{
          configurable:true,value:{estimate:async()=>({quota:1024,usage:1024})}})""")
        p.locator('#save').click()
        text=witness(p,self.out,'quota','Insufficient space')
        expect(p.locator('#status')).to_contain_text('Unsaved')
        assert database(p,key)==old
        p.evaluate('()=>delete navigator.storage')
        # Abort after requesting put, not before starting the real IDB write.
        p.evaluate("""()=>{
          const proto=IDBObjectStore.prototype,put=proto.put;
          proto.put=function(...args){
            const request=put.apply(this,args);
            if(this.name==='projects'){
              proto.put=put;this.transaction.abort();
            }
            return request;
          };
        }""")
        p.locator('#save').click()
        aborted=witness(p,self.out,'abort')
        expect(p.locator('#status')).to_contain_text('Unsaved')
        assert database(p,key)==old
        save(p)
        fresh=database(p,key)
        assert unpack(fresh)['name']=='S21-space' and unpack(fresh['previous'])==unpack(old)
        self.log('simulated zero free bytes, IDB write abort, successful retry',
                 estimateWarning=text,transactionWarning=aborted,old=old['hash'],new=fresh['hash'])

    def limits(self,p,key):
        baseline=database(p,key)
        with TemporaryDirectory() as scratch:
            file=Path(scratch)/'oversize.zip'
            with file.open('wb') as f:
                f.truncate(48*MIB+1)
            p.evaluate("""()=>{
              window.s21Reads=0;
              const read=File.prototype.arrayBuffer;
              File.prototype.arrayBuffer=function(){
                window.s21Reads++;return read.apply(this,arguments);
              };
            }""")
            p.locator('#project-file').set_input_files(file)
            warning=witness(p,self.out,'oversize','Oversize')
            reads=p.evaluate('window.s21Reads')
            assert reads==0
            file.write_bytes(b'Not a workpiece archive')
            p.locator('#project-file').set_input_files(file)
            bad=witness(p,self.out,'corrupt-zip')
            assert p.evaluate('window.s21Reads')==1
        assert database(p,key)==baseline
        self.log('oversize rejected before read; bad ZIP isolated',
                 requested=48*MIB+1,reads=reads,warning=warning,badZip=bad)
        # A legitimate summary can be larger than the former 16 MiB limit
        # without exceeding either the project or total archive limit.
        large=p.evaluate("""async()=>{
          const {packProject,unpackProject,saveProject}=await import('./tech-archive.js');
          const {freshProject,apply}=await import('./tech-project.js');
          const g=freshProject('size-check');
          apply(g,'study',{kind:'Research',created:new Date().toISOString(),revision:0,
            projectId:g.id,partId:g.active,projectName:'S21',
            summary:{source:'user',note:'a'.repeat(16*1024**2)}});
          const blob=await packProject(g),copy=await unpackProject(blob);
          const result={archive:blob.size,exact:JSON.stringify(copy)===JSON.stringify(g)};
          g.studies[0].summary.note='b'.repeat(32*1024**2);
          try{await saveProject(g)}catch(e){result.save=e.message}
          return result;
        }""")
        assert large['exact'] and '32 MiB' in large['save'] and database(p,key)==baseline
        self.log('large report read-back and oversize project preflight',**large)

    def reopen(self):
        p=self.page()
        rename(p,'S21-interrupted')
        save(p)
        original,=[r for r in database(p) if r['name']=='S21-interrupted']
        tab(p,'design')
        p.locator('[data-geo=land]').fill('44')
        p.locator('[data-geo=design]').click()
        expect(p.locator('#identity')).to_contain_text('r1')
        expect(p.locator('#status')).to_contain_text('Unsaved')
        # Close without running the unload prompt. Only the last successful
        # save is expected to survive, never uncommitted in-memory work.
        p.close(run_before_unload=False)
        reopened=self.page()
        open_row(reopened,'S21-interrupted')
        expect(reopened.locator('#status')).to_contain_text('S21-interrupted · Saved locally')
        expect(reopened.locator('#identity')).to_contain_text('r0')
        assert database(reopened,original['id'])==original
        assert json.loads(snapshot(reopened,self.out,'reopened'))==unpack(original)
        self.log('abrupt tab closure recovers last durable state',discardedRevision=1,
                 recoveredRevision=0,digest=original['hash'])
        reopened.close()

    def handoff(self):
        p=self.page()
        tab(p,'design')
        def target(length):
            p.locator('[data-geo=land]').fill(str(length))
            p.locator('[data-geo=design]').click()
            expect(p.locator('#identity')).to_contain_text('r1')
        def transfer():
            tab(p,'research')
            expect(action(p,'transfer')).to_be_enabled()
            with self.context.expect_page() as other:
                action(p,'transfer').click()
            q=other.value
            q.on('dialog',lambda d:d.accept())
            q.on('pageerror',lambda e:self.record['errors'].append(str(e)))
            q.locator('#engineering-record').wait_for()
            q.wait_for_selector('[data-metal=remove]:enabled')
            assert 'study=' not in q.url
            expect(q.locator('.mt-summary')).to_contain_text('Simulated')
            q.locator('#engineering-record summary').click()
            expect(q.locator('#study-raw')).not_to_be_checked()
            q.locator('#study-note').fill('Synthetic S21 geometry comparison')
            return q
        target(31)
        previous=transfer()
        # Reusing the same revision number after undo must not let old samples
        # attach to a different design, even though the part ID is identical.
        p.bring_to_front()
        tab(p,'design')
        action(p,'undo').click()
        expect(p.locator('#identity')).to_contain_text('r0')
        target(37)
        previous.locator('#send-study').click()
        warning=witness(p,self.out,'old-revision','Workpiece changed')
        expect(previous.locator('#engineering-record [role=status]')).to_contain_text('Workpiece unchanged')
        earlier=json.loads(snapshot(p,self.out,'stale-declined'))
        assert not earlier['studies']
        previous.close()
        fresh=transfer()
        fresh.locator('#send-study').click()
        expect(fresh.locator('#send-study')).to_be_disabled()
        fresh.close()
        after=json.loads(snapshot(p,self.out,'summary-only'))
        study,=after['studies']
        assert study['partId']==after['active'] and study['revision']==1
        assert 'archive' not in study and 'sha256' not in study
        assert study['summary']['note']=='Synthetic S21 geometry comparison'
        assert after['parts'][0]['design']==earlier['parts'][0]['design']
        assert after['parts'][0]['actual']==earlier['parts'][0]['actual']
        self.log('Research stale handoff refused; fresh summary contains no raw archive',
                 warning=warning,source=study['summary']['observations'][0]['source'],
                 part=after['active'],revision=study['revision'])

    def route(self):
        p=self.page()
        tab(p,'process')
        for value in [29,28,27,26,25,24,24]:
            p.locator('[data-process=diameter]').fill(str(value))
            p.locator('[data-process=queue]').click()
        expect(p.locator('.tech-route')).to_have_count(7)
        original=snapshot(p,self.out,'before-route')
        tab(p,'process')
        # Operate the real cancel button deterministically at the first
        # *nonzero* progress update, after at least one provisional cut.
        progress=p.evaluate("""()=>new Promise(resolve=>{
          const bar=document.querySelector('#task-progress progress');
          const observer=new MutationObserver(()=>{
            if(bar.value>0&&bar.value<1){
              observer.disconnect();
              const state={progress:bar.value,disabled:document.querySelector('#save').disabled};
              document.querySelector('#stop').click();resolve(state);
            }
          });
          observer.observe(bar,{attributes:true,attributeFilter:['value']});
          document.querySelector('[data-action=execute]').click();
          setTimeout(()=>{observer.disconnect();resolve(null)},10000);
        })""")
        assert progress and progress['disabled']
        text=witness(p,self.out,'route-cancel','Cancelled')
        after=snapshot(p,self.out,'cancelled-route')
        assert original==after
        tab(p,'process')
        action(p,'execute').click()
        failed=witness(p,self.out,'route-failure','Action failed')
        bad=snapshot(p,self.out,'failed-route')
        assert bad==original
        self.log('cancellation after provisional cuts and invalid final step restore entire JSON',
                 progress=progress,warning=text,failure=failed,
                 hashes=[hashlib.sha256(v).hexdigest() for v in (original,after,bad)])
        tab(p,'process')
        action(p,'remove').last.click()
        expect(p.locator('.tech-route')).to_have_count(6)
        ready=snapshot(p,self.out,'corrected-route')
        tab(p,'process')
        action(p,'execute').click()
        expect(p.locator('#identity')).to_contain_text('r6')
        expect(p.locator('#task-progress')).to_be_hidden()
        executed=snapshot(p,self.out,'executed-route')
        part=json.loads(executed)['parts'][0]
        assert part['revision']==6 and part['actual']['sections'][0]['d0']==24 and part['chips']>0
        assert abs(part['stockMass']-part['mass']-part['chips'])<1e-7
        action(p,'undo').click()
        assert snapshot(p,self.out,'undone-route')==ready
        action(p,'redo').click()
        assert snapshot(p,self.out,'redone-route')==executed
        self.log('six cuts commit as one undoable command',revision=part['revision'],
                 mass=part['mass'],removed=part['chips'],undoAndRedoExact=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('out',type=Path)
    parser.add_argument('browser',nargs='?',default='chromium',choices=['chromium','chrome','edge','firefox','webkit'])
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    expect.set_options(timeout=30000)
    name=args.browser
    exe=os.getenv('PRAXIS_EDGE_PATH' if name=='edge' else name.upper()+'_PATH')
    opts=dict(executable_path=exe) if exe else (dict(channel='msedge') if name=='edge' else {})
    with sync_playwright() as pw:
        browser=getattr(pw,'chromium' if name in ('edge','chrome') else name).launch(headless=True,**opts)
        context=browser.new_context(viewport=dict(width=1366,height=768),accept_downloads=True)
        test=Audit(context,args,browser.version)
        try:
            p,key=test.concurrent()
            test.capacity(p,key)
            test.limits(p,key)
            test.reopen()
            test.route()
            test.handoff()
            assert not test.record['errors'],test.record['errors']
            test.record['passed']=True
        except Exception as e:
            test.record['failure']=str(e)
            test.current.screenshot(path=args.out/'failure.png')
            raise
        finally:
            test.write()
            context.close()
            browser.close()


if __name__=='__main__':
    main()
