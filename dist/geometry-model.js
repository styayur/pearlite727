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
export const oriented=['parallel','perpendicular','position','runout'];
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
