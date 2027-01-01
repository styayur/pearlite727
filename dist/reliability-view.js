import {entryURL} from './revision.js';
import {cases,setup,calculate,inputs,choices,subjects,levels,transferRows,version,safety,references} from './reliability-model.js';
import {drawing} from './marine-drawing.js';
import {add,button,choose,fmt,link} from './research-ui.js';
import {chart} from './research-plot.js';
import {english} from './i18n.js';

const keyFields={
  stern:['diameter','moment','torque','kt','n1','n2','ratio','water'],
  liner:['alpha','rise','bottom','interval','u','origin'],
  valve:['hot','stem','hours','hotFraction','cycles','constraint','distance','alpha','E','Q']
};
const models={
  stern:['同相弯扭、线弹性实心圆轴。两个载荷级按假想曲线 N = 10⁶(S₀/S)ᵐ 累加，忽略均值、载荷顺序与裂纹演化。仅比较灵敏度，D = 1 不能判定实轴失效。K 由用户假定。以无限板椭圆孔作类比，远场拉伸垂直于半轴 a，取该轴端的应力。端部曲率半径 ρ = b²/a，a 可为短半轴。a = 0 取无孔值 1。此类比不改写 K。',
    'In-phase bending and torsion of a solid elastic shaft. Sum two blocks with a hypothetical N = 10⁶(S₀/S)ᵐ. Mean stress, sequence and crack growth are excluded. D = 1 has no service acceptance meaning. K is an input. For an elliptical hole in an infinite plate the remote tension acts perpendicular to semiaxis a. Evaluate stress at the tip of a, with ρ = b²/a. The semiaxis a may be shorter than b. At a = 0 use the unperforated value 1. This analogy leaves K unchanged.'],
  liner:['各高度按上下端温升线性插值，以圆环均匀自由膨胀试算热径。真实约束、周向温差、缸体和接触使结果偏离。两向差仅为失圆线索。¹ 假设两读数独立且同标准不确定度，给出带符号差的标准不确定度，未覆盖系统误差、温度或定位偏差。',
    'Interpolate temperature rise linearly between the ends and assume freely expanding rings. Restraint, angular temperature variation and contact are omitted. Two axes only screen for ovality. ¹ Standard uncertainty of the signed difference for independent readings with equal uncertainty. Bias, temperature and positioning need separate evaluation.'],
  valve:['假设头杆同材、恒定热膨胀系数及弹性模量。η 为受阻的轴向自由变形比例，只取应力大小。忽略屈服、松弛和多轴约束。热暴露只累计恒温停留，使用假想单一活化能和绝对温度。漏计升降温阶段。不能由等效小时推算蠕变或氧化寿命。',
    'Same alloy, constant expansion and modulus. η is the restrained fraction of axial expansion. Stress magnitude excludes yielding, relaxation and multiaxial restraint. Equivalent hours use one assumed activation energy in kelvin-based Arrhenius scaling during isothermal dwell only. Ramps are omitted. No creep or oxidation life follows.'],
  crank:['K 同时放大弯曲和扭转载荷，未由圆角半径标定。用多个半径的应变测量和扭振相位复核。','K scales bending and torsion equally. Radius alone cannot determine it. Measure strains at different fillets and the torsional phase.'],
  ring:['按均匀自由膨胀反求目标热隙的冷态开口。负值表示给定目标和几何不相容，未求接触力。','Free expansion is inverted for the cold gap. A negative gap would be geometrically incompatible. Contact force is unresolved.'],
  propeller:['从参考绝对压力扣除假设压降。低于蒸气压提示复核，不能确定汽蚀面积及侵蚀率。','Subtract the assumed drop from the reference absolute pressure. A margin below zero calls for pressure measurements. Cavity area and erosion rate are unresolved.'],
  tube:['在另一均匀减薄截面复算薄壁公式，不能求单坑应力。任一截面壁厚耗尽时该列停止。','Use the thin-wall formula at a second uniformly thinned section. A local pit needs a different model. At zero wall, calculation stops for that section.'],
  pump:['按总电流平衡并固定阴极电流密度，比较阳极面积。需测极化阻抗、导通与腐蚀产物才能讨论损耗。','Hold cathodic current density fixed and balance total current. Verify polarization, electrical contact and corrosion products before discussing loss.']
};
function fold(parent,title){
  const d=add(parent,'details');add(d,'summary',title);return d;
}
function table(host,names){
  const box=add(host,'div',null,'rp-box'),grid=add(box,'table'),head=grid.createTHead().insertRow();
  box.tabIndex=0;
  for(const name of names)add(head,'th',name).scope='col';
  const rows=grid.createTBody();
  return values=>{
    const tr=rows.insertRow();
    for(const [i,x] of values.entries())if(!i)add(tr,'th',x).scope='row';else add(tr,'td',x);
    return tr;
  };
}
const pretty=v=>fmt(v,6);
const common=['process','environment'];
function fresh(id){
  const params=setup(id);
  return {params,ref:null,output:calculate(id,params)};
}
export function initialize({state,payload}){
  const st={model:version,id:'stern',records:{},notes:{},workpiece:null};
  if(state){
    if(state.model!==version||!cases.some(c=>c.id===state.id)||!state.records)throw Error(version);
    st.id=state.id;
    for(const {id} of cases){
      const entry=state.records[id];
      if(entry){
        const {params,ref}=entry;
        const output=calculate(id,params);
        if(ref!==null)calculate(id,ref);
        st.records[id]={params,ref,output};
      }
      if(typeof state.notes?.[id]==='string')st.notes[id]=state.notes[id].slice(0,4000);
    }
    st.workpiece=state.workpiece??null;
  }
  if(payload?.workpiece){
    st.workpiece=structuredClone(payload.workpiece);
    st.id='stern';
  }
  if(cases.some(c=>c.id===payload?.id))st.id=payload.id;
  return st;
}
function workpieceView(root,{t},p){
  const title=String(p.name??p.recipe?.id??'—');
  const card=fold(root,t('台面工件副本','Bench workpiece copy')+' · '+String(p.id)+' · '+t(title,english(title)));
  const thermal=p.thermal?.temperature;
  const items=[['配方','Recipe',String(p.recipe?.id??'—')],['形状','Shape',String(p.shape??'—')],
    ['碳含量','Carbon',pretty(p.recipe?.carbon)+' wt%'],['温度','Temperature',pretty(thermal)+' °C'],
    ['记录数','Operations',(p.history?.length??0)+(p.priorOperations?.length??0)]];
  add(card,'p',items.map(([zh,en,v])=>t(zh,en)+' '+v).join(' · '));
  add(card,'p',t('模拟工件保留原履历。轴径、载荷和材质均为独立工况输入，不会写回台面。','The simulated piece retains its history. Shaft geometry, load and material are separate assumptions. The bench stays unchanged.'));
  const log=add(card,'ol');
  if(Array.isArray(p.history))for(const e of p.history.slice(-4)){
    const action=String(e?.action??'—');add(log,'li',t(action,english(action)));
  }
}
// Keep the native list, keyboard behaviour and accessible name. In bilingual
// mode its closed value can take two lines, leaving room for the single arrow.
function componentChoice(parent,title,options,value,change){
  const menu=choose(parent,title,options,value,change);
  const wrap=add(menu.parentNode,'span',null,'rel-choice');
  wrap.append(menu);
  const text=add(wrap,'span');
  text.setAttribute('aria-hidden','true');
  const show=()=>{text.textContent=menu.selectedOptions[0]?.text??''};
  menu.addEventListener('input',show);
  menu.addEventListener('change',show);
  show();
  return menu;
}
export function mount(host,ctx){
  const {t,go}=ctx,st=initialize(ctx),tr=a=>t(...a);
  const root=add(host,'section',null,'rel');
  const header=add(root,'div',null,'rel-header');
  const select=componentChoice(header,t('零件','Component'),cases.map((c,i)=>[c.id,'M'+(i+1)+' · '+tr(c.name)]),st.id,v=>{st.id=v;render()});
  select.id='reliability-case';
  const actions=add(header,'div',null,'actions');
  const action=(parent,key,label,fn,cls)=>{
    const b=button(parent,label,fn,cls);b.dataset.relAction=key;return b;
  };
  const body=add(root,'div');
  const save=()=>ctx.save(st,{privateKeys:['workpiece','notes']});
  function render(){
    const id=st.id,c=cases.find(c=>c.id===id),refs=references(id);
    const study=st.records[id]??=fresh(id);
    const p=study.params;
    actions.replaceChildren();body.replaceChildren();
    const rerender=key=>{render();root.querySelector('[data-rel-action="'+key+'"]')?.focus({preventScroll:true})};
    const pin=action(actions,'pin',t('保留对照','Keep comparison'),()=>{study.ref={...p};rerender('pin')});
    if(study.ref)action(actions,'restore',t('恢复对照','Restore'),()=>{study.params={...study.ref};rerender('pin')});
    action(actions,'reset',t('复位工况','Reset trial'),()=>{study.params=setup(id);rerender('reset')});
    const report=action(actions,'report',t('导出报告','Export report')+' · JSON',()=>{
      const report={software:'0.18.0',model:version,created:new Date().toISOString(),id,name:c.name,safety,
        origin:{conditions:'Classroom assumptions',workpiece:'Simulated history only, excluded from calculations',
          curves:'S–N and activation energy are assumptions. No fitting to the linked datasets.',
          bore:id==='liner'?choices.origin[p.origin]:null,servicePrediction:null},
        scope:models[id],confidence:{diagram:0,mechanisms:1,formula:2,servicePrediction:null},
        units:Object.fromEntries(Object.keys(p).filter(k=>inputs[k]).map(k=>[k,inputs[k][2]])),
        keys:{...(choices[id]?{alloy:choices[id]}:{}),...(id==='stern'?{water:choices.water}:{}),
          ...(id==='liner'?{origin:choices.origin}:{}),process:c.process.map(r=>r[0]),environment:c.environment.map(r=>r[0])},
        inputs:p,result:calculate(id,p),comparison:study.ref?{inputs:study.ref,result:calculate(id,study.ref)}:null,
        inspection:c.inspect,improvement:c.improve,references:refs};
      if(include.checked){report.notes=st.notes[id]??'';report.workpiece=st.workpiece}
      ctx.download('marine-'+id+'.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    },'primary');
    add(body,'p',tr(safety),'rel-limit');
    if(st.workpiece)workpieceView(body,ctx,st.workpiece);
    const grid=add(body,'div',null,'rel-grid');
    const panel=add(grid,'div',null,'rel-panel');
    const main=add(grid,'div',null,'rel-body');
    add(panel,'h1',tr(subjects[id]));
    const preview=add(panel,'button',null,'rel-preview');
    preview.type='button';
    const error=add(panel,'div','','problem');error.hidden=true;error.setAttribute('role','alert');
    const fieldList=add(panel,'div',null,'rel-fields');
    const controls=new Map();
    const visual=add(main,'div',null,'rel-screen');
    const art=add(visual,'figure',null,'rel-art'),summary=add(visual,'div',null,'rel-summary');
    summary.tabIndex=-1;
    preview.onclick=()=>{summary.focus({preventScroll:true});summary.scrollIntoView({block:'start'})};
    const detail=add(main,'div',null,'rel-detail');
    const status=add(main,'p',null,'rel-context');
    const links=add(main,'div',null,'actions rel-links');
    const controlsById=keyFields[id]??Object.keys(p).filter(k=>!common.includes(k));
    const field=(parent,key,axis=false)=>{
      if(!inputs[key]){
        const labels={process:['工艺','Process'],environment:['服役线索','Service'],water:['密封状态','Exposure'],
          alloy:['材料','Alloy'],origin:['读数来源','Source']};
        const options=common.includes(key)?c[key].map(row=>row[0]):choices[key==='alloy'?id:key];
        const v=componentChoice(parent,tr(labels[key]),options.map((name,i)=>[i,tr(name)]),p[key],()=>update());
        v.dataset.rel=key;controls.set(key,v);return;
      }
      const [zh,en,unit,min,max,step]=inputs[key];
      const name=id==='liner'&&key==='rise'?t('上部温升','Upper rise'):t(zh,en);
      const label=name+(unit==='1'?'':' · '+unit);
      const item=axis?parent:add(parent,'label',label);
      const input=add(item,'input');
      Object.assign(input,{type:'number',value:p[key],min,max,step});
      input.dataset.rel=key;input.setAttribute('aria-label',label);
      input.title=min+' – '+max+' · Δ '+step;
      input.oninput=()=>update();
      controls.set(key,input);
    };
    if(id==='liner'){
      const survey=add(panel,'section',null,'rel-survey');
      error.after(survey);
      add(survey,'p',t('冷态直径 · mm，X 与 Y 正交','Cold diameters · mm, orthogonal X and Y'));
      const row=table(survey,[t('位置','Level'),'X','Y',t('上次均值','Prior mean')]);
      levels.forEach((name,i)=>{
        const trEl=row([tr(name)]);
        for(const key of ['x','y','d'])field(trEl.insertCell(),key+(i+1),true);
      });
    }
    for(const key of controlsById)field(fieldList,key);
    if(id==='liner'||id==='valve')field(fieldList,'alloy');
    if(id==='stern'){
      const extra=fold(panel,t('腐蚀坑与假想 S–N 曲线','Pit and hypothetical S–N curve'));
      const curve=add(extra,'div',null,'rel-fields');
      for(const key of ['depth','root','s0','m'])field(curve,key);
    }
    const rest=Object.keys(p).filter(k=>!controls.has(k)&&!common.includes(k)&&k!=='alloy');
    if(rest.length){
      const label=id==='stern'?t('轴承与热间隙','Bearing and clearance'):t('公称缸径','Nominal bore');
      const nested=add(fold(panel,label),'div',null,'rel-fields');
      for(const key of rest)field(nested,key);
    }
    const last=add(panel,'div',null,'rel-fields rel-selects');
    // For steel shafts a material state is contextual. No material, exposure
    // or repair label may silently overwrite S₀, m, K or the specimen history.
    if(id==='stern')field(last,'alloy');
    for(const key of common)field(last,key);
    const explanation=fold(main,t('公式、假设与计量边界','Equations, assumptions and measurement limits'));
    const equations=add(explanation,'div');
    add(explanation,'p',tr(models[id]));
    const inspection=fold(main,t('材料、失效线索与复查记录','Material, failure hypotheses and inspection log'));
    const reasoning=add(inspection,'div');
    const notes=add(add(inspection,'label',t('支持与反驳证据','Evidence for and against')),'textarea');
    notes.rows=3;notes.maxLength=4000;
    notes.value=st.notes[id]??'';notes.oninput=()=>{st.notes[id]=notes.value;save()};
    const privacy=add(inspection,'label'),include=add(privacy,'input');
    include.type='checkbox';privacy.append(t('在案例 JSON 中加入工件与笔记','Include workpiece and notes in case JSON'));
    const papers=fold(main,t('知识对象与文献','Knowledge and references'));
    add(papers,'p',t('数据用于对照试验方法与适用范围。材料、环境和几何不同，不能直接代入实物。','The data illustrate methods and limits. Materials, environments and geometry differ from the component.'));
    add(papers,'p',refs.dataset.material+' · '+tr(refs.dataset.condition)+' · '+tr(refs.dataset.limitations));
    add(papers,'p',refs.knowledge+' · '+refs.source);
    link(papers,t('原专题与机理','Original study'),entryURL('./',ctx.lang,'guide/marine'));
    link(papers,t('按身份查询知识图谱','Look up IDs in knowledge index'),entryURL('./',ctx.lang,'guide/validation'));
    for(const paper of refs.papers)link(papers,paper.title,paper.url);
    link(papers,refs.dataset.title+' · '+refs.dataset.material,refs.dataset.url);
    const route=(key,title,target,payload)=>action(links,key,title,()=>go(target,typeof payload==='function'?payload():payload));
    if(id==='stern'||id==='crank')route('fatigue',t('验证疲劳外推','Test fatigue transfer'),'calibration',{kind:'fatigue'});
    if(id==='liner'){
      route('measure',t('分析六处读数','Analyze six readings'),'personal',()=>({rows:transferRows(p),
        template:'measure',origin:p.origin?'manual':'simulation',source:tr(choices.origin[p.origin])+' · '+tr(c.name)}));
      route('metal',t('量取石墨','Measure graphite'),'metal');
    }
    if(['liner','valve','tube'].includes(id))route('heat',t('试算热传导','Heat flow'),'fields',{kind:'heat'});
    route('source',t('对照数据','Compare data')+' · '+refs.dataset.material,'datasets',{id:refs.dataset.id});
    if(id!=='liner')route('lab',t('实验台','Laboratory'),'personal');

    function update(){
      const next={};let invalid;
      for(const [key,el] of controls){
        if(el.tagName==='SELECT'){next[key]=+el.value;continue}
        const [, , ,lo,hi,step]=inputs[key],v=el.valueAsNumber;
        const index=(v-lo)/step;
        if(!el.validity.valid||!Number.isFinite(v)||v<lo||v>hi||Math.abs(Math.round(index)-index)>1e-7){
          el.setAttribute('aria-invalid','true');
          invalid??=el.getAttribute('aria-label')+' · '+lo+' – '+hi+' · Δ '+step;
        }else el.removeAttribute('aria-invalid');
        next[key]=v;
      }
      error.hidden=!invalid;select.disabled=pin.disabled=report.disabled=!!invalid;
      for(const b of links.children)b.disabled=!!invalid;
      if(invalid){
        error.textContent=invalid+' · '+t('请修正输入。图表保留上次有效值。','Correct input. Results retain the last valid values.');
        preview.disabled=true;
        return;
      }
      Object.assign(p,next);
      const result=study.output=calculate(id,p),ref=study.ref?calculate(id,study.ref):null;
      art.replaceChildren(drawing(c,p));add(art,'figcaption','P · '+tr(c.part)+' · '+t('示意','Sketch'));
      summary.replaceChildren();equations.replaceChildren();
      const row=table(summary,[t('试算量','Quantity'),t('当前','Current'),...(ref?[t('对照','Saved')]:[])]);
      const formula=table(equations,[t('读数','Reading'),t('公式','Equation')]);
      const out=m=>m.value===null?t('停止','Stopped'):pretty(m.value)+(m.unit==='1'?'':' '+m.unit);
      const headline=result.metrics[({stern:'damage',liner:'maximum',valve:'stress'})[id]??'original'];
      preview.disabled=false;
      preview.textContent=tr(headline.name)+'  '+out(headline)+'  ↓ '+t('结果','Results');
      for(const [key,m] of Object.entries(result.metrics)){
        const trEl=row([tr(m.name),out(m),...(ref?[out(ref.metrics[key])]:[])]);
        trEl.cells[1].dataset.metric=key;
        formula([tr(m.name),m.formula]);
      }
      if(ref){
        const v=study.ref;
        const choicesSaved=[tr(c.process[v.process][0]),tr(c.environment[v.environment][0])];
        if(id==='stern')choicesSaved.push(tr(choices.water[v.water]));
        if(v.alloy!=null)choicesSaved.push(tr(choices[id][v.alloy]));
        if(v.origin!=null)choicesSaved.push(tr(choices.origin[v.origin]));
        add(summary,'p',t('对照','Saved')+' · '+choicesSaved.join(' / '));
        const diffs=Object.keys(p).filter(k=>inputs[k]&&v[k]!==p[k]);
        if(diffs.length){
          const changes=fold(summary,t('改变的输入','Changed inputs')+' · '+diffs.length);
          const pair=table(changes,[t('参数','Input'),t('当前','Current'),t('对照','Saved')]);
          for(const k of diffs){
            const [zh,en,unit]=inputs[k];
            pair([t(zh,en)+(unit==='1'?'':' · '+unit),p[k],v[k]]);
          }
        }
      }
      for(const extra of result.base.extra)formula([tr(extra.name),extra.formula+' = '+pretty(extra.value)+' '+extra.unit]);
      if(id==='liner')formula([t('公称直径自由增量','Free change in nominal bore'),'αDΔT = '+pretty(result.base.value)+' mm']);
      const curveOpen=!!detail.querySelector('details[open]');
      detail.replaceChildren();
      if(id==='stern')sternDetails(detail,ctx,result,p,curveOpen);
      else if(id==='liner')linerDetails(detail,ctx,result,p);
      else if(id==='valve')valveDetails(detail,ctx,result,p,refs.dataset);
      else{
        const missing=Object.values(result.metrics).some(m=>m.value===null);
        add(detail,'p',tr(models[id]),missing?'problem':'');
        if(missing)add(detail,'p',t('无有效压强或壁厚，停止对应试算。','No valid wall or pressure. Affected calculation stopped.'),'problem');
      }
      status.textContent=tr(result.base.exposure)+' '+tr(result.base.processing);
      reasoning.replaceChildren();
      for(const msg of [c.material,result.base.reason,c.inspect,c.improve])add(reasoning,'p',tr(msg));
      save();
    }
    update();
  }
  render();
}

function sternDetails(host,{t},result,p,curveOpen){
  const {blocks,evidence}=result.detail;
  const title=t('循环载荷 · 假想曲线','Load spectrum · assumed S–N');
  add(host,'h2',title);
  const row=table(host,[t('载荷级','Block'),t('循环数','Cycles'),'S / MPa','n / N',t('相对应力域','Stress domain')]);
  blocks.forEach((b,i)=>row([i? t('低','Low'):t('高','High'),b.cycles,pretty(b.amplitude),pretty(b.damage),
    b.outside?t('域外','Outside'):t('仅幅值域内','Amplitude only')]));
  add(host,'p','S460NL · '+evidence.domain.join('–')+' MPa · '+t('暴露六天组域外','Outside, six-day exposure')+
    ' '+evidence.miss+'/'+evidence.count+' · MAE '+fmt(evidence.mae,5)+' / '+t('常数基线','constant')+' '+fmt(evidence.baseline,5)+' log₁₀ N','rel-comparison');
  add(host,'p',p.water?t('海水接触时要先查密封、点蚀深度与裂纹。六天暴露试样不能代表实轴海况。','Check seals, pits and cracking after seawater exposure. Six-day specimens cannot stand in for a shaft at sea.'):
    t('核实密封记录和历史渗水。普通钢曲线不能替代艉轴疲劳证据。','Check seals and past ingress. A structural-steel curve cannot establish shaft fatigue life.'));
  add(host,'p',p.alloy?t('中碳钢要检查心部硬度和淬透深度。换材后请独立核实 K 和 S–N 曲线。','For medium-carbon steel check core hardness and hardening depth. Verify K and the S–N curve independently.'):
    t('低合金钢要检查回火记录和截面硬度。材料与密封选项只改变复查线索，曲线由用户假设。','For low-alloy steel check tempering records and hardness across the section. Material and exposure inform inspection only. The curve is assumed.'));
  if(p.depth>0&&p.root>p.depth)add(host,'small',t('ρ > a，椭圆端为钝端。仅比较该端应力。','ρ > a places the tip on the blunt axis. Compare that tip only.'));
  const curve=fold(host,t('查看假想 S–N 曲线','Inspect hypothetical S–N'));
  curve.ontoggle=()=>{
    if(!curve.open||curve.querySelector('figure'))return;
    const ns=[1e4,1e5,1e6,1e7,1e8];
    chart(curve,{t,log:true,xlabel:'N',ylabel:'S / MPa',series:[
      {name:t('假想曲线','Assumed curve'),points:ns.map(n=>[n,p.s0*(1e6/n)**(1/p.m)])}
    ]});
  };
  curve.open=curveOpen;
}
function linerDetails(host,{t},result,p){
  add(host,'h2',t('分层直径','Bore profile')+' · mm');
  const row=table(host,[t('位置','Level'),t('冷态均径','Cold mean'),'|X−Y|','ΔD','ΔT / K',t('热态均径','Hot mean')]);
  result.detail.sections.forEach((v,i)=>row([t(...levels[i]),...[v.mean,v.ovality,v.delta,v.rise,v.hot].map(n=>fmt(n,8))]));
  add(host,'p',t('两次冷态检查须同温、同基准。正差可能来自磨损、腐蚀或测量误差。','Survey twice at the same reference temperature and datum. Wear, corrosion or measurement error may produce growth.')+
    ' '+(p.alloy?t('合金铸铁要复查基体和硬质相，不能沿用灰铸铁磨损率。','For alloy iron verify the matrix and hard phases before comparing wear.'):
      t('检查片状石墨、基体和环接触带。','Examine flakes, matrix and ring contact tracks.')));
}
function valveDetails(host,{t},result,p,dataset){
  const v=result.detail.hotHoursPerCycle;
  add(host,'p',t('平均每循环高温停留','Mean hot dwell per cycle')+' · '+(v===null?'—':pretty(v)+' h'));
  add(host,'p',p.alloy?t('耐热钢需独立的高温模量、热膨胀与蠕变数据。P92 仅作试验方法对照。','Heat-resistant steel requires its own modulus, expansion and creep evidence. P92 illustrates a test protocol.'):
    t('时效镍基合金应复查析出相稳定性和持久强度。P92 钢不能提供阀材蠕变参数。','Verify precipitate stability and rupture strength of the aged nickel alloy. P92 steel does not supply valve-alloy creep parameters.'));
  add(host,'p',t('等效时长来自假设反应速率。结合阀颈裂纹、氧化层与含盐沉积区分热疲劳、氧化和高温腐蚀。','Equivalent time assumes a reaction rate. Examine neck cracks, scales and salt deposits to distinguish thermal fatigue, oxidation and hot corrosion.'));
  add(host,'p',dataset.material+' · '+dataset.temperature[0]+' °C · '+t(...dataset.condition)+' · '+
    t('仅收录试验元数据。阀头温度与该试验相差','Test metadata only. Head temperature differs by')+' '+Math.abs(p.hot-dataset.temperature[0])+' K','rel-comparison');
}
