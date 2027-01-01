// Build an offline audit from the same public graph opened by the reader.
import {engineeringClaims} from '../dist/tech-confidence.js';
import {graph} from '../dist/knowledge-map.js';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const dest=process.argv[2]||'artifacts/audit';
mkdirSync(dest,{recursive:true});
const graphData=await graph();
const nodes=[...graphData.values()];
const index={};
const levels=[0,0,0,0,0];
const sources=[],models=[];
for(const n of nodes){
  index[n.kind]=(index[n.kind]||0)+1;
  if(n.paper){
    const p=n.paper;
    const uses=nodes.filter(item=>item.links.includes(n.id));
    const authorRole=p.authors.length?'credited':'publisher only';
    sources.push({...p,authorRole,edition:p.edition??null,year:p.year??null,page:p.page??null,
      dataOrigin:p.url,redistributionConfirmed:p.redistribute??p.redistributable??false,
      usedIn:[...new Set([...(p.usedIn??[]),...uses.map(m=>m.route)])],usedBy:uses.map(m=>m.id)});
  }
  if(n.level!=null){
    levels[n.level]++;
    models.push({...n,theory:n.formula,measurementEvidence:n.validation,
      sources:n.links.filter(id=>id.startsWith('ref/')).map(k=>k.slice(4))});
  }
}
function save(file,record){
  writeFileSync(join(dest,file+'.json'),JSON.stringify(record,null,2)+'\n');
}
const version='empiria-index-1';
const info={version,counts:index,nodes:nodes.length,edges:nodes.reduce((n,r)=>n+r.links.length,0),
  sourceEntries:sources.length,doiEntries:sources.filter(r=>r.doi).length,
  distinctDOIs:new Set(sources.map(r=>r.doi?.toLowerCase()).filter(Boolean)).size,
  outputs:models.length,byLevel:levels};
save('academic-sources',{version,sources});
const workshop={outputs:engineeringClaims.length,byLevel:[0,1,2,3,4].map(level=>engineeringClaims.filter(c=>c.level===level).length),models:engineeringClaims};
save('model-confidence',{...info,workshop,scope:'Named model outputs and atlas equations. Level is independent of reading depth.',models});
save('knowledge-summary',info);
console.log(info);
