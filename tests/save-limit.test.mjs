import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeScene,decodeScene,maxSaveBytes} from '../dist/storage.js';
import {freshScene} from '../dist/workshop.js';

test('scene limits count UTF-8 bytes on both paths',()=>{
  const scene={...freshScene(),padding:''};
  const space=maxSaveBytes-Buffer.byteLength(encodeScene(scene));
  scene.padding='铁'.repeat(Math.floor(space/3))+' '.repeat(space%3);
  const source=encodeScene(scene);
  assert.equal(Buffer.byteLength(source),maxSaveBytes);
  assert.doesNotThrow(()=>decodeScene(source));
  assert.throws(()=>decodeScene(source+' '),/32 MB/);
  scene.padding+='a';
  assert.throws(()=>encodeScene(scene),/32 MB/);
});
