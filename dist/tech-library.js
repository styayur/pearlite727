import {projectIndex} from './cohesion.js';
import {el,row,btn,grid,field,note,table,fmt,choose,fold} from './tech-ui.js';
import {materials,summary} from './tech-project.js';
import {cylinder,base,diameter} from './tech-geometry.js';
import {tr} from './tech-process-labels.js';
import {packProject,report,unpackProject,listProjects,loadProject} from './tech-archive.js';

export function mountLibrary(root,ctx){
  const {project:p,part,t,run,task}=ctx;
  const layout=el(root,'div',null,'tech-grid'),left=el(layout,'section'),right=el(layout,'section');
  el(left,'h2',t('新建毛坯','Prepare stock'));
  const g=grid(left);
  const name=field(g,t('工件名','Part name'),'stock-name','A'+String(p.parts.length+1).padStart(2,'0'),'text');
  const custom=part.material.id==='alloy'||materials.find(m=>m.id===part.material.id)?.composition.C!==part.material.composition.C;
  const choices=materials.map(m=>[m.id,ctx.materialName(m.id)]);
  if(custom)choices.unshift(['current',t('当前配方','Current recipe')+' · '+ctx.materialName(part.material.id,part.material.composition)]);
  const mat=choose(g,t('材料','Material'),'material',choices,custom?'current':part.material.id);
  const shape=choose(g,t('截面','Section'),'shape',[['round',t('圆棒','Round')],['pipe',t('管','Tube')],['block',t('板材','Plate')]],'round',refresh);
  const L=field(g,t('长度 mm','Length mm'),'length',80);
  const d=field(g,t('外径或板厚 mm','OD or thickness mm'),'diameter',30);
  const w=field(g,t('板宽 mm','Width mm'),'width',35);
  const b=field(g,t('内径 mm','Bore mm'),'bore',12);
  function refresh(){w.parentElement.hidden=shape.value!=='block';b.parentElement.hidden=shape.value!=='pipe'}
  refresh();
  const actions=row(left);
  btn(actions,'stock',t('取料并设计','Create and design'),()=>ctx.attempt(()=>{
    const actual=shape.value==='block'?base(+L.value,+w.value,+d.value):cylinder(+d.value,+L.value,shape.value==='pipe'?+b.value:0);
    if(run('create',{name:name.value.trim(),actual,design:actual,material:mat.value==='current'?part.material:materials.find(v=>v.id===mat.value)}))ctx.go('design');
  }),true);
  btn(actions,'copy',t('从当前工件分支','Branch current part'),()=>run('branch',{name:name.value.trim()}));
  btn(actions,'to-thalassa',t('发送工程副本到轮机实验','Send project copy to Thalassa'),()=>ctx.attempt(async()=>{
    const {copyForThalassa}=await import('./workpiece-copy.js');
    copyForThalassa(p,ctx.lang);
  }));
  el(left,'h3',t('台面现场','Sandbox scene'));
  const transfer=row(left);
  btn(transfer,'to-sandbox',t('预览并返回台面','Preview on Sandbox'),()=>ctx.attempt(async()=>{
    const {sendToBench}=await import('./transfer-view.js');
    sendToBench(p,part,t,ctx.lang);
  }));
  note(left,t('选择现场 JSON 或工件副本，核对尺寸和表面后再复制。原件不变。','Select a scene or workpiece JSON. Review the shape and surface before copying. The original stays in place.'));

  const legacy=el(el(left,'label',t('选择旧存档','Choose scene')),'input');
  legacy.type='file';legacy.accept='.json';legacy.id='scene-file';
  const imported=el(left,'div');
  legacy.onchange=()=>ctx.attempt(async()=>{
    imported.replaceChildren();
    const f=legacy.files[0];legacy.value='';if(!f)return;
    const {decodeScene,maxSaveBytes}=await import('./storage.js');
    if(f.size>maxSaveBytes)throw Error(t('文件超出上限','Scene too large'));
    const {previewBench,previewPacketFile}=await import('./transfer-view.js');
    const raw=await f.text(),envelope=JSON.parse(raw);
    if(envelope?.type==='workpiece'){
      await previewPacketFile(raw,t,spec=>run('create',spec));return;
    }
    const scene=decodeScene(raw);
    for(const item of scene.items){
      if(item.kind!=='stock'||item.parent||item.fixture||item.thermal?.solidFraction!==1||item.thermal.process)continue;
      const r=row(imported);
      btn(r,'scene-copy',t('预览','Preview')+' · '+item.id+' '+item.name,()=>ctx.attempt(()=>previewBench(item,t,spec=>run('create',spec))));
    }
    if(!imported.childElementCount)note(imported,t('没有可用的固态毛坯','No suitable solid stock'));
  });
  el(right,'h2',p.name);
  const tools=row(right);
  const title=field(tools,t('项目名','Project name'),'project',p.name,'text');
  btn(tools,'name',t('更名','Rename'),()=>run('rename',{name:title.value}));
  const acts=row(right);
  btn(acts,'export',t('导出工程 ZIP','Export project ZIP'),()=>task(async opt=>{
    const blob=await packProject(p,opt);
    ctx.download('Technē-'+p.id+'.zip',blob);
  }),true);
  btn(acts,'report',t('报告 JSON','Report JSON'),()=>ctx.download('Technē-'+p.id+'.json',JSON.stringify(report(p),null,2),'application/json'));
  btn(acts,'fork',t('项目分支','Fork project'),()=>ctx.fork());
  btn(acts,'new',t('新项目','New project'),ctx.newProject);
  note(right,t('工程包包含全部工件、工艺、署名、所附的研究记录和 Python 复算示例。分享前核对敏感数据。','The archive includes identities, processes, attached studies and a Python example. Review sensitive data before sharing.'));
  const file=el(el(right,'label',t('导入副本 · ZIP ≤ 48 MiB','Import a copy · ZIP ≤ 48 MiB')),'input');
  file.type='file';file.accept='.zip';file.id='project-file';
  file.onchange=()=>{const blob=file.files[0];file.value='';if(blob)task(async opt=>{
    const data=await unpackProject(blob,opt);
    if(confirm(t('已核对清单。创建独立工程副本？','Manifest verified. Create an independent project?')+' '+data.name))ctx.open(data);
  })};
  const audit=fold(right,t('项目谱系与试样','Project lineage and specimens'),false);
  note(audit,p.id+(p.parent?' ← '+p.parent:''));
  const passport=table(audit,[t('工件','Part'),t('图纸','Drawings'),t('试样','Specimens'),t('实验','Experiments')]);
  const index=projectIndex(p);
  for(const [i,item] of index.workpieces.entries()){
    const studies=index.analyses.filter(r=>item.studies.includes(r.study));
    const cells=passport('',item.drawings.length,new Set(studies.map(r=>r.specimen).filter(Boolean)).size,
      new Set(studies.flatMap(r=>r.experiments.map(x=>x.id)).filter(Boolean)).size);
    btn(cells[0],'passport',p.parts[i].name+' · r'+item.revision,()=>ctx.detail(p.parts[i].name,{item,studies}));
  }
  btn(row(audit),'index',t('下载关联索引','Download index'),()=>ctx.download('Index-'+p.id+'.json',JSON.stringify(index,null,2),'application/json'));
  note(audit,t('工件分支继承选定版本。实验续做会保留原档并生成新项目，索引保留两次结果。','A part branch inherits the selected revision. Continuing a study makes a new project. The index tracks both results.'));
  const saved=el(right,'div');
  el(saved,'h3',t('此浏览器中的工程','Saved in this browser'));
  const load=(id,previous=false)=>ctx.attempt(async()=>{
    const result=await loadProject(id,previous);
    if(ctx.open(result.project,result.hash,false)&&result.recovered)ctx.notice(t('已用上一次存档恢复副本。','Restored the previous snapshot as a copy.'));
  });
  listProjects().then(entries=>{
    if(!entries.length)note(saved,t('按保存保留现场和前一份快照。','Save to retain this project and its previous snapshot.'));
    for(const item of entries){
      const r=row(saved);btn(r,'open',item.name+' · '+item.updated.slice(0,16).replace('T',' '),()=>load(item.id));
      if(item.previous)btn(r,'previous',t('上次快照','Previous snapshot'),()=>load(item.id,true));
    }
  }).catch(e=>note(saved,e.message));
  el(root,'h3',t('工件库与方案对照','Part library and comparisons'));
  const add=table(root,[t('工件','Part'),t('材料','Material'),'L mm',t('余重 g','Mass g'),t('去除 g','Removed g'),t('利用率','Yield'),t('工序','Steps'),t('计时 s','Timed s'),t('有效检验','Current checks')],true);
  for(const a of p.parts){
    const m=summary(a);
    const cells=add('',ctx.materialName(a.material.id,a.material.composition),fmt(a.actual.length),fmt(a.mass),fmt(a.chips),fmt(100*m.utilization,1)+'%',m.operations,fmt(m.seconds,1),a.measurements.filter(r=>!r.stale).length);
    btn(cells[0],'pick',a.name,()=>{run('select',{id:a.id});ctx.go('record')});
    if(a.id===p.active)cells[0].parentElement.dataset.active='';
  }
  note(root,t('计时只覆盖已建模工序。铸造或沉积会重置制坯质量基准。','Time includes modelled steps only. Casting and deposition restart the mass balance.'));
}

export function mountRoute(root,ctx){
  const {t,project:p,run}=ctx;
  const d=fold(root,t('加工路线','Process route')+' · '+p.route.length,p.route.length>0);
  p.route.forEach((op,i)=>{
    const r=el(d,'div',null,'tech-route');
    btn(r,'step-info',(i+1)+' · '+tr(t,op.type)+(op.diameter?' Ø '+fmt(op.diameter):''),()=>ctx.detail(tr(t,op.type),op));
    btn(r,'up','↑',()=>{const ops=p.route.slice();ops.splice(i-1,0,...ops.splice(i,1));run('route',{ops})}).disabled=i===0;
    btn(r,'remove',t('移除','Remove'),()=>run('route',{ops:p.route.filter((s,j)=>i!==j)}));
  });
  const a=row(d);
  if(p.route.length){
    btn(a,'execute',t('整组执行','Run all'),ctx.execute,true);
    const title=field(a,t('收藏名','Route name'),'route-name',p.route.map(op=>tr(t,op.type)).join(' · ').slice(0,50),'text');
    btn(a,'favourite',t('收藏','Save route'),()=>run('saveRoute',{name:title.value.trim()}));
    btn(a,'clear',t('清空队列','Clear queue'),()=>run('route',{ops:[]}));
  }
  for(const r of p.routes)btn(a,'route-load',r.name,()=>run('route',{ops:r.ops}));
  note(d,t('参数按加入时记录。执行时逐步检查，失败或取消撤回整组。','Each step keeps its settings. Failure or cancellation rolls back the entire batch.'));
}
const events={stock:['毛坯','Stock'],study:['研究','Study'],branch:['分支','Branch'],design:['图纸','Drawing'],assemble:['装配','Assembly'],
  measure:['测量','Measure'],detach:['拆卸','Detach'],service:['服役','Service']};
export function mountRecord(root,ctx){
  const {t,part:a,project:p,run}=ctx;
  el(root,'h2',a.name+' · '+t('工件履历','Part history'));
  note(root,a.id+' · '+(a.parent?t('分自','Parent')+' '+a.parent.id+' #'+(a.parent.index+1):a.source?.kind??t('用户输入','User input')));
  const r=row(root);
  btn(r,'state',t('材料与来源','Material and source'),()=>ctx.detail(a.name,{material:a.material,source:a.source,structure:a.structure,defects:a.defects,thermal:a.thermal}));
  btn(r,'part-report',t('报告 JSON','Report JSON'),()=>ctx.download(a.id+'.json',JSON.stringify(report(p,[a]),null,2),'application/json'));
  const add=table(root,[t('操作','Operation'),t('工件 g','Mass g'),t('去除 g','Removed g'),t('状态','State'),t('分支','Branch')]);
  a.history.forEach((h,index)=>{
    const cells=add('',fmt(h.state?.mass),fmt(h.output?.chipMass),
      h.output?.pass===false?t('不合格','Fail'):h.output?.phase?tr(t,h.output.phase):'r'+h.revision,'');
    const name=h.action==='process'?tr(t,h.op.type):events[h.action]?t(...events[h.action]):h.action;
    btn(cells[0],'step-info',String(index+1)+' · '+name,()=>ctx.detail(name,h));
    btn(cells[4],'branch-at','↗',()=>run('branch',{index})).setAttribute('aria-label',t('从此分支','Branch here')+' '+(index+1));
  });
  note(root,t('分支继承当时的实体与材料。检验和装配仍归原件。','A branch inherits that physical state. Inspections and joints stay with the original.'));
  const host=ctx.adjacent;
  if(a.measurements.length){
    const checks=table(host,[t('模拟检验','Simulated'),t('真值 mm','True mm'),t('示值 mm','Reading mm'),t('状态','Status')]);
    for(const q of a.measurements.slice().reverse()){
      const cells=checks(q.type,fmt(q.truth,6),fmt(q.value,6),q.stale?t('已失效','Stale'):q.pass?t('通过','Pass'):t('超差','Reject'));
      if(q.stale||!q.pass)cells[3].className='tech-risk';
    }
  }
  el(root,'h3',t('图纸与实物','Drawing and actual profile'));
  if(!a.actual.block&&!a.design.block){
    const compare=table(root,['x mm',t('目标外径','Target OD'),t('实际外径','Actual OD'),t('孔径','Bore')]);
    for(const s of a.actual.sections){
      const x=(s.x0+s.x1)/2;
      compare(fmt(x),x<=a.design.length?fmt(diameter(a.design,x)):'—',fmt(diameter(a.actual,x)),fmt(diameter(a.actual,x,true)));
    }
  }
  for(const q of p.assemblies.filter(z=>z.partId===a.id||z.mateId===a.id))
    btn(row(root),'fit-record',q.type+' · '+(q.stale?t('已失效','Stale'):q.pass?'✓':'×'),()=>ctx.detail(q.type,q));
}
