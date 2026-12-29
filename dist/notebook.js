import {sectionProfile,specimens,describe,report,csv,compareResistance} from './comparison.js';
import {MATERIALS} from './data.js';
import {languageControl,label,localize} from './i18n.js';
import {paintSlice} from './history-track.js';
import {progressText} from './solid-state.js';
import {events} from './ledger.js';
import {download} from './storage.js';
import {el,select,field} from './popover.js';

const colors=['#276554','#a54b28'];
const pct=x=>x==null?'—':(100*x).toFixed(2)+'%';
const slot=i=>i?'B':'A';
function add(parent,tag,text='',props={}) {
  const n=el(tag,text,props);parent.append(n);return n;
}
function plot(canvas,samples) {
  const small=matchMedia('(max-width:640px)').matches;
  const ctx=canvas.getContext('2d'),w=small?440:820,h=small?294:264,x0=small?52:62,y0=small?78:48;
  canvas.width=w*2;canvas.height=h*2;ctx.scale(2,2);
  ctx.fillStyle='#fafcf9';ctx.fillRect(0,0,w,h);
  ctx.font='15px system-ui';ctx.textAlign='right';
  const extent=Math.max(1,...samples.map(s=>s.history.length-1));
  const X=i=>x0+(w-x0-28)*i/extent,Y=t=>y0+(1600-t)*.11;
  for(const t of [0,400,800,1200,1600]) {
    ctx.fillStyle='#3b5149';ctx.fillText(t,x0-10,Y(t)+5);
    ctx.strokeStyle='#dce3dd';ctx.beginPath();ctx.moveTo(x0,Y(t));ctx.lineTo(w-28,Y(t));ctx.stroke();
  }
  ctx.fillText('°C',x0-10,26);
  for(const i of new Set([0,Math.floor(extent/2),extent]))ctx.fillText(i,X(i),h-16);
  ctx.textAlign='left';
  samples.forEach((s,i)=>{
    ctx.fillStyle=ctx.strokeStyle=colors[i];
    ctx.fillText(slot(i)+' · '+s.id+(s.history.length?'   '+s.history[0].t+' → '+s.history.at(-1).t:'   —'),x0+i*(small?186:232),small?56:26);
    ctx.beginPath();ctx.lineWidth=2.5;ctx.setLineDash(i?[7,5]:[]);
    s.history.forEach((r,k)=>k?ctx.lineTo(X(k),Y(r.T)):ctx.moveTo(X(k),Y(r.T)));ctx.stroke();
    if(s.history.length) {
      ctx.beginPath();ctx.arc(X(s.history.length-1),Y(s.history.at(-1).T),4,0,Math.PI*2);ctx.fill();
    }
  });
  ctx.fillStyle='#3b5149';ctx.textAlign='right';ctx.fillText(label('示意步',true),w-28,26);
  // Keep handbook inspection code off the sandbox startup path.
  import('./chart-probe.js').then(({chartProbe})=>{
    if(canvas.isConnected)chartProbe(canvas,{scope:'localHeat',source:'Workshop · thermal.js',
      series:samples.map((s,i)=>({name:slot(i)+' · '+s.id,points:s.history.map((p,k)=>
        [X(k),Y(p.T),'#'+k+' · t = '+p.t+' · '+Number(p.T.toFixed(3))+' °C'])}))});
  });
}
function paintProfile(canvas,item,profile,scale) {
  const ctx=canvas.getContext('2d'),scratch=document.createElement('canvas');
  scratch.width=profile.columns.length-1;scratch.height=184;
  paintSlice(scratch,item);
  ctx.imageSmoothingEnabled=false;
  for(let i=0;i<scratch.width;i++){
    const c=profile.columns[i],x=Math.round(canvas.width/2+c.u*scale);
    const y=108-(c.top-profile.mid)*scale;
    ctx.drawImage(scratch,i,0,1,scratch.height,x,y,Math.max(1,Math.round(canvas.width/2+profile.columns[i+1].u*scale)-x),(c.top-c.bottom)*scale);
  }
  const cm=scale>120?.5:scale<20?5:1;
  ctx.fillStyle='#3b5149';ctx.fillRect(12,227,cm*scale,2);
  ctx.font='16px system-ui';ctx.fillText(cm+' cm',20+cm*scale,233);
  scratch.width=scratch.height=1;
}
function panel(parent,entry,s,i,profile,scale) {
  const card=add(parent,'section','',{className:'lab-specimen'});
  const title=add(card,'h3',slot(i)+' · '+entry.item.name+' · '+s.id);
  title.style.color=colors[i];
  const canvas=add(card,'canvas','',{width:480,height:242});
  canvas.setAttribute('aria-label','材料中面剖视');canvas.setAttribute('role','img');
  paintProfile(canvas,entry.item,profile,scale);
  const dl=add(card,'dl');
  const row=(key,value)=>{add(dl,'dt',key);add(dl,'dd',value)};
  row('材料空间',s.field);
  row('质量',s.mass.toFixed(4)+' g');
  row('当前主轴尺寸',s.size.map(n=>n.toFixed(2)).join(' × ')+' cm');
  if(s.evidence==='measured') {
    row('第三方实测','MC-2-2 · '+(s.hold??'—')+' °C · '+(s.seconds??'—')+' s');
    row('贝氏体分数',pct(s.bainite));
    row('来源',s.source.datasetDoi);
  } else {
    row('配方',s.recipe.carbon==null?s.recipe.name:s.recipe.carbon.toFixed(4)+' wt%C');
    if(s.elements)row('铁 / 碳质量',s.elements.iron.toFixed(5)+' / '+s.elements.carbon.toFixed(5)+' g');
    row('温度',s.temperature.toFixed(1)+' °C');
    row('固相',pct(s.solid));
    row('平衡相质量分数',s.equilibrium?.map(p=>p.symbol+' '+pct(p.fraction)).join(' · ')||'—');
    row('内部示意',s.constituents.map(v=>v.name).join(' · '));
    if(s.front)row('转变进度',progressText(entry.item));
    row('加工状态示意',s.work.join(' · '));
    row('归一化焓',s.normalizedH?.toFixed(2)??'—');
    row('来源',s.sources.map(src=>src.id+' / '+src.field+' · '+src.grams.toFixed(4)+' g').join('\n'));
  }
  const details=add(card,'details');add(details,'summary','工艺与来源记录');
  const list=add(details,'ol');
  for(const e of s.operations)add(list,'li',e.action+' '+e.detail);
  for(const src of (entry.item.flow??entry.item.provenance)?.sources??[]) {
    add(details,'h4',src.item+' · '+src.field);
    const steps=add(details,'ol');
    for(const e of events(src))add(steps,'li',e.action+' '+e.detail);
  }
}
export function openLab(world,initial,leave) {
  const dialog=add(document.body,'dialog','',{className:'lab'});
  dialog.setAttribute('aria-labelledby','lab-title');
  const head=add(dialog,'header');
  add(head,'h2','试样对照',{id:'lab-title'});head.append(languageControl());
  const exit=add(head,'button','返回现场');function finish() {
    dialog.onclose=null;
    if(dialog.open)dialog.close();
    document.removeEventListener('pearlite-language',language);
    window.removeEventListener('resize',language);
    dialog.remove();chart=null;leave();
  }
  exit.onclick=finish;
  dialog.oncancel=e=>{e.preventDefault();finish()};
  const body=add(dialog,'div','',{className:'lab-body'});
  let wanted=initial?[initial]:world.scene.comparison??[],chart=null,samples=[];
  function language(){if(chart)plot(chart,samples)}
  function render() {
    body.replaceChildren();chart=null;
    const choices=specimens(world.scene);
    if(!choices.length){add(body,'p','请先取一件材料');return}
    const a=choices.find(x=>x.key===wanted[0])??choices[0];
    const b=choices.find(x=>x.key===wanted[1])??choices.find(x=>x.index!==null)??choices.find(x=>x!==a)??a;
    const pair=[a,b];
    wanted=pair.map(x=>x.key);samples=pair.map(describe);
    const controls=add(body,'div','',{className:'lab-grid'});
    const error=add(body,'output');error.setAttribute('role','status');
    function act(fn){try{fn()}catch(e){error.textContent=e.message}}
    pair.forEach((entry,i)=>{
      const group=add(controls,'div');
      const selector=field(group,slot(i),select(choices.map(x=>[x.key,
        (x.index===null?'':'◆ '+(x.index+1)+' · ')+x.root.id+' · '+x.item.name]),entry.key));
      selector.onchange=()=>{wanted[i]=selector.value;render();body.querySelectorAll('select')[i].focus()};
      const pin=add(group,'button',entry.index===null?'记录关键状态':'移除关键状态');
      pin.onclick=()=>act(()=>{
        if(entry.index===null) {
          world.run('checkpoint',{id:entry.key});
          wanted[1]='m'+(world.scene.milestones.length-1);
        } else {
          world.run('unpin',{index:entry.index});
          wanted=pair.map(x=>x.index===null?x.key:x.index===entry.index?x.root.id:'m'+(x.index>entry.index?x.index-1:x.index));
        }
        render();body.querySelector('select')?.focus();
      });
    });
    const graphs=add(body,'figure');
    chart=add(graphs,'canvas');chart.setAttribute('role','img');chart.setAttribute('aria-label','两件试样的热历史');
    plot(chart,samples);
    add(graphs,'figcaption','各曲线从保留的首步对齐，最多 192 步。实测秒不叠加在示意步上。');
    const grid=add(body,'div','',{className:'lab-grid'});
    const profiles=pair.map(x=>sectionProfile(x.item));
    const scale=Math.min(...profiles.map(p=>Math.min(456/p.width,200/p.height)));
    pair.forEach((x,i)=>panel(grid,x,samples[i],i,profiles[i],scale));
    const relative=compareResistance(a.item,b.item);
    if(relative)add(body,'p','相同条件下的压入阻力示意'+' · '+relative);
    const ref=add(body,'details');
    add(ref,'summary','C45 资料对照');
    add(ref,'p','047A 圆棒的屈服强度下限仅供参考，不能作为当前试样预测值。');
    for(const v of Object.values(MATERIALS))add(ref,'p',v.condition+' · '+v.dimension+' · '+v.yieldMin+' MPa');
    add(ref,'a','Ovako · C45',{href:MATERIALS.normalized.sourceUrl,target:'_blank',rel:'noopener noreferrer'});
    const actions=add(body,'footer');
    add(actions,'button','实验记录 JSON').onclick=()=>act(()=>download('pearlite-experiment.json',report(world.scene,pair)));
    add(actions,'button','热历史 CSV').onclick=()=>act(()=>download('pearlite-history.csv',new Blob([csv(samples)],{type:'text/csv;charset=utf-8'})));
    add(actions,'button','曲线 PNG').onclick=()=>chart.toBlob(blob=>{if(blob)download('pearlite-temperature.png',blob)});
    add(body,'p','◆ 为独立快照，随现场保存。可从保存与载入导入实验记录 JSON。');
    localize(dialog);
  }
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.onclose=finish;
  document.addEventListener('pearlite-language',language);
  window.addEventListener('resize',language);
  try{render();dialog.showModal();exit.focus()}catch(e){finish();throw e}
}
