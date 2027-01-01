import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasIndex} from '../dist/guide-atlas-index.js';
import {exercises} from '../dist/guide-atlas-models.js';
import proofs from '../dist/guide-atlas-derivations.json' with {type:'json'};
import {loadChapter} from '../dist/guide-atlas-content.js';
import {History} from '../dist/history.js';
import {decodeTable} from '../dist/tabular-codec.js';

test('chapter-local explanations exactly partition the canonical validation catalogue',async()=>{
  const combined={};
  for(const {id} of atlasIndex){
    const {book}=await loadChapter(id);
    assert.deepEqual(Object.keys(book.proofs),exercises.filter(e=>e.chapter===id).map(e=>e.id));
    for(const [key,item] of Object.entries(book.proofs)){
      assert.ok(!Object.hasOwn(combined,key));combined[key]=item;
    }
  }
  assert.deepEqual(combined,proofs);
});

test('shared undo log is bounded and rollback preserves both the current scene and redo',()=>{
  const h=new History({n:0},(p,k)=>{p.n++;if(k==='fail')throw Error('stop')});
  for(let i=0;i<20;i++)h.run('good');
  assert.equal(h.past.length,8);h.undo();
  assert.throws(()=>h.run('fail'),/stop/);assert.equal(h.scene.n,19);
  h.redo();assert.equal(h.scene.n,20);
});

test('worker and small-table codec preserve quoted cells, JSON nulls, and strict input limits',async()=>{
  const parse=s=>decodeTable(new TextEncoder().encode(s),{codec:'utf-8',delimiter:','});
  assert.deepEqual(await parse('a,b\n"1,2",3'),[['a','b'],['1,2','3']]);
  assert.deepEqual(await parse('[{"a":0,"b":null}]'),[['a','b'],['0','']]);
  await assert.rejects(parse('x'.repeat(32769)),RangeError);
  await assert.rejects(parse('{"rows":[[{}]]}'),RangeError);
});
