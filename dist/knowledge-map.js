// The full index is requested explicitly. It never blocks a bench or a lesson.
import {sources} from './guide-atlas-sources.js';
import {loadChapter} from './guide-atlas-content.js';
import {exercises,evidenceLevel} from './guide-atlas-models.js';
import {atlasIndex} from './guide-atlas-index.js';
import proofs from './guide-atlas-derivations.json' with {type:'json'};
import {topics} from './guide-content.js';
import {catalog,knowledge} from './phase-knowledge.js';
import {mechanisms,reference} from './dossier-report.js';
import dictionary from './dossier-text.json' with {type:'json'};
import core from './episteme-research.json' with {type:'json'};
import workshop from './continuity-research.json' with {type:'json'};
import micro from './microstructure-research.json' with {type:'json'};
import components from './marine-cases.json' with {type:'json'};
import ship from './marine-research.json' with {type:'json'};

import empiria from './empiria-research.json' with {type:'json'};
const registries=[core,workshop,micro,ship,empiria];
export const outputs=registries.flatMap(r=>r.outputs);
export const papers=[...sources,...registries.flatMap(r=>r.sources)];
const allowedUnits=new Set(['1','K','°C','g','nm','mm','m','µm','µm²','W/m²','µε','mm³','m³','m²','m²/s','m/s','kg','s',
  'a','step','kg/(m²·s)','J₀','nm, J','wt%','wt% C','mol/m³','mol/m⁵','mol/(m²·s)','mol/(m³·s)','MJ/m³','g/cm³','kg/m³','N','MPa','GPa',
  'HV','r/min','m/min','W','J/mol','µm/(m·K)','log10(cycles)','J','kPa','Pa','kW','%','N·m','rad','°']);
const pairOk=p=>Array.isArray(p)&&p.length===2&&p.every(s=>typeof s==='string'&&s.trim())&&
  !/\p{Script=Han}/u.test(p[1]);
const key=(path)=>'chapter/'+path;
const cite=id=>'ref/'+id;
const routes=new Set(topics.map(t=>t.id));

export function checkGraph(nodes) {
  const all=new Map(),linked=new Set();
  function require(ok,why,id) {if(!ok)throw new Error(why+' · '+id)}
  for(const n of nodes) {
    require(typeof n.id==='string'&&n.id&&n.kind&&!all.has(n.id),'Missing or duplicate ID',n.id);
    all.set(n.id,n);
    require(pairOk(n.name)&&(!n.definition||pairOk(n.definition)),'Bilingual text',n.id);
    const [base,anchor,extra]=n.route.split('/');
    require(routes.has(base)&&extra==null,'Unknown route',n.id);
    if(anchor!=null)require(
      anchor.startsWith('topic-')&&atlasIndex.find(t=>t.id===base)?.terms[+anchor.slice(6)-1]||
      exercises.some(e=>e.chapter===base&&'model-'+e.id===anchor),'Unknown anchor',n.id);
    if(n.quantitative)require(n.links.some(k=>k.startsWith('ref/')),'Missing quantitative source',n.id);
    if(n.unit!=null)require(allowedUnits.has(n.unit),'Unknown unit '+n.unit,n.id);
    if(n.kind==='result')require(n.level!=null&&n.unit&&n.quantitative,'Missing result fields',n.id);
    if(n.kind==='reference'){
      const p=n.paper;
      require(p&&(p.authors?.length||p.publisher)&&p.license&&p.url?.startsWith('https://')&&
        p.chapter&&p.accessed&&p.supportedClaims?.length&&p.dataScope&&p.limitations,'Incomplete reference',n.id);
    }
    if(n.level!=null)require(Number.isInteger(n.level)&&n.level>=0&&n.level<=4&&pairOk(n.scope)&&pairOk(n.validation)&&n.formula,'Incomplete model',n.id);
  }
  for(const n of nodes)for(const id of n.links){
    require(all.has(id)&&id!==n.id,'Broken edge '+id,n.id);
    linked.add(id);linked.add(n.id);
    if(n.output===id)require(n.unit===all.get(id).unit,'Output unit mismatch',n.id);
  }
  for(const n of nodes)require(linked.has(n.id),'Orphan',n.id);
  return all;
}

let pending;
export function graph(retry=false){
  if(!pending)pending=assemble(retry).catch(e=>{pending=null;throw e});
  return pending;
}
async function assemble(retry){
  const nodes=[];
  function add(kind,id,name,route,links=[],extra={}){
    nodes.push({kind,id,name,route,links:[...new Set(links)],...extra});
  }
  for(const t of topics.filter(t=>t.figure==='study'||t.figure==='atlas')){
    add('experiment',key(t.id),[t.title,t.en[0]],t.id,
      [t.id==='curriculum'?'atlas-1':'curriculum',...t.related].filter(id=>routes.has(id)&&
        topics.some(r=>r.id===id&&['atlas','study'].includes(r.figure))).map(key));
  }
  for(const p of papers){
    add('reference',cite(p.id),[p.title,p.title],'validation',[],
      {paper:p});
  }
  // The lookup needs the whole catalogue but never its presentation CSS.
  // Load at most four term files at once, retaining canonical order.
  const chapters=[];
  for(let i=0;i<atlasIndex.length;i+=4){
    const batch=atlasIndex.slice(i,i+4);
    chapters.push(...await Promise.all(batch.map(t=>loadChapter(t.id,retry,false))));
  }
  for(const [chapter,t] of atlasIndex.entries()){
    const items=chapters[chapter];
    items.forEach(({term,refs,mechanism},i)=>{
      const route=t.id+'/topic-'+(i+1);
      const id='term/'+route;
      add('term',id,term,route,[key(t.id),'definition/'+route,...refs.map(cite)]);
      add('definition','definition/'+route,term,route,[id],{definition:mechanism});
    });
  }
  const dimensions=new Set();
  function addUnit(u){
    if(!dimensions.has(u)){
      add('unit','unit/'+u,[u,u],'validation',[],{unit:u});
      dimensions.add(u);
    }
    return 'unit/'+u;
  }
  for(const e of exercises){
    const route=e.chapter+'/model-'+e.id,proof=proofs[e.id],title=proof.title;
    const output='y/'+e.id,input='x/'+e.id,y=e.yUnit||'1',x=e.xUnit||'1';
    add('formula','formula/'+e.id,title,route,[input,output,key(e.chapter),...e.refs.map(cite)],
      {formula:e.plain,output,unit:y,quantitative:true,
        level:evidenceLevel(e.id),
        scope:proof.assume,validation:proof.evidence});
    add('variable',input,[e.x,e.x],route,[addUnit(x)],{unit:x});
    add('variable',output,[e.lhs,e.lhs],route,[addUnit(y)],{unit:y});
    add('figure','plot/'+e.id,title,route,['formula/'+e.id]);
  }
  for(const item of catalog){
    const p=knowledge(item);
    add('phase',p.id,p.name,'phase-diagram',[...p.references.map(cite),'dataset/fe-c','chapter/thermodynamics'],
      {definition:p.thermodynamics,quantitative:true});
  }
  for(const id of mechanisms)add('failure','failure/'+id,dictionary.failures[id][0],'dossier',
    [cite(reference(id).id),key('continuity'),key('marine')],{definition:dictionary.failures[id][1]});
  for(const [id,name,refs] of [
    ['in625',['IN625 拉伸','IN625 tension'],['em-tension']],
    ['charpy',['冲击功','Charpy energy'],['em-impact']],
    ['isothermal',['等温转变','Isothermal transformation'],['em-ttt']],
    ['creep',['蠕变文献','Creep reference'],['em-creep']],
    ['uhcs',['显微图谱','Microscopy reference'],['em-metal']],
    ['fe-c',['铁碳教学坐标','Fe–C teaching coordinates'],['okamoto','diagram']],
    ['steel',['钢的热膨胀','Steel expansion'],['ep-heat']],
    ['sn',['腐蚀与疲劳','Corrosion and fatigue'],['ep-sn']],
    ['tension',['增材钢试样','Additive steel coupons'],['ep-am']],
    ['cct',['连续冷却测长','Cooling dilatometry'],['ep-cct']]])
    add('dataset','dataset/'+id,name,id==='fe-c'?'phase-diagram':'validation',
      [key('validation'),...refs.map(cite)],{quantitative:true});
  for(const o of outputs) {
    add('result','result/'+o.id,o.name,o.route,[...o.refs.map(cite),key(o.route),addUnit(o.unit)],
      {formula:o.formula,level:o.level,scope:o.scope,validation:o.validation,unit:o.unit,quantitative:true});
  }
  const risks={
    crank:['concentration','fatigue'],liner:['wear','corrosion'],ring:['interference','wear'],
    valve:['distortion','corrosion'],propeller:['casting','fatigue'],stern:['clearance','wear'],
    tube:['corrosion','crack'],pump:['corrosion','wear']
  };
  for(const c of components){
    add('part','part/sea-'+c.id,c.name,'marine',
      [key('marine'),'result/sea-'+c.id,...risks[c.id].map(k=>'failure/'+k)],{definition:c.purpose});
  }
  for(const [kind,id,zh,en,route,edges] of [
    ['material','steel','钢','Steel','atlas-8',['dataset/fe-c','chapter/grains','process/turn']],
    ['material','bronze','铜合金','Copper alloys','atlas-8',['chapter/marine','chapter/atlas-8']],
    ['process','turn','车削','Turning','atlas-10',['chapter/atlas-10','part/shaft']],
    ['process','heat','热处理','Heat treatment','atlas-6',['chapter/atlas-6','dataset/cct','material/steel']],
    ['part','shaft','传动轴','Drive shaft','continuity',['chapter/continuity','chapter/marine','failure/fatigue','failure/clearance']],
    ['part','bearing','轴承','Bearing','engineering',['chapter/continuity','part/shaft','failure/wear']]])
    add(kind,kind+'/'+id,[zh,en],route,edges);
  return checkGraph(nodes);
}
