import {select} from './guide-plot.js';
import {simulations} from './praxis.js';
import {experiments} from './guide-experiments.js';
import {cctReferenceCurves} from './kinetics.js';
import {chartProbe} from './chart-probe.js';
import {action,choice,slider,drawing,circle,line,plotLines,say,row,slot,status,link,fmt,tr,mountLab} from './lab-kit.js';

export function defaults(id){
  return Object.fromEntries(Object.entries(experiments[id][4]).map(([key,[,low,,,v]])=>
    [key,Array.isArray(low)?low[0][0]:v]));
}
export function run(id,params){
  if(!Object.hasOwn(experiments,id))throw RangeError('experiment');
  for(const [key,[,min,max,step]] of Object.entries(experiments[id][4])){
    const v=params[key];
    if(Array.isArray(min)?!min.some(([k])=>k===v):!Number.isFinite(v)||v<min||v>max||
        Math.abs(Math.round((v-min)/step)-(v-min)/step)>1e-6)throw RangeError(key);
  }
  return {id,params:{...params},result:simulations[id](params)};
}
export function direction(a,b){
  return a===null||b===null?'missing':Math.abs(a-b)<1e-8?'equal':a>b?'up':'down';
}
const predictions=[['up',"增加"],['down',"减少"],['equal',"不变"],['missing',"记录不足"]];
const format=v=>v==null?tr("记录内未达到"):fmt(v,4);
function summary({id,result:r}){
  const [,key,unit]=experiments[id];
  let text=tr(key)+' '+(r.rows&&r.value!=null?'≈ '+fmt(r.value,1):format(r.value))+(r.value==null?'':' '+unit);
  const detail={
    lattice:()=>tr("总位置")+' '+r.sites,
    alloy:()=>tr("总原子数")+' '+r.total,
    freeze:()=>tr("相对晶粒尺度")+' '+fmt(r.size)+' · ΔT '+fmt(r.under,1)+' K',
    steel:()=>tr("渗碳体相")+' '+fmt(r.carbide,2)+'% · '+r.trace.map(([k,v])=>({pearlite:'P','proeutectoid-ferrite':'α','proeutectoid-cementite':'Fe₃C',ferrite:'α'})[k]+' '+fmt(v,2)+'%').join(' / '),
    cold:()=>tr("相对压入阻力")+' '+fmt(r.resistance)+(r.grains?' · '+tr("再结晶示意"):''),
    heat:()=>tr(({martensite:"马氏体",tempered:"回火马氏体",'slow-cooled':"缓冷组织"})[r.structure])+' · '+(r.trace.length-1)+' '+tr("示意步")+' · L/L₀ = '+fmt(r.scale[0])+
      (r.grains?' · '+tr(r.grains==='normalize'?"正火细化示意":"退火"):''),
    casting:()=>tr("所需补液")+' '+fmt(r.need)+' cm³',
    forge:()=>'V/V₀ = '+fmt(r.scale.reduce((a,b)=>a*b,1)),
    weld:()=>'UI = '+r.voltage*r.current+' W',
    turning:()=>'ΔA = '+fmt(r.area)+' mm²',
    indent:()=>'F/d² = '+fmt(r.force/r.diagonal**2)+' N/mm²',
    tensile:()=>'σₘ = '+r.peak+' MPa · ε = '+r.ductility+'%'
  };
  if(r.rows){
    text+='\n'+r.rows.map(v=>v.condition+(id==='ttt'?' °C':' °C/s')+' → '+(v.seconds==null?'—':fmt(v.seconds,1)+' s · '+fmt(v.temperature,1)+' °C')).join(' / ');
  }else if(detail[id])text+=' · '+detail[id]();
  return text;
}
function draw(parent,{id,result:r,params:p}){
  const g=drawing(parent,experiments[id][0]);
  const dark='#316451',amber='#9f542b';
  g.fillStyle=dark;
  if(id==='lattice'||id==='alloy'){
    for(let i=0;i<100;i++){
      const x=22+(i%20)*26,y=30+Math.floor(i/20)*32;
      const mark=(i*77)%100;
      circle(g,x,y,8,r.site==='replace'&&mark<r.solute?amber:dark,!(mark<r.empty));
      if(r.packing==='fcc'||r.packing==='bcc')circle(g,x+12,y+14,4,amber,true);
      if(r.packing==='fcc'){circle(g,x+12,y,4,dark,true);circle(g,x,y+14,4,dark,true)}
      if(r.site==='insert'&&mark<r.solute)circle(g,x+12,y+15,4,amber,true);
    }
  }else if(r.rows){
    const series=[];
    if(id==='cct')for(const c of cctReferenceCurves){
      const points=[];
      for(let i=0;i<c.points.length;i+=3)points.push([c.points[i],c.points[i+1]]);
      series.push({points,name:'CCT · '+c.rate+' °C/s',color:c.rate===Number(p.condition)?dark:'#657d70'});
    }
    const hits=r.rows.filter(x=>x.seconds!==null);
    series.unshift({name:id.toUpperCase()+' · f = '+r.percent+'%',points:hits.map(x=>[x.seconds,x.temperature]),scatter:true,color:amber});
    if(hits.length||id==='cct')plotLines(g,series,'s','°C · '+r.percent+'%','steelCurve');
    else g.fillText(format(null),15,80);
  }else if(id==='steel'){
    let x=20;
    for(const [key,amount] of r.trace){
      const w=amount*5;
      g.fillStyle=key==='pearlite'?dark:amber;g.fillRect(x,44,w,85);
      if(key==='pearlite')for(let j=3;j<w;j+=6)line(g,x+j,44,x+j,129,'#c3d6bc');
      x+=w;
    }
    g.fillStyle=dark;g.fillText('P '+fmt(r.value,1)+'% · C '+r.carbon+' wt%',20,160);
  }else if(r.scale&&id!=='heat'){
    const [x,y]=r.scale;
    g.strokeStyle=amber;g.strokeRect(150,65,240,70);
    g.fillStyle='#316451b0';g.fillRect(270-120*x,100-35*y,240*x,70*y);
    g.fillStyle=dark;g.fillText(r.scale.map(n=>fmt(n)).join(' × '),145,186);
  }else if(r.trace){
    const [x,y]=({heat:[tr("示意步"),'°C'],freeze:['τ','% solid'],tensile:['ε','MPa']})[id];
    plotLines(g,[{points:r.trace}],x,y,({heat:'thermalCurve',freeze:'solidCurve',tensile:'stressCurve'})[id]);
  }else if(id==='indent'){
    const a=95*p.diagonal;
    for(const sign of [-1,1]){
      line(g,270-a,100,270,100+sign*a);
      line(g,270+a,100,270,100+sign*a);
    }
    line(g,270-a,100,270+a,100,amber);g.fillText('d = '+p.diagonal+' mm',40,105);
    const read='d = '+p.diagonal+' mm · F = '+p.force+' N · '+fmt(r.value,2)+' HV';
    chartProbe(g.canvas,{scope:'vickers',source:'Pearlite727 · praxis.js',
      series:[{name:'HV ≈ 0.1891 F/d²',points:[[270-a,100,read],[270+a,100,read]],interpolate:()=>read}]});
  }else if(id==='turning'){
    circle(g,260,99,87,amber,true);circle(g,260,99,87*(1-p.depth/10),dark,true);
    g.fillStyle='#fff';g.fillText('Ø '+fmt(20-2*p.depth),236,102);
  }else if(id==='casting'){
    g.strokeStyle=dark;g.strokeRect(22,60,490,78);
    g.fillRect(22,60,490*(1-r.value/p.cavity),78);g.fillText('V = '+p.cavity+' cm³',22,48);
  }else if(id==='weld'){
    for(let i=0;i<=10;i++)circle(g,30+i*2.3*p.speed,94,5+p.current*p.voltage/550,amber,true);
    g.fillText('Δt = 1 s     Δx = '+p.speed+' mm',30,155);
  }
}

// Bounded, tab-local records survive trips to a linked chapter.
const history=[];
export function praxis(host){
  let id='lattice',guess='up',params,base,current,prediction,timer,selected=Math.max(0,history.length-1),dirty=false;
  function initial(){
    dirty=false;params=defaults(id);base=run(id,params);current=base;prediction=null;
  }
  initial();
  let replayButton;
  function stop(){
    clearInterval(timer);timer=null;
    if(replayButton)replayButton.textContent=tr("顺序回放");
  }
  function render(refresh){
    const [,metric,,chapter,fields,reason]=experiments[id];
    const head=row(host);
    choice(head,"实验项目",Object.entries(experiments).map(([k,[name]])=>[k,name]),id,key=>{
      stop();id=key;initial();refresh();
    }).id='experiment';
    link(head,chapter,"查看原理图");
    say(host,tr("对照")+' · '+summary(base));
    const visual=slot(host);
    const output=status(host);
    const forecast=select(host,tr("预测相对变化")+' · '+tr(metric),predictions.map(([k,n])=>[k,tr(n)]),guess,v=>{stop();guess=v});
    forecast.id='prediction';
    const form=slot(host,'lab-fields');
    for(const [key,[title,min,max,step,,unit]] of Object.entries(fields)){
      const changed=v=>{stop();dirty=true;params[key]=v;output.textContent=tr("参数已改变，执行后更新图与读数。")};
      const input=Array.isArray(min)?choice(form,title,min,params[key],changed):
        slider(form,title,min,max,step,params[key],changed,unit);
      input.name=key;
    }
    const buttons=row(host);
    function show(){
      visual.replaceChildren();draw(visual,current);
      output.textContent=summary(current);
      if(prediction){
        const actual=direction(current.result.value,base.result.value);
        output.textContent+='\n'+tr(actual===prediction?"预测吻合":"再看对照")+' · '+
          tr(predictions.find(([key])=>key===actual)[1])+' · '+tr(reason);
      }
    }
    action(buttons,"执行实验",()=>{
      stop();current=run(id,params);prediction=guess;
      dirty=false;history.push({current,base,prediction});
      if(history.length>24)history.shift();
      selected=history.length-1;
      refresh();
    }).id='run';
    action(buttons,"设结果为对照",()=>{stop();base=current;prediction=null;refresh()});
    action(buttons,"恢复起点",()=>{stop();initial();refresh()});
    show();
    if(dirty)output.textContent=tr("参数已改变，执行后更新图与读数。");
    if(history.length){
      const review=row(host);
      function replay(index){
        dirty=false;selected=index;
        const record=history[index];
        id=record.current.id;params={...record.current.params};base=record.base;
        guess=prediction=record.prediction;
        current=run(id,params);refresh();
      }
      const saved=select(review,tr("参数快照"),history.map(({current:c},i)=>[i,(i+1)+' · '+tr(experiments[c.id][0])+' · '+Object.values(c.params).join(' / ')]),selected,v=>{stop();selected=Number(v)});
      action(review,"重做所选",()=>{stop();replay(Number(saved.value))});
      replayButton=action(review,timer?"停止回放":"顺序回放",()=>{
        if(timer){stop();refresh();return}
        let index=0;
        function next(){
          if(index===history.length-1)stop();
          replay(index++);
        }
        timer=setInterval(next,1600);next();
      });
    }
    const links=row(host);
    for(const [key,title] of [['measurement',"量具与读数"],['precision',"精密制造沙盒"],['discover',"双语词典"]])link(links,key,title);
  }
  return mountLab(host,render,stop);
}
