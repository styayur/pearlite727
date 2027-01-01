import {el,btn,field,fold,table,choose,row,params,need,scene,line,path,rect,circle,arrow,text,point,colors,route,fmt,tr,download} from './t-field.js';
import {cases,inputs,evidence,trial} from './t-cases.js';

function drawing(host,c,t){
  const fig=el(host,'figure'),s=scene(fig,600,185,t('调查定位图','Inspection drawing'));
  s.setAttribute('role','group');
  const bronze='#cfb185',steel='#a9b9b8',ink=colors[0];
  const shaft=(x,y,w,h)=>rect(s,x,y,w,h,steel);
  const ring=(x,y,r)=>circle(s,x,y,r,bronze);
  let x=300,y=78;
  switch(c.id){
    case 'F1':
      shaft(55,72,490,46);
      for(const v of [33,121])rect(s,175,v,250,35,bronze);
      path(s,'M290 33v36h23V33','#213d35',1,'#faf9f3');arrow(s,301,6,301,57);y=70;
      break;
    case 'F2':
      shaft(37,74,290,29);shaft(327,70,230,37);x=265;y=104;
      for(const [a,v] of [[85,119],[265,103],[499,119]]){
        rect(s,a-24,v,48,25,bronze);line(s,a-32,v+25,a+32,v+25);arrow(s,a,32,a,v-4);
      }
      line(s,20,119,580,119,ink,1,'5 4');break;
    case 'F3':
      shaft(38,103,138,36);shaft(425,103,138,36);
      for(const v of [176,380])shaft(v,27,45,121);
      shaft(221,31,159,48);x=228;
      path(s,'M221 90q0 -11 12 -11M368 79q12 0 12 11',ink,2);
      path(s,'M225 82l6 -11 -4 -7 5 -15',colors[1],2);break;
    case 'F4':
      for(const v of [155,400])shaft(v,15,45,155);
      rect(s,208,52,184,60,bronze);line(s,202,64,398,64,ink,5);line(s,202,73,398,73,ink,5);
      shaft(287,112,26,57);x=200;y=64;arrow(s,90,105,90,21);break;
    case 'F5':
      path(s,'M277 9H323V79Q323 105 441 130L423 151H177L159 130Q277 105 277 79Z',ink,1,steel);
      for(const a of [false,true])path(s,a?'M445 123L482 83H550V156H463Z':'M155 123L118 83H50V156H137Z',ink,1,bronze);
      x=441;y=127;break;
    case 'F6':
      for(let i=0;i<5;i++){
        const blade=path(s,'M299 80C310 5 350 3 361 29Q376 63 309 101Z',ink,1,bronze);
        blade.setAttribute('transform','rotate('+i*72+' 300 93)');
      }
      ring(300,93,18);x=342;y=41;break;
    case 'F7':
      path(s,'M32 73H274V108H32M304 85V20H567V53H338V93',ink,1,steel);
      ring(289,94,68);circle(s,289,94,46,'#e7ede1');
      for(let i=0;i<6;i++)path(s,'M289 93Q320 94 319 61',ink,4).setAttribute('transform','rotate('+i*60+' 289 94)');
      path(s,'M442 10L497 63V10L442 63Z',ink,1,bronze);arrow(s,56,90,154,90);x=469;y=37;break;
    case 'F8':
      for(const [a,n] of [[201,20],[318,40]]){
        const r=n*1.95;
        const outline=Array.from({length:n*4},(_,j)=>{
          const u=(j+.25)*Math.PI/(2*n)+(n===40?Math.PI/n:0),v=r+(j%4<=1?3:-4);
          return (j?'L':'M')+(a+v*Math.cos(u))+' '+(90+v*Math.sin(u));
        });
        path(s,outline.join(' ')+'Z',ink,1,steel);circle(s,a,90,r,'none',ink,.8).setAttribute('stroke-dasharray','6 4');ring(a,90,14);
      }
      x=240;y=90;break;
  }
  const datum=el(fig,'figcaption',c.geometry+' · '+t('定位示意，非加工图','Location sketch, not to scale'));
  const a=x>340?78:522;
  line(s,x,y,a,64,colors[1],1.5);text(s,a,55,c.id+' · A','middle',colors[1]);
  point(circle(s,x,y,10,'#fffae6',colors[1],3),t('检查位置','Inspection site'),()=>{datum.textContent=c.geometry+' · '+t(...c.issue)});
}

export function mount(host,ctx){
  host.classList.add('tf');
  const {t,sub,state,labs}=ctx,h=tr(ctx);
  const c=cases.find(a=>a.id===sub)||cases[0];
  const nav=el(host,'nav');nav.setAttribute('aria-label',t('故障案例','Cases'));
  for(const a of cases)route(nav,'failure/'+a.id,a.id,a===c).title=h(a.name);
  const log=state[c.id]??={checks:[],selected:[],notes:'',x:inputs(c),runs:[]};
  need(Array.isArray(log.runs)&&log.runs.length<=40&&Array.isArray(log.selected)&&log.selected.every(i=>Number.isInteger(i)&&c.hypotheses[i]));
  const before=trial(c,inputs(c));
  el(host,'h2',c.id+' · '+h(c.name));
  const grid=el(host,'div',null,'tf-split'),left=el(grid,'section'),right=el(grid,'section',null,'tf-aside');
  el(left,'p',h(c.issue));drawing(left,c,t);
  el(left,'p',h(c.history),'tech-note');
  const branch=el(left,'div'),timeline=el(left,'div');
  el(right,'h3',t('选择检查','Choose inspections'));
  const control=el(right,'div');
  const notes=el(el(right,'label',t('其他解释、改进方案与反证','Alternatives, action and counterevidence')),'textarea');
  notes.maxLength=2400;notes.rows=4;notes.value=log.notes;
  notes.oninput=()=>{log.notes=notes.value;capture()};
  el(right,'h3',t('改变条件再运行','Change and rerun'));
  el(right,'p',c.basis,'tech-note');
  const live=el(right,'output');
  function preview(){
    const after=trial(c,log.x);
    live.textContent=h(c.metric)+' · '+fmt(before.value)+' → '+fmt(after.value)+' '+c.unit;
    if(after.largeViscosityChange)live.textContent+=' · '+t('βΔT ≥ 1，黏度变化大。恒物性估算只提示风险。','βΔT ≥ 1. Large change in viscosity. Constant properties give a warning only.');
    if(after.outOfRange)live.textContent+=' · '+t('出口超出油温模型范围，不能据此预测实际温度。','Outlet outside the oil model range. No valid outlet prediction.');
    if(after.interference)live.textContent+=' · '+t('无正侧隙，可能干涉。线性估计不能给出接触载荷。','No positive clearance. Possible interference. Linear estimate gives no contact load.');
    if(c.id==='F2'&&Math.min(...after.reactions_N)<0)live.textContent+='\n'+t('负反力，需检查支承脱空。','Negative reaction. Check lift-off.');
  }
  const inputsHost=el(right,'div');
  function edit(){
    inputsHost.replaceChildren();
    params(inputsHost,c.fields.map(f=>[f.k,h(f.key),f.min,f.max,f.unit]),log.x,preview);preview();
  }
  edit();
  const actions=row(right);
  btn(actions,'proposal',t('试用改进参数','Try change'),()=>{log.x=inputs(c,'trial');edit()});
  btn(actions,'restore',t('原工况','Baseline'),()=>{log.x=inputs(c);edit()});
  btn(actions,'rerun',t('记录复验','Run and log'),()=>{
    if(log.runs.length>=40){ctx.notice(t('已达 40 次，请先导出。','40 runs. Export first.'));return}
    log.runs.push({at:new Date().toISOString(),input:{...log.x},output:trial(c,log.x),hypotheses:[...log.selected],accepted:log.checks.filter(a=>a.accept).map(a=>a.i)});
    render();
  },true);
  el(right,'p',h(c.plan));
  if(['F1','F2','F6','F7'].includes(c.id)){
    btn(row(right),'experiment',t('将试验参数送到实验','Apply trial in lab'),()=>{
      const [k]=c.lab.split('/'),args=c.id==='F1'?{load:9000,...log.x}:c.id==='F7'?{rho:1025,...log.x}:{...log.x};
      const target=labs[k]??={};
      // A trial has its own specimen. Do not silently reapply a bound journal.
      if(k==='bearing'||k==='shaft'){
        target.previousInputs=target.inputs??null;
        target.previousSource=target.source??null;
        target.source=null;
      }
      target[c.id==='F6'?'propeller':'inputs']=args;ctx.go(c.lab);
    });
  }else route(right,c.lab,t('关联实验','Related lab'));
  const verdict=el(left,'output');
  const warn=t('虚构教学案卷。证据条数不能换算为概率，不作实船检修放行。','Synthetic case. Evidence counts are not probabilities or authority to release equipment.');
  el(left,'p',warn,'tf-warn');
  btn(row(left),'case-report',t('导出调查报告','Export investigation'),()=>{
    const r=capture();
    download(c.id+'-report.json',JSON.stringify(r,null,2));
  },true);
  function capture(){
    const scores=evidence(c,log.checks);
    const active=scores.filter(s=>s.support>0),verified=log.runs.some(r=>c.fields.some(f=>r.input[f.k]!==f.value));
    const value=active.length===0||!verified||!log.selected.some(i=>scores[i].support)?t('证据不足，暂不可判定','Insufficient evidence. Inconclusive.'):
      active.length>1?t('多个原因有支持，需区分试验','Multiple causes supported. Test separately.'):t('有线索，尚未排除替代原因','A lead remains, alternatives not excluded.');
    verdict.textContent=value;
    const data={title:c.id+' · '+h(c.name),method:'failure',case:c.id,issue:h(c.issue),history:h(c.history),drawing:c.geometry,
      inputs:inputs(c),outputs:{baseline:before,checks:log.checks.map(r=>({...r,method:h(c.checks[r.i].q),finding:h(c.checks[r.i].a)})),
        runs:log.runs,hypotheses:c.hypotheses.map((a,i)=>({name:h(a),selected:log.selected.includes(i),...scores[i]})),notes:log.notes,assessment:value},
      level:'L1',scope:warn,model:c.basis,plan:h(c.plan),units:Object.fromEntries([...c.fields.map(a=>[a.k,a.unit]),['value',c.unit]])};
    ctx.record(data);return data;
  }
  function render(){
    control.replaceChildren();branch.replaceChildren();timeline.replaceChildren();
    const scores=evidence(c,log.checks);
    for(const [i,a] of c.checks.entries()){
      const r=log.checks.find(r=>r.i===i);
      const b=btn(row(control),'check-'+i,(r?'✓ ':'')+h(a.q),()=>{
        if(r)return;
        log.checks.push({i,at:new Date().toISOString(),accept:true});render();
        control.querySelector('[data-action=check-'+i+']').focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(!!r));
      if(r){
        el(control,'p',h(a.a));
        const label=el(control,'label'),check=el(label,'input');check.type='checkbox';check.checked=r.accept;
        label.append(' '+t('计入证据','Include'));
        check.onchange=()=>{r.accept=check.checked;render();control.querySelector('[data-action=check-'+i+']').focus({preventScroll:true})};
      }
    }
    el(branch,'h3',t('故障树 · 勾选待验证假设','Fault tree · select hypotheses'));
    for(const [i,v] of c.hypotheses.entries()){
      const a=el(branch,'div',null,'tf-cause'),label=el(a,'label'),box=el(label,'input');
      box.type='checkbox';box.checked=log.selected.includes(i);box.dataset.reason=i;
      box.onchange=()=>{log.selected=box.checked?[...log.selected,i]:log.selected.filter(j=>i!==j);capture()};
      label.append(' '+h(v));
      const matches=log.checks.filter(r=>r.accept&&c.checks[r.i].links.some(n=>Math.abs(n)===i+1));
      el(a,'small',' · '+t('支持','For')+' '+scores[i].support+' / '+t('反证','Against')+' '+scores[i].against);
      if(matches.length)el(a,'p',matches.map(({i:j})=>(c.checks[j].links.includes(i+1)?'+ ':'− ')+h(c.checks[j].q)).join(' · '),'tech-note');
    }
    el(timeline,'h3',t('检查与复验时间线','Investigation timeline'));
    const order=el(timeline,'ol',null,'tf-steps');
    el(order,'li',h(c.metric)+' · '+fmt(before.value)+' '+c.unit);
    for(const item of [...log.checks,...log.runs].sort((a,b)=>a.at.localeCompare(b.at))){
      const msg=item.output?t('复验','Trial')+' · '+fmt(item.output.value)+' '+c.unit+' · Δ '+fmt(item.output.value-before.value):h(c.checks[item.i].a);
      const li=el(order,'li');el(li,'small',item.at.slice(11,19)+' UTC ');li.append(msg);
    }
    capture();
  }
  render();
}
