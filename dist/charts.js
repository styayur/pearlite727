// Original SVG plots. Coordinates match science.js teaching boundaries.
// These are explanatory graphics, not digitised assessed phase-diagram data.
const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const svg = (w,h,content,label) => '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(label)+'">'+content+'</svg>';
const line = (x1,y1,x2,y2,cls='gridline',extra='') => '<line class="'+cls+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+extra+'/>';
const text = (x,y,s,attrs='') => '<text x="'+x+'" y="'+y+'" '+attrs+'>'+esc(s)+'</text>';
const path = (pts,x,y,cls='boundary',extra='') => '<path class="'+cls+'" d="'+pts.map((p,i)=>(i?'L':'M')+x(p[0]).toFixed(2)+','+y(p[1]).toFixed(2)).join(' ')+'" '+extra+'/>';
function geometry(el,xmax,ymin,ymax) {
  const w=Math.max(260,el.clientWidth),h=Math.max(125,el.clientHeight),left=48,right=18,top=12,bottom=27;
  return {w,h,left,right,top,bottom,x:v=>left+v/xmax*(w-left-right),y:v=>h-bottom-(v-ymin)/(ymax-ymin)*(h-top-bottom)};
}
function axes(g,xticks,yticks,xlabel,ylabel) {
  const {w,h,left,right,top,bottom,x,y}=g;let out='';
  yticks.forEach(v=>{out+=line(left,y(v),w-right,y(v))+text(left-8,y(v)+4,v,'text-anchor="end"');});
  xticks.forEach(v=>{out+=line(x(v),h-bottom,x(v),h-bottom+4,'axis')+text(x(v),h-bottom+17,v,'text-anchor="middle"');});
  out+=line(left,top,left,h-bottom,'axis')+line(left,h-bottom,w-right,h-bottom,'axis');
  out+=text(1,9,ylabel)+text(w-right,h-2,xlabel,'text-anchor="end"');
  return out;
}

export function drawPhase(el,{carbon,temperature,wide=false},onSelect) {
  const xmax=wide?6.67:2.14,g=geometry(el,xmax,20,1620),{w,h,x,y,left,right,top,bottom}=g;
  let out=axes(g,wide?[0,.76,2.14,4.3,6.67]:[0,.76,1.5,2.14],[727,1147,1538],'C / wt%','T / °C');
  const poly=(pts,color)=>'<path d="'+pts.map((p,i)=>(i?'L':'M')+x(p[0])+','+y(p[1])).join(' ')+'Z" fill="'+color+'"/>';
  const limit=v=>Math.min(v,xmax);
  out+='<defs><clipPath id="phase-clip"><rect x="'+left+'" y="'+top+'" width="'+(w-left-right)+'" height="'+(h-top-bottom)+'"/></clipPath></defs><g clip-path="url(#phase-clip)">';
  out+=poly([[0,20],[6.67,20],[6.67,727],[.022,727]],'#c8a2710d');
  out+=poly([[0,912],[.76,727],[2.14,1147],[.16,1493],[0,1394]],'#76b1ab13');
  const boundaries=[[[0,1538],[.53,1493],[4.3,1147]],[[0,1538],[.09,1493]],[[0,1394],[.09,1493]],[[0,1394],[.16,1493]],[[.16,1493],[2.14,1147]],[[.09,1493],[.53,1493]],[[0,912],[.76,727]],[[0,912],[.022,727]],[[.022,727],[2.14,727],[6.67,727]],[[.76,727],[2.14,1147]],[[2.14,1147],[6.67,1147]],[[6.67,20],[6.67,1147]]];
  boundaries.forEach(p=>out+=path(p,x,y));
  if(wide) {out+=poly([[4.3,1147],[6.67,1147],[6.67,1538],[4.3,1538]],'#61768111');out+=text(x(5.4),y(1350),'待选定数据','text-anchor="middle"');}
  if(carbon<=xmax) {out+=line(x(carbon),top,x(carbon),h-bottom,'current','stroke-dasharray="3 4" opacity=".55"');out+=line(left,y(temperature),x(carbon),y(temperature),'current','stroke-dasharray="3 4" opacity=".4"');}
  out+='</g>';
  out+=text(x(wide?1.05:.7),y(1080),'γ','class="phase-label" text-anchor="middle"');
  out+=text(x(1.1),y(1400),'L + γ','class="phase-label" text-anchor="middle"');
  out+=text(x(wide?3.1:1.3),y(440),'α + Fe₃C','class="phase-label" text-anchor="middle"');
  out+=text(x(wide?4.8:1.75),y(940),'γ + Fe₃C','class="phase-label" text-anchor="middle"');
  out+=text(x(wide?2.8:1.5),y(1570),'L','class="phase-label" text-anchor="middle"');
  const pts=[{c:.76,T:727,label:'共析',dx:8,dy:-7},{c:4.3,T:1147,label:'共晶',dx:8,dy:-7},{c:.16,T:1493,label:'包晶',dx:8,dy:-7}];
  pts.filter(p=>p.c<=xmax).forEach(p=>{out+='<circle cx="'+x(p.c)+'" cy="'+y(p.T)+'" r="3" fill="#9baeb3"/>';if(w>440||p.label==='共析')out+=text(x(p.c)+p.dx,y(p.T)+p.dy,p.label);});
  if(carbon<=xmax)out+='<circle class="current-dot" cx="'+x(carbon)+'" cy="'+y(temperature)+'" r="4.5"/>';
  out+='<rect class="hit" x="'+left+'" y="'+top+'" width="'+(w-left-right)+'" height="'+(h-top-bottom)+'" fill="transparent" style="cursor:crosshair"/>';
  el.innerHTML=svg(w,h,out,'铁—渗碳体教学相图，横轴碳质量百分比，纵轴摄氏温度。可点击或用成分温度滑块选点。');
  el.querySelector('.hit').onpointerdown=e=>{const b=el.getBoundingClientRect(),px=(e.clientX-b.left)/b.width*w,py=(e.clientY-b.top)/b.height*h;const c=Math.max(0,Math.min(xmax,(px-left)/(w-left-right)*xmax));const T=Math.max(20,Math.min(1600,1620-(py-top)/(h-top-bottom)*1600));onSelect(Math.round(c*100)/100,Math.round(T));};
}

export function drawCooling(el,data,cursor,onSelect,baseline=null) {
  const a=data.samples,all=baseline?a.concat(baseline.samples):a;
  const Tmin=Math.floor(Math.min(...all.map(p=>p.T))/100)*100-10,Tmax=Math.ceil(Math.max(...all.map(p=>p.T))/100)*100;
  const tmax=Math.max(a.at(-1).t,baseline?.samples.at(-1).t||0),g=geometry(el,tmax,Tmin,Tmax),{w,h,x,y,left,right,top,bottom}=g;
  const ticks=[Tmin+10,1538,Tmax].filter((v,i,arr)=>arr.indexOf(v)===i);
  let out=axes(g,[0,Number((tmax/2).toFixed(1)),Number(tmax.toFixed(1))],ticks,'时间 / τ','T / °C');
  out+=line(left,y(1538),w-right,y(1538),'axis','stroke-dasharray="4 4"');
  if(baseline)out+=path(baseline.samples.map(p=>[p.t,p.T]),x,y,'boundary','style="stroke:#729fa7;stroke-width:1.8"');
  out+=path(a.map(p=>[p.t,p.T]),x,y,'current','style="stroke-width:2"');
  const p=a[Math.max(0,Math.min(a.length-1,cursor))];
  out+=line(x(p.t),top,x(p.t),h-bottom,'current','stroke-dasharray="3 4" opacity=".6"')+'<circle class="current-dot" cx="'+x(p.t)+'" cy="'+y(p.T)+'" r="4"/>';
  out+='<rect class="hit" x="'+left+'" y="'+top+'" width="'+(w-left-right)+'" height="'+(h-top-bottom)+'" fill="transparent" style="cursor:crosshair"/>';
  el.innerHTML=svg(w,h,out,'教学凝固冷却曲线；时间τ未标定。点击曲线回看对应状态。');
  el.querySelector('.hit').onpointerdown=e=>{const b=el.getBoundingClientRect(),pt=Math.max(0,Math.min(tmax,((e.clientX-b.left)/b.width*w-left)/(w-left-right)*tmax));let best=0;for(let i=1;i<a.length;i++)if(Math.abs(a[i].t-pt)<Math.abs(a[best].t-pt))best=i;onSelect(best);};
}

export function drawSweep(el,points,kind='undercooling') {
  const size=kind==='grain',ys=points.map(p=>size?p.characteristicGrainSize:p.undercooling),max=Math.max(...ys)*1.17,g=geometry(el,4,0,max),{w,h,x,y}=g;
  let out=axes(g,[.25,1,2,4],[0,Number((max/2).toFixed(size?2:0)),Number(max.toFixed(size?2:0))],'散热强度 / 相对值',size?'相对粒径':'ΔT / K');
  out+=path(points.map((p,i)=>[p.cooling,ys[i]]),x,y,'current','style="stroke-width:2"');
  points.forEach((p,i)=>{out+='<circle class="current-dot" cx="'+x(p.cooling)+'" cy="'+y(ys[i])+'" r="3.5"/>';});
  el.innerHTML=svg(w,h,out,size?'教学模型的相对晶粒尺度与散热强度对照。':'教学模型的形核过冷与散热强度对照。');
}

export const PURE_IRON_PATH = [[0,1600],[1,1538],[1.7,1538],[3.2,1394],[3.7,1394],[6.7,912],[7.3,912],[8.2,770],[11,300]];
export function drawPureIron(el,T,onSelect) {
  const g=geometry(el,11,250,1650),{w,h,x,y,left,right,top,bottom}=g;
  let out=axes(g,[0,4,8,11],[770,912,1394,1538],'示意时间 / τ','T / °C');
  out+=path(PURE_IRON_PATH,x,y,'current','style="stroke-width:2"');
  out+=text(x(1.3),y(1538)-7,'L ⇌ δ','text-anchor="middle"');
  out+=text(x(3.5),y(1394)-7,'δ ⇌ γ','text-anchor="middle"');
  out+=text(x(7),y(912)-7,'γ ⇌ α','text-anchor="middle"');
  if(w>450)out+=text(x(8.2)+7,y(770)+4,'居里 · 晶格不变');
  if(T>=250&&T<=1650)out+=line(left,y(T),w-right,y(T),'boundary','stroke-dasharray="3 4" opacity=".5"');
  out+='<rect class="hit" x="'+left+'" y="'+top+'" width="'+(w-left-right)+'" height="'+(h-top-bottom)+'" fill="transparent" style="cursor:crosshair"/>';
  el.innerHTML=svg(w,h,out,'纯铁相变时序示意，时间与平台长度未标定，770摄氏度仅磁性变化。');
  el.querySelector('.hit').onpointerdown=e=>{const b=el.getBoundingClientRect(),t=Math.max(0,Math.min(11,((e.clientX-b.left)/b.width*w-left)/(w-left-right)*11));let i=1;while(i<PURE_IRON_PATH.length-1&&PURE_IRON_PATH[i][0]<t)i++;const a=PURE_IRON_PATH[i-1],z=PURE_IRON_PATH[i];onSelect(Math.round(a[1]+(z[1]-a[1])*(t-a[0])/(z[0]-a[0])));};
}

export function drawElastic(el,material,stress) {
  const E=material.E*1000,xmax=.15,ymax=315,g=geometry(el,xmax,0,ymax),{w,h,x,y}=g;
  let out=axes(g,[0,.05,.1,.15],[0,150,300],'应变 / %','σ / MPa');
  out+=path([[0,0],[290/E*100,290]],x,y,'current','style="stroke-width:2"');
  out+='<circle class="current-dot" cx="'+x(stress/E*100)+'" cy="'+y(stress)+'" r="4.5"/>';
  out+=text(x(.085),y(80),'σ = E · ε','style="fill:#d6b688"');
  el.innerHTML=svg(w,h,out,'根据参考杨氏模量计算的线弹性应力应变关系，只到290MPa，不模拟屈服之后或断裂。');
}
