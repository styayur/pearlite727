import { equilibrium, slowCooled, pureIronState, CONST, PHASES, reactions } from './science.js';
import { simulateCooling, coolingSweep } from './thermal.js';
import { createLabScene } from './view3d.js';
import { drawPhase, drawCooling, drawSweep, drawPureIron, drawElastic } from './charts.js';
import { VERSION, COLORS, SOURCES, LATTICES, MATERIALS, TASKS } from './data.js';
import { decodeExperimentRecord } from './records.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const setHTML=(el,html)=>{if(el.dataset.htmlKey!==html){el.innerHTML=html;el.dataset.htmlKey=html;}};
const icon=name=>'<svg aria-hidden="true"><use href="#ic-'+name+'"/></svg>';
const pct=v=>v===null?'比例未定':(v*100).toFixed(1)+'%';
const range=(id,min,max,step,value,label)=>'<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" aria-label="'+label+'">';
const sourceList=indices=>'<ul class="source-list">'+indices.map(i=>'<li><a href="'+SOURCES[i].url+'" target="_blank" rel="noreferrer">'+SOURCES[i].name+'</a><br>'+SOURCES[i].scope+'</li>').join('')+'</ul>';
let progress={};try{const saved=JSON.parse(localStorage.getItem('pearlite727-progress')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))for(const t of TASKS)if(saved[t.id]===true)progress[t.id]=true;}catch{}
const state={mode:'microstructure',carbon:.40,temperature:726,lattice:'bcc',grainCount:48,seed:727,cutaway:true,auto:false,wide:false,plotView:'phase',cooling:1,nucleation:'heterogeneous',treatment:'none',coolingPlot:'time',cursor:0,material:'normalized',stress:150,activeTask:'pearlite'};
const cutawayByMode={microstructure:true,lattice:false,solidification:false,specimen:false};
let thermal=simulateCooling(state), sweep=coolingSweep(state), baseline=null, playing=false, timer=null, played=false, scrubbed=false, infoSeen=false, selection=null, oldFocus=null, drawerKind='info', lastToast=0;
const scene=createLabScene($('#scene'),hit=>{selection=hit;openDrawer('info');});

function phaseSummary(eq,slow) {
  let out='<div class="control-heading"><span>当前相 · 质量分数</span><b>'+(!eq.supported?'未覆盖':eq.invariant?'转变中':'模型')+'</b></div>';
  if(!eq.supported)out+='<p class="small-note">此区域尚无统一定量数据。可以查看转变机制与来源。</p>';
  else {out+=eq.phases.map(p=>'<div class="phase-row"><span><i class="swatch" style="background:'+COLORS[p.id]+'"></i>'+p.symbol+' '+p.name+'</span><b>'+pct(p.fraction)+'</b></div>').join('');
    if(!eq.invariant)out+='<div class="phase-bar">'+eq.phases.map(p=>'<i style="width:'+p.fraction*100+'%;background:'+COLORS[p.id]+'"></i>').join('')+'</div>';
    else out+='<p class="small-note">恰在转变温度。还需要转变进度，才能确定比例。</p>';
  }
  if(state.temperature<727&&slow.supported&&slow.pearliteFraction>0)out+='<div class="inline-stat"><span>珠光体（组织）</span><b>'+pct(slow.pearliteFraction)+'</b></div><p class="small-note">组织比例取理想缓冷至727°C刚下方；图中体积与片层仅示意。</p>';
  out+='<button class="text-button more-info" data-info>理解相与组织 <span aria-hidden="true">ⓘ</span></button>';
  return out;
}
function taskCard() {
  const t=TASKS.find(t=>t.id===state.activeTask)||TASKS[0];
  return '<div class="challenge-card"><button data-tasks><span class="challenge-label">'+icon('task')+' '+(progress[t.id]?'已完成 · 选择新挑战':'当前挑战')+'</span><h3>'+t.title+'</h3><p>'+t.brief+'</p></button></div>';
}
function renderControls(eq,slow) {
  let html='';
  if(state.mode==='microstructure')html='<span class="eyebrow">COMPOSITION & TEMPERATURE</span><h2>从一块钢开始</h2><div class="control-group"><div class="control-heading"><span>碳含量</span><b>Fe–C</b></div><div class="value-line"><output id="carbon-value" class="big-value">'+state.carbon.toFixed(2)+'</output><span class="unit">wt% C</span></div>'+range('carbon',0,6.67,.01,state.carbon,'碳质量百分比')+'<div class="range-ends"><span>0 · 纯铁</span><span>6.67 · Fe₃C</span></div><div class="presets">'+[.2,.4,.76,1.2,4.3].map(c=>'<button class="chip '+(state.carbon===c?'active':'')+'" data-carbon="'+c+'">'+c.toFixed(2)+'</button>').join('')+'</div></div><div class="control-group"><div class="control-heading"><span>温度</span><b>近平衡浏览</b></div><div class="value-line"><output id="temperature-value" class="big-value">'+state.temperature+'</output><span class="unit">°C</span></div>'+range('temperature',20,1600,1,state.temperature,'温度，摄氏度')+'<div class="range-ends"><span>20</span><span>1600</span></div><div class="presets"><button class="chip" data-temperature="726">共析刚下</button><button class="chip" data-temperature="900">900°C</button><button class="chip" data-reaction="eutectic">共晶</button></div></div><div class="control-rule"></div><div class="phase-section">'+phaseSummary(eq,slow)+'</div>'+taskCard();
  if(state.mode==='lattice')html='<span class="eyebrow">ATOMIC ARRANGEMENT</span><h2>在原子之间</h2><div class="control-group"><div class="control-heading"><span>常见晶体结构</span></div><div class="option-list">'+['bcc','fcc','hcp'].map(id=>'<button data-lattice="'+id+'" class="'+(state.lattice===id?'active':'')+'" aria-pressed="'+(state.lattice===id)+'"><span>'+LATTICES[id].name+'</span><small>'+LATTICES[id].short+'</small></button>').join('')+'</div></div><div class="control-group"><div class="control-heading"><span>合金中的原子</span></div><div class="option-list">'+['substitutional','interstitial','compound','mixture'].map(id=>'<button data-lattice="'+id+'" class="'+(state.lattice===id?'active':'')+'" aria-pressed="'+(state.lattice===id)+'">'+LATTICES[id].name+'</button>').join('')+'</div></div><p class="small-note full">晶胞是周期排布的重复单元。这里的原子尺寸和浓度都经过示意性放大。</p><button class="text-button more-info" data-info>查看这个结构 ⓘ</button>'+taskCard();
  if(state.mode==='solidification')html='<span class="eyebrow">NUCLEATION & GROWTH</span><h2>从液体到晶体</h2><div class="control-group"><div class="control-heading"><span>形核方式</span></div><div class="option-list"><button data-nucleation="heterogeneous" class="'+(state.nucleation==='heterogeneous'?'active':'')+'">借助界面 <small>异质</small></button><button data-nucleation="homogeneous" class="'+(state.nucleation==='homogeneous'?'active':'')+'">液体内部 <small>均质</small></button></div></div><div class="control-group"><div class="control-heading"><span>散热强度</span><b>相对值</b></div><div class="value-line"><output id="cooling-value" class="big-value">'+state.cooling.toFixed(2)+'</output><span class="unit">×</span></div>'+range('cooling',.25,4,.05,state.cooling,'相对散热强度')+'<div class="range-ends"><span>0.25</span><span>4.00</span></div><label class="check-row"><input id="inoculation" type="checkbox" '+(state.treatment==='inoculation'?'checked':'')+'>加入孕育剂（示意）</label></div><div class="control-group full"><button id="run" class="primary-button">'+icon(playing?'pause':'play')+(playing?'暂停观察':'运行凝固实验')+'</button>'+range('cursor',0,320,1,state.cursor,'回看凝固时间')+'<div class="range-ends"><span>熔体</span><span>凝固完成</span></div></div><div class="phase-section" id="thermal-stats"></div><button class="text-button more-info" data-info>解释这段曲线 ⓘ</button>'+taskCard();
  if(state.mode==='specimen')html='<span class="eyebrow">PROCESS & PROPERTY</span><h2>让性能有来处</h2><div class="control-group"><div class="control-heading"><span>材料状态</span><b>厂家资料</b></div><div class="option-list">'+Object.entries(MATERIALS).map(([id,m])=>'<button data-material="'+id+'" class="'+(state.material===id?'active':'')+'">'+m.name+'</button>').join('')+'</div><p class="small-note">Ovako 047A · 20 mm圆棒<br>比较具有来源的处理状态。</p></div><div class="control-group"><div class="control-heading"><span>拉伸应力</span><b>线弹性段</b></div><div class="value-line"><output id="stress-value" class="big-value">'+state.stress+'</output><span class="unit">MPa</span></div>'+range('stress',0,290,1,state.stress,'拉伸应力，兆帕')+'<div class="range-ends"><span>0</span><span>290</span></div><div class="inline-stat"><span>计算应变</span><b id="strain-value"></b></div></div><div class="phase-section" id="material-stats"></div><div class="control-group full"><button id="deliver" class="primary-button">'+icon('task')+'交付这个状态</button></div><button class="text-button more-info" data-info>工艺、条件与来源 ⓘ</button>'+taskCard();
  $('#controls').innerHTML=html;
}
function thermalStats(){const p=thermal.samples[state.cursor];return '<div class="control-heading"><span>当前时刻</span><b>'+p.t.toFixed(1)+' τ</b></div><div class="phase-row"><span>样品温度</span><b>'+p.T.toFixed(1)+' °C</b></div><div class="phase-row"><span>固相分数</span><b>'+pct(p.solidFraction)+'</b></div><div class="phase-row"><span>形核过冷度</span><b>'+thermal.stats.undercooling.toFixed(1)+' K</b></div><p class="small-note">纯金属机制模型 · 时间与晶粒长度未标定。数据不能代替实际铁或合金实验。</p>';}
function materialStats(){const m=MATERIALS[state.material];return '<div class="control-heading"><span>此状态的参考性能</span><b>资料</b></div><div class="phase-row"><span>屈服强度下限</span><b>'+m.yieldMin+' MPa</b></div><div class="phase-row"><span>抗拉强度</span><b>'+(m.tensile[0]===m.tensile[1]?m.tensile[0]:m.tensile.join('–'))+' MPa</b></div><div class="phase-row"><span>断后伸长率 A₅</span><b>'+m.elongation+'%</b></div><p class="small-note">'+m.condition+' · '+m.dimension+'<br>抗拉数值：'+m.tensileKind+'。不是当前加载过程的测试结果。</p>';}
function syncControls(eq,slow){
  [['carbon',state.carbon.toFixed(2)],['temperature',state.temperature],['cooling',state.cooling.toFixed(2)],['stress',state.stress]].forEach(([id,val])=>{const e=$('#'+id+'-value');if(e)e.textContent=val;});
  if(state.mode==='microstructure')$('.phase-section').innerHTML=phaseSummary(eq,slow);
  if($('#thermal-stats'))$('#thermal-stats').innerHTML=thermalStats();
  if($('#material-stats'))$('#material-stats').innerHTML=materialStats();
  if($('#strain-value'))$('#strain-value').textContent=(state.stress/(MATERIALS[state.material].E*1000)*100).toFixed(3)+'%';
  if($('#cursor'))$('#cursor').value=state.cursor;
  $$('[data-carbon]').forEach(e=>e.classList.toggle('active',Math.abs(state.carbon-Number(e.dataset.carbon))<.001));
}
function update(full=false){
  const eq=equilibrium(state.carbon,state.temperature),slow=slowCooled(state.carbon),s={...state,phases:eq.phases,unsupported:!eq.supported,indeterminate:eq.fractionsIndeterminate,quantitativeMicrostructure:slow.supported&&state.temperature<727,pearliteFraction:state.temperature<727&&slow.supported?slow.pearliteFraction:undefined};
  if(full)renderControls(eq,slow);syncControls(eq,slow);
  $$('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===state.mode);b.setAttribute('aria-pressed',b.dataset.mode===state.mode);});
  $('#cutaway').classList.toggle('active',state.cutaway);$('#cutaway').setAttribute('aria-pressed',state.cutaway);
  $('#rotate').classList.toggle('active',state.auto);$('#rotate').setAttribute('aria-pressed',state.auto);
  let title='',subtitle='',tag='',eyebrow='',scale='',caption='';
  if(state.mode==='microstructure'){
    title=state.plotView==='pure'?'纯铁，也会改变结构。':state.temperature<727?(state.carbon>.022&&state.carbon<.76?'铁素体与珠光体':state.carbon===.76?'珠光体，一层又一层。':state.carbon>2.14?'铸铁：相与组织的区别。':state.carbon>.76?'珠光体与先共析渗碳体':'从铁素体开始。'):eq.region;
    subtitle=state.plotView==='pure'?pureIronState(state.temperature).note.split('。')[0]+'。':eq.invariant?'处于转变温度；比例还需给定转变进度。':!eq.supported?'当前温度与成分超出这套数据的定量覆盖。':'改变成分与温度，探索近平衡下的内部组织。';
    tag='形貌示意 · 比例模型';eyebrow=state.plotView==='pure'?'PURE IRON / ALLOTROPY':'FE–FE₃C / NEAR EQUILIBRIUM';scale=eq.invariant?'转变共存示意 · 比例未定':!eq.supported?'定量未覆盖 · 中性几何不代表确定相态':'组织尺度 · 几何体积与片层间距仅示意';
    caption=eq.phases.map(p=>'<span><i class="swatch" style="background:'+COLORS[p.id]+'"></i>'+p.symbol+' '+p.name+'</span>').join('');
  }
  if(state.mode==='lattice'){const l=LATTICES[state.lattice];title=l.name;subtitle=l.subtitle;tag=state.lattice==='compound'?'计量示意 · 非真实晶胞':'原子排布示意';eyebrow='CRYSTAL STRUCTURE / '+l.short;scale='原子尺度 · 球半径与浓度仅示意';caption='<span><i class="swatch" style="background:#b8c9d0"></i>主体原子</span>'+(['substitutional','interstitial','compound','mixture'].includes(state.lattice)?'<span><i class="swatch" style="background:#c66b47"></i>溶质 / 第二种原子</span>':'');}
  if(state.mode==='solidification'){const p=thermal.samples[state.cursor];s.temperature=p.T;s.carbon=0;s.solidFraction=p.solidFraction;s.nuclei=p.nuclei;s.grainCount=Math.max(1,Math.min(72,thermal.stats.finalNuclei));s.phases=[{id:'liquid',fraction:1-p.solidFraction},{id:'delta',fraction:p.solidFraction}];title=p.solidFraction<.001?'等待第一粒晶体。':p.solidFraction<.99?'形核，长大，相遇。':'一个新的固体。';subtitle='温度、形核与潜热，共同写出这条曲线。';tag='未标定教学模型';eyebrow='SOLIDIFICATION / LATENT HEAT';scale='晶粒生长示意 · 固定观察体积';caption='<span>固相 '+pct(p.solidFraction)+'</span><span>已激活晶核 '+p.nuclei+'</span>'+(baseline?'<span>蓝线：保留的对照实验</span>':'');}
  if(state.mode==='specimen'){const m=MATERIALS[state.material];s.stress=state.stress/290;s.elasticModulusGPa=m.E;title=m.name;subtitle='同一牌号，处理状态让性能有了区别。';tag='厂家资料 · 弹性模型';eyebrow='C45 / PROCESS HISTORY';scale='试样尺度 · 弹性形变放大100倍';caption='<span>σ '+state.stress+' MPa</span><span>ε '+(state.stress/(m.E*1000)*100).toFixed(3)+'%</span><span>只模拟屈服前</span>';}
  $('#model-title').textContent=title;$('#model-subtitle').textContent=subtitle;$('#model-tag').textContent=tag;$('#eyebrow').textContent=eyebrow;$('#scale-note').textContent=scale;$('#model-caption').innerHTML=caption;
  scene.update(s);scene.setAutoRotate(state.auto);renderPlot();
}
function renderPlot(){
  const el=$('#plot'),actions=$('#plot-actions');
  if(state.mode==='microstructure'){
    $('#plot-title').textContent=state.plotView==='pure'?'纯铁冷却时序':'铁—渗碳体相图';$('#plot-note').textContent=state.plotView==='pure'?'点选曲线看晶体结构':'点选相图，模型与比例同步';
    setHTML(actions,'<button data-plot="phase" class="'+(state.plotView==='phase'?'active':'')+'">相图</button><button data-plot="pure" class="'+(state.plotView==='pure'?'active':'')+'">纯铁冷却</button>'+(state.plotView==='phase'?'<button id="map-wide">'+(state.wide?'查看钢区':'全相图')+'</button>':''));
    if(state.plotView==='phase')drawPhase(el,state,(c,T)=>{state.carbon=c;state.temperature=T;update(true);checkTasks();});else drawPureIron(el,state.temperature,T=>{state.carbon=0;state.temperature=T;update(true);});
    setHTML($('#plot-footer'),state.plotView==='phase'?'<span>分段直线教学近似 · wt%为碳质量百分比</span><button class="text-button" data-info>参数与反应式 ⓘ</button>':'<span>时间与平台长度仅示意；770°C不是晶格转变</span><button class="text-button" data-info>同素异构 ⓘ</button>');
  }
  if(state.mode==='lattice'){
    const l=LATTICES[state.lattice];$('#plot-title').textContent='读懂一个结构';$('#plot-note').textContent='几何信息';setHTML(actions,'<button data-info>概念与来源 ⓘ</button>');
    const basic=['bcc','fcc','hcp'].includes(state.lattice);
    el.innerHTML='<div class="lattice-insight">'+(basic?'<div><strong>'+l.count+'</strong><span>等效原子 / 常规胞</span></div><div><strong>'+l.coordination+'</strong><span>最近邻配位数</span></div><div><strong>'+l.packing+'</strong><span>理想硬球堆积率</span></div>':'<p>'+l.note+'</p>')+'</div>';
    setHTML($('#plot-footer'),'<span>晶胞 ≠ 晶核 ≠ 晶粒</span><span>'+(['bcc','fcc','hcp'].includes(state.lattice)?'所有模型均可拖动旋转':'元素比例示意独立于铁碳相图滑块')+'</span>');
  }
  if(state.mode==='solidification'){
    $('#plot-title').textContent=state.coolingPlot==='time'?'温度—时间':state.coolingPlot==='grain'?'散热与晶粒尺度':'散热与形核过冷';$('#plot-note').textContent='同一教学模型 · 同一随机种子';
    setHTML(actions,'<button class="'+(state.coolingPlot==='time'?'active':'')+'" data-coolingplot="time">过程</button><button class="'+(state.coolingPlot==='undercooling'?'active':'')+'" data-coolingplot="undercooling">过冷</button><button class="'+(state.coolingPlot==='grain'?'active':'')+'" data-coolingplot="grain">晶粒</button><button id="baseline">'+(baseline?'清除对照':'保留对照')+'</button>');
    if(state.coolingPlot==='time')drawCooling(el,thermal,state.cursor,i=>{pause();state.cursor=i;scrubbed=true;update(false);checkTasks();},baseline);else drawSweep(el,sweep,state.coolingPlot);
    setHTML($('#plot-footer'),'<span>'+(state.coolingPlot==='time'?'τ：归一化时间，非秒':'散热强度不是冷却速率；本曲线不适用于任意合金')+'</span><button id="nucleation-point" class="text-button">回看形核点</button>');
  }
  if(state.mode==='specimen'){
    $('#plot-title').textContent='线弹性加载';$('#plot-note').textContent='参考E = 210 GPa';setHTML(actions,'<button data-info>资料与计算边界 ⓘ</button>');drawElastic(el,MATERIALS[state.material],state.stress);setHTML($('#plot-footer'),'<span>σ = Eε · 未模拟塑性、颈缩或断裂</span><span>性能卡来自资料，不由曲线反推</span>');
  }
}
function recompute(){pause();thermal=simulateCooling(state);sweep=coolingSweep(state);state.cursor=0;played=false;scrubbed=false;}
function pause(){playing=false;if(timer)clearInterval(timer);timer=null;const run=$('#run');if(run)run.innerHTML=icon('play')+'运行凝固实验';}
function play(){if(playing){pause();return;}if(state.cursor>=320)state.cursor=0;playing=true;played=true;if($('#run'))$('#run').innerHTML=icon('pause')+'暂停观察';timer=setInterval(()=>{state.cursor=Math.min(320,state.cursor+2);update(false);if(state.cursor===320){pause();toast('凝固完成。点击曲线或拖动时间轴，回看第一粒晶体。');}},55);}
function setMode(mode){pause();cutawayByMode[state.mode]=state.cutaway;state.mode=mode;state.cutaway=cutawayByMode[mode];selection=null;update(true);}
function toast(message){const stamp=Date.now();lastToast=stamp;$('#toast').textContent=message;$('#toast').classList.add('show');setTimeout(()=>{if(stamp===lastToast)$('#toast').classList.remove('show');},4500);}
function complete(id){if(progress[id])return;progress[id]=true;try{localStorage.setItem('pearlite727-progress',JSON.stringify(progress));}catch{}toast('完成挑战：'+TASKS.find(t=>t.id===id).title+'。');const card=$('.challenge-card');if(card)card.outerHTML=taskCard();}
function checkTasks(deliver=false){
  const t=state.activeTask;
  if(t==='pearlite'&&state.mode==='microstructure'&&Math.abs(state.carbon-.76)<.005&&state.temperature===726)complete(t);
  if(t==='half'&&state.mode==='microstructure'&&state.temperature===726&&Math.abs((slowCooled(state.carbon).pearliteFraction??-1)-.5)<.011)complete(t);
  if(t==='austenite'&&state.mode==='microstructure'&&Math.abs(state.carbon-.76)<.01&&equilibrium(state.carbon,state.temperature).regionId==='gamma')complete(t);
  if(t==='interstitial'&&state.mode==='lattice'&&state.lattice==='interstitial'&&infoSeen)complete(t);
  if(t==='solidify'&&state.mode==='solidification'&&played&&scrubbed&&thermal.samples[state.cursor].nuclei>0&&thermal.samples[state.cursor].solidFraction<.6)complete(t);
  if(t==='deliver'&&deliver&&state.mode==='specimen'){const m=MATERIALS[state.material];if(m.yieldMin>=350&&m.elongation>=14)complete(t);else toast('这个资料状态的屈服下限不足350 MPa。比较另一个处理状态。');}
}
function infoHTML(){
  let html='';const eq=equilibrium(state.carbon,state.temperature),slow=slowCooled(state.carbon);
  if(selection)html+='<p>选中：<strong>'+esc(selection.name||selection.id||'模型对象')+'</strong></p>';
  if(state.mode==='microstructure'){
    html+='<h3>从组元到组织</h3><p>组元是构成合金体系的独立组分；本例为Fe与C。合金系指由这些组元组成的一系列合金，本例是二元Fe–C体系。</p><h3>相与组织，分两层理解</h3><p>相是成分与结构具有均一特征的部分；组织是这些相的形状、尺寸、分布和组合。铁素体、奥氏体、渗碳体是相。珠光体是铁素体与渗碳体的共析组织；莱氏体是共晶形成的奥氏体与渗碳体组织，继续冷却还会变化。</p><p><strong>100%珠光体仍然是两相。</strong>按本数据口径，在727°C刚下方约含88.9%铁素体和11.1%渗碳体（质量）。</p><h3>当前选择</h3><p>'+state.carbon.toFixed(2)+' wt%C · '+state.temperature+'°C<br>'+esc(eq.region)+'</p><p>'+esc(eq.note)+'</p>';
    if(state.temperature<727)html+='<p>'+esc(slow.note)+'</p>';
    html+='<h3>质量分数的计算</h3><div class="formula">w₂ = (C₀ − C₁) / (C₂ − C₁)<br>w₁ + w₂ = 1</div><p>杠杆定律（用两端成分求各相比例）给出的是质量分数。画面中的几何体积、晶粒形状与片层间距只用于识别形貌；若要定量显示体积分数，还需要各相在对应温度的密度。</p><h3>三种转变</h3><table><tr><th>转变</th><th>温度</th><th>相转变关系</th></tr>'+reactions.map(r=>'<tr><td>'+r.name+'</td><td>'+r.temperature+'°C</td><td>'+r.equation+'</td></tr>').join('')+'</table><p>这些是相转变式，不是等质量相加的分子反应式。在三相共存的温度线上，还需焓或转变进度才能确定比例；程序不会把“未定”写成0%。</p><h3>一套明确的教学参数</h3><p>共析点0.76 wt%C / 727°C；共晶点4.30 wt%C / 1147°C；奥氏体最大溶碳量2.14 wt%；渗碳体6.67 wt%C。其他教材可能采用0.77、0.80或2.11等近似，本版不混用参数。</p><h3>纯铁的冷却顺序</h3><div class="formula">液态 → δ(BCC) → γ(FCC) → α(BCC)<br>1538°C / 1394°C / 912°C</div><p>同素异构指同一元素具有不同晶体结构。770°C附近的居里变化只改变磁性，晶格仍是BCC。纯铁曲线的时间与平台长度未标定。</p><h3>本版还不能算什么</h3><p>这是Fe–Fe₃C亚稳体系（允许渗碳体存在的近似体系），不包含石墨化和灰铸铁。相界用直线近似；高碳高温一部分区域没有选定统一边界，明确返回未覆盖。相图不包含相变速度，不能由它推出淬火的马氏体、残余奥氏体或真实性能。</p>'+sourceList([0,1,3]);
  }
  if(state.mode==='lattice'){
    const l=LATTICES[state.lattice];html+='<h3>'+l.name+'</h3><p>'+l.note+'</p><h3>三个容易混淆的尺度</h3><p><strong>晶胞：</strong>周期排布的重复单元。<br><strong>晶核：</strong>能够开始稳定长大的微小新相区域。<br><strong>晶粒：</strong>晶体取向基本一致的一块区域。</p><p>几种晶胞与合金原子演示是独立的概念观察；切换它们不会把铁碳沙盒“变成HCP钢”。</p><h3>强化的联系</h3><p>位错是晶体中的线状缺陷，其运动是金属塑性变形的重要机制。细晶、固溶、加工硬化和第二相可用不同方式阻碍位错运动。本版尚未实现位错动力学或用它定量预测强度。</p>'+sourceList([2,0]);
  }
  if(state.mode==='solidification'){
    const p=thermal.samples[state.cursor];html+='<h3>这个时刻</h3><p>τ = '+p.t.toFixed(2)+'；T = '+p.T.toFixed(1)+'°C；固相 '+pct(p.solidFraction)+'；已激活晶核 '+p.nuclei+'。</p><p>'+(p.solidFraction<.001?'液体仍在冷却。达到熔点以下并不意味着立刻结晶：形成稳定晶核还需要跨过能量门槛。':p.solidFraction<.99?'晶核正在长大，凝固放出潜热，使温降放慢；某些条件下会出现再辉，即短时回温。':'凝固已完成，潜热释放结束，固体继续散热。')+'</p><h3>温度是计算结果</h3><div class="formula">m cₚ · dT/dt = −hA(T − T环境)<br> + mL · dfₛ/dt</div><p>集中参数模型把整个小试样近似成同一温度。你调的是散热强度，不是强制规定的降温速度；潜热通过固相增长反馈到温度。内部温差、流动和溶质偏析没有被求解。</p><h3>形核与晶粒</h3><p>均质形核（在液体内部形成晶核）和异质形核（借助外来界面形成晶核）具有不同门槛。孕育剂在这个模型中增加可用的异质形核位置；开启后有效形核机制为异质。</p><p>过冷度ΔT = 1538°C − 开始形核的温度。图中的1538°C参考纯铁熔点，动力学参数不是纯铁实验拟合。相对粒径按N⁻¹ᐟ³表达固定体积中晶核数变化的示意，不能换成μm。</p><h3>可复现的实验</h3><p>随机种子 '+state.seed+'；相同参数和种子会得到相同结果。点“保留对照”留下当前冷却曲线，再改变一个变量。对照结果属于本教学模型，不能作为跨合金规律。</p><p>热量账本残差 '+thermal.stats.energy.residual.toExponential(2)+'（模型单位）。数值守恒说明算法账目一致，不证明参数已经代表真实材料。</p><h3>振动、超声和电磁搅拌</h3><p>这些处理可能改变流动、颗粒分散、晶体碎化和形核条件。它们需要特定合金、装置、频率、功率或流场数据。本版没有给它们编造通用“细化百分比”，多重处理也没有直接相加。</p>'+sourceList([6,5]);
  }
  if(state.mode==='specimen'){
    const m=MATERIALS[state.material];html+='<h3>'+m.name+' · '+m.condition+'</h3><p>选自Ovako的C45变体047A；名义直径20 mm，所引用资料范围为'+m.dimension+'。碳含量资料范围0.46–0.50 wt%；不是纯Fe–C二元配方，也不是某批试样的检测证书。两行资料不是同炉次的受控配对实验，不能把所有差异单独归因于某一个工艺变量。</p><h3>工艺履历</h3><p>'+m.path+'</p><p>'+m.structure+'</p><h3>资料值</h3><table><tr><th>指标</th><th>数值</th><th>性质</th></tr><tr><td>屈服强度</td><td>'+m.yieldMin+' MPa</td><td>资料下限</td></tr><tr><td>抗拉强度</td><td>'+m.tensile.join('–')+' MPa</td><td>'+m.tensileKind+'</td></tr><tr><td>断后伸长率A₅</td><td>'+m.elongation+'%</td><td>资料值</td></tr><tr><td>布氏硬度</td><td>'+m.hardness.join('–')+' HB</td><td>'+m.hardnessKind+'</td></tr></table><p>屈服强度描述开始显著塑性变形的应力；抗拉强度是拉伸试验中的最大工程应力；A₅是指定标距的断后伸长率。HB、HV、HRC是不同硬度标尺，不能直接混用。</p><h3>弹性动画的含义</h3><div class="formula">ε = σ / E<br>E = 210 GPa（资料典型值）</div><p>杨氏模量E表示材料弹性变形的刚度。本实验仅计算0–290 MPa的线弹性响应，低于两种资料状态的屈服下限。形变放大100倍，试样外形是示意；没有模拟塑性、断裂或真实试验曲线。</p><h3>物性与工艺信息</h3><p>厂家给出的密度典型值7800 kg/m³；比热460–480 J/(kg·K)，条件50/100°C；环境温度导热率40–45 W/(m·K)。这些是条件相关的资料，不能直接作为整个加热过程中的常数。</p><p>焊接性、铸造性、切削加工性必须连同具体工艺评价。本版没有用无依据的0–100分替代工艺性能。</p>'+sourceList([4]);
  }
  html+='<h3>本版的三个身份</h3><p><strong>资料：</strong>有来源与使用条件的参考数据。<br><strong>模型：</strong>在明确假设下算出的值。<br><strong>示意：</strong>帮助理解形态与机制，不能据此测量真实尺度。</p><h3>实验与源码</h3><p><button id="drawer-export" class="secondary-button">导出实验记录</button> <button id="import-trigger" class="secondary-button">读取实验记录</button><input id="record-file" type="file" accept=".json,application/json" hidden></p><p><a href="./pearlite727-v0.1.0-source.zip" download>下载 v0.1.0 源码</a> · <a href="./roadmap.html" target="_blank">研发路线与已知边界</a></p><p>原创程序采用MIT许可。Three.js保留其原许可；外部资料来源和权利单独记录，不把第三方资料统一声明为MIT。</p>';
  return html;
}
function openDrawer(kind='info'){
  pause();oldFocus=document.activeElement;drawerKind=kind;$('#scrim').hidden=false;$('#drawer').hidden=false;
  $('#drawer-title').textContent=kind==='tasks'?'六个小实验':selection?.name||'眼前发生了什么';
  if(kind==='tasks')$('#drawer-content').innerHTML='<p>完成一个操作，再追问它为什么发生。进度仅保存在当前浏览器。</p>'+TASKS.map(t=>'<button class="task-item" data-task="'+t.id+'"><i class="task-check '+(progress[t.id]?'done':'')+'">'+(progress[t.id]?'✓':'')+'</i><div><strong>'+t.title+'</strong><span>'+t.brief+'</span>'+(state.activeTask===t.id?'<span style="color:var(--accent)">提示：'+t.hint+'</span>':'')+'</div></button>').join('');
  else {$('#drawer-content').innerHTML=infoHTML();infoSeen=true;checkTasks();}
  $('#drawer-close').focus();
}
function closeDrawer(){$('#scrim').hidden=true;$('#drawer').hidden=true;selection=null;oldFocus?.focus?.();}
function exportRecord(){const record={application:'PearLite727',version:VERSION,dataset:CONST.DATASET,createdAt:new Date().toISOString(),state:{...state},completedTasks:progress,modelIdentity:{equilibrium:'piecewise-linear teaching',thermal:thermal.modelVersion,geometry:'schematic'},activeMode:state.mode,microstructureContext:state.mode==='microstructure'?{equilibrium:equilibrium(state.carbon,state.temperature),slowCooling:slowCooled(state.carbon)}:null,specimenContext:state.mode==='specimen'?{reference:MATERIALS[state.material],stressMPa:state.stress,strain:state.stress/(MATERIALS[state.material].E*1000),model:'linear-elastic-only'}:null,latticeContext:state.mode==='lattice'?{id:state.lattice,description:LATTICES[state.lattice],evidence:'schematic'}:null,thermal:state.mode==='solidification'?thermal:null,baseline:state.mode==='solidification'?baseline:null,sources:SOURCES};const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));a.href=url;a.download='pearlite727-experiment.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('实验参数、来源与模型版本已导出。');}
async function importRecord(file){
  try {
    if(file.size>3e6)throw Error('记录过大');
    const raw=JSON.parse(await file.text()),decoded=decodeExperimentRecord(raw);
    const nextThermal=simulateCooling(decoded.state),nextSweep=coolingSweep(decoded.state);
    if(raw.thermal&&raw.thermal.modelVersion!==nextThermal.modelVersion)throw Error('热模型版本不一致');
    const nextBaseline=decoded.baselineInputs?simulateCooling(decoded.baselineInputs):null;
    if(raw.baseline&&raw.baseline.modelVersion!==nextBaseline.modelVersion)throw Error('对照模型版本不一致');
    pause();Object.assign(state,decoded.state);thermal=nextThermal;sweep=nextSweep;baseline=nextBaseline;
    played=false;scrubbed=false;closeDrawer();update(true);toast('已按参数、模型版本和种子恢复实验。');
  } catch(e){toast('无法读取：'+e.message);}
}

document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.mode){setMode(b.dataset.mode);return;}
  if(b.hasAttribute('data-info')){openDrawer();return;}
  if(b.hasAttribute('data-tasks')||b.id==='task-open'){openDrawer('tasks');return;}
  if(b.dataset.task){state.activeTask=b.dataset.task;infoSeen=false;closeDrawer();setMode(TASKS.find(t=>t.id===state.activeTask).mode);return;}
  if(b.id==='info-open'){openDrawer();return;}if(b.id==='drawer-close'){closeDrawer();return;}
  if(b.id==='export'||b.id==='drawer-export'){exportRecord();return;}if(b.id==='import-trigger'){$('#record-file').click();return;}
  if(b.hasAttribute('data-carbon')){state.carbon=Number(b.dataset.carbon);if(state.carbon>2.14)state.wide=true;state.plotView='phase';update(true);checkTasks();return;}
  if(b.dataset.temperature){state.temperature=Number(b.dataset.temperature);update(true);checkTasks();return;}
  if(b.dataset.reaction){const r=reactions.find(r=>r.id===b.dataset.reaction);state.carbon=r.carbon;state.temperature=r.temperature-1;state.wide=true;state.plotView='phase';update(true);return;}
  if(b.dataset.lattice){state.lattice=b.dataset.lattice;infoSeen=false;update(true);return;}
  if(b.dataset.nucleation){state.nucleation=b.dataset.nucleation;if(state.nucleation==='homogeneous')state.treatment='none';recompute();update(true);return;}
  if(b.dataset.material){state.material=b.dataset.material;update(true);return;}
  if(b.id==='deliver'){if(state.activeTask!=='deliver')state.activeTask='deliver';checkTasks(true);update(true);return;}
  if(b.id==='cutaway'){state.cutaway=!state.cutaway;update(false);return;}if(b.id==='rotate'){state.auto=!state.auto;update(false);return;}
  if(b.dataset.plot){state.plotView=b.dataset.plot;if(state.plotView==='pure'){state.carbon=0;state.temperature=1000;}update(true);return;}
  if(b.id==='map-wide'){state.wide=!state.wide;renderPlot();return;}if(b.id==='run'){play();return;}
  if(b.dataset.coolingplot){state.coolingPlot=b.dataset.coolingplot;renderPlot();return;}
  if(b.id==='baseline'){baseline=baseline?null:structuredClone(thermal);renderPlot();toast(baseline?'当前实验已保留。改变一个变量，比较两条冷却曲线。':'已清除对照曲线。');return;}
  if(b.id==='nucleation-point'){pause();state.coolingPlot='time';state.cursor=Math.max(0,thermal.samples.findIndex(p=>p.nuclei>0));scrubbed=true;update(false);checkTasks();return;}
});
$('#controls').addEventListener('input',e=>{const id=e.target.id;if(['carbon','temperature','cooling','stress','cursor'].includes(id)){state[id]=Number(e.target.value);if(id==='carbon'){state.plotView='phase';if(state.carbon>2.14)state.wide=true;}if(id==='cooling')recompute();if(id==='cursor'){pause();scrubbed=true;}update(false);checkTasks();}if(id==='inoculation'){state.treatment=e.target.checked?'inoculation':'none';if(e.target.checked)state.nucleation='heterogeneous';recompute();update(true);}});
$('#drawer').addEventListener('change',e=>{if(e.target.id==='record-file'&&e.target.files[0])importRecord(e.target.files[0]);});
$('#scrim').addEventListener('click',closeDrawer);
document.addEventListener('keydown',e=>{const typing=['TEXTAREA','SELECT'].includes(e.target.tagName)||(e.target.tagName==='INPUT'&&e.target.type!=='range');if(e.key==='Escape'&&!$('#drawer').hidden){closeDrawer();return;}if(e.key.toLowerCase()==='i'&&!typing){e.preventDefault();$('#drawer').hidden?openDrawer():closeDrawer();}
  if(e.code==='Space'&&!typing&&!['BUTTON','INPUT','A'].includes(e.target.tagName)&&$('#drawer').hidden&&state.mode==='solidification'){e.preventDefault();play();}
  if(e.key==='Tab'&&!$('#drawer').hidden){const focusable=[...$('#drawer').querySelectorAll('button,a,input:not([hidden]),select')].filter(el=>!el.disabled&&el.offsetParent!==null),first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
let resizeTimer;new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(renderPlot,80);}).observe($('#plot'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
// Narrow, deterministic read/compute API for teaching tools and automated checks.
window.PearLite727={version:VERSION,getState:()=>structuredClone(state),equilibrium,slowCooled,pureIronState,simulateCooling,exportRecord};
update(true);
