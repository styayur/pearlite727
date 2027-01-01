// Generate the continuation fixtures via actual Sandbox commands. Keep
// original scene files unchanged, including historical save versions.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Workshop,byId,freshScene} from '../dist/workshop.js';
import {drawing} from '../dist/continuity-geometry.js';
import {decodeScene,encodeScene} from '../dist/storage.js';
const [input,out]=process.argv.slice(2);
const source=input==='--fresh'?encodeScene(freshScene()):readFileSync(input,'utf8');
const scene=()=>new Workshop(decodeScene(source));
function write(name,w){
  const src=encodeScene(w.scene);decodeScene(src);
  writeFileSync(join(out,name+'.json'),src);
}
for(const kind of ['shaft','stepped','hole']){
  const w=scene();
  const step=(op,args={})=>w.run('fabricate',{id:'p1',command:{op,...args}});
  step('form',{plan:drawing(kind)});
  step('rough',{allowance:.3});
  step('finish',{offset:4,taper:24});
  write(kind,w);
}
const w=scene();
const tool=w.run('supply',{material:'high',shape:'rod',hold:false});
if(byId(w.scene,tool).kind!=='punch')w.run('punch',{id:tool});
w.run('take',{id:tool});
w.run('strike',{id:'p1',u:.35,v:.53});
w.run('drop',{id:tool});
write('marked',w);
