import {el,btn,fmt,colors,attrs,svg,scene,circle,rect,line,path,arrow,text,drag,legend,layout,explain,panel,saved} from './t-marine-ui.js';
import {slider,motionSeries,engineDefaults} from './t-marine-cycle.js';
import {player,trace,live} from './t-marine-motion.js';
import {number,rad,requireValue} from './t-marine-math.js';
const [green,rust,blue,purple]=colors;
const iron='#b5c7c1',dark='#324d45',steel='#7f9c9a',brass='#d3ae70',cool='#aecfcf',pale='#e9e4cb';
const group=p=>svg(p,'g');
const place=(g,x,y)=>g.setAttribute('transform','translate('+x+' '+y+')');

function enginePlate(root,ctx,p,field,move){
  const {t}=ctx,cross=p.engine==='crosshead';
  const plate=el(root,'div',null,'sea-plate'),s=scene(plate,400,532,t('柴油机纵剖面，拖动曲柄销求解机构','Engine cutaway. Drag the crankpin to solve the linkage.'));
  // Keep the crosshead shoe and guide envelope below the fixed stuffing
  // box over the complete stroke. Linkage distances retain a common scale.
  const O=199,k=cross?209/(3*p.radius+p.rod):Math.min(283/(p.radius+p.rod),90/p.radius);
  const R=p.radius*k,extra=cross?2*R+74:0;
  const top=97,Y=top+(p.radius+p.rod)*k+extra,end=top+2*R;
  const B=Math.max(35,Math.min(85,k*p.bore/2));
  const jacket=group(s),body=group(s),liner=group(s),head=group(s),ports=group(s),guide=group(s),oil=group(s);
  const wall=B+26;
  path(body,'M'+(O-wall)+' '+(end+5)+'L'+(O-132)+' '+(Y+35)+'V'+(Y+115)+'H'+(O+132)+'V'+(Y+35)+'L'+(O+wall)+' '+(end+5),'#758e83',9);
  rect(body,O-148,Y+113,296,10,steel);
  line(s,O,20,O,Y+113,dark,1,'8 4 2 4');
  circle(s,O,Y,R,'none','#688078',1.2).setAttribute('stroke-dasharray','4 3');
  for(const side of [-1,1]){
    const q=O+side*B;
    rect(jacket,side>0?q+7:q-25,top-31,18,end-top+41,cool,blue,3);
    for(let z=top;z<end;z+=32)arrow(jacket,q+side*16,z+7,q+side*16,z-8,blue,1.5);
    rect(liner,side>0?q:q-7,top-33,7,end-top+60,iron);
    if(cross){
      rect(guide,O+side*49-4,top+extra-24,8,end-top+48,steel);
      rect(guide,side>0?O+53:O-66,top+extra-25,13,end-top+50,iron);
      rect(ports,side>0?q:q-25,end-21,25,11,'#ddede1',green);
      arrow(ports,q+side*42,end-15,q-side*8,end-15,green);
    }
  }
  rect(head,O-wall-3,top-52,2*wall+6,19,iron,dark,2);
  for(const dx of [-wall+6,wall-6]){
    rect(head,O+dx-5,top-56,10,28,steel);rect(head,O+dx-7,top-62,14,7,brass);
  }
  if(cross){
    rect(head,O-wall,end+24,2*wall,11,iron);
    rect(head,O-12,end+19,24,21,brass);
  }
  const valves=[];
  for(const side of cross?[1]:[-1,1]){
    const X=cross?O:O+side*B*.52;
    path(ports,'M'+X+' 60V24H'+(O+side*140),dark,13);
    path(ports,'M'+X+' 60V24H'+(O+side*140),side>0?'#e8bd9c':'#b2d3c3',9);
    const g=group(ports);valves.push(g);
    rect(g,X-2,8,4,56,steel);rect(g,X-12,61,24,4,steel,dark,2);
    arrow(ports,O+side*(side>0?110:138),24,O+side*(side>0?138:110),24,side>0?rust:green);
  }
  const inj=O+(cross?-B*.57:0);
  rect(head,inj-4,31,8,33,brass);line(head,inj,32,inj,66,dark,1.5);
  const bearings=group(s);
  path(bearings,'M'+(O-122)+' '+(Y+95)+'H'+(O+122),brass,5);
  path(oil,'M'+(O-120)+' '+(Y+115)+'v-19H'+(O-46)+'v-96H'+O,colors[4],4);
  circle(oil,O-88,Y+96,9,brass);arrow(oil,O-80,Y+96,O-62,Y+96,dark);
  circle(bearings,O,Y,26,steel);
  circle(bearings,O,Y,20,brass);
  const crank=group(s),rod=group(s),piston=group(s),rings=group(piston),headpin=group(s);
  const shaft=group(piston),shoe=group(s);
  if(cross){
    rect(shaft,-7,6,14,extra,steel);rect(shaft,-4,7,4,extra-16,iron);
    rect(shoe,-44,-13,88,26,iron,dark,4);
    for(const dx of [-45,38])rect(shoe,dx,-20,7,40,brass);
  }
  rect(piston,-B+1,-23,2*B-2,41,iron,dark,2);
  rect(piston,-B+1,-23,2*B-2,6,steel);
  piston.append(rings);
  for(const dy of [-16,-11,-6])rect(rings,-B,dy,2*B,2,brass,dark,.7);
  const beam=(g,width,fill)=>{
    const q=[line(g,0,0,0,0,dark,width+3),line(g,0,0,0,0,fill,width),line(g,0,0,0,0,'#e3ebe6',2)];
    return (x1,y1,x2,y2)=>q.forEach(n=>attrs(n,{x1,y1,x2,y2}));
  };
  const arm=beam(crank,18,steel),link=beam(rod,12,iron);
  circle(crank,O,Y,13,iron);circle(crank,O,Y,6,brass);
  circle(headpin,0,0,11,brass);circle(headpin,0,0,6,steel);
  const trail=path(s,field.map((a,i)=>(i?'L':'M')+(O+k*a.pointX)+' '+(Y-k*a.pointY)).join(''),purple,1.6,'none','3 3');
  const gas=rect(s,O-B+2,66,2*B-4,4,'#efd5a7','none');gas.setAttribute('opacity',.6);
  const vector=group(s),point=circle(s,0,0,4.5,'white',purple,2);
  const pin=group(s);
  circle(pin,0,0,14,brass,rust,2);circle(pin,0,0,7,'#fdf7e8',rust,1.5);
  circle(pin,0,0,20,'transparent','none');pin.dataset.marineDrag='crank';
  drag(pin,s,(x,y)=>{
    const angle=(Math.atan2(x-O,Y-y)/rad+360)%360;
    move(angle+(p.angle>=360&&!cross?360:0));
  });
  for(const [y,label] of [[top,'TDC'],[end,'BDC']]){
    line(s,O+wall+6,y,354,y,'#7e7760',1,'3 3');
    text(s,396,(label==='BDC'?Math.max(y,top+17):y)+4,label,'end',dark,13);
  }
  text(s,14,481,'v','start',blue,16);arrow(s,26,477,43,477,blue);
  text(s,14,505,'a','start',rust,16);arrow(s,26,501,43,501,rust);
  const vmax=Math.max(1e-12,...field.map(q=>Math.hypot(q.pointVX,q.pointVY)));
  const amax=Math.max(1e-12,...field.map(q=>Math.hypot(q.pointAX,q.pointAY)));
  const key=(zh,en,a,b,nodes)=>[t(zh,en),t(a,b),nodes];
  const data=[
    key('曲柄','Crank','拖动金色曲柄销。曲柄绕固定主轴颈转动。','Drag the gold crankpin. The crank turns about the fixed main journal.',[crank]),
    key('连杆','Rod','两销间距保持为 l。紫色虚线为选定材料点轨迹。','Pin spacing stays at l. The purple trail follows the selected material point.',[rod,trail]),
    cross?key('活塞','Piston','活塞通过活塞杆向十字头传力。','A piston rod transfers force to the crosshead.',[piston]):key('活塞','Piston','活塞销直连连杆。裙部向缸套传递侧向力。','The wrist pin connects directly to the rod. The skirt carries side thrust to the liner.',[piston]),
    key('环','Rings','活塞环密封燃气并传热，环隙和磨损影响窜气。','Rings seal gas and conduct heat. End gaps and wear affect blow-by.',[rings]),
    key('缸套','Liner','内壁约束运动并维持润滑表面。','The bore guides motion and provides a lubricated running surface.',[liner]),
    key('缸盖','Head','缸盖封闭气缸并容纳喷油器和气阀。','The head closes the cylinder and holds the injector and valves.',[head]),
    cross?key('换气','Gas exchange','下部扫气口与缸盖排气阀形成直流扫气。','Lower scavenge ports and a head exhaust valve form a uniflow path.',[ports]):key('换气','Gas exchange','缸盖进、排气阀各在两个曲轴转数中开启一次。','Each head valve opens once over two crankshaft revolutions.',[ports]),
    key('轴瓦','Shell','主轴瓦把旋转轴颈的载荷传给机座。','The main bearing shell transmits journal load to the bedplate.',[bearings]),
    key('冷却','Cooling','蓝色夹套带走缸套热量。箭头只示意路径。','Blue jackets remove liner heat. Arrows indicate a path only.',[jacket]),
    key('润滑','Oil','油泵向主轴承输送压力油，供油和油楔共同维持润滑。','The oil pump feeds the main bearings. Supply and the hydrodynamic wedge sustain lubrication.',[oil])
  ];
  if(cross)data.splice(3,0,
    key('活塞杆','Piston rod','杆穿过隔板填料函，隔开扫气空间和曲轴箱。','The rod passes through a stuffing box separating scavenge space from the crankcase.',[shaft]),
    key('十字头','Crosshead','十字头销连接活塞杆和连杆。','The crosshead pin joins the piston rod and connecting rod.',[shoe,headpin]),
    key('导板','Guides','导板承受十字头滑块的侧推力。','Guide shoes carry lateral load into the guides.',[guide]));
  legend(root,data,t,0);
  const phase=el(plate,'p',null,'sea-cursor');
  return (q,theta)=>{
    const bx=O+k*q.pinX,by=Y-k*q.pinY,cy=Y-k*q.sliderY;
    const px=O+k*q.pointX,py=Y-k*q.pointY;
    arm(O,Y,bx,by);link(bx,by,O,cy);
    place(pin,bx,by);place(piston,O,cy-extra);place(headpin,O,cy);place(shoe,O,cy);
    attrs(point,{cx:px,cy:py});
    vector.replaceChildren();
    arrow(vector,px,py,px+60*q.pointVX/vmax,py-60*q.pointVY/vmax,blue,2.8);
    arrow(vector,px,py,px+60*q.pointAX/amax,py-60*q.pointAY/amax,rust,2.8);
    const a=theta%(cross?360:720);
    const name=cross?(a<140?t('膨胀','Expansion'):a<220?t('换气','Scavenge'):t('压缩','Compression')):
      [t('做功','Power'),t('排气','Exhaust'),t('进气','Intake'),t('压缩','Compression')][Math.floor(a/180)];
    valves.forEach((g,i)=>place(g,0,cross?a>=140&&a<220?5:0:(i===1?a>=180&&a<360:a>=360&&a<540)?5:0));
    attrs(gas,{height:Math.max(.2,cy-extra-23-66),fill:a<150?'#e4ab74':'#c9dedc'});
    phase.textContent=name+' · '+fmt(theta,2)+'° · '+(Math.abs(q.velocity)<1e-10?t('瞬时静止','At rest'):q.velocity>0?t('向下 ↓','Down ↓'):t('向上 ↑','Up ↑'));
  };
}

export function engine(host,ctx){
  const {t,state}=ctx,x=saved(state,'inputs',engineDefaults),{view,controls,lower}=layout(host);
  const form=panel(controls,ctx,x);
  form.add('engine',t('构型','Type'),[['trunk',t('四冲程','4-stroke')],['crosshead',t('二冲程','2-stroke')]]);
  form.add('radius',t('曲柄半径','Crank r')+' · mm',1,1500);
  form.add('rod',t('连杆长','Rod l')+' · mm',2,10000);
  form.add('angle',t('曲柄角','Angle')+' · °',0,720);
  form.add('rpm',t('转速','Speed')+' · rpm',0,15000);
  form.add('mass',t('往复质量','Recip. mass')+' · kg',.01,100000);
  form.add('bore',t('缸径','Bore')+' · mm',10,2000);
  form.add('point',t('观察点 ξ','Probe ξ')+' 0–1',0,1);
  const row=el(controls,'div',null,'sea-row');
  for(const [v,name] of [[0,t('曲柄销','Crankpin')],[.5,t('中点','Midpoint')],[1,t('滑块销','Slider pin')]])
    btn(row,'marine-probe-'+v,name,()=>{play.stop();form.attempt(()=>compute({...x,point:v}))});
  const engineName=el(controls,'strong');controls.prepend(engineName);
  const scope=t('恒速刚体连杆，向下为正。行程和连杆几何等比绘制。剖面壁厚、缸径和配气相位为结构示意。','Rigid links at constant speed, positive down. Stroke and links share one scale. Walls, bore and valve timing are illustrative.');
  el(controls,'p',scope);
  btn(controls,'marine-reset',t('恢复示例尺寸','Restore example dimensions'),()=>{play.stop();form.attempt(()=>compute(engineDefaults))});
  const hero=el(view,'div',null,'sea-hero'),left=el(hero,'div'),right=el(hero,'div');
  const tools=el(right,'div');
  el(right,'small',t('拖动金色曲柄销，或输入角度锁定。蓝箭头表示速度，赭色表示加速度，各按一周最大值缩放。ξ 从曲柄销量向滑块。','Drag the gold crankpin or enter an angle to hold. Blue velocity and ochre acceleration arrows each scale to their own peak. ξ runs from crankpin to slider.'));
  const values=el(right,'div'),comparison=el(view,'div');
  const charts=el(lower,'div',null,'sea-graphics');
  const play=player(tools,ctx,x,form,draw,()=>x.engine==='crosshead'?360:720);
  for(const [key,angle,label] of [['tdc',0,t('上止点','TDC')],['bdc',180,t('下止点','BDC')]])
    btn(play.row,'marine-'+key,label,()=>play.move(angle));
  const status=live(ctx,values,t('曲柄滑块','Slider crank'),[
    ['position',t('活塞位移','Displacement'),'mm'],['velocity',t('速度 ↓','Velocity ↓'),'m/s'],['acceleration',t('加速度 ↓','Acceleration ↓'),'m/s²'],
    ['inertia',t('惯性力 ↓','Inertia force ↓'),'N'],['beta',t('连杆摆角','Rod angle'),'°'],['angular',t('角速度','Rod speed'),'rad/s'],
    ['angularAcc',t('角加速度','Rod acceleration'),'rad/s²'],['k',t('连杆比','Ratio')+' r/l','',5],
    ['pointVX','vₓ →','m/s'],['pointVY','vᵧ ↑','m/s'],['pointAX','aₓ →','m/s²'],['pointAY','aᵧ ↑','m/s²']
  ],scope);
  const errors=live(ctx,comparison,t('近似误差','Approximation error'),[
    ['approx',t('近似位移','Approx. position'),'mm'],['first',t('一阶分量','First order'),'mm'],['second',t('二阶分量','Second order'),'mm'],
    ['error',t('位移差','Position error'),'mm',5],['errorV',t('速度差','Velocity error'),'m/s',5],['errorA',t('加速度差','Accel. error'),'m/s²',5],
    ['maxError','max |Δs|','mm',5],['maxV','max |Δv|','m/s',5],['maxA','max |Δa|','m/s²',5]
  ],scope,false);
  el(view,'small',t('差值取精确解减近似解。峰值按一转每 2° 采样。橙色游标随机构，图上点击可锁定角度。','Errors equal exact minus approximate. Maxima sampled every 2° over one turn. Orange cursors track the linkage. Pick a chart angle to hold it.'));
  explain(lower,t('约束、谐波与惯性','Constraints, harmonics and inertia'),
    's = r(1 − cos θ) + l − √(l² − r² sin² θ) ≈ r(1 − cos θ) + r²(1 − cos 2θ)/(4l) · Fᵢ = −ma',
    t('滑块向下为正，观察点 y 轴向上。连杆角 β 从垂直线量向右。位置对 θ 求导再乘曲柄角速度，第二次求导乘角速度平方。r/l 较大时二阶近似误差上升。','Slider displacement is positive down and probe y is positive up. Rod angle β is rightward from vertical. Differentiate displacement in radians and multiply by crank rate for velocity, and by its square for the second derivative. Higher harmonics matter as r/l grows.'),'marine-diesel',t);
  explain(lower,t('旋转坐标与科里奥利项','Rotating frame and Coriolis term'),
    'a = a₀ + α × r + ω × (ω × r) + 2ω × vᵣₑₗ + aᵣₑₗ',
    t('把坐标轴固定在连杆上，所选材料点的相对速度为零，不应再加科里奥利加速度。若滚子沿旋转槽滑动，则要计入 2ω × vᵣₑₗ。拖动观察点是在换点，未模拟槽内滑动。','A material point fixed to the rod has zero relative velocity in the rod frame, so the Coriolis term vanishes. A shoe sliding along a rotating slot needs 2ω × vᵣₑₗ. Moving ξ selects another point without modelling relative sliding.'),'marine-motion',t);
  let curves=[],plate,summary;
  function draw(a){
    const q=slider({...x,angle:a});
    x.angle=a;state.inputs={...x};
    const u={...q,error:q.position-q.approx,errorV:q.velocity-q.approxV,errorA:q.acceleration-q.approxA,
      maxError:summary.error,maxV:summary.errorV,maxA:summary.errorA};
    plate(q,a);for(const c of curves)c.mark(a>360?a-360:a);
    status(x,u,errors(x,u));
  }
  function compute(raw,key){
    requireValue(['trunk','crosshead'].includes(raw.engine),'engine');
    const p={...raw};
    if(key==='engine'&&p.engine==='crosshead'&&p.angle>360)p.angle-=360;
    number(p.angle,0,p.engine==='crosshead'?360:720,'angle');
    slider(p);
    if(key==='angle'&&Object.keys(p).every(k=>k==='angle'||p[k]===x[k])){play.draw(p.angle);return}
    summary=motionSeries(p);
    Object.assign(x,p);left.replaceChildren();charts.replaceChildren();
    engineName.textContent=p.engine==='crosshead'?t('低速十字头式柴油机','Low-speed crosshead diesel'):t('筒形活塞式柴油机','Trunk piston diesel');
    const move=a=>play.move((x.angle>360?360:0)+a);
    plate=enginePlate(left,ctx,x,summary.field,play.move);
    const graph=trace(charts,ctx,summary.field,move),exact=t('精确','Exact'),approx=t('近似','Approx.');
    curves=[
      graph('travel',t('活塞位移','Piston displacement'),'mm',[['position',exact],['approx',approx]]),
      graph('velocity',t('速度','Velocity'),'m/s',[['velocity',exact],['approxV',approx]]),
      graph('acceleration',t('加速度','Acceleration'),'m/s²',[['acceleration',exact],['approxA',approx]]),
      graph('inertia',t('惯性力','Inertia force'),'N',[['inertia']]),
      graph('omega',t('连杆角速度','Rod angular speed'),'rad/s',[['angular']]),
      graph('alpha',t('连杆角加速度','Rod angular acceleration'),'rad/s²',[['angularAcc']])
    ];
    play.draw(p.angle);
  }
  form.change=compute;compute(x);return play.stop;
}
