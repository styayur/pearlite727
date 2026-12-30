const NS='http://www.w3.org/2000/svg';
const ink='#243632',green='#215f4d',clay='#884830',violet='#634985';

export const fmt=(x,n=6)=>Number.isFinite(x)?String(Number(x.toPrecision(n))):'—';
const short=(s,n)=>Array.from(String(s)).length<=n?s:Array.from(s).slice(0,n-1).join('')+'…';
export const kinds={
  line:['折线','Line'],scatter:['散点','Scatter'],bars:['柱状','Bars'],hist:['直方图','Histogram'],
  box:['箱线图','Box plot'],errors:['误差棒','Error bars'],residual:['残差','Residuals'],
  semi:['半对数 Y','Log Y'],log:['双对数','Log–log'],mohr:['应力莫尔圆','Mohr circle']
};

export function histogram(values) {
  let min=Infinity,max=-Infinity;
  for(const v of values){min=Math.min(min,v);max=Math.max(max,v)}
  const count=min===max?1:Math.min(48,Math.ceil(Math.sqrt(values.length)));
  const width=(max-min)/count||Math.max(1,Math.abs(min)*.05);
  if(count===1)min-=width/2;
  const bins=Array.from({length:count},(_,i)=>({x:min+(i+.5)*width,y:0,lo:min+i*width,hi:min+(i+1)*width}));
  for(const v of values)bins[Math.min(count-1,Math.floor((v-min)/width))].y++;
  return bins;
}

function node(tag,props,content) {
  const s=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(props))s.setAttribute(k,v);
  if(content!=null)s.textContent=content;
  return s;
}
// Tick positions stay on round values in the plotted coordinate system.
function ticks(lo,hi,density) {
  const target=(hi-lo)/density;
  const factor=10**Math.floor(Math.log10(target));
  const step=([1,2,2.5,5,10].find(n=>n*factor>=target)??10)*factor;
  const start=Math.ceil(lo/step);
  if(!Number.isSafeInteger(start))return [lo,hi];
  const list=[];
  for(let j=0;j<=density+1;j++){
    const tick=(start+j)*step;
    if(tick>hi)break;
    list.push(tick);
  }
  return list;
}
function bounds(values) {
  let min=Infinity,max=-Infinity;
  for(const x of values){min=Math.min(min,x);max=Math.max(max,x)}
  if(min===max){
    const pad=Math.abs(min)*.1||1;
    min-=pad;max+=pad;
  }
  const margin=(max-min)*.055;
  return [min-margin,max+margin];
}

export function draw(host,result,settings,t,onRead,selectedId) {
  host.replaceChildren();
  const {fit,points,stats,extra,extraName}=result;
  const {kind,showFit,params}=settings;
  const compact=matchMedia('(max-width: 550px)').matches;
  const W=compact?388:600,H=365,L=compact?74:86,B=282,R=W-37,T=58;
  const warnings=[];
  const warn=(zh,en)=>warnings.push(t(zh,en));
  let data=points,other=[],[xname,yname]=result.axes;
  const logX=kind==='log',logY=logX||kind==='semi';
  const lineMode=['line','scatter','log','semi'].includes(kind);
  const fitted=showFit&&fit&&['scatter','line'].includes(kind);
  const bars=kind==='hist'||kind==='bars';
  if(!data.length)return {warnings};
  const focus=points.find(p=>p.id===selectedId)??points[0];
  if(lineMode)other=extra;
  const detail=settings.template==='tension'&&settings.detail&&fit&&['line','scatter'].includes(kind);
  if(detail){
    const lo=Math.min(0,fit.lo),hi=Math.max(fit.hi, (result.proof?.x??fit.hi+params.offset)*1.2);
    const inView=p=>p.x>=lo&&p.x<=hi;
    data=points.filter(inView);other=other.filter(inView);
  }
  if(kind==='hist'){
    data=histogram(points.map(p=>p.y));xname=yname;yname='n';
  }else if(kind==='residual'){
    if(!fit)return {warnings:[t('请放宽拟合区，至少需要两个不同的横坐标。','Widen the fit range to include two distinct X values.')]};
    data=points.filter(p=>p.x>=fit.lo&&p.x<=fit.hi).map(p=>({...p,y:fit.slope*p.x+fit.intercept-p.y}));
    yname='ŷ − y · '+yname;
  }else if(kind==='errors'){
    // A common error bar is allowed only when explicitly supplied.
    const common=settings.error<0?params.bar:null;
    data=data.map(p=>({...p,error:common??p.error})).filter(p=>Number.isFinite(p.error)&&p.error>=0);
    if(!data.length)return {warnings:[t('指定误差列或输入同单位的绝对误差。','Choose an error column or give an absolute error in Y units.')]};
    if(data.length<points.length)warn('缺失或负误差未绘制。','Missing or negative errors omitted from this plot.');
  }else if(kind==='box'){
    data=['min','q1','median','q3','max'].map((key,i)=>({x:1,y:stats[key],label:['min','Q₁','Q₂','Q₃','max'][i]}));
    xname='min · Q₁ · Q₂ · Q₃ · max';
  }else if(kind==='mohr'&&focus.mohr){
    const {center,radius}=focus.mohr;
    data=Array.from({length:181},(_,i)=>({x:center+radius*Math.cos(i*Math.PI/90),y:radius*Math.sin(i*Math.PI/90)}));
    xname='σ (MPa)';yname='τ (MPa)';
  }
  if(logY){
    const valid=p=>p.y>0&&(!logX||p.x>0);
    if([...data,...other].some(p=>!valid(p)))warn('对数图上不显示非正坐标。原始观测仍保留。','Non-positive values are hidden on log axes and retained in the table.');
    data=data.filter(valid);other=other.filter(valid);
    if(!data.length)return {warnings};
    yname='log₁₀ · '+yname;
    if(logX)xname='log₁₀ · '+xname;
  }
  const all=[...data,...other];
  const X=logX?Math.log10:x=>x,Y=logY?Math.log10:y=>y;
  const xs=all.map(p=>X(p.x)),ys=all.map(p=>Y(p.y));
  if(bars)ys.push(0);
  if(kind==='hist')xs.push(data[0].lo,data.at(-1).hi);
  if(kind==='errors')for(const p of data)ys.push(p.y+p.error,p.y-p.error);
  if(kind==='residual')ys.push(0);
  if(fitted)ys.push(fit.slope*fit.lo+fit.intercept,fit.slope*fit.hi+fit.intercept);
  if(kind==='box')xs.push(0,2);
  let [xmin,xmax]=bounds(xs),[ymin,ymax]=bounds(ys);
  if(kind==='mohr'&&focus.mohr){
    const {center,radius}=focus.mohr;
    ymax=(radius||1)*1.15;ymin=-ymax;
    const half=ymax*(R-L)/(B-T);
    xmin=center-half;xmax=center+half;
  }
  const px=x=>L+(X(x)-xmin)*(R-L)/(xmax-xmin),py=y=>B-(Y(y)-ymin)*(B-T)/(ymax-ymin);
  const heading=settings.title||(detail?t('弹性段与偏移线','Elastic detail'):t(...kinds[kind]));
  const svg=node('svg',{viewBox:'0 0 '+W+' '+H,width:W,height:H,'font-family':'system-ui,sans-serif',
    'font-size':14,fill:ink,role:'img','aria-label':heading+' · '+xname+' / '+yname,tabindex:0});
  const add=(tag,attrs,content)=>svg.append(node(tag,attrs,content));
  const text=(x,y,s,anchor='start',props={})=>add('text',{x,y,'text-anchor':anchor,...props},s);
  const path=(d,stroke=ink,props={})=>add('path',{d,stroke,'stroke-width':1.65,fill:'none',...props});
  const dot=(x,y,r,stroke=green)=>add('circle',{cx:x,cy:y,r,fill:'#fcfbf7',stroke,'stroke-width':1.8});
  text(8,21,short(heading,compact?13:22),'start',{'font-weight':650,'font-size':17});
  if(settings.annotation)text(W-8,21,short(settings.annotation,compact?10:15),'end',{fill:clay});
  text(8,46,short(yname,28));
  text(W-8,326,short(xname,compact?23:31),'end');
  const grid={'stroke-width':.8};
  function tickLabel(value,log,span){
    if(log)return fmt(10**value,3);
    const significant=Math.max(4,2+Math.ceil(Math.log10(Math.abs(value)/span)));
    return fmt(value,Math.min(significant,12));
  }
  if(kind!=='box')for(const xt of ticks(xmin,xmax,compact?3:5)){
    const x=L+(R-L)*(xt-xmin)/(xmax-xmin);
    path('M'+x+' '+T+'V'+B,'#c7d1ca',grid);
    text(x,B+20,tickLabel(xt,logX,xmax-xmin),'middle',{'font-size':13});
  }
  for(const yt of ticks(ymin,ymax,5)){
    const y=B-(B-T)*(yt-ymin)/(ymax-ymin);
    path('M'+L+' '+y+'H'+R,'#c7d1ca',grid);
    text(L-7,y+4,tickLabel(yt,logY,ymax-ymin),'end',{'font-size':13});
  }
  path('M'+L+' '+T+'V'+B+'H'+R);
  if((bars||kind==='residual'||kind==='mohr')&&ymin<=0&&ymax>=0)path('M'+L+' '+py(0)+'H'+R,ink,{'stroke-width':1});
  if(kind==='box'){
    const x=px(1);
    path('M'+x+' '+py(stats.min)+'V'+py(stats.max));
    for(const n of [stats.min,stats.max])path('M'+(x-21)+' '+py(n)+'h42');
    add('rect',{x:x-52,y:py(stats.q3),width:104,height:py(stats.q1)-py(stats.q3),fill:'#dfebe3',stroke:green});
    path('M'+(x-52)+' '+py(stats.median)+'h104',green,{'stroke-width':3});
  }
  const limit=bars?100:kind==='errors'?500:1600;
  const thin=list=>{
    if(list.length<=limit)return list;
    const inc=(list.length-1)/(limit-1);
    const filtered=Array.from({length:limit},(_,i)=>list[Math.round(inc*i)]);
    const selected=list.findIndex(p=>p.id===selectedId);
    if(selected>=0&&!filtered.includes(list[selected]))filtered[Math.round(selected/inc)]=list[selected];
    return filtered;
  };
  if(data.length>limit||other.length>limit)warn('仅对绘图等距抽点，统计使用全部有效行。','Only the plot is subsampled. Statistics use every valid row.');
  const visible=thin(data),secondary=thin(other);
  for(const [list,alt] of [[visible,false],[secondary,true]]){
    if(!list.length||kind==='box')continue;
    if((lineMode&&kind!=='scatter')||kind==='mohr'){
      const d=list.map((p,i)=>(i?'L':'M')+px(p.x)+' '+py(p.y)).join(' ');
      path(d,alt?clay:green,alt?{'stroke-dasharray':'7 4'}:{});
    }
    const width=Math.min(46,(R-L)/(list.length+1)*.7);
    for(const p of list){
      const x=px(p.x),y=py(p.y);
      if(bars){
        const w=kind==='hist'?px(p.hi)-px(p.lo):width;
        add('rect',{x:x-w/2,y:Math.min(y,py(0)),width:w,height:Math.abs(y-py(0)),fill:'#598474',stroke:'#fcfbf7'});
      }else{
        if(kind==='errors'){
          const u=py(p.y-p.error),v=py(p.y+p.error);
          path('M'+x+' '+u+'V'+v+'M'+(x-4)+' '+u+'h8M'+(x-4)+' '+v+'h8',green);
        }
        if(list.length<70||['scatter','errors','residual'].includes(kind)){
          if(alt)add('rect',{x:x-3,y:y-3,width:6,height:6,fill:'#fcfbf7',stroke:clay,'stroke-width':1.5});
          else dot(x,y,list.length>90?1.7:3.1);
        }
      }
    }
  }
  if(fitted){
    const fitPath=(a,b)=>'M'+px(a)+' '+py(fit.slope*a+fit.intercept)+'L'+px(b)+' '+py(fit.slope*b+fit.intercept);
    path(fitPath(fit.lo,fit.hi),violet,{'stroke-width':2.6,'stroke-dasharray':'2 3'});
    const proof=result.proof;
    if(proof){
      path('M'+px(params.offset+fit.lo)+' '+py(fit.slope*fit.lo+fit.intercept)+'L'+px(proof.x)+' '+py(proof.y),violet,{'stroke-dasharray':'8 4'});
      dot(px(proof.x),py(proof.y),5,violet);
      if(detail)text(px(proof.x)-8,py(proof.y)-9,'Rₚ '+fmt(proof.y,5),'end',{fill:violet});
    }
  }
  if(kind==='mohr'&&focus.mohr){
    const {s1,s2,center}=focus.mohr;
    for(const [value,label] of [[s1,'σ₁'],[s2,'σ₂'],[center,'C']]){
      dot(px(value),py(0),3,clay);
      if(focus.mohr.radius||label==='C')text(px(value),py(0)-10,label,'middle');
    }
  }
  path('M10 348h18',green);text(34,353,short(yname,compact?10:17));
  const shift=compact?158:240;
  if(secondary.length){path('M'+shift+' 348h18',clay,{'stroke-dasharray':'7 4'});text(shift+24,353,short(extraName,compact?10:17))}
  if(fitted){path('M'+(W-88)+' 348h18',violet,{'stroke-dasharray':'2 3'});text(W-65,353,t('拟合','Fit'))}
  const candidates=[...visible,...secondary];
  const cursor=node('circle',{r:6,fill:'none',stroke:clay,'stroke-width':2.4,visibility:'hidden'});
  svg.append(cursor);
  let index=0;
  function choose(i,notify=true){
    index=Math.min(candidates.length-1,Math.max(0,i));
    const p=candidates[index];
    cursor.setAttribute('visibility','visible');
    cursor.setAttribute('cx',px(p.x));cursor.setAttribute('cy',py(p.y));
    if(notify)onRead(p,index>=visible.length?extraName:yname);
  }
  const active=candidates.findIndex(p=>p.id===focus.id);
  if(active>=0)choose(active,false);
  svg.onclick=e=>{
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let nearest=0,min=Infinity;
    candidates.forEach((p,i)=>{
      const d=Math.hypot(px(p.x)-point.x,py(p.y)-point.y);
      if(d<min){min=d;nearest=i}
    });
    choose(nearest);
  };
  svg.onkeydown=e=>{
    const delta={ArrowLeft:-1,ArrowRight:1,Home:-Infinity,End:Infinity}[e.key];
    if(delta!==undefined){e.preventDefault();choose(index+delta)}
  };
  host.append(svg);
  return {svg,warnings};
}

export function serialize(svg) {
  return new XMLSerializer().serializeToString(svg);
}
export async function raster(svg) {
  const src=URL.createObjectURL(new Blob([serialize(svg)],{type:'image/svg+xml'}));
  try{
    const img=new Image();
    img.src=src;
    await img.decode();
    const c=document.createElement('canvas');
    c.width=img.naturalWidth*3;c.height=img.naturalHeight*3;
    const g=c.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
    return await new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG'))));
  }finally{URL.revokeObjectURL(src)}
}
