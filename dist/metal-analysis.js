// Standalone module worker and testable, deterministic CPU kernels.
// Discard this worker on cancellation. Source RGBA is a copy, never the image.
function check(ok){
  if(!ok)throw new RangeError('segmentation');
}
function dimensions(a,w,h){
  check(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w*h===a.length&&w*h<=8_388_608);
}
export function gray8(rgba){
  check(rgba.length%4===0&&rgba.length<=4*8_388_608);
  const pixels=new Uint8Array(rgba.length/4);
  for(let i=0,j=0;i<pixels.length;i++,j+=4){
    const alpha=rgba[j+3]/255;
    pixels[i]=Math.round((.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2])*alpha+255*(1-alpha));
  }
  return pixels;
}
export function histogram(pixels){
  const bins=new Uint32Array(256);
  for(const x of pixels)bins[x]++;
  return bins;
}
// Pick the lowest maximiser. A constant image has no separable classes.
export function otsu(bins){
  let sum=0,n=0,best=-1,level=null,a=0,left=0;
  for(let i=0;i<256;i++){sum+=i*bins[i];n+=bins[i]}
  for(let i=0;i<255;i++){
    left+=bins[i];a+=bins[i]*i;
    if(!left||left===n)continue;
    const score=(a*n-left*sum)**2/(left*(n-left));
    if(score>best){best=score;level=i}
  }
  return level;
}
function localMean(p,w,h,radius){
  const stride=w+1,s=new Float64Array(stride*(h+1));
  for(let y=0,k=0;y<h;y++){
    let sum=0;
    for(let x=0;x<w;x++,k++){
      sum+=p[k];s[(y+1)*stride+x+1]=sum+s[y*stride+x+1];
    }
  }
  const means=new Uint8Array(p.length);
  for(let y=0,i=0;y<h;y++){
    const y0=Math.max(0,y-radius),y1=Math.min(h,y+radius+1);
    for(let x=0;x<w;x++,i++){
      const x0=Math.max(0,x-radius),x1=Math.min(w,x+radius+1);
      means[i]=Math.round((s[y1*stride+x1]-s[y0*stride+x1]-s[y1*stride+x0]+s[y0*stride+x0])/
        ((x1-x0)*(y1-y0)));
    }
  }
  return means;
}
// Central difference magnitude, replicated edge sample.
function edges(p,w,h){
  const q=new Uint8Array(p.length);
  for(let i=0;i<p.length;i++){
    const x=i%w;
    const dx=p[x<w-1?i+1:i]-p[x?i-1:i],dy=p[i<p.length-w?i+w:i]-p[i>=w?i-w:i];
    q[i]=Math.min(255,Math.round(Math.hypot(dx,dy)));
  }
  return q;
}
export function threshold(p,w,h,{mode='otsu',level=127,radius=7,offset=0,denoise=false,edge=false,dark=false}={}){
  dimensions(p,w,h);
  check(['otsu','manual','local'].includes(mode)&&Number.isInteger(level)&&level>=0&&level<=255&&
    Number.isInteger(radius)&&radius>0&&radius<=100&&Number.isInteger(offset)&&Math.abs(offset)<=255);
  if(denoise)p=localMean(p,w,h,1);
  if(edge)p=edges(p,w,h);
  const bins=histogram(p);
  if(mode==='otsu')level=otsu(bins);
  if(level===null)throw new RangeError('uniform');
  const local=mode==='local'?localMean(p,w,h,radius):null;
  let low=0,high=0,count=0;
  const mask=new Uint8Array(p.length);
  for(let i=0;i<p.length;i++){
    const d=p[i]-(local?local[i]+offset:level);
    mask[i]=dark?d<=0:d>0;
    low+=dark?d<=-5:d>-5;high+=dark?d<=5:d>5;count+=mask[i];
  }
  return {gray:p,bins,mask,level:local?offset:level,sensitivity:[low,count,high].map(v=>v/mask.length)};
}
export function morphology(p,w,h,dilate){
  dimensions(p,w,h);
  // 4-neighbour cross + centre. The exterior is background.
  const q=new Uint8Array(p.length);
  for(let i=0;i<p.length;i++){
    const x=i%w;
    const s=p[i]+(x?p[i-1]:0)+(x<w-1?p[i+1]:0)+(i>=w?p[i-w]:0)+(i<p.length-w?p[i+w]:0);
    q[i]=dilate?s>0:s===5;
  }
  return q;
}
function adjacent(i,w,n,f){
  if(i>=w)f(i-w);
  if(i<n-w)f(i+w);
  if(i%w!==0)f(i-1);
  if(i%w!==w-1)f(i+1);
}
// Flood the inverted city-block distance map by successive levels. Regional
// maxima seed basins. Label flat levels by a simultaneous FIFO wave, then
// remove one side of each four-neighbour interface. No random tie breaker.
export function watershed(mask,w,h){
  dimensions(mask,w,h);
  const n=mask.length,d=new Uint16Array(n),labels=new Int32Array(n);
  const head=new Int32Array(Math.min(w,h)+1).fill(-1),next=new Int32Array(n),queue=new Int32Array(n);
  for(let i=0;i<n;i++)if(mask[i]){
    d[i]=1+Math.min(i>=w?d[i-w]:0,i%w?d[i-1]:0);
  }
  for(let i=n-1;i>=0;i--)if(mask[i]){
    d[i]=Math.min(d[i],1+Math.min(i<n-w?d[i+w]:0,i%w<w-1?d[i+1]:0));
    next[i]=head[d[i]];head[d[i]]=i;
  }
  let id=0,end=0,start=0,level,current;
  function fromHigher(j){
    if(d[j]>level&&(!labels[current]||labels[j]<labels[current]))labels[current]=labels[j];
  }
  function spread(j){
    if(d[j]===level&&!labels[j]){labels[j]=labels[current];queue[end++]=j}
  }
  function drain(){while(start<end){current=queue[start++];adjacent(current,w,n,spread)}}
  for(level=head.length-1;level>0;level--){
    for(current=head[level];current!==-1;current=next[current]){
      adjacent(current,w,n,fromHigher);
      if(labels[current])queue[end++]=current;
    }
    drain();
    for(let i=head[level];i!==-1;i=next[i])if(!labels[i]){
      labels[i]=++id;queue[end++]=i;drain();
    }
  }
  const out=mask.slice();
  function cut(j){
    if(labels[j]&&labels[current]!==labels[j]&&
      (d[current]<d[j]||(d[current]===d[j]&&current>j)))out[current]=0;
  }
  for(current=0;current<n;current++)if(mask[current])adjacent(current,w,n,cut);
  return out;
}
export function components(mask,w,h){
  dimensions(mask,w,h);
  const n=mask.length,used=new Uint8Array(n),queue=new Int32Array(n),distribution=new Map();
  let total=0,edge=0,count=0,end;
  function visit(j){
    if(mask[j]&&!used[j]){used[j]=1;queue[end++]=j}
  }
  for(let i=0;i<n;i++)if(mask[i]&&!used[i]){
    end=0;visit(i);
    let clipped=false;
    for(let k=0;k<end;k++){
      const j=queue[k];
      if(j<w||j>=n-w||j%w===0||j%w===w-1)clipped=true;
      adjacent(j,w,n,visit);
    }
    total+=end;count++;edge+=clipped;
    const r=distribution.get(end)??{px:end,count:0,edge:0};
    r.count++;r.edge+=clipped;distribution.set(end,r);
  }
  return {total,count,edge,fraction:total/n,distribution:[...distribution.values()].sort((a,b)=>a.px-b.px)};
}
function stroke(mask,w,h,{tool,points,radius}){
  check(Array.isArray(points)&&points.length>0&&points.length<=2048&&
    Number.isInteger(radius)&&radius>=1&&radius<=80);
  let budget=25_000_000;
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],[a,b]=points[i-1]??points[i];
    check(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=w&&y>=0&&y<=h);
    const steps=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)/Math.max(1,radius/3)));
    budget-=steps*(2*radius+1)**2;check(budget>=0);
    for(let k=1;k<=steps;k++){
      const u=a+(x-a)*k/steps,v=b+(y-b)*k/steps;
      for(let yy=Math.max(0,Math.floor(v-radius));yy<Math.min(h,v+radius);yy++){
        const dx=Math.sqrt(Math.max(0,radius**2-(yy+.5-v)**2));
        if(Math.abs(yy+.5-v)>radius)continue;
        const lo=Math.max(0,Math.ceil(u-dx-.5)),hi=Math.min(w,Math.floor(u+dx-.5)+1);
        if(hi>lo)mask.fill(tool==='paint'?1:0,yy*w+lo,yy*w+hi);
      }
    }
  }
}
export function analyse(rgba,w,h,steps){
  const gray=gray8(rgba);
  dimensions(gray,w,h);
  let r={gray,bins:histogram(gray),mask:null};
  check(Array.isArray(steps)&&steps.length<=500);
  const begin=steps.findLastIndex(op=>op.tool==='threshold');
  for(const op of steps.slice(Math.max(0,begin))){
    if(op.tool==='threshold')r=threshold(gray,w,h,op);
    else if(op.tool==='paint'||op.tool==='erase'){
      r.mask??=new Uint8Array(gray.length);
      stroke(r.mask,w,h,op);
    }else{
      check(r.mask);
      if(op.tool==='invert')r.mask=r.mask.map(v=>1-v);
      else if(op.tool==='watershed')r.mask=watershed(r.mask,w,h);
      else if(['erode','dilate'].includes(op.tool))r.mask=morphology(r.mask,w,h,op.tool==='dilate');
      else throw new RangeError('operation');
    }
  }
  if(r.mask)r.result=components(r.mask,w,h);
  return r;
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data:{rgba,width,height,steps}})=>{
    try{
      const result=analyse(rgba,width,height,steps);
      self.postMessage(result,[result.gray.buffer,...(result.mask?[result.mask.buffer]:[])]);
    }catch(e){self.postMessage({error:e.message})}
  };
}
