import {mountLab,choice,slider,slot,status,drawing,circle,line,fmt,tr,row,action,link} from './lab-kit.js';

export const features={
 straight:["直线度","一条提取线须落在两条平行直线之间。对称弯曲的最小带水平。"],
 flat:["平面度","整面夹在两个平行平面内。沿两个方向取样，比较中心和四角。"],
 round:["圆度","同一截面用两同心圆包容。这里的三叶轮廓中心由对称性给出。"],
 cylinder:["圆柱度","多个截面共用一对同轴圆柱。三叶形叠加半径沿轴向的变化。"],
 parallel:["平行度","沿基准 A 方向的两条平行线包容被测线。保留相对于基准的斜率。"],
 perpendicular:["垂直度","该线的公差带与基准 A 垂直。测量沿法向的全宽。"],
 position:["位置度","直轴无倾斜。以基准坐标给出的理论轴为中心，所需圆柱带直径是径向偏移的两倍。"],
 runout:["圆跳动","围绕基准轴旋转一周，固定高度测头的最大与最小指示差。此处仅含偏心。"],
 rough:["轮廓粗糙度","等距采样整周期，假设已去形状与波纹。Ra 取相对中线的绝对高度均值，Rq 取均方根。"]
};
export function profileStats(values){
  if(!Array.isArray(values)||values.length<2||!values.every(Number.isFinite))throw RangeError('profile');
  const average=f=>values.reduce((s,v)=>s+f(v),0)/values.length;
  const mid=average(x=>x);
  return {Ra:average(x=>Math.abs(x-mid)),Rq:Math.sqrt(average(x=>(x-mid)**2))};
}
const oriented=['parallel','perpendicular','position','runout'];
const samples=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1)));
const span=values=>Math.max(...values)-Math.min(...values);
export function evaluateFeature({kind,a,b,tolerance,datum}){
  if(!Object.hasOwn(features,kind)||![a,b,tolerance].every(x=>Number.isFinite(x)&&x>=0&&x<=100))throw RangeError('geometry');
  const needsDatum=oriented.includes(kind);
  const bow=u=>(2*u-1)**2;
  let traces,stats,required;
  if(kind==='position'){
    traces=[[a,b]];required=2*Math.hypot(a,b);
  }else if(kind==='rough'){
    const values=Array.from({length:240},(_,i)=>a*Math.sin(Math.PI*i/15)+b*Math.cos(Math.PI*i/6));
    stats=profileStats(values);traces=[values];required=stats.Ra;
  }else if(kind==='flat'){
    traces=samples(9,v=>samples(41,u=>a*(bow(u)+bow(v)-1)));
  }else if(['round','cylinder','runout'].includes(kind)){
    traces=samples(kind==='cylinder'?5:2,v=>samples(121,u=>{
      const angle=u*2*Math.PI;
      // Probe intersection with a circle of radius 10 mm, axis offset a.
      if(kind==='runout')return a*Math.cos(angle)+Math.sqrt(1e8-(a*Math.sin(angle))**2)-10000;
      return a*Math.cos(3*angle)+(kind==='cylinder'?(v-.5)*b:0);
    }));
    if(kind!=='cylinder')traces.length=1;
  }else{
    traces=[samples(81,u=>needsDatum?(u-.5)*a+b*Math.cos(4*Math.PI*u):a*(bow(u)-.5))];
  }
  required??=span(traces.flat());
  if(required<1e-10)required=0;
  return {traces,stats,needsDatum,required,pass:needsDatum&&!datum?null:required<=tolerance+1e-9};
}

function renderFeature(g,p,r){
  const ideal='#73877e',boundary='#1e7159',actual='#a04824';
  const angular=['round','cylinder','runout'].includes(p.kind);
  const max=Math.max(1,p.tolerance/2,...r.traces.flat().map(Math.abs));
  const scale=p.magnify==='real'?.01:(angular?35:72)/max;
  const connect=points=>points.forEach((v,i)=>{if(i)line(g,...points[i-1],...v,actual)});
  const active=!r.needsDatum||p.datum;
  if(p.kind==='position'){
    if(active){
      line(g,120,130,420,130,ideal);line(g,270,7,270,245,ideal);
      circle(g,270,130,p.tolerance*scale/2,boundary);
      line(g,270,130,270+p.a*scale,130-p.b*scale,actual);
    }
    circle(g,270+p.a*scale,130-p.b*scale,4,actual,true);
  }else if(angular){
    const R=p.magnify==='real'?100:81;
    if(active){
      circle(g,270,126,R,ideal);
      for(const side of [-1,1])circle(g,270,126,R+side*p.tolerance*scale/2,boundary);
    }
    for(const trace of r.traces)connect(trace.map((v,i)=>{
      const angle=2*Math.PI*i/(trace.length-1);
      return [270+(R+scale*v)*Math.cos(angle),126+(R+scale*v)*Math.sin(angle)];
    }));
    if(p.kind==='runout'&&p.datum)line(g,270,126,270+R+p.a*scale,126,actual);
  }else{
    const flat=p.kind==='flat',rough=p.kind==='rough',perp=p.kind==='perpendicular';
    const values=r.traces.flat(),mid=rough?0:(Math.min(...values)+Math.max(...values))/2;
    const xy=(u,v,z)=>perp?[270+scale*z,220-195*u]:
      [52+u*(flat?330:430)+(flat?v*80:0),130-scale*z+(flat?(v-.5)*66:0)];
    for(const v of flat?[0,1]:[0]){
      line(g,...xy(0,v,0),...xy(1,v,0),ideal);
      if(!rough&&active)for(const side of [-1,1]){
        const z=mid+side*p.tolerance/2;
        line(g,...xy(0,v,z),...xy(1,v,z),boundary);
        if(flat)line(g,...xy(v,0,z),...xy(v,1,z),boundary);
      }
    }
    if(p.datum&&r.needsDatum){
      line(g,25,232,506,232);g.fillStyle=boundary;g.fillText('A',12,235);
    }
    r.traces.forEach((trace,j)=>connect(trace.map((z,i)=>xy(i/(trace.length-1),j/8,z))));
  }
}

export function geometryLab(host){
  const p={kind:'straight',a:12,b:5,tolerance:25,datum:false,magnify:'auto'};
  return mountLab(host,refresh=>{
    const head=row(host);
    const type=choice(head,"评价项目",Object.entries(features).map(([id,[n]])=>[id,n]),p.kind,v=>{
      p.kind=v;p.datum=false;refresh();
    });
    type.id='feature';
    choice(head,"偏差显示",[['auto',"自动放大示意"],['real',"同尺度 · 10 px/mm"]],p.magnify,v=>{p.magnify=v;update()});
    if(oriented.includes(p.kind))action(head,p.datum?"撤去基准":"建立基准",()=>{
      p.datum=!p.datum;refresh();
    }).id='datum';
    const plot=slot(host),result=status(host),form=slot(host,'lab-fields'),note=slot(host,'lab-note');
    const params={
      straight:["弓高"],flat:["中心至角点高度差的一半"],
      cylinder:["三叶振幅","两端半径差"],
      round:["三叶振幅"],position:['Δx','Δy'],runout:["偏心量"],
      rough:["长周期振幅","短周期振幅"]
    }[p.kind]??["全长倾斜差","形状波动"];
    function add(key,title,max){
      slider(form,title,0,max,1,p[key],v=>{p[key]=v;update()},'µm').name=key;
    }
    add('a',params[0],40);if(params[1])add('b',params[1],40);
    add('tolerance',p.kind==='rough'?"Ra 上限":"公差带总宽或直径",100);
    function update(){
      const r=evaluateFeature(p);
      plot.replaceChildren();renderFeature(drawing(plot,features[p.kind][0],255),p,r);
      result.textContent=(r.stats?'Ra = '+fmt(r.stats.Ra)+' µm · Rq = '+fmt(r.stats.Rq):
        tr("所需公差")+' '+fmt(r.required))+' µm · '+
        tr(r.pass===null?"请先建立基准":r.pass?"合格":"不合格");
      note.textContent=tr(features[p.kind][1])+' '+tr("棕色为采样，灰色为理想几何，绿色为公差边界。数值按微米计算，绘图使用逻辑像素。");
    }
    update();link(row(host),'measurement',"动手测量");
  });
}
