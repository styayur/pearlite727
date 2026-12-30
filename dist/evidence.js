import data from './evidence-data.json' with {type:'json'};
export {data};

const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
export function fitLine(rows) {
  if(!Array.isArray(rows)||rows.length<2||!rows.every(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)))
    throw new RangeError('Insufficient finite observations');
  const x0=mean(rows.map(r=>r.x)),y0=mean(rows.map(r=>r.y));
  const xx=rows.reduce((s,r)=>s+(r.x-x0)**2,0);
  const xy=rows.reduce((s,r)=>s+(r.x-x0)*(r.y-y0),0);
  if(rows.every(r=>r.x===rows[0].x)||!(xx>0)||!Number.isFinite(xy/xx))throw new RangeError('Singular fit');
  return {intercept:y0-x0*xy/xx,slope:xy/xx,constant:y0};
}
export function errors(residuals) {
  if(!residuals.length||!residuals.every(Number.isFinite))throw new RangeError('Missing residual');
  return {mae:mean(residuals.map(Math.abs)),rmse:Math.sqrt(mean(residuals.map(x=>x*x))),
    worst:Math.max(...residuals.map(Math.abs)),bias:mean(residuals)};
}
export function evaluate(rows) {
  const train=rows.filter(r=>r.role==='fit');
  const ids=new Map();
  for(const r of rows){
    if(!r.id||!['fit','hold','shift'].includes(r.role))throw new RangeError('Unknown specimen or split');
    if(ids.has(r.id)&&ids.get(r.id)!==r.role)throw new RangeError('Specimen crosses split');
    ids.set(r.id,r.role);
  }
  const line=fitLine(train);
  const results=rows.map(r=>{
    const predicted=line.intercept+line.slope*r.x;
    return {...r,predicted,residual:predicted-r.y};
  });
  const groups={};
  for(const role of ['fit','hold','shift']){
    const group=results.filter(r=>r.role===role);
    const baseline=errors(group.map(r=>line.constant-r.y));
    const metrics=errors(group.map(r=>r.residual));
    groups[role]={n:group.length,baseline,...metrics,better:metrics.mae<baseline.mae&&metrics.rmse<baseline.rmse};
  }
  return {line,groups,results};
}
export function experiments(){
  const thermal=data.expansion.flatMap(([id,...values])=>values.map((y,i)=>{
    const [a,b]=data.intervals.slice(i,i+2);
    return {id,x:(a+b)/2,window:a+'–'+b+' °C',y,role:id==='S484'?'shift':Number(id.slice(1))<=552?'fit':'hold'};
  }));
  const fatigue=data.fatigue.map(([id,max,amplitude,cycles,role])=>({
    id,max,amplitude,cycles,role,x:Math.log10(amplitude),y:Math.log10(cycles)
  }));
  const tensile=data.tensile.map(([id,y,predicted,count])=>({id,y,predicted,count,residual:predicted-y}));
  const hardness=Object.entries(data.hardness).flatMap(([id,points])=>points.map(([d,y],i)=>{
    const predicted=2*Math.sin(68*Math.PI/180)/(d/1000)**2;
    return {id,n:i+1,d,y,predicted,residual:predicted-y};
  }));
  return {thermal:evaluate(thermal),fatigue:evaluate(fatigue),tensile,hardness};
}
