import {fourBar,cam,mechanismDefaults} from './t-marine-cycle.js';
import {el,btn,fmt,svg,attrs,scene,rect,circle,line,arrow,path,text,drag,colors,saved,panel,layout,explain} from './t-marine-ui.js';
import {number,rad,series} from './t-marine-math.js';
import {live,trace,player} from './t-marine-motion.js';
const [green,rust,blue,purple]=colors;
const camDefaults={angle:35,rpm:60,lift:15,rise:120,dwell:40,fall:120};
function grips(pin,s,X,Y,move){
  pin.dataset.marineDrag='input';
  drag(pin,s,(x,y)=>move((Math.atan2(Y-y,x-X)/rad+360)%360));
}
function link(s,color,size=10){
  const bars=[line(s,0,0,0,0,'#37534d',size+3),line(s,0,0,0,0,color,size)];
  return (x1,y1,x2,y2)=>{for(const n of bars)attrs(n,{x1,y1,x2,y2})};
}
function ground(s,x,y){
  path(s,'M'+x+' '+y+'l-15 25h30Z',green,1,'#cad7c6');
  line(s,x-23,y+25,x+23,y+25,green,2);
  for(let i=-16;i<=16;i+=8)line(s,x+i,y+25,x+i-5,y+30,green);
}
function bars(s,x,field,move){
  const k=Math.min(345/(x.radius+x.base+x.rocker),147/Math.max(x.radius,x.rocker));
  const X=39+x.radius*k,Y=176,D=X+x.base*k;
  ground(s,X,Y);ground(s,D,Y);
  line(s,X,Y,D,Y,green,1,'6 3');circle(s,X,Y,x.radius*k,'none','#92a295');
  let d='',pen=false;
  for(const row of field){
    if(row)d+=(pen?'L':'M')+(X+k*row.cx)+' '+(Y-k*row.cy);
    pen=!!row;
  }
  path(s,d,purple,1.8,'none','3 3');
  const ab=link(s,'#ca9e68'),bc=link(s,'#b6c9c1'),cd=link(s,'#95b6c5');
  for(const [q,key] of [[X,'A'],[D,'D']]){circle(s,q,Y,9,'#f8f2d9');text(s,q,Y+50,key)}
  const B=circle(s,0,0,14,'#fff4cd',rust,2),C=circle(s,0,0,9,'#fff',green,2);
  const labelB=text(s,0,0,'B'),labelC=text(s,0,0,'C');
  grips(B,s,X,Y,move);
  const arrows=svg(s,'g');
  return q=>{
    const bx=X+k*q.bx,by=Y-k*q.by,cx=X+k*q.cx,cy=Y-k*q.cy;
    ab(X,Y,bx,by);bc(bx,by,cx,cy);cd(D,Y,cx,cy);
    attrs(B,{cx:bx,cy:by});attrs(C,{cx,cy});
    attrs(labelB,{x:bx,y:by-19});attrs(labelC,{x:cx,y:cy-15});
    arrows.replaceChildren();
    // Tangential direction of the velocity of C.
    const v=Math.sign(q.rockerW)*Math.min(47,k*x.rocker*.6)/(k*x.rocker);
    if(v)arrow(arrows,cx,cy,cx+(cy-Y)*v,cy-(cx-D)*v,blue);
  };
}
function follower(s,x,field,move){
  const X=210,Y=217,base=35,k=Math.min(107/(base+x.lift),64/x.lift);
  const camShape=svg(s,'g');
  // CCW turn α. The material angle π/2 − α then faces the follower.
  const shape=field.map((q,i)=>{
    const a=2*Math.PI*i/(field.length-1),r=k*(base+q.lift);
    return (i?'L':'M')+(X+Math.sin(a)*r)+' '+(Y-Math.cos(a)*r);
  }).join('');
  path(camShape,shape+'Z',green,2,'#b9cbc2');
  circle(camShape,X,Y,k*base,'none',green).setAttribute('stroke-dasharray','4 3');
  const rod=svg(s,'g');
  rect(rod,X-6,-106,12,95,'#a4bbb7');path(rod,'M204 -12L210 0L216 -12Z',green,1,'#c49a68');
  for(const dx of [-17,7])rect(s,X+dx,Y-k*(base+x.lift)-41,10,28,'#a6b4af');
  ground(s,X,Y);circle(s,X,Y,9,'#faf3da');
  const arm=link(s,'#c79e73',5);
  const pin=circle(s,X+72,Y,13,'#fff4cd',rust,2);
  grips(pin,s,X,Y,move);
  return (q,a)=>{
    camShape.setAttribute('transform','rotate('+(-a)+' '+X+' '+Y+')');
    rod.setAttribute('transform','translate(0 '+(Y-k*(base+q.lift))+')');
    const cx=X+72*Math.cos(a*rad),cy=Y-72*Math.sin(a*rad);
    arm(X,Y,cx,cy);attrs(pin,{cx,cy});
  };
}
export function mechanism(host,ctx){
  const {t,state}=ctx,isCam=ctx.sub==='cam',key=isCam?'cam':'mechanism',defaults=isCam?camDefaults:mechanismDefaults;
  const x=saved(state,key,defaults),{view,controls,lower}=layout(host),form=panel(controls,ctx,x);
  form.add('angle',t('主动角','Input angle')+' · °',0,360);
  form.add('rpm',t('转速','Speed')+' · rpm',0,20000);
  if(isCam){
    form.add('lift',t('行程','Stroke')+' · mm',.01,300);
    form.add('rise',t('升程角','Rise')+' · °',5,360);
    form.add('dwell',t('远休角','High dwell')+' · °',0,340);
    form.add('fall',t('回程角','Return')+' · °',5,360);
  }else{
    form.add('radius','AB · mm',1,1000);
    form.add('rod','BC · mm',1,2000);
    form.add('rocker','CD · mm',1,2000);
    form.add('base','AD · mm',1,2000);
    form.add('side',t('装配分支','Assembly branch'),[['1',t('正解','Positive')],['-1',t('反解','Negative')]]);
  }
  const scope=isCam?t('摆线运动规律，理想对心尖顶从动件，基圆半径 35 mm。忽略接触脱开与变形。','Cycloidal motion with an in-line knife-edge follower. Base radius 35 mm. No separation or deformation.'):
    t('平面刚杆，输入匀速逆时针。虚线为 C 轨迹，蓝箭头表示速度方向。死点和不可装配角处留空。','Rigid planar links. Uniform CCW input. Dotted path of C and blue velocity direction. Gaps mark toggles or impossible assemblies.');
  btn(controls,'marine-reset',t('恢复示例','Restore example'),()=>{play.stop();form.attempt(()=>compute(defaults))});el(controls,'p',scope);
  const hero=el(view,'div',null,'sea-hero'),plate=el(hero,'div',null,'sea-plate'),right=el(hero,'div');
  el(right,'p',t('拖动金色销或逐度推进。','Drag the gold pin or step by one degree.'));
  const play=player(right,ctx,x,form,draw);
  const values=el(right,'div');
  const metrics=live(ctx,values,isCam?t('摆线凸轮','Cycloidal cam'):t('四杆机构','Four-bar linkage'),isCam?[
    ['lift',t('升程','Lift'),'mm'],['velocity',t('速度','Speed'),'m/s'],['acceleration',t('加速度','Acceleration'),'m/s²']
  ]:[
    ['rockerAngle',t('输出角','Rocker angle'),'°'],['transmission',t('传动角','Transmission angle'),'°'],
    ['velocity',t('C 点速率','Speed at C'),'m/s'],['ratio','ω₃ / ω₁',''],
    ['rodW','ω₂','rad/s'],['rockerW','ω₃','rad/s'],['rodA','α₂','rad/s²'],['rockerA','α₃','rad/s²']
  ],scope);
  const charts=el(lower,'div',null,'sea-graphics');
  if(isCam)explain(lower,t('从运动规律构造轮廓','From motion to profile'),
    's = h[u − sin(2πu)/(2π)] · u = θ/β · r = r₀ + s',
    t('升程和回程用摆线规律，驻留段速度和加速度为零。用逆向转角把每次接触点转回凸轮坐标。滚子从动件还需法向偏置。','Rise and return follow a cycloid. Velocity and acceleration vanish during dwell. Inverse rotation maps each contact into cam coordinates. Roller followers need a normal offset.'),'marine-cam',t);
  else explain(lower,t('两圆相交和瞬时速度','Circle intersections and velocity'),
    '|C − B| = BC · |C − D| = CD · vᴮ + ω₂ × BC = ω₃ × DC',
    t('以 B、D 为圆心求 C。对位置闭环求导得到角速度；再求导时计入向心加速度。BC 与 CD 共线时雅可比矩阵奇异。','Intersect circles centred at B and D. Differentiate loop closure for rates and again with centripetal terms for acceleration. Collinear BC and CD make the Jacobian singular.'),'marine-motion',t);
  const solve=isCam?cam:fourBar;
  let render,curves;
  function draw(a){
    const q=solve({...x,angle:a});
    x.angle=a;state[key]={...x};
    metrics(x,q);render(q,a);for(const c of curves)c.mark(a);
  }
  function compute(raw,changed){
    const p={...raw};
    if(!isCam&&['1','-1'].includes(p.side))p.side=+p.side;
    number(p.angle,0,360,'angle');solve(p);
    if(changed==='angle'&&Object.keys(p).every(k=>k==='angle'||p[k]===x[k])){play.draw(p.angle);return}
    Object.assign(x,p);
    plate.replaceChildren();charts.replaceChildren();
    const field=series(361,i=>{try{return solve({...x,angle:i})}catch(e){if(e.message==='marine/toggle')return null;throw e}});
    const s=scene(plate,420,355,isCam?t('径向凸轮与推杆','Radial cam and follower'):t('平面铰链四杆机构','Planar four-bar mechanism'));
    render=(isCam?follower:bars)(s,x,field,play.move);
    const plot=trace(charts,ctx,field,play.move);
    curves=isCam?[
      plot('lift',t('位移','Lift'),'mm',[['lift']]),plot('velocity',t('速度','Velocity'),'m/s',[['velocity']]),
      plot('acceleration',t('加速度','Acceleration'),'m/s²',[['acceleration']])
    ]:[
      plot('omega',t('角速度','Angular velocity'),'rad/s',[['rodW','BC'],['rockerW','CD']]),
      plot('alpha',t('角加速度','Angular acceleration'),'rad/s²',[['rodA','BC'],['rockerA','CD']]),
      plot('transmission',t('锐传动角','Acute transmission angle'),'°',[['transmission']])
    ];
    play.draw(x.angle);
  }
  form.change=compute;compute(x);return play.stop;
}
