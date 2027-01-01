import {activePart,apply,material,stepped,validateProject} from './tech-project.js';
import {cylinder} from './tech-geometry.js';
import {run} from './t-mech-solve.js';
import {bearing,bearingFrom,shaft,shaftFrom} from './t-marine-model.js';
import {el,btn,field,fold,table,choose,row,params,bounded,need,scene,line,path,rect,arrow,text,colors,route,fmt,tr,download} from './t-field.js';
import {packProject} from './tech-archive.js';

export const stages=[
 ['取料与制定轴图','Stock and drawing'],['粗车','Rough turn'],['热处理','Heat treat'],['精车与磨削','Finish and grind'],
 ['制造轴套并按图测量','Bore and measure'],['冷态装配','Cold assembly'],['轴向有限元','Axial FEM'],
 ['润滑分析','Oil film'],['热态轴系','Hot shaft line'],['F1 · 调查与改进','F1 · Investigate and revise']
];
export const initial=()=>({config:{steel:'medium',diameter:50,load:12000,rpm:800,temp:85,gap:.018,revision:.075,offset:.02},runs:[],observations:[],proposal:''});
export function checkVoyage(s,p){
  const x=s.config;
  need(['low','medium','high'].includes(x.steel));
  for(const [k,,min,max] of controls)bounded(x[k],min,max);
  need(Array.isArray(s.runs)&&s.runs.length<=2&&Array.isArray(s.observations)&&s.observations.length===new Set(s.observations).size&&s.observations.every(i=>[0,1,2].includes(i))&&typeof s.proposal==='string');
  for(const [i,r] of s.runs.entries()){
    need(r.log.length>0&&r.log.length<=10&&r.log.every((a,k)=>a.shaft===r.shaft&&a.step===k)&&(!i||s.runs[0].log.length===10));
    const find=id=>p.parts.some(part=>part.id===id);
    need(find(r.shaft)&&(r.log.length<5||find(r.bush)));
  }
}
const controls=[
 ['diameter',['轴径','Diameter'],40,65,'mm'],['load',['轴向力','Axial load'],1000,30000,'N'],['rpm',['转速','Speed'],400,1500,'r/min'],
 ['temp',['轴温','Shaft temperature'],55,100,'°C'],['gap',['初配直径间隙','Initial clearance'],.012,.045,'mm'],
 ['revision',['改制直径间隙','Revised clearance'],.015,.16,'mm'],['offset',['改制中座抬高','New bearing offset'],-.1,.1,'mm']
];
export function advance(project,state){
  const p=structuredClone(project),s=structuredClone(state);
  checkVoyage(s,p);
  const {diameter:d,load:F,rpm,temp}=s.config;
  const again=s.runs[0]?.log.length===10;
  if(!s.runs.length||again&&s.runs.length===1){
    s.observations=[];s.proposal='';
    s.runs.push({log:[],gap:again?s.config.revision:s.config.gap});
  }
  const r=s.runs.at(-1),i=r.log.length;
  need(i<10);
  const name=again?'B':'A',shaftPart=()=>apply(p,'select',{id:r.shaft});
  const cut=(diameter,x1,feed,type='turn')=>apply(p,'process',{type,diameter,x1,feed});
  const a=i?shaftPart():apply(p,'create',{name:'V'+p.sequence+'-'+name,design:stepped(d,d+6,480,240),
    actual:cylinder(d+12,480),material:material(s.config.steel),source:{kind:'voyage',run:name,previous:again?s.runs[0].shaft:null}});
  r.shaft=a.id;
  const b=p.parts.find(q=>q.id===r.bush);
  switch(i){
    case 0:r.stock=a.mass;break;
    case 1:cut(d+7,480,.15);cut(d+1,240,.12);break;
    case 2:apply(p,'process',{type:'heat',temperature:850,cooling:'oil'});break;
    case 3:cut(d+6,480,.08,'finish');cut(d+.06,240,.08,'finish');cut(d,240,.025,'grind');break;
    case 4:{
      const gauge=(type,nominal,x)=>apply(p,'measure',{type,x,nominal,tolerance:.01,instrument:type==='outer'?'micrometer':'caliper'});
      const m1=gauge('outer',d,120);
      const bush=apply(p,'create',{name:a.name+'-S',actual:cylinder(d+14,18),design:cylinder(d+14,18,d+r.gap),material:material('bronze'),
        source:{kind:'voyage',shaft:a.id}});
      r.bush=bush.id;
      apply(p,'process',{type:'drill',diameter:d-1});
      apply(p,'process',{type:'bore',diameter:d+r.gap});
      const m2=gauge('inner',d+r.gap,9);
      r.measures=[m1,m2].map(({id,value,truth,pass,partId})=>({id,value,truth,pass,partId}));
      shaftPart();break;
    }
    case 5:{
      const result=apply(p,'assemble',{type:'shaft',mateId:r.bush,temperature:20,mateTemperature:20,rpm});
      r.assembly={id:result.id,pass:result.pass,cold:result.coldGap};break;
    }
    case 6:{
      const [u,v]=a.actual.sections,area=z=>Math.PI*(z.d0**2-z.b0**2)/4;
      const input={A:area(u),A2:area(v),L:a.actual.length,E:206000,E2:206000,F,n:16};
      r.fem={input,...run('bar',input).outputs};break;
    }
    case 7:{
      const input=bearingFrom(a,b,{station:.25,load:1200,temp:55,rpm,roughness:1,oilFlow:1});
      const {hMin,lambda,power,rise,converged,capacity}=bearing(input);
      r.film={input,hMin,lambda,power,rise,converged,capacity};break;
    }
    case 8:{
      const input=shaftFrom(a,b,{station:.25,rpm,load:420,torque:80,propMass:12,temp,sleeveTemp:30,tailLength:560,offset:again?s.config.offset:0,roughness:1});
      const v=shaft(input);
      r.line={hot:v.hotClearance,reactions:v.reactions,balance:v.balance,power:v.power,critical:v.critical,stress:v.stress,extension:v.extension,
        film:v.bearing?.hMin??null,filmBalance:v.bearing?.converged??false,unloaded:v.unloaded,diameter:v.journalD,
        offset:input.offset,alpha:input.alpha,bushAlpha:input.bushAlpha,torque:input.torque,sleeveTemp:input.sleeveTemp};break;
    }
    case 9:{
      need(s.observations.length&&s.proposal.trim().length);
      const {hot,filmBalance,unloaded}=r.line;
      r.investigation={checked:[...s.observations],proposal:s.proposal,changes:r.gap-s.runs[0].gap,
        contact:hot<=0,requiresReview:hot<=0||!filmBalance||unloaded||r.measures.some(m=>!m.pass),release:false};
      break;
    }
  }
  p.updated=new Date().toISOString();p.sequence++;
  r.log.push({step:i,shaft:r.shaft,bush:r.bush??null,revision:a.revision,mass:a.mass,chips:a.chips,at:p.updated});
  checkVoyage(s,p);validateProject(p);
  return {p,s};
}
export function mount(host,ctx){
  const {project,state,t}=ctx,h=tr(ctx);
  host.classList.add('tf');
  if(!state.config)Object.assign(state,initial());
  checkVoyage(state,project);
  function show(){
    host.replaceChildren();
    el(host,'h2',t('制造传动轴 · 从冷态验收到热态复验','Make a drive shaft · cold fit to hot retest'));
    const grid=el(host,'div',null,'tf-split'),left=el(grid,'section'),side=el(grid,'section',null,'tf-aside');
    const r=state.runs.at(-1),i=r?.log.length??0,full=state.runs.length===2&&i===10;
    const a=project.parts.find(q=>q.id===r?.shaft),d=state.config.diameter;
    const fig=el(left,'figure'),g=scene(fig,620,202,t('目标轮廓与当前轴','Target and current shaft'));
    const segments=a?.actual.sections??[{x0:0,x1:480,d0:d+12}];
    for(const z of segments)rect(g,70+z.x0,98-z.d0*.8,z.x1-z.x0,z.d0*1.6,'#bec9c6');
    for(const sign of [-1,1]){
      const y=98+d*.8*sign;
      path(g,'M70 '+y+'h240v'+4.8*sign+'h240',colors[1],1.9,'none','6 3');
      if(r?.bush)rect(g,161,sign>0?y+1:y-13,18,12,'#d6b77c');
    }
    line(g,30,98,590,98,colors[0],1,'12 4 2 4');
    arrow(g,70,22,309,22);arrow(g,310,22,550,22);
    text(g,190,17,'240 mm');text(g,430,17,'240 mm');
    text(g,202,84,'Ø'+d);text(g,442,84,'Ø'+(d+6));
    text(g,310,184,(a?.name??'A')+' · '+(a?'r'+a.revision+' · '+fmt(a.mass,6)+' g':'Ø'+(d+12)+' mm'));
    el(fig,'figcaption',t('实色为毛坯或当前尺寸，虚线为目标。径向放大，图纸基准 20 °C。','Solid stock or actual profile with dashed target. Radial exaggeration, 20 °C reference.'));
    const actions=row(left);
    const update=()=>{
      try{
        const {p,s}=advance(project,state);
        ctx.commit(p,s.runs.at(-1).bush);
        Object.assign(state,s);
        ctx.notice('');show();
        host.querySelector('[data-action=next],[data-action=voyage-report]')?.focus({preventScroll:true});
      }catch(e){ctx.notice(e.message)}
    };
    if(!full)btn(actions,'next',(i===10?t('重新制造','Remake'):t('执行','Run'))+' · '+h(stages[i%10]),update,true);
    if(!r){
      el(side,'h3',t('制定方案','Plan'));
      choose(side,t('取用钢材','Select stock'),'steel',[['low',t('低碳钢','Low carbon')],['medium',t('中碳钢','Medium carbon')],['high',t('高碳钢','High carbon')]],state.config.steel,v=>{state.config.steel=v});
      params(side,controls.slice(0,5).map(([k,title,...tail])=>[k,h(title),...tail]),state.config,show);
      el(left,'p',t('在本工程增加轴与轴套各两件，初件与改制件各有独立编号。实验记录在本页保留，工程菜单可导出整包。','Adds two shafts and two bushes to the project, each with its own identifier. Use Project to export the complete session.'));
    }else{
      el(side,'h3',t('任务进度','Progress')+' · '+state.runs.length+' / 2');
      const list=el(side,'ol',null,'tf-steps');
      for(const [n,z] of stages.entries()){
        const step=el(list,'li',(n<i?'✓ ':'')+h(z));
        if(n===i)step.setAttribute('aria-current','step');
      }
      if(i===9||i===10&&state.runs.length===1){
        el(left,'h3',t('调查 · 对照独立证据','Investigation · compare the evidence'));
        const items=[
          t('尺寸与热膨胀','Dimensions and expansion')+' · '+fmt(r.assembly.cold)+' → '+fmt(r.line.hot)+' mm',
          t('冷态油膜与热态复核','Cold film and hot check')+' · '+fmt(r.film.hMin)+' → '+fmt(r.line.film)+' μm',
          t('支承反力与校中','Reactions and alignment')+' · '+r.line.reactions.map(a=>fmt(a)).join(' / ')+' N'
        ];
        if(i===9){
          for(const [j,msg] of items.entries()){
            const a=el(el(left,'p'),'label'),b=el(a,'input');b.type='checkbox';b.checked=state.observations.includes(j);b.dataset.obs=j;
            b.onchange=()=>{state.observations=b.checked?[...state.observations,j]:state.observations.filter(k=>k!==j)};
            a.append(' '+msg);
          }
          el(left,'p',t('选择已核查的证据，写下推断。间隙非正时不求油膜，负反力提示检查支承脱空。','Select evidence and record your inference. No film for nonpositive clearance. Negative reactions flag possible lift-off.'));
          const field=el(el(left,'label',t('解释、改进与未决项','Explanation, changes and open issues')),'textarea');field.rows=2;field.id='proposal';field.maxLength=1200;
          field.value=state.proposal;field.oninput=()=>{state.proposal=field.value};
        }
        if(state.runs.length===1)params(left,controls.slice(5).map(([k,title,...tail])=>[k,h(title),...tail]),state.config,()=>{});
      }
      for(const [n,q] of state.runs.entries()){
        const a=project.parts.find(a=>a.id===q.shaft);
        const rec=fold(left,a.name+' · '+a.id+' / r'+a.revision,n===state.runs.length-1);
        if(q.bush)el(rec,'p',t('轴套','Bushing')+' · '+q.bush);
        if(q.measures)el(rec,'p',t('模拟实测','Simulated readings')+' · '+q.measures.map(m=>fmt(m.value,6)+(m.pass?' ✓':' ×')).join(' / ')+' mm');
        if(q.assembly)el(rec,'p',t('冷态间隙','Cold clearance')+' '+fmt(q.assembly.cold)+' mm');
        if(q.fem)el(rec,'p','FEM · u '+fmt(q.fem.end)+' mm · σ₁ '+fmt(q.fem.stress)+' MPa · R '+fmt(q.fem.left)+' N');
        if(q.film)el(rec,'p','h_min '+fmt(q.film.hMin)+' μm · Λ '+fmt(q.film.lambda)+' · ΔT '+fmt(q.film.rise)+' K');
        if(q.line){
          el(rec,'p',t('热态间隙','Hot clearance')+' '+fmt(q.line.hot)+' mm · '+fmt(q.line.power)+' kW · R '+q.line.reactions.map(x=>fmt(x)).join(' / ')+' N');
          el(rec,'p',t('热态膜厚','Hot film')+' '+fmt(q.line.film)+' μm · '+(q.line.unloaded?t('复核支承脱空','Check lift-off'):t('三座反力均非负','Nonnegative reactions')));
        }
        if(q.investigation)el(rec,'p',q.investigation.proposal);
        const add=table(rec,[t('步骤','Stage'),'r',t('质量 g','Mass g'),t('切屑 g','Chips g')],true);
        q.log.forEach(v=>add(h(stages[v.step]),v.revision,fmt(v.mass,6),fmt(v.chips,5)));
      }
      const report={title:t('传动轴复验','Drive shaft retest'),method:'voyage',inputs:state.config,outputs:state.runs,
        units:{F:'N',L:'mm',mass:'g',stress:'MPa',gap:'mm',power:'kW',hMin:'μm',rpm:'r/min'},level:'L2',
        scope:t('双段轴向杆、短轴承与线弹性支承。联接相同轴颈直径的艉段。无实船放行。','Two-section axial bar, short bearing and linear supports with a tail extension of matching journal diameter. Educational only.')};
      ctx.record(report);
      btn(actions,'voyage-report',t('报告 JSON','Report JSON'),()=>download('voyage.json',JSON.stringify(report,null,2)));
      btn(actions,'workshop-zip',t('工坊副本 ZIP','Workshop ZIP'),async()=>{try{download('Voyage-Techne.zip',await packProject(project))}catch(e){ctx.notice(e.message)}});
      if(full)btn(actions,'restart',t('保留工件并新建任务','Keep parts and start over'),()=>{Object.assign(state,initial());show()});
    }
    el(side,'p',t('两段等长，E=206 GPa。先用 1200 N 和 55 °C 油温校核冷态几何，再用艉支承反力、轴温与 30 °C 轴套复核。','Two equal lengths, E=206 GPa. Screen cold geometry at 1200 N with 55 °C oil. Recheck with aft reaction, hot shaft and a 30 °C sleeve.'),'tech-note');
    el(side,'p',t('采用等径艉段延伸，扭矩 80 N·m。模型只用于教学。按工程 → 记录本次计算，再导出 ZIP 可独立复算。','Tail extension matches journal diameter, torque 80 N·m. Teaching only. Choose Project → Keep this result and export ZIP for replay.'),'tech-note');
    const nav=row(side);
    for(const [k,z,e] of [['drawing','图纸','Drawing'],['fem/bar','杆','Bar'],['bearing','润滑','Bearing'],['shaft','轴系','Shaft'],['failure/F1','调查','Failure']])route(nav,k,t(z,e));
  }
  show();
}
