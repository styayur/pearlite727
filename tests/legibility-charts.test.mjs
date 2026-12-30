import test from 'node:test';
import assert from 'node:assert/strict';
import {tipPlacement} from '../dist/chart-position.js';
import {catalog,knowledge} from '../dist/phase-knowledge.js';
import {projection,fullView} from '../dist/phase-view.js';
import {plotScale,probePoint} from '../dist/engineering-figures.js';

test('Legibility · phase tooltip avoids the point, retained sample and axes at every catalogue entry',()=>{
  for(const [width,height,w,h] of [[312,288,224,55],[964,315,330,130]]){
    const p=projection(fullView,width,height);
    const sample=[p.x(.76),p.y(727)];
    for(const item of catalog){
      const [c,t]=item.at,x=p.x(c),y=p.y(t);
      const result=tipPlacement(width,height,w,h,x,y,sample,true);
      assert.ok(result,knowledge(item).id);
      const [a,b]=result;
      assert.ok(a>=44&&a+w<=width-3&&b>=3&&b+h<=height-37);
      for(const [cx,cy] of [[x,y],sample]){
        assert.ok(a>=cx+9||a+w<=cx-9||b>=cy+9||b+h<=cy-9,knowledge(item).id);
      }
    }
  }
});

test('Legibility · no safe quadrant requests a shorter reading instead of obscuring the point',()=>{
  assert.equal(tipPlacement(312,288,252,152,60,140,[72,148],true),null);
  assert.equal(tipPlacement(280,90,245,60,140,45),null);
});

test('Legibility · the pinned engineering point and transient sample share the same axes at zero and full load',()=>{
  const data={points:[[0,0],[20000,.2],[70000,.45]]};
  const scale=plotScale(data);
  const half=probePoint(data,.5);
  assert.equal(scale.x(half.x),255.5);
  assert.ok(Math.abs(scale.y(half.y)-(172-136*.275))<1e-10);
  const zero={points:[[0,0],[0,0],[0,0]]};
  const point=probePoint(zero,1),axes=plotScale(zero);
  assert.deepEqual([axes.x(point.x),axes.y(point.y)],[84,172]);
});
