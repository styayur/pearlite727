import {el,fmt,svg,picture,path,graph,label,circle,arrow,axes,support,mouse,green,ink,rust,blue,line} from './t-mech-ui.js';
import {beamAt} from './t-mech-beam.js';

const canvasWidth=740,axis0=69,axis1=685,span=axis1-axis0;
const palette=['#294e70','#3d737f','#63918c','#97b6a4','#ced8bb','#e9d398','#d5a46b','#b36e48','#873d2b'];
const largest=v=>Math.max(...v.map(Math.abs));
const clamp=(a,b,c)=>Math.max(a,Math.min(b,c));
const at=(a,b,f)=>a+(b-a)*f;
function scalar(host,values,name,unit){
  const lo=Math.min(...values),hi=Math.max(...values);
  const same=hi-lo<=1e-10*Math.max(1,Math.abs(hi),Math.abs(lo));
  const row=el(host,'div',null,'me-units');
  el(row,'strong',name+' / '+unit);
  el(row,'span',fmt(lo));
  const chips=el(row,'span');
  for(const c of same?[palette[4]]:palette)el(chips,'span',null,'me-swatch').style.backgroundColor=c;
  if(!same)el(row,'span',fmt(hi));
  return v=>palette[same?4:clamp(0,Math.floor(9*(v-lo)/(hi-lo)),8)];
}
function force(s,x,y,f,name){
  if(!f)return;
  const dy=Math.sign(f)*49;
  arrow(s,x,y+dy,x,y,rust,2.4);
  label(s,x,y+dy+Math.sign(f)*17,name,rust);
}
function axis(s,y){
  path(s,'M'+axis0+' '+y+'H'+axis1,line,1.25,{'stroke-dasharray':'5 5'});
}
function beamShape(root,host,r,p,opts){
  const {t,play,signal}=opts,mode=r.kind==='mode',L=p.L;
  const base=mode?185:114;
  const s=picture(root,canvasWidth,mode?350:426,t('梁、约束和挠度','Beam, restraints and deflection'));
  const h=L/p.n,step=span/p.n;
  axes(s,22,70);
  const supports=mode?r.locked.filter(i=>i%2===0).map(i=>({i:i/2,theta:r.locked.includes(i+1)?0:undefined})):r.supports;
  if(!mode){
    force(s,axis0+step*r.at,base,p.F,'F');
    if(p.q){
      for(let i=0;i<12;i++){
        const x=axis0+span*(i+.35)/12;
        arrow(s,x,base+Math.sign(p.q)*32,x,base,rust,1.3);
      }
      label(s,axis0+span*.18,base+Math.sign(p.q)*44,'q',rust);
    }
    if(p.M){
      const x=axis0+r.at*step,sgn=Math.sign(p.M);
      path(s,'M'+x+' '+(base-24)+'a24 24 0 1 '+(sgn>0?0:1)+' '+(sgn*24)+' 24',rust,2.2);
      arrow(s,x+sgn*24,base,x+sgn*22,base-10,rust,2.3);
      label(s,x-27,base-30,'M',rust);
    }
  }
  axis(s,base);
  for(let i=0;i<=p.n;i++)circle(s,axis0+i*step,base,p.n>34?1.7:3.5,green);
  for(const [j,b] of supports.entries()){
    const x=axis0+step*b.i;
    support(s,x,base,b.theta===0?'clamp':j?'roller':'pin');
    if(!mode&&r.reaction[b.i]){
      if(r.reaction[b.i]>0)arrow(s,x-16,base+43,x-16,base+3,blue,1.8);
      else arrow(s,x-16,base+3,x-16,base+43,blue,1.8);
      label(s,x,base+61,'R'+(b.i+1),blue);
    }
  }
  const points=[],v=[],m=[];
  for(let i=0;i<p.n;i++)for(let j=0;j<=10;j++){
    const a=j/10,x=axis0+(i+a)*step;
    if(mode){
      const k=a*a,b=k*a;
      const z=(1-3*k+2*b)*r.u[i]+h*(a-2*k+b)*r.rotation[i]+
        (3*k-2*b)*r.u[i+1]+h*(-k+b)*r.rotation[i+1];
      points.push([x,z]);
    }else{
      const z=beamAt({force:r.force,y:r.u,theta:r.rotation},i,h*a,p.E*p.I,p.q);
      points.push([x,z.y]);v.push([x,z.shear]);m.push([x,z.moment]);
    }
  }
  const peak=largest(points.map(q=>q[1]));
  const scale=(mode?97:58)/(peak||1);
  const curve=path(s,'',green,3.2);
  const draw=f=>curve.setAttribute('d',points.map(([x,y],i)=>(i?'L':'M')+x+' '+(base-y*scale*f)).join(''));
  draw(1);
  if(mode){
    label(s,axis0,40,'φ'+p.mode+'     '+fmt(r.outputs.freq)+' Hz',green,'start',19);
    label(s,(axis0+axis1)/2,318,'L = '+fmt(L)+' mm');
  }else for(const [data,y,color,name] of [[v,251,blue,'V / N'],[m,362,rust,'M / N·mm']]){
    const a=largest(data.map(q=>q[1])),b=37/(a||1);
    axis(s,y);
    const pp=data.map(([x,z])=>[x,y-z*b]);
    graph(s,[[axis0,y],...pp,[axis1,y]],color,1.9,{fill:color,'fill-opacity':.11});
    label(s,axis0,y-44,name,color,'start');label(s,axis1,y-44,'±'+fmt(a,4),color,'end');
  }
  const glow=path(s,'',rust,4.4);
  const select=i=>glow.setAttribute('d','M'+(axis0+i*step)+' '+base+'h'+step);
  const over=e=>{const p=mouse(s,e);return p?Math.floor((p.x-axis0)/step):-1};
  let req;
  if(mode&&play){
    const start=performance.now();
    function pulse(now){
      if(signal.aborted||!s.isConnected)return;
      draw(Math.cos((now-start)*.003));req=requestAnimationFrame(pulse);
    }
    req=requestAnimationFrame(pulse);
  }
  el(host,'p',mode?t('曲线以最大节点振幅归一化。演示周期约 2.1 s，不代表真实时间或振幅。','Curve normalized to peak nodal amplitude. The 2.1 s cycle shows neither physical time nor amplitude.'):
    t('绿色挠曲线，位移相对跨度绘图倍率','Green deflection, displacement scale relative to span')+
      ' × '+fmt(scale*L/span)+t('。弯矩下缘受拉为正，剪力 V = dM/dx。',' · Positive M puts the lower fibre in tension. V = dM/dx.'),'me-scene-cap');
  return {s,select,over,dispose:()=>cancelAnimationFrame(req)};
}
function plateShape(root,host,r,p,{t,field,mesh,gain}){
  const s=picture(root,canvasWidth,416,t('板件三角网格和载荷','Triangular plate mesh and loads'));
  const mx=r.outputs.maxDisplacement;
  const amp=gain?Math.min(1e6,.065*Math.min(p.L,p.H)/(mx||1)):0;
  const scale=Math.min(568/p.L,316/p.H),xx=370,yy=197;
  const pos=r.nodes.map(([x,y],i)=>[xx+(x+amp*r.u[i*2])*scale,yy-(y+amp*r.u[i*2+1])*scale]);
  const values=r.field.map(v=>v[field]);
  const color=scalar(host,values,field,['ex','ey','gxy'].includes(field)?'1':'MPa');
  const g=svg(s,'g',{class:'me-active','stroke-linejoin':'round'});
  const poly=r.cells.map(ids=>ids.map(j=>pos[j]).join(' '));
  poly.forEach((points,i)=>{
    const fill=color(values[i]);
    svg(g,'polygon',{points,fill,stroke:mesh?'#263f39':fill,'stroke-width':mesh?.47:.7,'data-i':i});
  });
  const glow=svg(s,'polygon',{stroke:'#181c1d','stroke-width':2.4,fill:'#fff','fill-opacity':.25,'pointer-events':'none'});
  const select=i=>glow.setAttribute('points',poly[i]);
  const over=e=>e.target.hasAttribute('data-i')?Number(e.target.getAttribute('data-i')):-1;
  for(const sign of [-1,1]){
    const x=xx+sign*scale*p.L/2;
    for(let i=0;i<7;i++){
      const y=yy+(i/6-.5)*scale*p.H;
      const a=x+sign*19,b=x+sign*55;
      if(p.traction)arrow(s,p.traction>0?a:b,y,p.traction>0?b:a,y,rust,1.8);
    }
  }
  label(s,xx,22,'σ∞ = '+fmt(p.traction)+' MPa',rust);
  label(s,xx,395,fmt(p.L)+' × '+fmt(p.H)+' × '+fmt(p.t)+' mm');
  axes(s,26,392);
  el(host,'p',t('原形网格','Original mesh')+(amp?t('叠加位移 × ',' plus displacement × ')+fmt(amp):'')+
    ' · '+r.nodes.length+' '+t('节点','nodes')+' · '+r.cells.length+' CST · '+t('点击单元读取。','Select an element to inspect it.'),'me-scene-cap');
  return {s,select,over};
}
function annulus(root,host,r,p,{t,field}){
  const s=picture(root,canvasWidth,380,t('圆筒横截面和径向应力分布','Cylinder cross-section and radial profile'));
  const c=188,cy=184,scale=125/p.b,dr=(p.b-p.a)/p.n;
  const values=r.field.map(z=>z[field]),color=scalar(host,values,field,['er','et'].includes(field)?'1':'MPa');
  for(let i=p.n-1;i>=0;i--){
    const q=circle(s,c,cy,r.x[i+1]*scale,color(values[i]),ink);
    q.setAttribute('stroke-width',.45);
    q.setAttribute('data-i',i);
  }
  circle(s,c,cy,p.a*scale,p.fit?'#d5ded3':'#fafaf4',ink);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,u=Math.cos(a),v=Math.sin(a);
    if(r.outputs.pi)arrow(s,c+u*(p.a*scale*.55),cy+v*(p.a*scale*.55),c+u*p.a*scale,cy+v*p.a*scale,rust,1.7);
    if(r.outputs.po)arrow(s,c+u*158,cy+v*158,c+u*128,cy+v*128,blue,1.7);
  }
  label(s,c,25,'pᵢ = '+fmt(r.outputs.pi)+' MPa',rust);
  label(s,c,358,'pₒ = '+fmt(r.outputs.po)+' MPa',blue);
  const x=rad=>407+295*(rad-p.a)/(p.b-p.a);
  const max=Math.max(...r.field.flatMap(z=>[Math.abs(z.sr),Math.abs(z.st),Math.abs(z.exactT),Math.abs(z.exactR)]))||1;
  const y=v=>184-112*v/max;
  path(s,'M407 45V318M407 184H702',line);
  label(s,410,31,'σθ',rust,'start',17);label(s,454,31,'σᵣ',blue,'start',17);
  label(s,708,31,'±'+fmt(max,4)+' MPa',ink,'end');
  label(s,407,338,fmt(p.a));label(s,699,338,fmt(p.b));label(s,550,355,'r / mm');
  for(const [key,exact,color] of [['st','exactT',rust],['sr','exactR',blue]]){
    graph(s,r.field.flatMap((z,i)=>[[x(r.x[i]),y(z[key])],[x(r.x[i+1]),y(z[key])]]),color,1.7);
    graph(s,r.field.map(z=>[x(z.r),y(z[exact])]),ink,1.3,{'stroke-dasharray':'4 4'});
  }
  const glow=circle(s,c,cy,1,'none',ink);
  glow.setAttribute('stroke-width',2.4);glow.setAttribute('pointer-events','none');
  const pick=path(s,'',ink,1.8,{'stroke-dasharray':'4 2'});
  el(host,'p',t('实线为单元中点应力，虚线是同一半径的拉梅解析值。点击环层或折线图定位。','Solid steps show midpoint stresses. Dashes connect Lamé values at the same radii. Select a ring or a point on the profile.'),'me-scene-cap');
  return {s,select(i){
    glow.setAttribute('r',r.field[i].r*scale);
    pick.setAttribute('d','M'+x(r.field[i].r)+' 48V305');
  },over(e){
    const q=mouse(s,e);if(!q)return -1;
    return q.x>=399?Math.floor((q.x-407)/295*p.n):Math.floor((Math.hypot(q.x-c,q.y-cy)/scale-p.a)/dr);
  }};
}
function barChart(root,host,r,p,{t,field}){
  const thermal=r.kind==='heat';
  const s=picture(root,canvasWidth,346,t('杆件、节点和数值分布','Bar, nodes and nodal profile'));
  const step=span/p.n,values=r.field.map(z=>z[field]),unit=({stress:'MPa',strain:'1',force:'N',mean:'°C',flux:'W/m²'})[field];
  const color=scalar(host,values,field,unit),base=99;
  const top=i=>thermal?27:Math.max(7,32*Math.sqrt((i<p.n/2?p.A:p.A2)/Math.max(p.A,p.A2)));
  for(let i=0;i<p.n;i++)svg(s,'rect',{x:axis0+i*step,y:base-top(i),width:step,height:2*top(i),stroke:ink,
    'stroke-width':.8,fill:color(values[i]),'data-i':i});
  for(let i=0;i<=p.n;i++)circle(s,axis0+i*step,base,p.n>45?1.8:3.1,'#fff',ink);
  if(thermal){
    label(s,axis0,46,'T₀ = '+fmt(p.left)+'°C',rust,'start');
    label(s,axis1,46,p.boundary==='flux'?'qᵢ = '+fmt(p.flux)+' W/m²':(p.boundary==='temperature'?'T':'T∞')+' = '+fmt(p.right)+'°C',blue,'end');
  }else{
    support(s,axis0,base,'clamp');
    if(p.support==='both')support(s,axis1,base,'clamp');
    for(const [i,f,name] of [[p.n/2,p.middle,'P'],[p.n,p.F,'F']])if(f){
      const x=axis0+i*step;
      arrow(s,x,base-46,x+Math.sign(f)*43,base-46,rust);
      label(s,x,35,name+' = '+fmt(f)+' N',rust,i===p.n?'end':'middle');
    }
  }
  label(s,axis0,163,thermal?'T / °C':'u / mm',green,'start');
  label(s,axis1,163,'L = '+fmt(p.L)+' mm',ink,'end');
  const min=Math.min(...r.u,0),max=Math.max(...r.u,0),scale=99/(max-min||1);
  const y=a=>289-(a-min)*scale;
  axis(s,y(0));
  const xy=r.u.map((a,i)=>[axis0+i*step,y(a)]);
  graph(s,xy,green,2.6);
  for(const q of xy)circle(s,...q,p.n>36?1.65:3.3,green);
  label(s,axis0,321,fmt(r.u[0]),green);label(s,axis1,321,fmt(r.u.at(-1)),green);
  label(s,(axis0+axis1)/2,321,'x = '+fmt(p.L/2)+' mm  ·  '+fmt(r.u[p.n/2]),green);
  const glow=svg(s,'rect',{width:step,height:252,y:59,stroke:ink,'stroke-width':2.2,fill:'none'});
  el(host,'p',thermal?t('左半与右半可设不同材料。曲线为节点温度。','Set independent materials on each half. The curve shows nodal temperature.'):
    t('截面高度按面积平方根示意，曲线按节点位移独立缩放。','Depth indicates square root of area. Nodal displacements have a separate vertical scale.'),'me-scene-cap');
  return {s,select:i=>glow.setAttribute('x',axis0+i*step),over:e=>Math.floor(((mouse(s,e)?.x??0)-axis0)/step)};
}
export function scene(host,r,p,opts){
  const root=el(host,'div',null,'me-plot me-scale');
  const draw=({beam:beamShape,mode:beamShape,plate:plateShape,tube:annulus,heat:barChart,bar:barChart})[r.kind];
  const view=draw(root,host,r,p,opts),{s,over}=view;
  s.classList.add('me-pick');
  let req,proposal;
  const inspect=e=>{
    const i=over(e);
    return Number.isInteger(i)&&i>=0&&i<r.field.length?i:null;
  };
  s.onpointermove=e=>{
    if(e.pointerType!=='mouse')return;
    proposal=inspect(e);
    if(!req)req=requestAnimationFrame(()=>{
      req=0;if(s.isConnected&&!opts.signal.aborted)opts.hover(proposal);
    });
  };
  s.onpointerleave=()=>{cancelAnimationFrame(req);req=0;opts.hover(null)};
  s.onclick=e=>{
    cancelAnimationFrame(req);req=0;
    const i=inspect(e);if(i!==null)opts.pick(i);
  };
  if(root.scrollWidth>root.clientWidth)root.tabIndex=0;
  return {select:view.select,dispose(){cancelAnimationFrame(req);view.dispose?.()}};
}
