import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeScene,encodeScene} from '../dist/storage.js';
import {sceneVersion} from '../dist/workshop.js';

// Captured from tag v0.7.0 using Workshop.supply + load, 2 × 1 × 1 cm low-carbon steel.
test('workshop-6 loads a real molten batch without changing identities or ledgers',()=>{
  const raw=readFileSync(new URL('./fixtures/scene070.json',import.meta.url),'utf8');
  const source=JSON.parse(raw);
  const scene=decodeScene(raw);
  assert.equal(scene.version,sceneVersion);
  const batch=scene.items.at(-1).container.batches[0];
  assert.equal(batch.flow.mass,15.6);
  assert.deepEqual(batch,source.scene.items.at(-1).container.batches[0]);
  assert.deepEqual(decodeScene(encodeScene(scene)),scene);
  source.model='workshop-7';
  assert.throws(()=>decodeScene(JSON.stringify(source)));
});
