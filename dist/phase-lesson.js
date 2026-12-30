import {CONST,PHASES,reactions,slowCooled} from './science.js';
import {fields,landmarks,lines,fieldNote,reactionFrame} from './phase-map.js';
import {element,button,number} from './guide-plot.js';
import {mode,label as tr,pair} from './i18n.js';
import {knowledge} from './phase-knowledge.js';
import {say} from './phase-dictionary.js';
import {seeded} from './metrology.js';

const palette={alpha:'#d1dfcf',gamma:'#678c7b',liquid:'#e8b47f',delta:'#a18869',cementite:'#374246'};
const name=id=>PHASES[id].symbol;
const cases=[
  ["亚共析钢 · 先找 α",.4,780],
  ["共析钢 · 寻找层片",CONST.C_EUTECTOID,726],
  ["过共析钢 · 先找 Fe₃C",1.2,800],
  ["白口铸铁 · 共晶凝固",CONST.C_EUTECTIC,1147]
];
function caption(item){
  if(item.id==='Curie')return tr("居里点")+' · '+CONST.T_CURIE+' °C';
  if(item.notes)return item.id.replace('/',' wt% · ')+' °C';
  const reaction=reactions.find(r=>r.id===item.id);
  if(reaction)return tr(reaction.name);
  return item.start?item.id:item.id.split('+').map(name).join(' + ');
}
function describe(item,state) {
  return item ? caption(item)+' · '+(item.notes??[item.note??fieldNote(state)]).map(t=>tr(t)).join(' ') : fieldNoteText(state);
}
function fieldNoteText(state) {
  return state.phases.map(p=>p.symbol).join(' + ')+' · '+tr(fieldNote(state));
}

// Fixed Voronoi cells for the separate, uncalibrated lesson sketch. The
// drawing seed is unrelated to the workshop material field and phase solver.
let grains;
function sections(){
  const random=seeded(727);
  const points=Array.from({length:48},(_,i)=>({
    x:(i%12+.12+.76*random())*25,y:(Math.floor(i/12)+.12+.76*random())*23,
    angle:Math.PI*random(),weight:random(),pitch:3.1+2.1*random()
  }));
  for(const g of points){
    let polygon=[[-10,-10],[310,-10],[310,102],[-10,102]];
    for(const other of points){
      if(g===other)continue;
      const dx=other.x-g.x,dy=other.y-g.y;
      const side=([x,y])=>(x-(g.x+other.x)/2)*dx+(y-(g.y+other.y)/2)*dy;
      const clipped=[];
      for(const [i,p] of polygon.entries()){
        const q=polygon[(i+1)%polygon.length],a=side(p),b=side(q);
        if(a<=0)clipped.push(p);
        if((a<=0)!==(b<=0))clipped.push(p.map((v,k)=>v+(q[k]-v)*a/(a-b)));
      }
      polygon=clipped;
    }
    g.path=new Path2D();
    polygon.forEach(([x,y])=>g.path.lineTo(x-g.x,y-g.y));
    g.path.closePath();
    g.lamellae=new Path2D();
    for(let x=-36;x<=36;x+=g.pitch){
      g.lamellae.moveTo(x,-36);
      g.lamellae.bezierCurveTo(x-7,-9,x+7,11,x+2,36);
    }
  }
  return points;
}

function section(canvas,phases,pearlite,reaction) {
  const ctx=canvas.getContext('2d');
  ctx.setTransform(2,0,0,2,0,0);
  grains??=sections();
  const [a,b,c]=phases;
  ctx.fillStyle=palette[a.id];ctx.fillRect(0,0,300,92);
  if(a.id==='liquid'&&!b)return;
  if(reaction==='peritectic'){ctx.fillStyle=palette.liquid;ctx.fillRect(0,0,300,92)}
  if(reaction==='eutectic'){
    // A coupled solid front advances into the remaining melt.
    ctx.fillStyle=palette.liquid;ctx.fillRect(0,0,300,92);
    const solid=a.fraction+c.fraction;
    if(solid>0){
      ctx.save();ctx.beginPath();ctx.moveTo(0,92);
      for(let x=0;x<=300;x+=2)ctx.lineTo(x,(1-solid)*(92+solid*(22*Math.sin(x/13)+7*Math.cos(x/5))));
      ctx.lineTo(300,92);ctx.clip();
      ctx.fillStyle=palette.gamma;ctx.fillRect(0,0,300,92);
      ctx.strokeStyle=palette.cementite;
      if(c.fraction>0&&a.fraction>0){
        for(let x=-12;x<320;x+=10+2*Math.sin(x*.07)){
          ctx.lineWidth=(10+2*Math.sin(x*.07))*c.fraction/solid;
          ctx.beginPath();ctx.moveTo(x,92);ctx.bezierCurveTo(x+6,70,x-3,28,x-7,0);ctx.stroke();
        }
      }else if(c.fraction>0){ctx.fillStyle=palette.cementite;ctx.fillRect(0,0,300,92)}
      ctx.restore();
    }
    return;
  }
  for(const {x,y,weight:s,path,angle,lamellae} of grains){
    ctx.save();ctx.translate(x,y);
    if(reaction==='peritectic'){
      // A growing product rim separates primary δ from the residual liquid.
      for(const [id,share] of [['gamma',a.fraction+b.fraction],['delta',a.fraction]]){
        if(share<=0)continue;
        ctx.save();ctx.scale(Math.sqrt(share),Math.sqrt(share));
        ctx.fillStyle=palette[id];ctx.fill(path);ctx.restore();
      }
      ctx.restore();continue;
    }
    const p=s<a.fraction?a:s<a.fraction+(b?.fraction??0)?b:c??b??a;
    ctx.fillStyle=palette[p.id];
    ctx.fill(path);ctx.strokeStyle='#fffcf6a0';ctx.lineWidth=.85;
    if(p.id!=='liquid')ctx.stroke(path);
    if(s<pearlite && p.id==='alpha'){
      ctx.clip(path);ctx.rotate(angle);ctx.strokeStyle=palette.cementite;ctx.stroke(lamellae);
    }
    ctx.restore();
  }
}

export function mapLesson(host,graph,choose) {
  const bar=element(host,'div','','pg-controls pd-index');
  graph.before(bar);
  const options=element(bar,'select');
  const scene=element(bar,'select');
  const panel=element(host,'div','','pd-model');
  const canvas=element(panel,'canvas');
  canvas.width=600;canvas.height=184;canvas.setAttribute('aria-hidden','true');
  const body=element(panel,'div'),message=element(body,'div');
  const legend=element(body,'div'),note=element(body,'small');
  const animation=element(host,'div','','pg-controls');
  const play=button(animation,'',toggle);
  const progress=element(animation,'input');
  Object.assign(progress,{type:'range',min:0,max:100,value:50});
  const amount=element(animation,'output');
  const lever=element(host,'div','','pd-lever');
  const challenge=element(lever,'label');
  const target=element(challenge,'span');
  const guess=element(challenge,'input');
  Object.assign(guess,{type:'range',min:1,max:99,value:50});
  const answer=element(lever,'div');
  answer.setAttribute('role','status');
  const data=[...landmarks,...lines,...fields];
  let current,language,timer;
  function localize(){
    language=mode;
    const title=tr("点、线与相区");
    options.setAttribute('aria-label',title);
    options.replaceChildren(new Option(title,''));
    data.forEach((v,i)=>{
      const info=knowledge(v);
      options.add(new Option(info.symbol+' · '+pair(...info.name,true)+' · '+v.at.map(n=>number(n,4)).join(' / '),i));
    });
    const header=tr("选材料");
    scene.setAttribute('aria-label',header);
    scene.replaceChildren(new Option(header,''),...cases.map(([t],i)=>new Option(tr(t),i)));
    note.textContent=say('sketches');
    progress.setAttribute('aria-label',tr("反应进度"));
    play.textContent=tr("演示反应");
  }
  options.onchange=()=>{
    const item=data[options.value];
    if(item)choose(...item.at,item);
  };
  scene.onchange=()=>{
    const item=cases[scene.value];
    if(item)choose(item[1],item[2]);
  };
  function stop(){
    clearInterval(timer);timer=null;
    play.textContent=tr("演示反应");
  }
  function toggle(){
    if(timer)return stop();
    progress.value=0;paint();
    play.textContent=tr("暂停反应");
    timer=setInterval(()=>{
      progress.valueAsNumber+=2;paint();
      if(progress.valueAsNumber>=100)stop();
    },65);
  }
  progress.oninput=()=>{stop();paint()};
  function paint(){
    const {r,c,t,state}=current;
    const f=progress.valueAsNumber/100;
    const phases=r?reactionFrame(r,c,f):state.phases;
    amount.textContent=tr("假定进度，无时间标定")+' '+progress.value+'%';
    canvas.hidden=state.invariant&&!r;
    const progressFraction=r?.id==='eutectoid'?f:t<CONST.T_EUTECTOID?1:0;
    if(!canvas.hidden)section(canvas,phases,progressFraction*(slowCooled(c).pearliteFraction??0),r?.id);
    legend.replaceChildren();
    for(const p of phases){
      const mark=element(legend,'span');
      mark.style.borderLeft='12px solid '+palette[p.id];
      mark.textContent=' '+name(p.id)+(p.fraction==null?'':' '+number(p.fraction*100,1)+'%')+' ';
    }
  }
  function balance(){
    const [a,b]=current.state.phases;
    const guessPct=guess.valueAsNumber;
    target.textContent=tr("杠杆实验 · 调节总碳量，使右相达到目标")+' '+b.symbol+' '+guessPct+'%';
    answer.textContent=(Math.abs(guessPct-b.fraction*100)<=.5?tr("已达到目标"):
      guessPct>b.fraction*100?tr("向右移，增加碳量"):tr("向左移，减少碳量"))+
      ' · C₀ = '+number(a.carbon+(b.carbon-a.carbon)*guessPct/100,4)+' wt% C';
  }
  guess.oninput=balance;
  return {dispose:stop,
    snapshot:()=>({progress:progress.value,guess:guess.value}),
    restore(saved){
      progress.value=saved.progress;
      guess.value=saved.guess;
      paint();
      if(current.state.tieLine)balance();
    },
    update(c,t,state,locked){
    if(language!==mode)localize();
    stop();
    const r=reactions.find(r=>state.regionId===r.id+'-invariant');
    if(current?.r!==r||current?.c!==c)progress.value=50;
    current={c,t,state,r};
    options.value=locked?String(data.indexOf(locked)):'';
    const i=cases.findIndex(([,x,y])=>x===c&&y===t);
    scene.value=i<0?'':String(i);
    message.textContent=describe(locked,state);
    if(r?.id==='eutectoid'&&c===r.carbon)message.textContent+=' '+tr("点低 1 °C，观察 γ 如何变成两相。");
    animation.hidden=!r;lever.hidden=!state.tieLine;
    if(state.tieLine)balance();
    paint();
  }};
}
