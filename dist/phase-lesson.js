import {CONST,PHASES,equilibrium,reactions,slowCooled} from './science.js';
import {fields,landmarks,lines,fieldNote,reactionFrame} from './phase-map.js';
import {element,button,number} from './guide-plot.js';
import {mode,label as tr} from './i18n.js';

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

// Illustrative grain sections, deliberately separated from the mass readout.
function section(canvas,phases,pearlite,reaction) {
  const ctx=canvas.getContext('2d');
  const [a,b,c]=phases;
  ctx.fillStyle=palette[a.id];ctx.fillRect(0,0,300,92);
  if(reaction==='peritectic'){
    // A product rim separates the remaining primary solid and liquid.
    ctx.fillStyle=c.fraction>1e-12?palette.liquid:palette.gamma;
    ctx.fillRect(0,0,300,92);
    for(let i=0;i<4;i++){
      for(const [id,share] of [['gamma',a.fraction+b.fraction],['delta',a.fraction]]){
        ctx.fillStyle=palette[id];
        ctx.beginPath();ctx.arc(38+i*75,46,40*Math.sqrt(share),0,Math.PI*2);ctx.fill();
      }
    }
    return;
  }
  if(reaction==='eutectic'){
    // A coupled solid front advances into the remaining melt.
    ctx.fillStyle=palette.liquid;ctx.fillRect(0,0,300,92);
    const solid=a.fraction+c.fraction;
    if(solid>0){
      const height=92*solid;
      ctx.fillStyle=palette.gamma;ctx.fillRect(0,92-height,300,height);
      ctx.fillStyle=palette.cementite;
      for(let i=0;i<300;i+=15)ctx.fillRect(i,92-height,15*c.fraction/solid,height);
    }
    return;
  }
  for(let i=0;i<60;i++){
    const x=(i%12)*26-6,y=Math.floor(i/12)*22-6,s=(i*37%61)/61;
    const p=s<a.fraction?a:s<a.fraction+(b?.fraction??0)?b:c??b??a;
    ctx.fillStyle=palette[p.id];
    ctx.strokeStyle='#fffcf680';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+26,y);ctx.lineTo(x+30,y+11);
    ctx.lineTo(x+26,y+22);ctx.lineTo(x,y+22);ctx.lineTo(x+4,y+11);ctx.closePath();
    ctx.fill();ctx.stroke();
    if(s<pearlite && p.id==='alpha'){
      ctx.save();ctx.clip();ctx.strokeStyle=palette.cementite;
      for(let q=-20;q<50;q+=5){
        ctx.beginPath();ctx.moveTo(x+q,y);ctx.lineTo(x+q+(i%2?-8:8),y+22);ctx.stroke();
      }
      ctx.restore();
    }
  }
}

export function mapLesson(host,graph,choose) {
  const bar=element(host,'div','','pg-controls pd-index');
  graph.before(bar);
  const options=element(bar,'select');
  const scene=element(bar,'select');
  const preview=element(host,'div','','pd-hover');
  preview.tabIndex=0;
  graph.after(preview);
  const panel=element(host,'div','','pd-model');
  const canvas=element(panel,'canvas');
  canvas.width=300;canvas.height=92;canvas.setAttribute('aria-hidden','true');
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
    data.forEach((v,i)=>options.add(new Option(caption(v)+' · '+v.at.map(n=>number(n,4)).join(' / '),i)));
    const header=tr("选材料");
    scene.setAttribute('aria-label',header);
    scene.replaceChildren(new Option(header,''),...cases.map(([t],i)=>new Option(tr(t),i)));
    note.textContent=tr("示意剖面 · 颜色面积不代表相比例。");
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
  function hover(hit){
    if(!hit){preview.textContent=tr("悬停预览，点选锁定。碳量为每百克合金中碳的克数。");return}
    const [c,t]=hit.at;
    preview.textContent=number(c,3)+' wt% · '+number(t)+' °C · '+describe(hit.item,equilibrium(c,t));
  }
  return {preview:hover,dispose:stop,update(c,t,state,locked){
    if(language!==mode){localize();hover(null)}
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
