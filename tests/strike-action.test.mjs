import test from 'node:test';
import assert from 'node:assert/strict';
import { Workshop, byId } from '../dist/workshop.js';
import { bindStrike } from '../dist/strike-action.js';

function setup() {
  const world=new Workshop();
  const hammer=world.run('assemble',{id:'p1',other:'p3'});
  const punch=world.run('copy',{id:'p2'});
  world.run('punch',{id:punch});
  world.run('take',{id:punch});
  const hit={id:hammer,part:'p3',surface:'top',u:.31,v:.68};
  return {world,hit,hammer,punch};
}

test('a visible hit binds the target part and local point, even after the pick changes',()=>{
  const {world,hit}=setup(),binding=bindStrike(world.scene,hit);
  Object.assign(hit,{part:'p1',u:0,v:0});
  assert.deepEqual(binding.point,{id:'p3',u:.31,v:.68});
  assert.equal(binding.valid(world.scene),true);
  world.run('strike',binding.point);
  assert.equal(byId(world.scene,'p3').marks[0].u,.31);
  assert.deepEqual(byId(world.scene,'p1').marks,[]);
});

test('discard a binding after restore, replacement, detachment, removal or loss of solidity',()=>{
  for(const mutate of [
    ({world})=>world.restore(structuredClone(world.scene)),
    ({world,hammer})=>world.run('replace',{id:hammer,index:1,other:'p2'}),
    ({world})=>{byId(world.scene,'p3').parent=null},
    ({world})=>{world.scene.items=world.scene.items.filter(i=>i.id!=='p3')},
    ({world,hammer})=>{byId(world.scene,hammer).stored=true},
    ({world,punch})=>{byId(world.scene,punch).thermal.solidFraction=.5},
    ({world})=>{byId(world.scene,'p3').thermal.solidFraction=null},
  ]) {
    const state=setup(),binding=bindStrike(state.world.scene,state.hit);
    mutate(state);
    assert.equal(binding.valid(state.world.scene),false);
  }
  const {world,hammer}=setup();
  world.run('take',{id:hammer});
  const hit={id:'p2',surface:'top',u:.5,v:.5};
  const binding=bindStrike(world.scene,hit);
  byId(world.scene,'p3').thermal.solidFraction=.9;
  assert.equal(binding.valid(world.scene),false);
  assert.equal(bindStrike(world.scene,hit),null);
});
