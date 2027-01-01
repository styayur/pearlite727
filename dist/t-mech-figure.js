import {el,fmt,edit,picture,path,graph,circle,label,svg,arrow,support,axes,ink,rust,blue,green} from './t-mech-ui.js';
export function figure(host,lesson,ctx){
  const id=lesson.id.slice(5),{t}=ctx;
  host.classList.add('me-lab');
  const examples={
    force:['力与手柄夹角','Pull angle',30,-90,90,1,'°'],
    balance:['集中力位置','Point load position',1,0,4,.1,'m'],
    friction:['推力高度','Push height',1,.2,1.5,.05,'m'],
    centroid:['截面高','Section depth',40,10,56,1,'mm'],
    planar:['滚轮速度','Wheel speed',2,.1,4,.1,'m/s'],
    relative:['径向速度','Radial velocity',.6,-1,1,.1,'m/s'],
    momentum:['制动力矩大小','Brake torque',20,10,80,1,'N·m'],
    work:['转速','Shaft speed',600,60,1200,10,'r/min'],
    section:['切面坐标','Cut location',150,0,600,5,'mm'],
    axial:['受约束的温升','Restrained rise',50,-60,100,1,'K'],
    shear:['双剪载荷','Double shear load',8,1,16,.5,'kN'],
    torsion:['转矩','Torque',80,-160,160,1,'N·m'],
    beam:['跨中载荷大小','Central load',1000,100,2000,20,'N'],
    deflect:['悬臂端载荷','Cantilever tip load',100,10,300,5,'N'],
    mohr:['法线方向','Normal angle',26.565,-90,90,.001,'°'],
    yield:['剪应力','Shear stress',60,0,100,1,'MPa'],
    stability:['有效长度系数','Effective length factor',1,.5,2,.05,'1'],
    fatigue:['第二级循环次数','Cycles in block two',300000,0,1000000,10000,'1'],
    energy:['末端力','Final load',25000,0,50000,500,'N'],
    element:['右端力','Right load',100,-200,200,5,'N'],
    plate:['孔边方位','Hole angle',90,0,360,1,'°'],
    cylinder:['内压','Internal pressure',20,0,50,1,'MPa'],
    heat:['对流系数','Film coefficient',50,10,500,5,'W/(m²·K)'],
    mode:['悬臂长度','Beam length',1,.5,2,.05,'m']
  };
  const [zh,en,initial,min,max,step,unit]=examples[id];
  const plot=el(host,'div',null,'me-plot me-scale');
  const range=el(host,'div',null,'me-range');
  edit(range,'example',t(zh,en),initial,draw,unit,[min,max,step]);
  const result=el(host,'output');result.setAttribute('aria-live','polite');
  const comment=el(host,'p',null,'me-note');
  function draw(v){
    plot.replaceChildren();
    const s=picture(plot,624,218,t(zh,en));
    axes(s,30,185);
    const msg=(str,zh,en)=>{
      result.textContent=t(zh0,en0)+' '+fmt(v)+' '+unit+'   ·   '+str;
      comment.textContent=t(zh,en);
    };
    const shank=()=>path(s,'M135 112H489',green,9);
    const disk=()=>circle(s,303,110,69,'#e3eade',green);
    const arc=(positive=true)=>{
      const sign=positive?1:-1;
      path(s,'M303 21a89 89 0 1 '+(positive?0:1)+' '+(sign*89)+' 89',rust,2);
      arrow(s,303+89*sign,110,303+85*sign,89,rust);
    };
    if(id==='force'){
      const a=v*Math.PI/180;
      shank();circle(s,135,112,13,'#f8faf3',ink);label(s,135,143,'O');
      arrow(s,489,112,489+94*Math.cos(a),112-94*Math.sin(a));
      arrow(s,489,112,489,112-94*Math.sin(a),blue,1.6);
      label(s,305,146,'0.30 m');label(s,556,139,'200 N',rust);
      msg('M = '+fmt(60*Math.sin(a))+' N·m','红为外力，蓝为对力矩有贡献的竖向分量。轴心提供相反力和约束力矩。','Red shows the force and blue its moment-producing vertical component. The joint provides the balancing force and couple.');
    }else if(['balance','beam','deflect','section','mode'].includes(id)){
      const simple=['balance','beam'].includes(id);
      shank();
      if(simple){support(s,135,115);support(s,489,115,'roller')}else support(s,135,112,'clamp');
      const x=id==='balance'?135+354*v/4:simple?312:489;
      if(id!=='mode'){
        arrow(s,x,34,x,105);label(s,x,25,'P',rust);
        arrow(s,110,183,110,114,blue);label(s,103,196,'RA',blue);
        if(simple){arrow(s,517,183,517,114,blue);label(s,517,196,'RB',blue)}
      }
      if(id==='balance'){
        for(let j=1;j<10;j++)arrow(s,135+35.4*j,73,135+35.4*j,103,green,1.5);
        label(s,211,60,'2 kN/m',green);
        const b=(12*v+16)/4;
        msg('RA = '+fmt(20-b)+' kN    RB = '+fmt(b)+' kN','竖向合力与关于 A 的合矩分别为零。','Vertical forces and moments about A both sum to zero.');
      }else if(id==='section'){
        const u=135+354*v/600;
        path(s,'M'+u+' 70v95',rust,2.5,{'stroke-dasharray':'4 2'});
        arrow(s,u,106,u,151,blue);label(s,u,176,'V',blue);
        msg('V = 400 N   M = '+fmt(-400*(600-v))+' N·mm','蓝色 V 是左段切面剪力。悬臂根部另有反力矩。','Blue V acts on the left cut. The root supplies a reaction couple.');
      }else if(id==='beam'){
        graph(s,[[135,163],[312,163-v/54],[489,163]],rust,2);
        msg('RA = RB = '+fmt(v/2)+' N    Mmax = '+fmt(v*300)+' N·mm','折线为弯矩图，跨中峰值随载荷线性变化。','The triangular moment diagram has a midspan peak linear in load.');
      }else{
        const w=id==='mode'?44:v/6;
        const z=Array.from({length:48},(_,i)=>{
          const x=i/47,k=1.875104,ratio=(Math.cosh(k)+Math.cos(k))/(Math.sinh(k)+Math.sin(k));
          const f=id==='mode'?(Math.cosh(k*x)-Math.cos(k*x)-ratio*(Math.sinh(k*x)-Math.sin(k*x)))/2:x*x*(3-x)/2;
          return [135+x*354,112+w*f];
        });graph(s,z,rust,2.4);
        if(id==='mode')msg('f₁ = '+fmt(16.71033/v**2)+' Hz','夹紧端的位移和斜率同时为零。振型仅显示相对幅度。','The clamp imposes zero displacement and slope. The mode shows relative amplitude.');
        else msg('vtip = '+fmt(-v*.004)+' mm','变形线按示意倍率绘制。自由端剪力来自竖向载荷，根部另有反力矩。','Deflection exaggerated. The vertical load supplies tip shear and the root also transmits a couple.');
      }
    }else if(id==='friction'){
      const h=140-v*60,force=Math.min(400,300/v),u=295+force*v/1000*300;
      svg(s,'rect',{x:205,y:37,width:180,height:103,stroke:ink,fill:'#dbe4dd'});
      path(s,'M130 141H525',ink);arrow(s,121,h,205,h);label(s,129,h-9,'P',rust);
      arrow(s,295,57,295,127,ink);label(s,317,69,'W');
      arrow(s,u,204,u,142,blue);arrow(s,u,146,u-65,146,blue);label(s,u+24,196,'N',blue);
      msg('P = '+fmt(force)+' N   '+(force===400?t('滑移边界','Sliding limit'):t('倾覆边界','Tipping limit')),
        '蓝色反力随推力偏向右侧，读数取滑动和倾覆极限中的较小值。','Blue reactions shift right. The lower of sliding and tipping limits governs.');
    }else if(id==='centroid'){
      svg(s,'rect',{x:271,y:110-1.6*v,width:64,height:3.2*v,fill:'#d4e1d4',stroke:ink});
      path(s,'M165 110H449',rust,1.6,{'stroke-dasharray':'6 4'});circle(s,303,110,4,rust);
      label(s,370,99,'z');label(s,228,87,'h = '+fmt(v));label(s,456,159,'b = 20 mm');
      msg('Iz = '+fmt(20*v**3/12)+' mm⁴','绕水平形心轴弯曲。高度加倍，惯性矩变为八倍。','Bending about the horizontal centroidal axis. Doubling depth multiplies I by eight.');
    }else if(['planar','relative','momentum','work','torsion'].includes(id)){
      disk();circle(s,303,110,4,green);arc(!['planar','momentum'].includes(id));
      if(id==='planar'){
        path(s,'M140 180H469');arrow(s,303,41,303+48*v,41,blue);
        arrow(s,303,110,303+24*v,110,green);arrow(s,303,178,303,134,rust);
        msg('vtop = '+fmt(2*v)+' m/s   a = '+fmt(4*v*v)+' m/s²','蓝为上缘速度，接触点的红箭头为法向加速度。','Blue is top velocity. Red at contact shows normal acceleration.');
      }else if(id==='relative'){
        path(s,'M303 110H366',green,5);circle(s,363,110,6,ink);
        arrow(s,363,110,363+54*v,110,blue);arrow(s,363,110,363,110-76*v,rust);
        msg('aC,y = '+fmt(10*v)+' m/s²','蓝为相对速度，红直箭头为科里奥利加速度，均按比例示意。','Blue is relative velocity. The red straight arrow shows Coriolis acceleration at a separate scale.');
      }else if(id==='torsion'){
        for(let i=-2;i<=2;i++)arrow(s,303+34*i,110,303+34*i,110-v*i*.19,blue,1.6);
        msg('τmax = '+fmt(Math.abs(v)*1e3*20/(Math.PI*40**4/32))+' MPa','蓝色切向应力与到中心的距离成正比。','Blue tangential traction scales with radius.');
      }else if(id==='momentum')msg('t = '+fmt(120/v)+' s','初始逆时针，制动力矩顺时针。','Initial rotation is counterclockwise. Brake torque is clockwise.');
      else msg('P = '+fmt(80*v*Math.PI/30000)+' kW','恒转矩 80 N·m，输入与输出力矩平衡时轴速不变。','Torque is 80 N·m. Balanced torques maintain shaft speed.');
    }else if(['mohr','yield'].includes(id)){
      const a=(id==='mohr'?v:30)*Math.PI/180,c=Math.cos(a),d=Math.sin(a);
      svg(s,'rect',{x:237,y:44,width:132,height:132,fill:'#dfeadf',stroke:ink});
      for(const sign of [-1,1]){
        arrow(s,303+66*sign,110,303+130*sign,110,blue);
        arrow(s,303+71*sign,110,303+71*sign,110-sign*(id==='mohr'?40:v*.6),rust);
        arrow(s,303,110-71*sign,303+sign*(id==='mohr'?40:v*.6),110-71*sign,rust);
      }
      if(id==='mohr'){
        arrow(s,303,110,303+63*c,110-63*d,green);
        graph(s,[[303-58*d,110-58*c],[303+58*d,110+58*c]],green);
        msg('σn = '+fmt(50+30*Math.cos(2*a)+40*Math.sin(2*a))+' MPa','绿线为切面和法线，σy = 20 MPa，τxy = 40 MPa。','Green indicates cut and normal. σy = 20 MPa and τxy = 40 MPa.');
      }else msg('VM = '+fmt(Math.hypot(80,Math.sqrt(3)*v))+' MPa    Tresca = '+fmt(Math.hypot(80,2*v))+' MPa',
        '蓝为轴向拉力，红为互等剪力。','Blue is axial tension. Red shows complementary shears.');
    }else if(id==='plate'||id==='cylinder'){
      if(id==='plate'){
        svg(s,'rect',{x:178,y:35,width:250,height:150,fill:'#d7e3d9',stroke:green});
        for(let j=0;j<5;j++){arrow(s,178,51+29*j,135,51+29*j);arrow(s,428,51+29*j,471,51+29*j)}
      }else disk();
      circle(s,303,110,34,'#fff',ink);
      if(id==='plate'){
        const a=v*Math.PI/180;circle(s,303+34*Math.cos(a),110-34*Math.sin(a),5,rust);
        msg('σθ = '+fmt(20*(1-2*Math.cos(2*a)))+' MPa','无限板孔边读数。有限宽模型请进入实验加密检验。','Infinite plate boundary value. Check the finite-width case by refining the experiment.');
      }else{
        for(let i=0;i<8;i++){const a=i*Math.PI/4;arrow(s,303+11*Math.cos(a),110+11*Math.sin(a),303+34*Math.cos(a),110+34*Math.sin(a))}
        msg('σθ(a) = '+fmt(5*v/3)+' MPa','内压沿孔壁法向向外，外壁自由。','Pressure acts outwards at the bore. The outer wall is free.');
      }
    }else if(id==='stability'){
      shank();arrow(s,548,111,489,111);arrow(s,76,111,135,111);
      graph(s,Array.from({length:64},(_,i)=>[135+354*i/63,112-44*Math.sin(Math.PI*i/63)]),blue,2.1);
      msg('Pcr = '+fmt(Math.PI**2*1000/v**2)+' N','图示有效长度内的等效铰支半波，振幅放大。','Equivalent pinned half-wave over the effective length. Lateral amplitude is exaggerated.');
    }else if(id==='fatigue'){
      path(s,'M128 112H544',ink,1);
      graph(s,Array.from({length:225},(_,i)=>[128+i*1.8,112-(i<80?65:34)*Math.sin(i*Math.PI/20)]),rust,2.3);
      msg('D = '+fmt(.2+v/1e6),'两级循环仅示意幅值变化，图中波数并非累计次数。','Two stress levels are schematic. Drawn waves do not count the accumulated cycles.');
    }else if(id==='shear'){
      for(let j=0;j<3;j++)svg(s,'rect',{x:202+70*j,y:j===1?27:72,width:70,height:119,stroke:green,fill:j===1?'#d4e2d4':'#ecf0e6'});
      path(s,'M192 106H424',ink,17);
      arrow(s,307,84,307,11);for(const x of [237,377])arrow(s,x,132,x,205,blue);
      msg('τavg = '+fmt(v*1000/(50*Math.PI))+' MPa','中间板的作用力由两外板各分一半，销杆有两个剪切面。','The two outside plates each carry half of the central load. The pin has two shear planes.');
    }else{
      shank();support(s,135,112,'clamp');circle(s,312,112,6,ink);
      if(id==='heat'){
        const Q=80/(1.25+10/3+1000/v);
        graph(s,[[135,45],[312,45+Q*1.25],[489,45+Q*(1.25+10/3)]],rust,2.5);
        arrow(s,489,112,550,112,blue);
        msg('Q = '+fmt(Q)+' W','红线示意分段温降，蓝色为向外的总热流。','Red shows piecewise temperature drops. Blue marks outward heat rate.');
      }else if(id==='axial'){
        support(s,489,112,'clamp');arrow(s,132,80,132+50*Math.sign(v),80);arrow(s,489,80,489-50*Math.sign(v),80);
        msg('σ = '+fmt(-2.4*v)+' MPa','两端约束阻止热伸长，反力成对出现。','Both supports prevent free expansion and produce opposing reactions.');
      }else{
        const sign=Math.sign(v);
        arrow(s,489,112,489+67*sign,112);arrow(s,135,112,135-57*sign,112,blue);
        if(id==='energy')msg('U = '+fmt(.5*v*v*.285714/25000/1000)+' J','保持柔度不变，弹性能随力的平方变化。','At constant compliance, stored energy varies with load squared.');
        else msg('u₁ = '+fmt(v/2000)+' mm   u₂ = '+fmt(v/1000)+' mm','中点和右端位移由串联单元的力平衡决定。','Midpoint and end displacements follow from series equilibrium.');
      }
    }
    if(plot.scrollWidth>plot.clientWidth)plot.tabIndex=0;
  }
  const [zh0,en0]=[zh,en];
  draw(initial);
}
