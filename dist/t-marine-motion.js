import {el,fmt,btn,range,message,metrics,snapshot,chart} from './t-marine-ui.js';
import {number} from './t-marine-math.js';

// Deliberately capped display rate in degrees per second. Physical velocities
// always use rpm. The input angle is the only animated degree of freedom.
export function player(parent,ctx,x,form,paint,max=()=>360){
  const {t,signal}=ctx;
  const timeline=range(parent,t('转角','Angle')+' · °',0,max(),.1,x.angle,move,'angle');
  const row=el(parent,'div',null,'sea-run');
  const play=btn(row,'marine-play',t('播放','Play'),()=>running?stop():start(),true);
  btn(row,'marine-back','−1°',()=>move(x.angle<1?max()+x.angle-1:x.angle-1));
  btn(row,'marine-step','+1°',()=>move(x.angle+1>max()?x.angle+1-max():x.angle+1));
  const speed=el(el(row,'label',t('演示速率','Display rate')),'select');
  for(const v of [15,45,90,180])speed.add(new Option(v+'°/s',v));
  speed.value='90';
  const angle=form.fields.get('angle');
  let running=false,handle=0,last=0;
  function stop(){
    if(running)cancelAnimationFrame(handle);
    running=false;play.textContent=t('播放','Play');play.setAttribute('aria-pressed','false');
  }
  function draw(a){
    try{
      number(a,0,max(),'angle');paint(a);
      timeline.input.max=max();timeline.set(a);angle.max=max();
      if(document.activeElement!==angle)angle.value=fmt(a,6);
      play.disabled=x.rpm===0;
      form.alert.textContent='';
    }catch(e){
      stop();form.alert.textContent=message(t,e);timeline.set(x.angle);
      return false;
    }
    return true;
  }
  function move(a){stop();form.restore();draw(a)}
  function frame(now){
    if(signal.aborted||!running)return;
    const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
    if(draw((x.angle+Math.min(Number(speed.value),x.rpm*6)*dt)%max()))handle=requestAnimationFrame(frame);
  }
  function start(){
    if(running||!x.rpm||signal.aborted)return;
    form.restore();last=performance.now();running=true;play.textContent=t('暂停','Pause');
    play.setAttribute('aria-pressed','true');handle=requestAnimationFrame(frame);
  }
  form.before=stop;
  angle.addEventListener('focus',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  signal.addEventListener('abort',stop,{once:true});
  stop();
  return {stop,move,draw,row};
}

export function live(ctx,root,title,rows,scope,record=true){
  root.replaceChildren();
  const units=Object.fromEntries(rows.map(([key,,unit])=>[key,unit||'1']));
  const nodes=metrics(root,rows.map(([key,label,unit])=>[key,label,null,unit]));
  return (x,q,more)=>{
    const outputs={};
    for(const [key,,unit,precision=3] of rows){
      outputs[key]=q[key];
      const v=typeof q[key]==='string'?q[key]:fmt(q[key],precision);
      if(nodes[key].textContent!==v)nodes[key].textContent=v;
    }
    if(!record)return {outputs,units};
    snapshot(ctx,title,x,{...outputs,...more?.outputs},{...units,...more?.units},scope);
  };
}
export function trace(root,ctx,field,move){
  return (name,title,unit,keys)=>chart(root,ctx,{name,title,unit,xLabel:'θ',xUnit:'°',domain:[0,360],onpick:move,
    curves:keys.map(([key,label])=>({label:label??title,data:field.map((q,i)=>[360*i/(field.length-1),q?.[key]??null])}))});
}
