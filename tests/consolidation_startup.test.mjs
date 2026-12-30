import {test} from 'node:test';
import assert from 'node:assert/strict';
import {entryURL} from '../dist/revision.js';
import {releaseCanvas} from '../dist/metal-stage.js';
import {loadChapter} from '../dist/guide-atlas.js';
import {fits,names} from '../dist/measurement-labels.js';
import * as gauges from '../dist/instruments.js';
import * as zones from '../dist/fits-view.js';

test('switching environment preserves build and chosen locale but not one-time copy links',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location');
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'location',old);
    else delete globalThis.location;
  });
  globalThis.location={href:'https://example.test/subdir/research.html?lang=en&copy=private&rev=old#metal'};
  const rev='9a57d1049a5a8a34e31869864969473793823767';
  const built=await import('../dist/revision.js?rev='+rev);
  const home=built.entryURL('./','both','guide/phase-diagram');
  assert.equal(home.href,'https://example.test/subdir/?lang=bi&rev='+rev+'#guide/phase-diagram');
  assert.equal(built.entryURL('./research.html','en','datasets').href,
    'https://example.test/subdir/research.html?lang=en&rev='+rev+'#datasets');
  assert.equal(entryURL('./index.html','zh').search,'?lang=zh');
});

test('knowledge-only reads retain all chapter terms without opening the textbook',async()=>{
  for(let n=1;n<=12;n++){
    const id='atlas-'+n;
    const terms=await loadChapter(id,false,false),chapter=await loadChapter(id);
    assert.ok(chapter.book);
    assert.equal(terms.book,undefined);
    assert.deepEqual(terms,[...chapter]);
  }
  await assert.rejects(loadChapter('../research',false,false),RangeError);
  assert.equal(fits,zones.fits);
  assert.equal(names,gauges.names);
});

test('releasing replaced micrographs discards their backing buffers',()=>{
  const canvas={width:1280,height:960};
  releaseCanvas(canvas);
  assert.equal(canvas.width*canvas.height,0);
  releaseCanvas(canvas);
  releaseCanvas(null);
});

test('relinking an omitted image counts the new bytes only, retaining prior notes and annotations',async()=>{
  const {imageGrowth}=await import('../dist/metal-view.js');
  const id='f-02',file={size:112,name:'视场 02.png'};
  const added='a'.repeat(4*Math.ceil(file.size/3));
  for(const metadata of [{},{[id]:{name:'λ-原图.tif',notes:{bar:'known 1 mm'}}},{other:{notes:{}}}]){
    for(const images of [{},{other:'AAAA'}]){
      const before={images,metadata,fields:[{id,history:[{tool:'line'}]}]};
      const after={...before,images:{...images,[id]:added},
        metadata:{...metadata,[id]:{...(metadata[id]??{notes:{}}),name:file.name}}};
      const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
      assert.equal(imageGrowth(file,id,images,metadata,true),size(after)-size(before));
      assert.ok(imageGrowth(file,id,images,metadata,false)>size(after)-size(before));
    }
  }
});
