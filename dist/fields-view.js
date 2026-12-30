import {entryURL} from './revision.js';
// The research shell owns navigation, persistence and downloads. Each experiment
// has a separate notebook entry and at most one animation frame in flight.
import {plot} from './lab-plot.js';
import {fmt as decimal} from './lab-ui.js';
import {envelope,equilibriumAt,equilibriumDefaults,gibbs,invariant,externalTable,phaseSets} from './fields-equilibrium.js';
import {initial,limits,units,boundaries,shapes,createField,advance,diagnostics,probe,checkpoint,resume} from './fields-transport.js';

const fmt=(v,n=4)=>v!==0&&Math.abs(v)<.001?v.toExponential(n):decimal(v,n);

function add(host,tag,text,cls){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  host.append(el);
  return el;
}
function action(host,key,title,fn){
  const btn=add(host,'button',title);
  btn.type='button';btn.dataset.fieldAction=key;btn.onclick=fn;
  return btn;
}
function choice(host,key,title,list,value,change){
  const label=add(host,'label',title,'fd-choice');
  const select=add(label,'select');select.dataset.field=key;
  for(const [k,v] of list)select.add(new Option(v,k));
  select.value=value;
  select.onchange=()=>change(select.value);
  return select;
}
function number(host,key,title,value,[min,max],step,change,t,slider=false){
  const wrap=add(host,'div',null,'fd-number'),label=add(wrap,'label',title);
  const field=add(label,'input');
  const range=slider?add(wrap,'input'):null;
  const error=add(wrap,'small');error.setAttribute('role','alert');
  const show=v=>{
    field.value=String(v);if(range)range.value=String(v);
    field.removeAttribute('aria-invalid');error.textContent='';
  };
  for(const control of range?[field,range]:[field]){
    Object.assign(control,{type:control===range?'range':'number',min,max,step,value});
    control.dataset.field=key;control.setAttribute('aria-label',title);
    control.oninput=()=>{
      const v=control.valueAsNumber;
      if(!Number.isFinite(v)||!control.validity.valid){
        field.setAttribute('aria-invalid','true');
        error.textContent=t('保留上次结果。范围 ','Previous result retained. Range ')+min+' – '+max;
        if(step!=='any')error.textContent+=' · '+t('步长 ','Step ')+step;
        return;
      }
      if(control===range)show(v);
      else{
        if(range)range.value=String(v);
        field.removeAttribute('aria-invalid');error.textContent='';
      }
      change(v);
    };
  }
  return show;
}
function fold(host,title){
  const d=add(host,'details');
  add(d,'summary',title);return d;
}
function cite(host,title,url){
  const a=add(host,'a',title);a.href=url;a.target='_blank';a.rel='noopener';return a;
}
const ticks=(a,b,n=4)=>Array.from({length:n+1},(_,i)=>a+i*(b-a)/n);
const round=v=>Math.round(v*10000)/10000;
const csv=(ctx,file,rows)=>ctx.download(file+'.csv',new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
const sample=(host,rows)=>{
  const dl=document.createElement('dl');
  for(const [k,v] of rows){add(dl,'dt',k);add(dl,'dd',v)}
  host.replaceChildren(dl);
};

export function mount(host,ctx){
  const {t}=ctx;
  const names={diffusion:t('二维扩散','Diffusion'),heat:t('热传导','Heat flow'),phase:t('相场演化','Phase field'),equilibrium:t('多相平衡','Phase equilibrium')};
  const state={model:'fields-1',kind:'diffusion',records:{}};
  if(ctx.state!=null){
    if(ctx.state.model!==state.model||!Object.hasOwn(names,ctx.state.kind)||!ctx.state.records)
      throw new Error(t('数值实验版本或记录无效。','Invalid numerical experiment version or record.'));
    state.kind=ctx.state.kind;
    for(const key of Object.keys(names))if(ctx.state.records[key])state.records[key]=ctx.state.records[key];
  }
  if(Object.hasOwn(names,ctx.payload?.kind))state.kind=ctx.payload.kind;
  const root=add(host,'section',null,'fd-lab');
  const tabs=add(root,'div',null,'fd-buttons fd-tabs');
  const pane=add(root,'div');
  const buttons={},save=record=>{
    state.records[state.kind]=record;
    ctx.save(state);
  };
  let close;
  function switchTo(kind){
    close?.();
    state.kind=kind;
    pane.replaceChildren();
    for(const k of Object.keys(buttons))buttons[k].setAttribute('aria-pressed',String(kind===k));
    const render=kind==='equilibrium'?drawEquilibrium:drawField;
    close=render(pane,ctx,state.records[kind],save,kind);
  }
  for(const [k,v] of Object.entries(names))buttons[k]=action(tabs,k,v,()=>{if(state.kind!==k)switchTo(k)});
  const jump=action(tabs,'parameters',t('参数','Parameters'),()=>{
    const input=pane.querySelector('.fd-rail select');
    input.focus({preventScroll:true});input.scrollIntoView({block:'start'});
  });
  jump.className='fd-jump';
  switchTo(state.kind);
  const dispose=()=>{close?.();close=null};
  ctx.signal?.addEventListener('abort',dispose,{once:true});
  return dispose;
}

// Trace both sides of each two-phase band from the invariant point to each
// pure endpoint. This is a series of continuous common tangents, not a spline fit.
function trace(p,reaction,t){
  const {T,contacts:[a,m,b]}=reaction;
  const [ta,tb]=phaseSets[p.mode].temperatures;
  const lines=Array.from({length:6},()=>[]);
  for(let i=0;i<37;i++){
    const u=600+i*(T-600)/37;
    const pair=envelope({...p,T:u}).ties[0].contacts;
    for(let j=0;j<2;j++)lines[4+j].push([pair[j].x,u]);
  }
  lines[4].push([a.x,T]);lines[5].push([b.x,T]);
  for(const [index,limit,edge,start] of [[0,ta,0,[a,m]],[2,tb,1,[b,m]]]){
    start.forEach((c,j)=>lines[index+j].push([c.x,T]));
    for(let i=1;i<45;i++){
      const u=T+i*(limit-T)/45;
      const pair=envelope({...p,T:u}).ties.at(edge?-1:0).contacts;
      for(let j=0;j<2;j++)lines[index+j].push([pair[edge?1-j:j].x,u]);
    }
    for(let j=0;j<2;j++)lines[index+j].push([edge,limit]);
  }
  const keys=p.mode==='eutectic'?[t('固相线','Solidus'),t('液相线','Liquidus')]:
    [t('α、β 端','α and β limits'),t('γ 端','γ limits')];
  const series=lines.map((data,i)=>({data,style:i>=4?'alt':i%2?'aux':'main',name:i===4?t('固溶度','Solvus'):keys[i]}));
  series.push({data:[[a.x,T],[b.x,T]],style:'tie',name:t('三相温度','Invariant')});
  return series;
}

function drawEquilibrium(host,ctx,record,save){
  const {t}=ctx;
  let p={...(record?.parameters??equilibriumDefaults)};
  const layout=add(host,'div',null,'fd-layout');
  const rail=add(layout,'div',null,'fd-rail'),main=add(layout,'div',null,'fd-main');
  const summary=add(main,'div',null,'fd-summary');
  const graphs=add(main,'div',null,'fd-plots');
  const result=add(main,'div',null,'fd-terms');
  const items={};
  const set=changes=>{
    for(const [k,v] of Object.entries(changes)){p[k]=v;items[k]?.(v)}
    draw();
  };
  const mode=choice(rail,'mode',t('三相反应','Reaction'),[
    ['eutectic',t('共晶','Eutectic')+' · L ⇌ α + β'],
    ['eutectoid',t('共析','Eutectoid')+' · γ ⇌ α + β']
  ],p.mode,v=>set({mode:v,T:v==='eutectic'?1120:910}));
  for(const [key,label,start,end,step] of [
    ['T',t('温度','Temperature')+' · K',600,1700,'any'],
    ['x','xB · mol/mol',0,1,.0001],
    ['omega','Ω · J/mol',-4000,4000,1],['asym','Λ · J/mol',-1400,1400,1]
  ])items[key]=number(rail,key,label,p[key],[start,end],step,v=>{p[key]=v;draw()},t,true);
  const controls=add(rail,'div',null,'fd-buttons');
  action(controls,'invariant',t('定位三相点','Triple point'),()=>set({T:triple.T,x:round(triple.contacts[1].x)}));
  action(controls,'reset',t('复位','Reset'),()=>{mode.value=equilibriumDefaults.mode;set(equilibriumDefaults)});
  action(controls,'export',t('导出曲线','Curves CSV'),()=>{
    const head=['T_K','xB','Omega_J_mol','Lambda_J_mol',...model.phases.map(v=>v.name+'_J_mol'),'eq_J_mol','phases','moleFractions'];
    const rows=ticks(0,1,400).map(x=>{
      const r=equilibriumAt(model,x);
      return [p.T,x,p.omega,p.asym,...model.phases.map(ph=>gibbs(ph,x)),r.G,r.contacts.map(c=>c.phase).join('+'),r.fractions?.join('|')??''];
    });
    csv(ctx,'binary-'+p.mode,[head,...rows]);
  });
  const left=plot(t('摩尔自由能','Molar Gibbs energy'),x=>set({x:round(x)}));
  const right=plot(t('温度与成分','Temperature and composition'),(x,y)=>set({x:round(x),T:Math.round(y)}));
  graphs.append(left.root,right.root);
  let lastKey,lastT,triple,model;
  function draw(){
    const key=[p.mode,p.omega,p.asym].join('/');
    const grid=ticks(0,1);
    if(lastKey!==key){
      triple=invariant(p);
      right.draw({x:[0,1],xticks:grid,y:[600,1700],yticks:[600,900,1200,1500,1700],
        xlabel:'xB · mol/mol',ylabel:'T · K',series:trace(p,triple,t),
        preview:(x,y)=>{
          const a=equilibriumAt(envelope({...p,T:y}),x);
          return 'x = '+fmt(x)+' · '+fmt(y,1)+' K · '+a.contacts.map(c=>c.phase).join(' + ');
        }});
    }
    if(lastT!==p.T||lastKey!==key){
      model=envelope(p);
      const series=model.phases.map((ph,i)=>({
        name:ph.name,style:['main','aux','alt'][i],data:ticks(0,1,220).map(x=>[x,gibbs(ph,x)/1000])
      }));
      for(const tie of model.ties)series.push({name:t('公切线','Tangent'),style:'tie',
        data:tie.contacts.map(c=>[c.x,(c.intercept+tie.m*c.x)/1000])});
      const values=series.flatMap(line=>line.data.map(pt=>pt[1]));
      const y0=Math.floor(Math.min(...values)),y1=Math.ceil(Math.max(...values));
      left.draw({x:[0,1],xticks:grid,y:[y0,y1],yticks:ticks(y0,y1),xlabel:'xB · mol/mol',
        ylabel:'G · kJ/mol',series,preview:x=>'x = '+fmt(x)+' · Gₑq = '+fmt(equilibriumAt(model,x).G/1000)+' kJ/mol'});
    }
    if(lastT!==p.T||lastKey!==key)for(const graph of [left,right]){
      const seen=new Set;
      for(const key of graph.root.querySelectorAll('.ep-key span')){
        if(seen.has(key.textContent))key.remove();
        seen.add(key.textContent);
      }
    }
    lastKey=key;lastT=p.T;
    const eq=equilibriumAt(model,p.x);
    left.mark(p.x,eq.G/1000,eq.contacts.map(c=>[c.x,gibbs(model.phases.find(ph=>c.phase===ph.name),c.x)/1000]));
    right.mark(p.x,p.T,eq.contacts.map(c=>[c.x,p.T]));
    const names=eq.contacts.map(c=>c.phase).join(' + ');
    summary.replaceChildren();
    add(summary,'strong',names+'　'+fmt(eq.G/1000,5)+' kJ/mol');
    add(summary,'span',eq.fractions?t('摩尔份额','Mole shares')+'　'+eq.fractions.map(n=>fmt(100*n,3)+'%').join(' · '):
      t('份额不唯一，需指定反应进度。','Shares are indeterminate without reaction progress.'));
    const fmtc=c=>c.phase+' '+fmt(c.x,5);
    sample(result,[
      [t('三相平衡','Invariant'),fmt(triple.T,4)+' K　'+triple.contacts.map(fmtc).join(' · ')],
      ...model.ties.map(tie=>[t('切点与斜率','Contacts and slope'),tie.contacts.map(fmtc).join(' · ')+'　'+fmt(tie.m,3)+' J/mol']),
      [t('纯端参考 A / B','References A / B'),model.phases.map(c=>c.name+' '+fmt(c.A)+' / '+fmt(c.B)).join('　')+' J/mol']
    ]);
    save({parameters:{...p},output:eq,level:2});
  }
  add(main,'small',t('点选自由能曲线改变成分，右图可同时改温度。圆点为平衡读数，方块为共存端点。假想体系，不能预测钢铁相变。',
    'Pick composition on the energy plot or set both axes on the diagram. Circles show equilibrium, squares show contacts. Fictitious system, unsuitable for steel predictions.'));
  const info=fold(main,t('由全局支撑线求相区','How the supporting line selects phases')+' · L2');
  add(info,'p','G = (1−x)Gᴬ + xGᴮ + RT[x ln x + (1−x) ln(1−x)] + x(1−x)[Ω + Λ(1−2x)]');
  add(info,'p',t('Ω 与非对称项 Λ 只施于 L 或 γ。对每相求 G−mx 的极小值，只有全局最低截距并列才可共存。两切点 a、b 间右相份额为 (x−a)/(b−a)。',
    'Only L or γ uses Ω and asymmetry Λ. Minimise G−mx for each phase. Only equal, globally lowest intercepts can coexist. Between contacts a and b, the right-hand share is (x−a)/(b−a).'));
  add(info,'p',t('定位三相点，再分别升降 10 K，比较可用切线与份额。这里没有铁碳数据库、磁性或间隙亚点阵。',
    'Find the triple point, then compare supports and shares 10 K above and below it. No iron–carbon database, magnetism or interstitial sublattices are used.'));
  cite(info,t('对照对称正规溶液','Symmetric regular solution'),entryURL('./index.html',ctx.lang,'guide/thermodynamics'));
  info.append(' · ');cite(info,t('铁碳教学图','Fe–Fe₃C teaching diagram'),entryURL('./index.html',ctx.lang,'guide/phase-diagram'));
  const external=fold(main,t('查看外部预计算表','Inspect an external precomputed table'));
  add(external,'p',t('仅本地只读预览 binary-equilibrium-1 JSON。外部值未经验证，不参与上图计算。禁止上传至服务器。',
    'Read-only local preview of binary-equilibrium-1 JSON. Unverified external data are separate from the plots. No upload.'));
  const input=add(external,'input');input.type='file';input.accept='.json';
  input.setAttribute('aria-label',t('预计算文件','Precomputed table'));
  const log=add(external,'div',null,'fd-preview');
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    try{
      if(file.size>1024*1024)throw new Error('1 MiB');
      const data=externalTable(JSON.parse(await file.text()));
      log.replaceChildren();
      add(log,'p',[data.engine,data.version,data.license,data.sha256,data.components.join('–'),data.rows.length].join(' · '));
      const table=add(log,'table'),tr=add(table,'tr');
      for(const key of Object.keys(data.rows[0]))add(tr,'th',key);
      for(const row of data.rows){const line=add(table,'tr');for(const v of Object.values(row))add(line,'td',v)}
    }catch{log.textContent=t('请检查来源、单位与格式。限 1 MiB、5000 行。','Check provenance, units and schema. Limit 1 MiB and 5000 rows.')}
  };
  draw();
  return ()=>{left.dispose();right.dispose()};
}

function drawField(host,ctx,record,save,kind){
  const {t}=ctx,heat=kind==='heat',phase=kind==='phase',unit=units[kind];
  let s=record?resume(record.checkpoint):createField(kind);
  if(s.kind!==kind)throw new Error(t('场类型不匹配。','Field type mismatch.'));
  let reference=record?.reference?resume(record.reference):null;
  if(reference&&reference.kind!==kind)throw new Error(t('对照类型不匹配。','Reference type mismatch.'));
  const clamp=(x,n)=>Number.isInteger(x)&&x>=0&&x<n?x:Math.floor(n/2);
  let x=clamp(record?.x,s.p.n),y=clamp(record?.y,s.ny),trace=record?.trace??[];
  if(!Array.isArray(trace)||trace.length>300||trace.some(r=>!Array.isArray(r)||r.length!==2||r.some(v=>!Number.isFinite(v))||r[0]<0||r[0]>s.time))
    throw new RangeError(t('历史记录损坏。','Corrupt history.'));
  let custom=!!record?.custom,rollback,frame,latest=0,tool='probe',drag,probeX,probeY;
  let lastSave=0;
  const layout=add(host,'div',null,'fd-layout');
  const rail=add(layout,'div',null,'fd-rail');
  const main=add(layout,'div',null,'fd-main');
  const buttons=add(main,'div',null,'fd-buttons fd-controls');
  const play=action(buttons,'play',t('运行','Run'),()=>{
    if(frame){pause();render();return}
    rollback={s:checkpoint(s),trace:trace.slice(),x,y};
    latest=0;frame=requestAnimationFrame(tick);syncButtons();
  });
  const single=action(buttons,'step',t('单步','Step'),()=>{pause();advance(s);render()});
  const batch=action(buttons,'steps',t('推进 32 步','32 steps'),()=>{pause();advance(s,32);render()});
  const cancel=action(buttons,'cancel',t('取消本轮','Cancel run'),()=>{
    pause();s=resume(rollback.s);trace=rollback.trace;({x,y}=rollback);rollback=null;locationControls();render();
  });
  const secondary=add(main,'div',null,'fd-buttons fd-controls fd-secondary');
  action(secondary,'reset',t('回到初场','Reset field'),()=>restart(s.p));
  const pin=action(secondary,'pin',t('保留对照','Pin reference'),()=>{pause();reference=resume(checkpoint(s));render()});
  const drop=action(secondary,'clear',t('清除对照','Clear reference'),()=>{reference=null;render()});
  action(secondary,'export',t('导出场','Field CSV'),()=>{
    pause();render();
    const fields=Object.keys(probe(s,0,0)),rows=[];
    const fluxUnit=heat?'W_m2':'kg_m2_s';
    const names={x:phase?'x':'x_m',y:phase?'y':'y_m',value:phase?'phi':heat?'T_K':'C_kg_m3',
      qx:'qx_'+fluxUnit,qy:'qy_'+fluxUnit,converted:'X',local:'f'};
    rows.push([phase?'tau':'time_s','column','row','initial',...fields.map(k=>names[k])]);
    for(let j=0;j<s.ny;j++)for(let i=0;i<s.p.n;i++){
      rows.push([s.time,i,j,s.start[j*s.p.n+i],...Object.values(probe(s,i,j))]);
    }
    csv(ctx,kind,rows);
  });
  const stats=add(main,'div',null,'fd-summary');
  const graphs=add(main,'div',null,'fd-plots');
  const field=add(graphs,'div',null,'fd-map');
  const toolbar=add(field,'div',null,'fd-tools');
  const selector=choice(toolbar,'tool',t('画布','Canvas'),[
    ['probe',t('点选读数','Probe')],['high',t('画初场 A','Draw initial A')],['low',t('画初场 B','Draw initial B')]
  ],tool,v=>{tool=v;if(tool!=='probe')pause();syncButtons()});
  const map=add(field,'canvas');
  map.tabIndex=0;
  map.setAttribute('aria-label',t('场分布，箭头移动，空格绘制初场。','Field, arrows to move and Space to paint the initial field.'));
  const g=map.getContext('2d');
  const scale=add(field,'div',null,'fd-scale');
  const low=add(scale,'span'),ramp=add(scale,'span'),high=add(scale,'span');
  ramp.setAttribute('aria-hidden','true');
  const line=add(field,'div',null,'fd-location');
  const reading=add(field,'div',null,'fd-reading');
  const chart=add(graphs,'div',null,'fd-chart');
  const profile=plot(t('水平剖面','Horizontal profile'),u=>select(Math.floor(u/s.p.length*s.p.n),y));
  const history=plot(phase?t('总自由能','Total free energy'):t('测点历史','Probe history'));
  chart.append(profile.root,history.root);
  const result=add(main,'div',null,'fd-terms');
  const compare=add(main,'div',null,'fd-reference');
  const note=add(main,'small');
  note.textContent=phase?
    t('白线标出 φ 变号的界面。τ 为无量纲时间。序参量不守恒，监测自由能下降。','White lines show sign changes in φ. Time τ is dimensionless. Monitor energy descent, not conservation of the order parameter.'):
    t('点选或用方向键移动。横剖面随测点更新，移动测点后重新记录局部历史。通量取右面和下面，正向为右、下。',
      'Pick a cell or use arrows. The horizontal profile follows the probe. Moving it starts a new local history. Fluxes point right and down through the corresponding faces.');
  const info=fold(main,t('方程、边界与复算','Equations, boundaries and replay')+' · L2');
  add(info,'p',phase?'∂φ/∂τ = κ∇²φ + Wφ(1−φ²)　·　F = ∫[W(1−φ²)²/4 + κ|∇φ|²/2] dA':
    heat?'ρcₚ∂T/∂t = ∇·(k∇T)　·　q = −k∇T　·　α = k/(ρcₚ)　·　qₙ = h(Tₛ−T∞)':
    '∂C/∂t = ∇·(D∇C)　·　D = D₀ exp(−Q/RT)　·　J = −D∇C');
  if(phase){
    add(info,'p',t('双阱势的极小值为 ±1。梯度能抑制突变。试将初场改成圆斑，观察界面曲率与收缩。不关联真实晶粒、钢种或时间。',
      'The double well has minima at ±1. Gradients cost energy. Try a disk and watch a curved interface shrink. No calibration to grains, alloys or physical time.'));
    cite(info,'Allen & Cahn (1979)','https://doi.org/10.1016/0001-6160(79)90196-2');
  }else{
    add(info,'p',t('各边应用同一条件。虚线左右分区，界面用调和平均。定值边界距中心半格，对流边界串联半格和表面热阻。总量按单位厚度计算，一维按单位面积。',
      'All outer faces share one condition. A dashed line divides the zones, with a harmonic mean at the interface. Fixed faces lie half a cell away. Convection adds a film resistance. Totals are per unit depth, or per unit area in 1D.'));
    if(heat)add(info,'p',t('组织指标 L1。局部速率 a = 0.55 exp[−((T−780)/120)²] s⁻¹。按 dX/dt = a(1−X) 累积，定义未转变组织的相对贡献 H* = 1−X。无潜热反馈、无量纲假设，不预测真实硬度。',
      'L1 transformation index. Use local rate a = 0.55 exp[−((T−780)/120)²] s⁻¹ and dX/dt = a(1−X). H* = 1−X represents the normalised contribution of untransformed material. No latent heat feedback or hardness prediction.'));
    else add(info,'p',t('D₀ 和 Q 取假想值。只有浓度储量，未模拟偏聚、晶界或相变。','D₀ and Q are illustrative. The model omits segregation, grain boundaries and transformations.'));
    cite(info,'NIST FiPy · Finite volume method','https://github.com/usnistgov/fipy/blob/master/docs/source/numerical/discret.rst');
  }
  add(info,'p',t('显式欧拉法。Δt 上限取最大流出率的倒数，相场还计入 2W。减半步长、加倍步数，在相同时间对照两次结果。项目保存初场和精确步数。曲线历史等间隔抽稀，仅保留部分读数。',
    'Explicit Euler. The maximum step is the reciprocal of the largest outgoing rate, including 2W for phase fields. Halve the step and double the step count to compare at equal time. Projects store initial values and exact step counts. Plotted histories are subsampled.'));
  const dataButtons=add(info,'div',null,'fd-buttons');
  action(dataButtons,'trace',t('导出历史','History CSV'),()=>{
    pause();render();csv(ctx,kind+'-trace',[[phase?'tau':'time_s',phase?'F':heat?'T_K':'C_kg_m3'],...trace]);
  });
  action(dataButtons,'replay',t('从初场复算','Replay from initial field'),()=>{
    pause();
    rollback={s:checkpoint(s),trace:trace.slice(),x,y};
    rollback.replay=s.steps;
    s=createField(kind,s.p,[...s.start]);trace=[];latest=0;
    frame=requestAnimationFrame(tick);render(false);
  });
  add(info,'p',t('复算到操作前的步数。取消本轮可还原。','Replay to the prior step count. Cancel run restores the earlier field.'));
  function syncButtons(){
    const running=!!frame,invalid=!!rail.querySelector('[aria-invalid=true]');
    play.textContent=running?t('暂停','Pause'):t('运行','Run');
    play.setAttribute('aria-pressed',String(running));
    play.disabled=!running&&(invalid||s.steps>=1e7);
    single.disabled=invalid||running||s.steps>=1e7;
    batch.disabled=invalid||running||s.steps>1e7-32;
    pin.disabled=invalid;
    cancel.disabled=!rollback;
    drop.hidden=!reference;
    for(const option of selector.options)if(option.value!=='probe')option.disabled=s.steps>0||running;
    if(s.steps>0||running)selector.value=tool='probe';
  }
  function pause(){
    cancelAnimationFrame(frame);frame=null;syncButtons();
  }
  function tick(time){
    if(ctx.signal?.aborted)return;
    if(time-latest>=40){
      const replay=rollback?.replay;
      const steps=Math.min(s.p.n<=64?8:2,(replay??1e7)-s.steps);
      if(steps>0)advance(s,steps,ctx.signal);
      if(s.steps===(replay??1e7)){pause();render();return}
      latest=time;render(time-lastSave>=1500);
    }
    frame=requestAnimationFrame(tick);
  }
  function restart(p,preserve=true){
    pause();
    s=createField(kind,p,custom&&preserve?[...s.start]:null);
    if(!preserve)custom=false;
    trace=[];rollback=null;
    x=Math.floor(p.n/2);y=Math.floor(s.ny/2);
    locationControls();render();
  }
  function select(i,j){
    const a=Math.max(0,Math.min(s.p.n-1,i)),b=Math.max(0,Math.min(s.ny-1,j));
    if(a===x&&b===y)return;
    x=a;y=b;if(!phase)trace=[];
    probeX(x+1);probeY?.(y+1);render(!frame);
  }
  function locationControls(){
    line.replaceChildren();
    probeX=number(line,'column',t('列','Column'),x+1,[1,s.p.n],1,v=>select(v-1,y),t);
    probeY=s.ny===1?null:number(line,'row',t('行','Row'),y+1,[1,s.ny],1,v=>select(x,v-1),t);
  }
  function paint(){
    if(tool==='probe'||frame||s.steps)return;
    const n=s.p.n;
    for(let j=Math.max(0,y-1);j<=Math.min(s.ny-1,y+1);j++)
      for(let i=Math.max(0,x-1);i<=Math.min(n-1,x+1);i++)s.start[n*j+i]=s.p[tool];
    custom=true;s=createField(kind,s.p,[...s.start]);rollback=null;trace=[];render();
  }
  function pick(e){
    const box=map.getBoundingClientRect();
    select(Math.floor((e.clientX-box.left)*s.p.n/box.width),Math.floor((e.clientY-box.top)*s.ny/box.height));
    paint();
  }
  map.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    drag=e.pointerId;map.setPointerCapture(drag);pick(e);
  };
  map.onpointermove=e=>{if(drag===e.pointerId)pick(e)};
  map.onpointerup=map.onpointercancel=map.onlostpointercapture=()=>{drag=null};
  map.onkeydown=e=>{
    const inc={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(inc){e.preventDefault();select(x+inc[0],y+inc[1])}
    if(e.key===' '){e.preventDefault();paint()}
  };
  function settings(){
    rail.replaceChildren();
    const p=s.p;
    if(heat)choice(rail,'dimension',t('维数','Dimension'),[[1,'1D'],[2,'2D']],p.dimension,v=>update('dimension',+v));
    const shapeLabels=[t('均匀 A','Uniform A'),t('左 A 右 B','A | B'),t('圆斑 A','Disk A'),t('余弦波','Cosine'),t('随机扰动','Noise')];
    choice(rail,'shape',t('初场','Initial field'),shapes.map((k,i)=>[k,shapeLabels[i]]),p.shape,v=>update('shape',v));
    const boundaryNames={film:t('对流','Convection'),fixed:t('定值','Fixed'),sealed:t('无通量','No flux'),periodic:t('周期','Periodic')};
    choice(rail,'boundary',t('边界','Boundary'),boundaries[kind].map(k=>[k,boundaryNames[k]]),p.boundary,v=>update('boundary',v));
    const labels={
      high:'A · '+unit.value,low:'B · '+unit.value,n:t('横向格数','Columns')+' N',length:t('边长','Side')+' · mm',
      cfl:'Δt / Δtₘₐₓ',ratio:heat?'k₂ / k₁':'D₂ / D₁',D0:'D₀ · m²/s',Q:'Q · J/mol',T:'T · K',k:'k₁ · W/(m·K)',
      rho:'ρ · kg/m³',cp:'cₚ · J/(kg·K)',h:'h · W/(m²·K)',reservoir:heat?'T∞ / Tₛ · K':'Cₛ · kg/m³',
      seed:t('随机种子','Seed'),W:'W',kappa:'κ'
    };
    const fields=['n','cfl',...phase?[]:['length'],'high','low'];
    if(p.shape==='noise')fields.push('seed');
    if(['film','fixed'].includes(p.boundary))fields.push('reservoir');
    if(p.boundary==='film')fields.push('h');
    fields.push(...(phase?['W','kappa']:heat?['k','ratio','rho','cp']:['T','ratio','D0','Q']));
    for(const key of fields)number(rail,key,labels[key],p[key],limits(kind,key),['seed','n'].includes(key)?1:'any',v=>update(key,v),t);
    function update(key,v){
      restart({...s.p,[key]:v},!['n','dimension','shape','seed'].includes(key));
      if(['dimension','shape','boundary'].includes(key))settings();
    }
    add(rail,'small',t('改参数即回到初场。改变格数、维数、形状或种子将替换手绘初场。先保留对照。','Editing resets time. Grid, dimension, shape and seed replace any drawing. Pin a reference first.'));
    action(rail,'restore',t('恢复示例参数','Restore defaults'),()=>{restart(initial[kind],false);settings()});
    rail.oninput=()=>{if(rail.querySelector('[aria-invalid=true]')){pause();render()}syncButtons()};
  }
  function render(persist=true){
    const {p}=s,d=diagnostics(s),cell=probe(s,x,y);
    const time=phase?'τ = '+fmt(s.time,4):'t = '+fmt(s.time,5)+' s';
    const mark=phase?'φ':heat?'T':'C';
    const unitText=phase?'':' '+unit.value;
    const value=phase?d.energy:cell.value;
    if(trace.at(-1)?.[0]!==s.time)trace.push([s.time,value]);
    if(trace.length>256)trace=trace.filter((_,i)=>i%2===0);
    stats.replaceChildren();
    add(stats,'strong',time+'　'+t('步','Step')+' '+s.steps);
    add(stats,'span','Δ'+(phase?'τ':'t')+' = '+fmt(s.dt,6)+(phase?'':' s'));
    add(stats,'span',mark+' = '+fmt(cell.value,5)+unitText);
    add(stats,'span',phase?'F = '+fmt(d.energy,6):(heat?'α₁':'D₁')+' = '+fmt(s.D,5)+' m²/s');
    const rows=[
      [mark,fmt(cell.value,5)+unitText],
      [t('均值','Mean'),fmt(d.mean,5)+unitText]
    ];
    if(phase)rows.push(['f(φ)',fmt(cell.local,5)]);
    else rows.push([heat?'qₓ / qᵧ':'Jₓ / Jᵧ',fmt(cell.qx,4)+(s.ny>1?' / '+fmt(cell.qy,4):'')+' '+unit.flux]);
    if(heat)rows.push(['X / H*',fmt(cell.converted,4)+' / '+fmt(1-cell.converted,4)]);
    sample(reading,rows);
    const totals=s.ny===1?' J/m²':' '+unit.total;
    sample(result,phase?[
      [t('局部能积分','Local energy'),fmt(d.local,6)],[t('梯度能','Gradient energy'),fmt(d.gradient,6)],
      [t('总能量变化','Change in F'),fmt(d.energy-diagnostics(createField(kind,p,[...s.start])).energy,6)]
    ]:[
      [t('总量','Integral'),fmt(d.integral,6)+totals],[t('边界净流入','Net influx'),fmt(d.transferred,6)+totals],
      [t('守恒残差','Balance error'),fmt(d.balance,5)+totals]
    ]);
    if(reference){
      const a=reference.p,r=diagnostics(reference);
      compare.textContent=t('对照','Reference')+'　'+a.n+' × '+reference.ny+' · '+a.length+' '+unit.length+
        ' · '+a.boundary+' · '+(heat?'k₁ = '+a.k+' W/(m·K)':phase?'κ = '+a.kappa:'T = '+a.T+' K')+
        ' · '+fmt(reference.time,5)+' '+unit.time+' · '+(phase?'F = '+fmt(r.energy,5):t('均值 ','Mean ')+fmt(r.mean,5)+unitText);
    }else compare.textContent='';
    const a=phase?-1:Math.min(p.low,p.high,d.low,...(['fixed','film'].includes(p.boundary)?[p.reservoir]:[]));
    const b=phase?1:Math.max(p.low,p.high,d.high,...(['fixed','film'].includes(p.boundary)?[p.reservoir]:[]));
    low.textContent=fmt(a);high.textContent=fmt(b)+unitText;
    drawMap(map,g,s,x,y,a,b);
    const curve=field=>{
      const {n,length}=field.p,j=Math.min(field.ny-1,Math.floor((y+.5)*field.ny/s.ny));
      return Array.from({length:n},(_,i)=>[(i+.5)*length/n,field.u[j*n+i]]);
    };
    const series=[{data:curve(s),name:t('当前','Current')}];
    if(reference)series.push({data:curve(reference),style:'aux',name:t('对照','Reference')});
    const xmax=Math.max(p.length,reference?.p.length??0);
    const values=series.flatMap(a=>a.data.map(pt=>pt[1]));
    const ymin=Math.min(a,...values),ymax=Math.max(b,...values,ymin+.001);
    profile.draw({x:[0,xmax],y:[ymin,ymax],xticks:ticks(0,xmax),yticks:ticks(ymin,ymax,2),
      xlabel:phase?'x':'x · mm',ylabel:mark+unitText,series,preview:u=>{
        const i=Math.floor(u/p.length*p.n);
        return 'x = '+fmt(u)+(i>=0&&i<p.n?' · '+mark+' = '+fmt(series[0].data[i][1],5)+unitText:'');
      }});
    profile.mark(...series[0].data[x]);
    const h=trace.map(v=>v[1]),min=Math.min(...h),max=Math.max(...h,min+.02);
    const m=Math.max(s.time,s.dt);
    const factor=m>1e4||m<.1?10**Math.floor(Math.log10(m)):1;
    const first=trace[0][0]/factor,last=first===s.time/factor?first+s.dt/factor:s.time/factor;
    const data=trace.map(([t,y])=>[t/factor,y]);
    history.draw({x:[first,last],y:[min,max],xticks:ticks(first,last,2),yticks:ticks(min,max,2),
      xlabel:(phase?'τ':'t · s')+(factor===1?'':' × '+factor.toExponential(0)),ylabel:phase?'F':mark+unitText,
      series:[{data}],preview:u=>{
        const [at,v]=data.reduce((prev,q)=>Math.abs(prev[0]-u)<Math.abs(q[0]-u)?prev:q);
        return (phase?'τ':'t')+' = '+fmt(at*factor,5)+' · '+fmt(v,6)+unitText;
      }});
    history.mark(s.time/factor,value);
    syncButtons();
    if(persist)lastSave=performance.now();
    if(persist)save({checkpoint:checkpoint(s),reference:reference?checkpoint(reference):null,trace:trace.slice(),x,y,custom,output:d,level:2});
  }
  const hidden=()=>{if(document.hidden&&frame){pause();render()}};
  const outside=e=>{if(frame&&!host.contains(e.target)){pause();render()}};
  document.addEventListener('focusin',outside);
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('visibilitychange',hidden);
  settings();locationControls();render();
  return ()=>{
    if(frame){pause();render()}
    document.removeEventListener('visibilitychange',hidden);
    document.removeEventListener('focusin',outside);
    document.removeEventListener('pointerdown',outside,true);
    profile.dispose();history.dispose();
  };
}

const palette=Array.from({length:256},(_,i)=>{
  const colors=[[22,59,76],[32,100,95],[71,138,112],[154,183,123],[214,207,139],[249,231,171]];
  const f=i/51,j=Math.min(4,Math.floor(f));
  return 'rgb('+colors[j].map((a,k)=>Math.round(a+(colors[j+1][k]-a)*(f-j))).join(',')+')';
});
function drawMap(canvas,g,s,x,y,low,high){
  const {p,ny,u}=s,n=p.n,cell=6;
  const w=n*cell,h=ny===1?Math.round(w/4):ny*cell;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const scale=high-low;
  const sy=h/ny;
  for(let i=0;i<u.length;i++){
    const v=scale?(u[i]-low)/scale:.5;
    g.fillStyle=palette[Math.round(v*255)];
    g.fillRect((i%n)*cell,Math.floor(i/n)*sy,cell,sy);
  }
  g.beginPath();g.strokeStyle='#fff';g.lineWidth=1.3;
  if(s.kind==='phase'){
    for(let j=0;j<ny;j++)for(let i=0;i<n;i++){
      const index=j*n+i,a=u[index]>=0;
      if(i&&(u[index-1]>=0)!==a){g.moveTo(i*cell,j*sy);g.lineTo(i*cell,(j+1)*sy)}
      if(j&&(u[index-n]>=0)!==a){g.moveTo(i*cell,j*sy);g.lineTo((i+1)*cell,j*sy)}
    }
  }else{
    const mid=Math.floor(n/2)*cell;
    g.moveTo(mid,0);g.lineTo(mid,h);g.setLineDash([5,4]);
  }
  g.stroke();g.setLineDash([]);
  const cx=(x+.5)*cell,cy=(y+.5)*sy;
  g.beginPath();g.moveTo(0,cy);g.lineTo(w,cy);g.moveTo(cx,0);g.lineTo(cx,h);
  const size=Math.max(1,w/300);
  g.lineWidth=size*2.2;g.strokeStyle='#142e28';g.stroke();
  g.lineWidth=size;g.strokeStyle='#fff';g.stroke();
  g.beginPath();g.arc(cx,cy,Math.max(2.5,size*4),0,Math.PI*2);g.fillStyle='#942f1f';g.fill();g.stroke();
}
