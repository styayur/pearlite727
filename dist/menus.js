import {mode as languageMode,pair} from './i18n.js';
import {copyForResearch} from './workpiece-copy.js';
import {eligible} from './ledger.js';
import {routes,studies,optionsFor,formingState,thermalPath} from './processing.js';
import {migrate,save,load,backup,clearScenes} from './browser-save.js';
import { castingMolds } from './casting.js';
import { presets, constituents, supportsQuench } from './materials.js';
import { mass } from './contact.js';
import { byId, shapes, freshScene } from './workshop.js';
import { decodeScene,encodeScene,maxSaveBytes,download,decodeRecipe,encodeRecipe } from './storage.js';
import { button, choices, el, field, numeric, select } from './popover.js';
import { microFeatures, fieldIdentity } from './metallogenesis.js';
import { isReference, holdCurves, noTransformation, playbackChoices, fractionOf, displaySeconds, referenceInfo, steelSummary, dataIdentity } from './kinetics.js';
import { isIronCarbon } from './material-recipes.js';
import { batchOf, elementMasses } from './material-flow.js';
import { containerSpec } from './containers.js';

const shapeNames={block:'块',rod:'方棒',sheet:'片'};
const label=p=>p.name+' · '+p.id;
const modes={heat:'加热',slow:'缓冷',quench:'淬火',temper:'回火'};
export function createMenus(ctx) {
  const {world,pop,act,close,note,guide,redraw,bench}=ctx;
  const scene=()=>world.scene;
  const item=id=>byId(scene(),id);
  const material=id=>{const p=item(id);return p.container?batchOf(p):p};
  const free=()=>scene().items.filter(p=>!p.parent&&!p.stored);
  const list=(title,rows,help,context)=>pop.show(choices(rows),title,context,help);
  const done=(fn,msg)=>{fn();close();redraw();if(msg)note(msg)};
  migrate().then(changed=>{if(changed)note('旧现场已迁移并验证，原副本已保留')},e=>note(e.message));
  function restore(read,message) {
    return guarded(async()=>{
      const layer=pop.layer;
      note('正在读取现场…');
      const snapshot=await read();
      if(pop.layer===layer && !pop.host.inert && ensure())
        done(()=>{world.restore(snapshot);ctx.rebuild()},message);
    });
  }
  let ground=[0,0];
  function binding(id=null,part=null,feature=null) {
    const root=item(id);
    return {scene:scene(),id,part,feature,root,subject:part?item(part):root,stored:root?.stored};
  }
  function valid(c) {
    if(!c || c.scene!==scene())return false;
    if(c.id===null)return true;
    const root=item(c.id),p=c.part?item(c.part):root;
    return root && root===c.root && !root.parent && root.stored===c.stored && p && p===c.subject &&
      (!c.part || (root.parts.includes(c.part) && p.parent===root.id)) &&
      (!c.feature || microFeatures(p).some(f=>f.id===c.feature));
  }
  function ensure(c=pop.layer?.context) {
    if(valid(c) && (!pop.open || pop.layer.context===c || valid(pop.layer.context)))return true;
    close();note('所选物品或组织已变化，请重新选择');return false;
  }
  pop.onLayer=c=>{
    if(!ensure(c))return false;
    bench.highlight(c.id?{id:c.id,part:c.part,feature:c.feature}:null);return true;
  };
  for(const event of ['click','submit'])pop.host.addEventListener(event,e=>{
    if(!ensure(pop.contextFor(e.target))) {e.preventDefault();e.stopImmediatePropagation()}
  },true);
  function guarded(fn) {
    return async (...args)=>{
      const layer=pop.layer;
      layer?.pane.querySelector('.error')?.remove();
      try {await fn(...args)}
      catch(e) {
        if(layer && layer===pop.layer)pop.error(e.message);
        else note(e.message);
      }
    };
  }
  function form(title,help) {
    const f=el('form');f.dataset.help=help;
    return {f,submit(label,fn) {
      const b=el('button',label,{type:'submit',className:'apply'});b.dataset.help=help;f.append(b);
      f.onsubmit=e=>{e.preventDefault();guarded(fn)()};pop.show(f,title);
    }};
  }
  function pickFile(key,fn) {
    const f=form(key==='recipe'?'导入材料配方':'导入台面',key);
    const input=field(f.f,'选择 JSON 文件',el('input','',{type:'file',accept:'.json,application/json',required:true}));
    f.submit('读取',async()=>{
      const file=input.files[0];if(!file||file.size>maxSaveBytes) throw Error('请选择 '+(maxSaveBytes/1000000)+' MB 以内的 JSON 文件');
      const layer=pop.layer,text=await file.text();
      if(pop.layer===layer && !pop.host.inert && ensure())await fn(text);
    });
  }
  function makeShape(existing=null,mix=null) {
    const f=form(existing?'等体积造型':'取出材料',existing?'shape':'create');
    let material,carbon;
    if(!existing) {
      material=field(f.f,'材料',select(presets.map(p=>[p.id,p.name]),mix?.id==='alloy'?'medium':mix?.id??'medium'));
      carbon=field(f.f,'碳含量（wt%）',numeric(.45,0,6.67));
      function update() {
        const p=presets.find(p=>p.id===material.value);
        carbon.parentElement.hidden=p.family!=='steel';
        carbon.disabled=p.family!=='steel';carbon.value=p.carbon??0;
      }
      material.onchange=update;update();if(mix?.carbon!=null)carbon.value=mix.carbon;
    }
    const shape=field(f.f,'基础形状',select(Object.entries(shapeNames),existing?.shape??'block'));
    const d=el('div','',{className:'dimension'});f.f.append(d);
    const dims=['长','高','宽'].map((n,i)=>field(d,n+(existing?'（比例）':' cm'),numeric(shapes[shape.value][i],.4,18)));
    shape.onchange=()=>dims.forEach((input,i)=>input.value=shapes[shape.value][i]);
    if(existing) f.f.append(el('p','按比例重新分配尺寸，保留材料体积与原有压痕。'));
    else f.f.append(el('p','自由轨道使用二元铁碳配方；实验参考钢为独立轨道。'));
    f.submit(existing?'应用造型':'取到台面',()=>act(existing?'shape':'create',{id:existing?.id,shape:shape.value,size:dims.map(d=>d.valueAsNumber),
      material:material?.value,carbon:carbon&&!carbon.disabled?carbon.valueAsNumber:undefined,position:ground}));
    if(!existing) {
      const supply=el('button','另取实验参考钢 MC-2-2（含实测贝氏体等温曲线）',{type:'button'});
      supply.onclick=()=>act('supply',{kind:'reference',position:ground});
      f.f.append(supply);
    }
  }
  function kineticsMenu(id) {
    const p=material(id),k=p.kinetics;
    const rows=[];
    if(k.phase==='austenitized')rows.push(['开始等温保温','kinetics',()=>holdForm(id),binding(id)]);
    if(k.phase==='holding')rows.push(['暂停保温','kinetics',()=>act('kinetics',{id,op:'pause'}),binding(id)]);
    if(k.phase==='paused')rows.push(['继续保温','kinetics',()=>act('kinetics',{id,op:'resume'}),binding(id)]);
    if(['holding','paused'].includes(k.phase))rows.push(['终止保温','kinetics',()=>act('kinetics',{id,op:'stop'}),binding(id)]);
    rows.push(['实验曲线与数据','kinetics',()=>guide('kinetics',p),binding(id)]);
    list('等温贝氏体处理',rows,'kinetics',binding(id));
  }
  function holdForm(id) {
    const f=form('等温保温','kinetics');
    const options=[...holdCurves.map(c=>[c.temperature,`${c.temperature} °C · 末段 ${(c.fMaxObserved*100).toFixed(0)}% · 约 ${Math.round(c.durationSeconds/60)} min`]),
      [noTransformation.temperature,`${noTransformation.temperature} °C · 未转变对照 · 约 ${Math.round(noTransformation.durationSeconds/60)} min`]];
    const T=field(f.f,'等温温度（实测温点）',select(options,475));
    const rate=field(f.f,'回放倍率（实验时间加速）',select(playbackChoices.map(v=>[v,v+' 倍']),30));
    f.f.append(el('p','保温沿实测曲线推进真实实验秒。540 °C 为实测未转变对照：在记录条件与实验时长内未观察到转变。'));
    f.submit('开始保温',()=>act('kinetics',{id,op:'hold',temperature:Number(T.value),playback:Number(rate.value)}));
  }
  function heat(id,mode) {
    const p=material(id),f=form(modes[mode],mode);
    const target=field(f.f,'目标温度（°C）',numeric(mode==='temper'?500:mode==='heat'?Math.max(850,Math.ceil(p.thermal.temperature)):20,mode==='temper'?350:20,mode==='temper'?650:1600));
    let cooling,nucleation,treatment;
    if(mode==='slow'||mode==='quench') {
      cooling=field(f.f,'相对散热强度',numeric(mode==='quench'?4:1,.25,4));
      if(p.recipe.carbon===0) {
        nucleation=field(f.f,'形核条件',select([['heterogeneous','异质形核'],['homogeneous','均质形核']]));
        treatment=field(f.f,'孕育处理',select([['none','无'],['inoculation','加入有效形核位置']]));
        treatment.onchange=()=>{if(treatment.value==='inoculation')nucleation.value='heterogeneous';nucleation.disabled=treatment.value==='inoculation'};
      }
    }
    f.submit('开始'+modes[mode],()=>act(mode,{id,options:{target:target.valueAsNumber,cooling:cooling?.valueAsNumber,nucleation:nucleation?.value,treatment:treatment?.value}}));
  }
  function thermalMenu(id) {
    const p=material(id);
    const keys=['heat','slow',...(supportsQuench(p.recipe)?['quench','temper']:[])];
    list('热处理',keys.map(k=>[modes[k],k,()=>heat(id,k)]),'process');
  }
  function selectItem(title,items,key,fn) {
    if(!items.length) {note('没有符合条件的物品');return}
    list(title,items.map(p=>[label(p),key,()=>fn(item(p.id)),binding(p.id)]),key);
  }
  function partsMenu(root) {
    const parts=root.parts.map(item);
    const candidates=free().filter(p=>p.kind==='stock');
    const rows=parts.map((p,i)=>[(i?'柄 · ':'锤头 · ')+label(p),'inspect',()=>objectMenu(root.id,p.id,true),binding(root.id,p.id)]);
    rows.push(['替换锤头','replace',()=>selectItem('选择新锤头',candidates,'replace',p=>act('replace',{id:root.id,index:0,other:p.id}))],
      ['替换柄','replace',()=>selectItem('选择新柄',candidates,'replace',p=>act('replace',{id:root.id,index:1,other:p.id}))],
      ['拆卸','disassemble',()=>act('disassemble',{id:root.id})]);
    list('锤与部件',rows,'assemble',binding(root.id));
  }
  function craft(p) {
    const rows=[['快速造型','shape',()=>makeShape(p)],['制成压头','punch',()=>act('punch',{id:p.id})],
      ['切开','cut',()=>{
        const f=form('切开','cut'),r=field(f.f,'沿长度分切（%）',numeric(50,10,90,1));
        f.submit('分成两件',()=>act('cut',{id:p.id,fraction:r.valueAsNumber/100}));
      }]];
    if(!p.fixture)rows.unshift(['放到弯折支承','support',()=>selectItem('选择弯折支承',free().filter(w=>w.fixture==='support'),'support',q=>act('support',{id:p.id,other:q.id}))]);
    if(p.kind==='stock'&&!p.fixture)rows.push(['装配锤柄','assemble',()=>selectItem('选择柄 · 当前材料作锤头',free().filter(w=>w.id!==p.id&&w.kind==='stock'&&!w.fixture),'assemble',q=>act('assemble',{id:p.id,other:q.id}))]);
    list('成形与装配',rows,'shape');
  }
  function curve(p) {
    const c=el('div','',{className:'content'}),sample=structuredClone(p),rows=sample.thermal.history;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 260 108');svg.setAttribute('width','260');svg.style.maxWidth='100%';svg.setAttribute('aria-label','当前物品的温度历史');
    const path=document.createElementNS(svg.namespaceURI,'polyline'), dot=document.createElementNS(svg.namespaceURI,'circle');
    const x=i=>8+i*244/Math.max(1,rows.length-1),y=t=>100-92*t/1600;
    path.setAttribute('points',rows.map((r,i)=>x(i)+','+y(r.T)).join(' '));path.setAttribute('fill','none');path.setAttribute('stroke','#446d62');path.setAttribute('stroke-width','2');svg.append(path,dot);
    const desc=el('p'),i=numeric(rows.length-1,0,rows.length-1,1);i.type='range';
    const update=()=>{const n=i.valueAsNumber,r=rows[n];desc.textContent='模型步 '+r.t+' · '+r.T.toFixed(1)+' °C · '+(r.solidFraction==null?'固相比例未定':'固相 '+(100*r.solidFraction).toFixed(0)+'%')+(r.tau!=null?' · τ '+r.tau.toFixed(2):'');dot.setAttribute('cx',x(n));dot.setAttribute('cy',y(r.T));dot.setAttribute('r',4);dot.setAttribute('fill','#994c33')};
    i.oninput=update;svg.onclick=e=>{const r=svg.getBoundingClientRect();i.value=Math.round(Math.max(0,Math.min(1,((e.clientX-r.left)/r.width*260-8)/244))*(rows.length-1));update()};
    c.dataset.help='curve';
    c.append(svg);field(c,'按模型步回看温度（纵轴 0–1600 °C）',i);c.append(desc,button('读懂这条曲线','curve',()=>guide('curve',sample,i.valueAsNumber)));update();
    pop.show(c,'物品热历史',{...pop.layer.context,sample,sampleIndex:()=>i.valueAsNumber});
  }
  function inspect(p) {
    const c=el('div','',{className:'content'}), dl=el('dl');
    const pairs=[['物品',label(p)],['质量',mass(scene(),p).toFixed(2)+' g']];
    if(p.container) {
      const spec=containerSpec(p.container.kind),batch=batchOf(p);
      pairs.push(['容器约定',spec.material+' · 最高 '+spec.maxTemperature+' °C'],
        ['空腔',spec.cavity.join(' × ')+' cm · '+spec.capacity+' cm³'],['容器自重',spec.ownMass.toFixed(2)+' g']);
      if(batch)pairs.push(['批次',batch.id],['物料质量',batch.flow.mass.toFixed(6)+' g'],
        ['温度',batch.thermal.temperature.toFixed(1)+' °C'],
        ['配方',batch.recipe.carbon==null?batch.recipe.name:batch.recipe.carbon+' wt%C'],
        ['固相',batch.thermal.solidFraction==null?'固相比例未定':(100*batch.thermal.solidFraction).toFixed(1)+'%'],
        ['材料空间',fieldIdentity(batch)],['来源',batch.flow.sources.map(s=>s.item+' / '+s.field+' · '+s.mass.toFixed(4)+' g').join('；')]);
      const elements=batch && elementMasses(batch.recipe,batch.flow.mass);
      if(elements)pairs.push(['铁 / 碳质量',`${elements.iron.toFixed(6)} / ${elements.carbon.toFixed(6)} g`]);
      if(batch?.flow.alloy)pairs.push(['混合模型','完全液态均匀混合 · 归一化焓守恒 · 教学示意']);
    }
    if(isReference(p)) {
      const k=p.kinetics, frac=fractionOf(p), seconds=displaySeconds(p);
      const phaseText={austenitized:'奥氏体化 · 待处理',holding:'等温保温中',paused:'保温已暂停',ended:'到达实测终点',stopped:'保温已终止'}[k.phase];
      pairs.push(['实验钢种',referenceInfo.name],['成分（实测）',steelSummary()],
        ['奥氏体化',`${referenceInfo.austenitizationC} °C × ${referenceInfo.austenitizationSeconds} s · 晶粒 ${referenceInfo.priorAusteniteGrainSizeUm} µm`],
        ['长度 × 高 × 宽',p.size.map(n=>n.toFixed(2)).join(' × ')+' cm'],
        ['质量',mass(scene(),p).toFixed(2)+' g · 密度按 7.8 近似（数据集未给密度）'],
        ['处理状态',phaseText],
        ['等温温度',k.holdT===null?'未选择':k.holdT+' °C'],
        ['实验时间',seconds===null?'—':seconds.toFixed(1)+' s（实测秒）'],
        ['贝氏体分数',(frac*100).toFixed(1)+'% · measured（第三方）'],
        ['回放倍率',k.playback+' 倍'],['数据身份',dataIdentity()]);
    }
    else if(p.thermal) pairs.push([p.plastic?'参考长度 × 高 × 宽':'长度 × 高 × 宽',p.size.map(n=>n.toFixed(2)).join(' × ')+' cm'],['温度',p.thermal.temperature.toFixed(1)+' °C'],
      ['配方',p.recipe.carbon==null?p.recipe.name:p.recipe.carbon+' wt%C'],['内部示意',constituents(p).map(f=>f.name).join('、')],['接触印记',String(p.marks.length)]);
    else pairs.push(['部件',p.parts.map(i=>label(item(i))).join(' + ')]);
    if(p.plastic)pairs.push(['当前主轴尺寸',p.size.map((x,i)=>(x*p.plastic.scale[i]).toFixed(2)).join(' × ')+' cm'],['塑变模型','教学示意 · '+p.plastic.version],['已提交塑变',String(p.plastic.revision)],['参考材料',p.plastic.ancestor]);
    if(p.micro)pairs.push(['材料空间',fieldIdentity(p)],['组织初始化',p.micro.initialization==='legacy-unknown'?'旧档示意初始化，既往组织未知':p.micro.initialization==='solidification'?'重凝固代次':'取材示意初始化']);
    if(p.origin)pairs.push(['源件',p.origin]);
    if(p.provenance)pairs.push(['铸造批次',p.provenance.batch],
      ['来源',p.provenance.sources.map(s=>s.item+' / '+s.field+' · '+s.mass.toFixed(4)+' g').join('；')]);
    for(const [k,v] of pairs)dl.append(el('dt',k),el('dd',v));
    if(p.thermal&&!p.fixture) {
      const work=formingState(p);
      if(p.thermal.process?.cycle)work.unshift(routes[p.thermal.process.cycle.op]);
      dl.append(el('dt','加工状态示意'),el('dd',work.join(' · ')));
    }
    const log=el('ol');p.history.slice(-5).forEach(e=>log.append(el('li',e.action+' '+e.detail)));
    c.append(dl,log);
    c.append(button('放大观察','inspect',()=>done(()=>bench.focus(p.id))));
    if(isReference(p))c.append(button('实验曲线与数据','kinetics',()=>guide('kinetics',p)));
    else if(p.thermal)c.append(button('热过程曲线','curve',()=>curve(p)),button('导出配方','recipe',()=>download(p.id+'-recipe.json',encodeRecipe(p.recipe))),
      button('按此配方取材','recipe',()=>makeShape(null,p.recipe)));
    const specimen = p.container ? batchOf(p) : p;
    if(specimen?.recipe && isIronCarbon(specimen.recipe) && !isReference(specimen))
      c.append(button('铁碳相图','phase',()=>guide('phase',specimen)));
    if(p.recipe && supportsQuench(p.recipe)) c.append(button('对照 C45 资料','hardness',guarded(async()=>{
      const layer=pop.layer,{MATERIALS}=await import('./data.js');
      if(pop.layer!==layer || pop.host.inert || !ensure())return;
      const body=el('div','',{className:'content'});
      body.append(el('p','Ovako 047A 圆棒，名义直径 20 mm。以下为厂家资料；现场二元配方的硬度未作定量预测。'));
      for(const row of Object.values(MATERIALS)) {
        body.append(el('h4',row.name),el('p',row.dimension+'；屈服下限 '+row.yieldMin+' MPa；硬度 '+[...new Set(row.hardness)].join('–')+' HB（'+row.hardnessKind+'）。'));
      }
      body.append(el('a','Ovako C45 资料页',{href:MATERIALS.normalized.sourceUrl,target:'_blank',rel:'noreferrer'}));
      pop.show(body,'状态与硬度',pop.layer.context,'hardness');
    })));
    c.append(button('阅读解释','inspect',()=>guide('inspect',p)));
    pop.show(c,'查看',pop.layer.context,'inspect');
  }
  function pourAmount(source,target) {
    const f=form('浇注质量','foundry');
    const amount=field(f.f,'浇注量',select([['all','全部余量'],['mass','指定质量']],'all'));
    const grams=field(f.f,'浇注质量（g）',numeric(batchOf(item(source)).flow.mass,.001,100000));
    grams.disabled=true;grams.parentElement.hidden=true;
    amount.onchange=()=>{grams.disabled=amount.value!=='mass';grams.parentElement.hidden=grams.disabled};
    f.submit('开始浇注',()=>ctx.pour(source,target,grams.disabled?null:grams.valueAsNumber));
  }
  function objectMenu(rootId,id,sub=false,feature=null) {
    const p=item(id),root=item(rootId);
    const context=binding(rootId,id===rootId?null:id,feature),assembly=binding(rootId);
    const rows=[];
    if(!sub || !p.parent) {
      const held=scene().held===rootId;
      rows.push([held?'放下':'拿起',held?'drop':'take',()=>act(held?'drop':'take',{id:rootId}),assembly]);
      if(held)rows.push(['调整拿持姿态','rotate',()=>list('调整拿持姿态',[
        ['水平转动','rotate',()=>ctx.turn('y',Math.PI/6)],['翻转','rotate',()=>ctx.turn('x',Math.PI/6)],
        ['抬高','take',()=>{ctx.lift(1.5);close()}],['降低','drop',()=>{ctx.lift(-1.5);close()}]],'take',assembly)]);
      if(root.parts.length)rows.push(['锤与部件','assemble',()=>partsMenu(root),assembly]);
      else if(!p.container && !p.transfer && !isReference(p))rows.push(['成形与装配','shape',()=>craft(p)]);
      if(['hammer','punch'].includes(root.kind)) rows.push(['加工方式','plasticity',()=>list('加工方式',[
        ['局部接触','plasticity',()=>act('workMode',{id:rootId,mode:'contact'})],
        ['压扁','press',()=>act('workMode',{id:rootId,mode:'press'})],
        ['支承弯折','bend',()=>act('workMode',{id:rootId,mode:'bend'})]
      ],'plasticity',assembly)]);
    }
    if(p.transfer){
      rows.unshift([pair('工件预览与加工','Inspect and process'),'dossier',guarded(async()=>{
        const {manageTransfer}=await import('./transfer-view.js');
        if(ensure(context))manageTransfer(ctx,id,pair,languageMode);
      })]);
      rows.push(['复制到制造工坊','dossier',guarded(async()=>{
        const {toWorkshop}=await import('./transfer-view.js');if(ensure(context))toWorkshop(p,pair,languageMode);
      })],['收起','store',()=>act('store',{id})],['复制','copy',()=>act('copy',{id})],
        ['回收原件（含部件）','recycle',()=>act('recycle',{id})],['台面','scene',()=>sceneMenu(true),binding()]);
      pop.show(choices(rows),label(p),context);return;
    }
    if(p.container) {
      const batch=batchOf(p);
      if(!batch)rows.push(['装入材料','foundry',()=>selectItem('选择可装入空腔的材料',
        free().filter(q=>q.thermal&&!q.fixture&&!q.parts.length),'foundry',q=>act('load',{id,other:q.id}))]);
      if(batch)rows.push(
        ['浇注到…','foundry',()=>selectItem('选择接收容器',
          free().filter(q=>q.container&&q.id!==id),'foundry',q=>pourAmount(id,q.id))],
        ['批次热处理','process',()=>thermalMenu(id)],
        ['观察批次内部','metallogenesis',()=>ctx.observeMicro(id)],
        ['批次热过程曲线','curve',()=>curve(batch)],
        ['脱模','foundry',()=>act('demold',{id})]);
    }
    if(p.thermal && !p.parent && p.thermal.solidFraction===0) rows.push(['浇入模具','cast',()=>list('选择整批浇入的模具',
      Object.entries(castingMolds).map(([key,m])=>[m.name+' · '+m.length+' × '+m.width+' × '+m.depth+' cm','cast',()=>act('cast',{id,mold:key})]),'cast')]);
    if(scene().section===id)rows.push(['改变剖视方向','section',()=>list('剖视方向',[
      ['沿长度正向','x'],['沿长度反向','-x'],['沿宽度正向','z'],['沿宽度反向','-z']
    ].map(([label,axis])=>[label,'section',()=>done(()=>bench.setSectionAxis(axis))]),'section')]);
    if(isReference(p)&&!p.parent)rows.push(['等温贝氏体处理','kinetics',()=>kineticsMenu(id),binding(id)]);
    else if(p.thermal&&!p.fixture)rows.push(['热处理','process',()=>thermalMenu(id)]);
    if(eligible(p))rows.push(['试样对照','notebook',()=>ctx.compare(p.id)]);
    if(eligible(p))rows.push(['工件履历与实验报告','dossier',()=>guide('dossier',p)]);
    if(eligible(p)&&p.recipe&&p.thermal?.solidFraction===1&&!p.thermal.process)
      rows.push(['复制到制造工坊','dossier',guarded(async()=>{
        const {toWorkshop}=await import('./transfer-view.js');if(ensure(context))toWorkshop(p,pair,languageMode);
      })]);
    if(eligible(p))rows.push(['复制到轮机研究','dossier',guarded(()=>copyForResearch(p,languageMode))]);
    if(!isReference(p)&&optionsFor(p).length)rows.push(['加工工艺','craft',()=>craft(p)]);
    if((p.thermal||isReference(p))&&!p.fixture)rows.push(['进入材料内部','metallogenesis',()=>ctx.observeMicro(id)]);
    rows.push([scene().section===id?'合上剖面':'剖视','section',()=>act('section',{id})],['查看','inspect',()=>inspect(p)]);
    if(!sub&&p.parent)rows.push(['选中'+(root.parts[0]===id?'锤头':'柄'),'inspect',()=>objectMenu(rootId,id,true,feature)]);
    if(feature && p.thermal) {
      const a=microFeatures(p).find(k=>k.id===feature);
      if(a)rows.unshift([a.name,a.id,()=>{const c=el('div','',{className:'content'});c.append(el('p',a.description),button('了解'+a.name,a.id,()=>guide(a.id,p)));pop.show(c,a.name)}]);
    }
    if(!sub || !p.parent)rows.push(['移位与收纳','move',()=>list('移位与收纳',[
      ['移到台面位置','move',()=>ctx.move(rootId)],['收起','store',()=>act('store',{id:rootId})],['复制','copy',()=>act('copy',{id:rootId})],
      ['回收原件（含部件）','recycle',()=>act('recycle',{id:rootId})]],'move',assembly),assembly]);
    rows.push(['台面','scene',()=>sceneMenu(true),binding()]);
    pop.show(choices(rows),sub?label(p):'',context);
  }
  function timeMenu() {
    const f=form('时间与力度','time'),rate=field(f.f,'模拟速度',select([[.25,'¼ 倍'],[.5,'½ 倍'],[1,'原速'],[2,'2 倍'],[4,'4 倍']],scene().speed));
    const force=field(f.f,'敲击／压入力度（%）',numeric(Math.round(scene().effort*100),5,100,1));force.dataset.help='contact';
    const pause=field(f.f,'模拟时间',select([['run','运行热过程'],['pause','暂停热过程']],scene().paused?'pause':'run'));
    const sound=field(f.f,'接触提示音',select([['off','静音'],['on','开启']],scene().muted===false?'on':'off'));
    f.submit('应用',()=>done(()=>{world.run('time',{paused:pause.value==='pause',speed:Number(rate.value),muted:sound.value==='off'});world.run('effort',{value:force.valueAsNumber/100})}));
  }
  function craft(p) {
    const f=form('加工工艺','craft');
    const op=field(f.f,'工艺',select(optionsFor(p).map(key=>[key,routes[key]]),'roll'));
    const effort=field(f.f,'相对力度（%）',numeric(60,10,100,1));
    const station=field(f.f,'沿长度的位置（%）',numeric(50,10,90,1));
    const description=el('p');
    f.f.append(description,el('p','教学示意。可撤销，可继续加工，切削保留两件材料。'));
    function change() {
      const heat=['anneal','normalize','harden','temper'].includes(op.value);
      effort.disabled=effort.parentElement.hidden=heat||op.value==='trim';
      station.disabled=station.parentElement.hidden=!['forge','trim'].includes(op.value);
      description.textContent=heat?thermalPath(op.value,p.recipe).map(x=>modes[x.mode]+' '+x.target+' °C').join(' → '):
        formingState(p).join(' · ');
    }
    op.onchange=change;change();
    f.submit('执行工艺',()=>act('craft',{id:p.id,op:op.value,effort:effort.disabled?.6:effort.valueAsNumber/100,
      station:station.disabled?.5:station.valueAsNumber/100}));
  }
  function experiments() {
    list('自由实验',Object.entries(studies).map(([key,[title,,instructions]])=>[title,'craft',()=>{
      const c=el('div','',{className:'content'});
      c.append(el('p',instructions),el('p','取样只增加材料，现有台面不变。可随时退出或更改条件。'),
        button('取一组试样','craft',()=>act('study',{key})),button('阅读工艺说明','craft',()=>guide('craft',null)));
      pop.show(c,title,binding(),'craft');
    }]),'craft',binding());
  }
  function saveMenu(fromKeyboard=false) {
    if(fromKeyboard)pop.start(innerWidth/2-178,innerHeight/2-162);
    const options=choices([
      ['保存到浏览器','save',guarded(async()=>{
        const layer=pop.layer;
        note('正在保存现场…');
        await save(encodeScene(scene()));
        if(pop.layer===layer)close();
        note('现场已保存并验证');
      })],
      [pair('导入工件 JSON','Import workpiece JSON'),'save',guarded(()=>{
        const file=el('input','',{type:'file',accept:'.json'});
        file.onchange=guarded(async()=>{
          const blob=file.files[0];if(!blob)return;
          const {loadBenchFile}=await import('./transfer-view.js');
          await loadBenchFile(blob,ctx,pair,languageMode);
        });
        file.click();
      })],
      ['恢复保存','load',restore(load,'已恢复现场')],
      ['恢复副本','load',restore(backup,'已恢复上一份现场或迁移副本，请导出 JSON 备份')],
      ['导出现场 JSON','export',guarded(()=>download('pearlite727-scene.json',encodeScene(scene())))],
      ['导入现场 JSON','import',()=>pickFile('import',s=>done(()=>{world.restore(decodeScene(s));ctx.rebuild()},'已载入现场'))],
      ['清除浏览器现场存档','delete',guarded(async()=>{
        if(!confirm(pair('确认删除本浏览器的现场和副本？当前台面和研究项目保留。','Delete saved scenes and backups here? The open bench and research projects will remain.')))return;
        await clearScenes();close();note('已清除浏览器现场存档');
      })],
      ['导入配方','recipe',()=>pickFile('recipe',s=>makeShape(null,decodeRecipe(s)))]
    ]);
    pop.show(options,'保存与载入',binding(),'save');
    if(fromKeyboard)options.firstElementChild?.focus();
  }
  function sceneMenu(sub=false) {
    const rows=[['物品栏 · B','inventory',ctx.openInventory],['取材','create',()=>makeShape()],['取物','retrieve',()=>selectItem('收起的物品',scene().items.filter(p=>p.stored),'retrieve',p=>act('retrieve',{id:p.id,position:ground}))],
      ['选择物品','inspect',()=>selectItem('台面上的物品',free(),'inspect',p=>objectMenu(p.id,p.id,true))],
      ['试样对照','notebook',()=>ctx.compare()],['自由实验','craft',experiments],['时间与力度','time',timeMenu],['撤销','undo',guarded(()=>done(()=>{world.undo();ctx.rebuild()},'已撤销'))],
      ['保存与载入','save',()=>saveMenu()],
      ['全台视角','inspect',()=>done(()=>bench.focus(null))],['教程','guide',()=>guide('index',null)],['重新摆台','restart',()=>list('重新摆台',[['恢复初始三件材料','restart',()=>done(()=>{world.restore(freshScene());ctx.rebuild();bench.focus(null)},'已重新摆台，可撤销')]],'restart')]];
    if(world.future.length)rows.push(['重做','undo',guarded(()=>done(()=>{world.redo();ctx.rebuild()},'已重做'))]);
    rows.push(['工件履历与实验报告','dossier',()=>guide('dossier',null)]);
    if(world.recycled)rows.push(['撤销最近回收','recycle',()=>act('undoRecycle')]);
    if(scene().held)rows.unshift(['放手','drop',()=>act('drop',{id:scene().held}),binding(scene().held)]);
    pop.show(choices(rows),sub?'台面':'',binding());
  }
  return {ensure,saveMenu,open(hit,x,y,pos) {
    ground=pos.map(v=>Math.min(50,Math.max(-50,v)));pop.start(x,y);
    if(!hit)sceneMenu();
    else if(ensure(binding(hit.id,hit.part,hit.feature)))objectMenu(hit.id,hit.part||hit.id,false,hit.feature);
  },explain(node,hit) {
    const c=pop.open?pop.contextFor(node):binding(hit?.id,hit?.part,hit?.feature);
    if(!ensure(c))return;
    const p=c.sample??item(c.part||c.id);
    guide(node?.closest('[data-help]')?.dataset.help || c.feature || (p?'inspect':'index'),p,c.sampleIndex?.(),node);
  }};
}
