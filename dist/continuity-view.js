import {Workshop,byId} from './workshop.js';
import {decodeScene,encodeScene,maxSaveBytes} from './storage.js';
import {save,load} from './browser-save.js';
import {fmt,confidence,saveFile,chapterLink} from './lab-ui.js';
import {available,independent,statusOf,stillFits,treatments} from './continuity-model.js';
import {shapes,shafts,bores,drawing,limits,stationAt} from './continuity-geometry.js';
import {inspectionDefaults,serviceDefaults,toolsFor} from './continuity-readings.js';
import {formats,exportPart} from './continuity-report.js';
import {t,name,warn,units,modelLimit} from './continuity-terms.js';
import {put,group,specimen,outcome,trace,results,reference} from './continuity-panels.js';

const partName=item=>item.id+' · '+(item.fabrication?name(item.fabrication.plan.kind):name(item.recipe.id));
const keyOf=item=>partName(item)+
  (item.recipe.carbon==null?'':' · '+fmt(item.recipe.carbon)+' wt% C');
const defaultOp=(item,state)=>{
  if(!state)return 'form';
  const last=state.frames.at(-1).op;
  if(last==='form'&&shafts.includes(state.plan.kind)&&item.recipe.carbon>=.4&&item.recipe.carbon<=.5)return 'harden';
  if(last==='harden')return 'temper';
  if(last==='rough')return 'finish';
  if(last==='measure')return shafts.includes(state.plan.kind)?'assemble':'measure';
  if(state.fit)return state.fit.pass?'service':'diagnose';
  return state.lastCut?'measure':'rough';
};
function button(parent,key,title,fn,disabled=false){
  const b=put(parent,'button',title);
  b.type='button';b.dataset.ct=key;b.disabled=disabled;b.onclick=fn;
  return b;
}
function choose(parent,key,title,options,initial,change){
  const label=put(parent,'label',title);
  const select=put(label,'select');
  select.dataset.ct=key;
  for(const [value,caption] of options)select.add(new Option(caption,value));
  select.value=String(initial);
  select.onchange=()=>change(select.value);
  return select;
}
function field(parent,data,key,onInput){
  const label=put(parent,'label',name(key)+(units[key]?' · '+units[key]:''));
  const e=put(label,'input'),[min,max,step]=limits[key];
  Object.assign(e,{type:'number',min,max,step,required:true,value:data[key]??''});
  e.dataset.ct=key;
  const msg=put(label,'small',min+' – '+max+' · '+t('步长 ','Step ')+step,'ct-alert');
  msg.hidden=e.validity.valid;
  e.oninput=()=>{
    msg.hidden=e.validity.valid;
    e.setAttribute('aria-invalid',String(!e.validity.valid));
    data[key]=e.value===''?null:e.valueAsNumber;
    if(e.validity.valid)onInput?.();
  };
  return e;
}
const options=keys=>keys.map(k=>[k,name(k)]);
const baseDraft=()=>({action:null,plan:drawing(),rough:{allowance:.3},finish:{offset:-10,taper:0},
  measure:{...inspectionDefaults},service:{...serviceDefaults},node:null,compare:'',mate:''});

export function mount(host,{desk={},snapshot}={}){
  const world=desk.world??=new Workshop();
  const prefs=structuredClone(snapshot??{id:desk.selected??world.scene.manufacturingFocus,drafts:{},supply:'medium'});
  const sceneFile=scene=>encodeScene({...scene,manufacturingFocus:prefs.id});
  if(desk.selected&&byId(world.scene,desk.selected))prefs.id=desk.selected;
  let message='',isError=false,disposed=false,busy=false,notice;
  host.dataset.localized='';host.classList.add('ct-lab');
  function notify(body,error=false,reveal=true){
    message=body;isError=error;
    if(disposed||!notice)return;
    notice.textContent=body;
    notice.classList.toggle('ct-alert',error);
    if(reveal&&body)notice.scrollIntoView({block:'nearest'});
  }
  function fail(error){
    const code=error.message==='measurement outside domain'?'meterRange':String(error.message).split('continuity/')[1];
    notify(code?warn(code):t('操作未完成，请检查工件、台面空间或存档。','Operation failed. Check stock, bench space or the saved file.'),true);
  }
  function draft(id){
    if(!prefs.drafts[id]){
      const log=byId(world.scene,id)?.fabrication;
      const fresh=baseDraft();
      if(log){
        fresh.plan=structuredClone(log.plan);
        fresh.finish.offset=bores.includes(log.plan.kind)?10:-10;
        for(const command of log.steps){
          const {op,...fields}=command;
          if(['rough','finish','measure','service'].includes(op))Object.assign(fresh[op],fields);
          if(op==='assemble')fresh.mate=command.mate.id;
        }
      }
      prefs.drafts[id]=fresh;
    }
    return prefs.drafts[id];
  }
  function redraw(focus,reset=false){
    if(disposed)return;
    if(reset){message='';isError=false}
    const article=host.closest('article'),top=article?.scrollTop;
    const open=[...host.querySelectorAll('details[open]')].map(d=>d.dataset.ctPanel);
    draw();
    for(const d of host.querySelectorAll('details'))if(open.includes(d.dataset.ctPanel))d.open=true;
    if(article)article.scrollTop=top;
    const el=focus&&host.querySelector('[data-ct="'+focus+'"]');
    if(el&&!el.disabled)el.focus({preventScroll:true});
  }
  function commit(action,p,selectNew=true){
    try{
      const previous=prefs.id;
      const id=action==='undo'||action==='redo'?world[action]():world.run(action,p);
      if(id&&selectNew)prefs.id=id;
      const current=byId(world.scene,prefs.id);
      if(current){
        const d=draft(current.id);
        d.node=null;
        if(action==='makeBearing'){d.mate=id;d.action='assemble'}
        else if(action==='forkPart'){
          d.compare=previous;
          d.plan=structuredClone(draft(previous).plan);
          if(current.fabrication){d.action=defaultOp(current,statusOf(current));d.mate=draft(previous).mate}
        }else d.action=null;
      }
      desk.selected=prefs.id;
      desk.onCommit?.();
      const next=action==='makeBearing'?'execute':action==='forkPart'?'action':action==='supply'?'kind':
        action==='undo'?'redo':action==='redo'?'undo':'execute';
      redraw(next,true);
      if(action==='fabricate'){
        const f=statusOf(current).frames.at(-1);
        const rejected=f.problems.length>0||f.pass===false||(['finish','measure'].includes(f.op)&&!f.inTolerance);
        const title=prefs.id+' · '+name(f.op)+' · '+(rejected?name('fail'):t('已记录','Recorded'));
        notify(title+(rejected&&f.problems.length?' · '+warn(f.problems[0]):''),rejected,false);
        if(rejected||['measure','assemble','service','diagnose'].includes(f.op))
          host.querySelector('.ct-outcome').scrollIntoView({block:'nearest'});
      }else notify(action==='makeBearing'?id+' · '+t('已按图制成并测量，请试装。','Bearing machined and measured. Try the fit.'):
        action==='forkPart'?previous+' → '+id+' · '+t('原路线保留。','Original route retained.'):
        t('现场已更新。','Workshop updated.'),false,false);
    }catch(e){fail(e)}
  }
  async function storage(action,file){
    if(busy)return;
    busy=true;
    const before=world.scene,stop=()=>disposed||before!==world.scene;
    try{
      if(action==='save'){
        await save(sceneFile(before));
        if(!stop())notify(t('已读回验证。刷新后选择「恢复现场」。','Verified. After refresh choose Restore scene.'));
        return;
      }
      if(file&&file.size>maxSaveBytes)throw Error('limit');
      const scene=file?decodeScene(await file.text()):await load();
      if(stop())return;
      if(!confirm(t('恢复整个台面和工件，替换当前现场。可撤销。','Restore all workshop items and replace this scene? You can undo.')))return;
      world.restore(scene);
      prefs.id=scene.items.find(i=>independent(i)&&i.id===scene.manufacturingFocus)?.id??
        scene.items.find(i=>independent(i)&&i.fabrication)?.id??scene.items.find(available)?.id;
      prefs.drafts={};
      desk.selected=prefs.id;desk.onCommit?.();
      redraw('undo',true);
      notify(t('现场和工件已恢复。','Workshop restored.'));
    }catch{
      notify(action==='save'?t('浏览器保存失败，请导出现场 JSON。','Could not save in browser. Export scene JSON.'):
        t('没有可用存档或文件校验失败。现场和输入保持不变。','No usable save or file failed validation. Current scene and inputs retained.'),true);
    }finally{busy=false}
  }
  function draw(){
    const scene=world.scene,items=scene.items.filter(independent);
    const item=items.find(i=>i.id===prefs.id)??items.find(available)??items[0];
    const state=statusOf(item);
    prefs.id=item?.id;
    if(item)desk.selected=item.id;
    host.replaceChildren();
    const bar=put(host,'div','','ct-bar');
    if(item)choose(bar,'item',t('现场工件','Workshop part'),items.map(i=>[i.id,partName(i)]),item.id,key=>{
      prefs.id=key;desk.selected=key;redraw('item',true);
    });
    button(bar,'undo',t('撤销','Undo'),()=>commit('undo'),!world.previous);
    button(bar,'redo',t('重做','Redo'),()=>commit('redo'),!world.future.length);
    button(bar,'save',t('保存现场','Save scene'),()=>storage('save'));
    button(bar,'restore',t('恢复现场','Restore scene'),()=>storage('load'));
    const stock=group(host,'stock',t('取新料或打开现场文件','Get stock or open a scene file'),!item);
    const supply=put(stock,'div','','ct-bar');
    choose(supply,'supply',name('material'),options(['medium','low','high','copper','iron','aluminium']),prefs.supply,k=>{prefs.supply=k});
    button(supply,'create',t('取 50 × 28 × 34 mm 坯料','Get 50 × 28 × 34 mm stock'),
      ()=>commit('supply',{material:prefs.supply,shape:'block',hold:false}));
    button(supply,'export-scene',t('导出现场 JSON','Export scene JSON'),()=>{
      try{saveFile('Pearlite727-scene.json',sceneFile(scene),'application/json')}catch(e){fail(e)}
    });
    const file=put(supply,'input');
    file.type='file';file.accept='.json,application/json';file.hidden=true;file.dataset.ct='file';
    file.onchange=()=>{if(file.files[0])storage('load',file.files[0]);file.value=''};
    button(supply,'import',t('打开现场 JSON','Open scene JSON'),()=>file.click());
    put(stock,'small',t('收藏件请先取出。已加工工件请在此继续，或从取材节点分支再作其他加工。',
      'Retrieve stored parts first. Continue machining here or branch from the stock step for other operations.'));
    notice=put(host,'output',message,'ct-notice'+(isError?' ct-alert':''));
    notice.setAttribute('role','status');
    if(!item){
      put(host,'p',t('台面没有可用工件。先取一件钢料。','No available workpiece. Get a steel blank to begin.'));
      return;
    }
    const d=draft(item.id);
    const op=state?d.action??defaultOp(item,state):'form';
    const kind=state?.plan.kind??d.plan.kind;
    const panel=put(host,'div','','ct-main');
    const live=put(panel,'section','','ct-live'),drawingArea=put(live,'div');
    const output=put(live,'div','','ct-outcome');
    const form=put(panel,'form','','ct-form');
    const work=put(form,'div','','ct-controls');
    let stationField,stationSlider;
    const refreshSection=()=>{
      specimen(drawingArea,item,state,d.measure.station??50,state&&state.geometry.d0?n=>{
        d.measure.station=n;
        if(stationField&&stationSlider){stationField.value=stationSlider.value=n;stationField.dispatchEvent(new Event('input'))}
        else{d.action='measure';redraw('station')}
      }:null);
    };
    refreshSection();
    outcome(output,state,scene);
    if(!available(item)){
      put(form,'p',warn('source'),'ct-alert');
      trace(host,item,state);
      return;
    }
    if(!state){
      choose(work,'kind',t('成形图纸','Form to drawing'),options(shapes),kind,key=>{
        d.plan=drawing(key);
        d.finish.offset=bores.includes(key)?10:-10;
        redraw('kind',true);
      });
      const grid=put(work,'div','','ct-fields');
      for(const key of Object.keys(d.plan))if(key!=='kind')field(grid,d.plan,key);
      put(work,'small',t('先把所选原件等体积成形。原压痕和塑性几何保留在取材节点。成形增加 0.08 示意冷作指数。',
        'Form this part at constant volume. Original imprints and deformation remain in the stock node. Forming adds 0.08 to the illustrative cold work index.'));
      put(work,'small',kind==='gear'?t('用分度圆等效环估算质量，无真实齿形。','Pitch-diameter ring approximation. No tooth geometry.'):
        bores.includes(kind)?t('图纸主尺寸为孔径，成形后再镗孔。','Nominal size is the bore. Bore it after forming.'):
        kind==='base'?t('主尺寸为高度。','Nominal size is height.'):t('主尺寸为轴颈直径。','Nominal size is journal diameter.'));
    }else{
      const ops=[...treatments,'rough','finish','measure',...(shafts.includes(kind)?['assemble','service','diagnose']:[])];
      choose(work,'action',t('下一道工序','Next operation'),options(ops),op,key=>{d.action=key;redraw('action',true)});
      const fields=put(work,'div','','ct-fields');
      if(op==='rough'||op==='finish'){
        for(const key of Object.keys(d[op]))field(fields,d[op],key);
        put(work,'small',op==='rough'?t('直径余量按全直径计。外径加余量，孔径减余量。','Diametral allowance adds to shafts and subtracts from bores.'):
          t('中点偏差相对图纸。两端分别减、加端差的一半。切削只移除金属。','Offset is relative to the drawing. Ends differ from the midpoint by half the taper. Cuts only remove metal.'));
      }else if(treatments.includes(op)){
        const cycle=op==='temper'?'500':op==='anneal'?(item.recipe.id==='copper'?'550':item.recipe.id==='aluminium'?'360':item.recipe.carbon===0?'760':'900'):'900';
        put(work,'p','20 °C → '+cycle+' °C → 20 °C');
        put(work,'small',t('采用工坊的示意热循环，保留材料、几何和谱系。淬火仅适用 0.40–0.50 wt% C，回火须先淬火。',
          'Workshop cycle retains material, geometry and lineage. Quench requires 0.40–0.50 wt% C. Temper after quenching.'));
      }else if(op==='measure'){
        const allowed=toolsFor(kind);
        if(!allowed.includes(d.measure.tool))d.measure.tool='cmm';
        choose(work,'tool',name('tool'),options(allowed),d.measure.tool,k=>{d.measure.tool=k;redraw('tool',true)});
        const controls=put(work,'div','','ct-fields');
        stationField=field(controls,d.measure,'station',()=>{stationSlider.value=d.measure.station;refreshSection()});
        field(controls,d.measure,'temperature');
        stationSlider=put(work,'input');
        Object.assign(stationSlider,{type:'range',min:0,max:100,value:d.measure.station??50});
        stationSlider.dataset.ct='probe';stationSlider.setAttribute('aria-label',name('station'));
        stationSlider.oninput=()=>{stationField.value=stationSlider.value;stationField.dispatchEvent(new Event('input'))};
        const limit=['ring','plug'].includes(d.measure.tool);
        if(!limit){
          const errors=put(work,'div','','ct-fields');
          for(const key of ['samples','zero','repeat'])field(errors,d.measure,key);
        }
        put(work,'small',limit?t('局部理想通止检验，量规保持 20 °C。✓ 表示该端能通过。','Ideal local test with gauge at 20 °C. ✓ means that side enters.'):
          t('点剖面或移动滑块选测点。按工件温度折算，保留零偏。测量不改变工件。','Tap the section or move the slider. Temperature correction retains zero bias. The part stays unchanged.'));
      }else if(op==='assemble'){
        const mates=items.filter(i=>i.fabrication&&bores.includes(i.fabrication.plan.kind)&&i.fabrication.geometry.d0>0);
        if(!mates.some(i=>i.id===d.mate))d.mate=mates[0]?.id??'';
        if(mates.length)choose(work,'mate',name('assembly'),mates.map(i=>[i.id,keyOf(i)+' · Ø '+fmt(stationAt(i.fabrication.geometry,50))]),d.mate,k=>{d.mate=k});
        put(work,'small',t('可另取铜坯，按当前公称尺寸成形一只轴承。长 24 mm，粗加工余量 0.3 mm，精镗偏差 +10 µm，再用三坐标测量 5 次。',
          'Make a separate copper bearing to this nominal size. Length 24 mm, rough allowance 0.3 mm, finish bore +10 µm, five CMM readings.'));
        button(work,'bearing',t('取铜坯并制成配套轴承','Make matching copper bearing'),()=>commit('makeBearing',{basic:state.plan.basic},false));
      }else if(op==='service'){
        for(const key of Object.keys(serviceDefaults))field(fields,d.service,key);
        put(work,'small',t('温度为两件各自的服役情景，不改写基准尺寸或热处理。限值由你指定。','Temperature scenarios leave reference geometry and heat treatment intact. Review levels are your inputs.'));
      }else put(work,'p',t('从最近一次试装或服役试验回查切削、检验和配合。','Trace the latest fit or service check back to cutting and inspection.'));
      if(state.inspection&&[...treatments,'rough','finish'].includes(op))
        put(work,'small',t('执行后旧检验和试装仅供追溯。','This step will retire the previous inspection and fit.'),'ct-alert');
      if(op==='service'&&state.fit&&!stillFits(scene,state.fit))put(work,'small',warn('changed'),'ct-alert');
    }
    const run=button(form,'execute',name(op)+' · '+item.id,null,op==='assemble'&&!d.mate);
    run.type='submit';
    form.noValidate=true;
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.checkValidity()){
        notify(warn('range'),true);
        form.querySelector(':invalid')?.focus();return;
      }
      let args=op==='form'?{plan:d.plan}:op==='assemble'?{other:d.mate}:d[op]??{};
      if(op==='measure'&&['ring','plug'].includes(args.tool)){
        const {tool,temperature,station}=args;args={tool,temperature,station};
      }
      commit('fabricate',{id:item.id,command:{op,...args}});
    };
    form.append(confidence(1,'工艺与失效为教学情景。几何和量纲关系见下方依据。','Illustrative process and risks. See geometric relations below.'));
    if(state){
      const list=state.frames,at=d.node??Math.max(0,list.length-1);
      const history=put(host,'section','','ct-branch');
      put(history,'h3',t('回到节点，另制一件','Branch from a recorded step'));
      const navigation=put(history,'div','','ct-bar');
      choose(navigation,'node',name('step'),[[0,'0 · '+name('stock')],...list.map(f=>[f.step,'#'+f.step+' '+name(f.op)+' · '+fmt(f.grams)+' g'])],
        Math.min(at,list.length),v=>{d.node=Number(v);redraw('node',true)});
      button(navigation,'fork',t('从这里分支','Fork here'),()=>commit('forkPart',{id:item.id,at:Math.min(at,list.length)}));
      const peers=items.filter(i=>i!==item&&i.fabrication);
      if(peers.length)choose(navigation,'compare',t('并排比较','Compare with'),[['','—'],...peers.map(i=>[i.id,keyOf(i)])],d.compare,
        v=>{d.compare=v;redraw('compare',true)});
      put(history,'small',t('沙盒复制会分配新编号并保留祖先。原件和其他试验不变。','A sandbox copy gets a new ID and retains its ancestors. The original and other trials remain intact.'));
      results(history,state,peers.find(p=>p.id===d.compare));
      const exports=put(host,'div','','ct-bar ct-exports');
      put(exports,'strong',t('导出本件报告','Export part report')+' · '+item.id);
      for(const [fmt,mime] of Object.entries(formats))button(exports,'export-'+fmt,fmt.toUpperCase(),
        ()=>saveFile('Continuity-'+item.id+'.'+fmt,exportPart(item,scene,fmt),mime));
      put(host,'small',t('含全部已执行工序、失效检验和依据。SVG 为剖面和文字说明。要继续加工，请导出现场 JSON。',
        'Includes the executed steps, superseded readings and sources. SVG contains the section and a description. Export scene JSON to resume.'));
    }
    if(state&&bores.includes(state.plan.kind)){
      for(const shaft of items.filter(i=>shafts.includes(i.fabrication?.plan.kind))){
        const fit=statusOf(shaft).fit;
        if(fit?.mate.id!==item.id)continue;
        const block=put(host,'p');
        put(block,'span',name('assembly')+' · '+shaft.id+' · '+
          (stillFits(scene,fit)?name(fit.pass?'pass':'fail'):name('stale'))+' ');
        button(block,'open-'+shaft.id,t('查看配合轴','Inspect mating shaft'),()=>{prefs.id=shaft.id;redraw('item',true)});
      }
    }
    trace(host,item,state);reference(host,state);
    put(host,'small',modelLimit());
    const links=put(host,'div','','pg-links');
    links.append(chapterLink('dossier','查看工件履历','Part history'),chapterLink('atlas-11','公差与测量','Metrology'),
      chapterLink('marine','轮机专题','Marine engineering'));
  }
  const language=()=>redraw(document.activeElement?.dataset.ct,true);
  draw();
  document.addEventListener('pearlite-language',language);
  const dispose=()=>{disposed=true;document.removeEventListener('pearlite-language',language)};
  dispose.snapshot=()=>structuredClone(prefs);
  return dispose;
}
