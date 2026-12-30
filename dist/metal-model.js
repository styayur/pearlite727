// Coordinates are source image edges [0,w] × [0,h]. Pixel i has centre i + 0.5.
export const areaTools=['area','grain','pore','inclusion'];
export const pathTools=['line','polyline','angle',...areaTools,'boundary','lamella','intercept'];
export const maskTools=['threshold','invert','erode','dilate','watershed','paint','erase'];
const units=new Map([['mm',1000],['µm',1],['nm',.001]]);
const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b);
const check=ok=>{if(!ok)throw new RangeError('geometry')};
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
export function scaleOf({points,length,unit}){
  check(points?.length===2&&points.every(validPoint)&&units.has(unit)&&length>0&&Number.isFinite(length));
  const pixels=dist(...points);
  check(pixels>=1&&Number.isFinite(pixels));
  const ratio=length*units.get(unit)/pixels;
  check(ratio>=1e-12&&ratio<=1e12);
  return ratio;
}
export function reusable(field,other) {
  return field.id!==other.id && field.width===other.width && field.height===other.height;
}
export function transform({width,height},size,rotation,zoom=1,pan=[0,0]){
  const [w,h]=size, r=rotation%4;
  const a=[1,0,-1,0][r],b=[0,1,0,-1][r];
  const fit=b?Math.min(w/height,h/width):Math.min(w/width,h/height);
  const k=fit*zoom, u=w/2+pan[0], v=h/2+pan[1];
  check(fit>0&&k>0&&a!=null&&[k,u,v].every(Number.isFinite));
  return {fit,k,forward([x,y]){
    x-=width/2;y-=height/2;
    return [u+k*(a*x-b*y),v+k*(b*x+a*y)];
  },inverse([x,y]){
    return [width/2+((x-u)*a+(y-v)*b)/k,height/2+((y-v)*a-(x-u)*b)/k];
  },matrix:[a*k,b*k,-b*k,a*k,u-k*(a*width-b*height)/2,v-k*(b*width+a*height)/2]};
}
const cross=([x,y],[a,b],[c,d])=>(a-x)*(d-y)-(b-y)*(c-x);
function intersects(a,b,c,d){
  if([0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||
    Math.max(c[k],d[k])<Math.min(a[k],b[k]))) return false;
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
}
export function measure({tool,points:p,count=1},scale=null){
  check(pathTools.includes(tool)&&Array.isArray(p)&&p.length>=2&&p.length<=512&&p.every(validPoint));
  const k=scale??1,unit=scale===null?'px':'µm';
  check(Number.isFinite(k)&&k>0);
  for(let i=1;i<p.length;i++)check(dist(p[i-1],p[i])>1e-8);
  if(tool==='angle'){
    check(p.length===3);
    const [a,b,c]=p;
    const dot=(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]);
    return {value:Math.atan2(Math.abs(cross(b,a,c)),dot)*180/Math.PI,unit:'°'};
  }
  if(areaTools.includes(tool)){
    const n=p.length;
    check(n>=3&&dist(p[0],p[n-1])>1e-8);
    let area=0;
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      for(let b=i+2;b<n;b++){
        if((b+1)%n!==i)check(!intersects(p[i],p[j],p[b],p[(b+1)%n]));
      }
      area+=cross(p[0],p[i],p[j])/2;
    }
    check(Math.abs(area)>1e-12);
    area=Math.abs(area)*k*k;
    return {value:area,unit:unit+'²',diameter:2*Math.sqrt(area/Math.PI),diameterUnit:unit};
  }
  const length=p.slice(1).reduce((s,q,i)=>s+dist(q,p[i]),0)*k;
  if(tool==='intercept'||tool==='lamella'){
    check(p.length===2&&Number.isSafeInteger(count)&&count>=0&&count<=100000&&
      (tool==='intercept'||count>0));
    return {length,count,value:count?length/count:null,unit};
  }
  check(tool!=='line'||p.length===2);
  return {value:length,unit};
}
export function stats(values){
  const n=values.length;
  if(!n)return {n:0,mean:null,sd:null,se:null};
  const mean=values.reduce((s,v)=>s+v,0)/n;
  const sd=n>1?Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/(n-1)):null;
  return {n,mean,sd,se:sd===null?null:sd/Math.sqrt(n)};
}
export function summarize(fields,excludeEdges=true,metadata={}){
  const sets=new Map(),pool=new Map(),areas=new Map();
  let omitted=0;
  function put(key,value){
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(value);
  }
  for(const f of fields){
    const {marks,scale}=derive(f);
    for(const m of marks){
      const r=measure(m,scale);
      if(m.tool==='grain'){
        if(excludeEdges&&(m.edge||m.points.some(([x,y])=>x<=.5||y<=.5||x>=f.width-.5||y>=f.height-.5))){
          omitted++;continue;
        }
        put('diameter '+r.diameterUnit,r.diameter);
      }
      if(m.tool==='intercept'){
        const group=pool.get(r.unit)??{length:0,count:0};
        group.count+=r.count;group.length+=r.length;pool.set(r.unit,group);
      }
      if(r.value!==null)put(m.tool+' '+r.unit,r.value);
    }
    if(f.analysis?.fraction!=null){
      const name=metadata[f.id]?.label||'';
      if(!areas.has(name))areas.set(name,[]);
      areas.get(name).push(f.analysis.fraction*100);
    }
  }
  return {omitted,groups:[...sets].map(([key,values])=>({key,values,...stats(values)})),
    intercepts:[...pool].map(([unit,r])=>({unit,...r,value:r.count?r.length/r.count:null})),
    fractions:[...areas].map(([label,v])=>({label,...stats(v)}))};
}
export function derive(field){
  const s={turn:0,brightness:0,contrast:100,mono:false,scale:null,bar:null,marks:[],pipeline:[],region:null};
  for(const op of field.history.slice(0,field.cursor)){
    const {tool}=op;
    if(tool==='rotate')s.turn=(s.turn+1)%4;
    else if(tool==='tone'){
      s.brightness=op.brightness;s.contrast=op.contrast;s.mono=op.mono;
    }else if(tool==='scale'){
      s.bar=op.bar;s.scale=s.bar?scaleOf(s.bar):null;
    }else if(tool==='delete')s.marks=s.marks.filter(m=>m.id!==op.id);
    else if(tool==='window'){s.region=op.region;s.pipeline=[]}
    else if(tool==='reset')s.pipeline=[];
    else if(pathTools.includes(tool))s.marks.push(op);
    else if(maskTools.includes(tool))s.pipeline.push(op);
    else throw new RangeError('operation');
  }
  return s;
}
export function record(field,op){
  check(field.cursor<500);
  if(pathTools.includes(op.tool))measure(op);
  if(op.tool==='scale'&&op.bar)scaleOf(op.bar);
  return {...field,history:[...field.history.slice(0,field.cursor),op],cursor:field.cursor+1};
}

// Replay accepts structured data only. Bound both geometry work and mask logs
// before restoring a project from a third party.
export function validateProject(state){
  const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
  const string=(s,k)=>typeof s==='string'&&s.length<=k;
  check(state?.model==='metallography-1'&&Array.isArray(state.fields)&&state.fields.length<=24&&
    typeof state.excludeEdges==='boolean');
  const ids=new Set(),hashes=new Set();
  let pointCount=0;
  for(const f of state.fields){
    check(plain(f)&&integer(f.width,1,8192)&&integer(f.height,1,8192)&&f.width*f.height<=16777216&&
      Array.isArray(f.history)&&f.history.length<=500&&integer(f.cursor,0,f.history.length)&&
      string(f.id,36)&&/^[-a-f0-9]{36}$/.test(f.id)&&!ids.has(f.id)&&
      typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256)&&!hashes.has(f.sha256)&&
      ['user','synthetic'].includes(f.source)&&['image/tiff','image/webp','image/jpeg','image/png'].includes(f.type));
    ids.add(f.id);hashes.add(f.sha256);
    const marks=new Set();
    let hasMask=false,region=null;
    for(const op of f.history){
      check(plain(op));
      const type=op.tool,p=op.points??op.bar?.points;
      if(p!=null){
        check(Array.isArray(p)&&p.length>0&&p.length<=2048&&
          p.every(v=>validPoint(v)&&v[0]>=0&&v[1]>=0&&v[0]<=f.width&&v[1]<=f.height));
        pointCount+=p.length;
        check(pointCount<=250000);
      }
      if(pathTools.includes(type)){
        check(integer(op.id,1,1e7)&&!marks.has(op.id));
        if(type==='intercept'||type==='lamella')check(integer(op.count,type==='intercept'?0:1,100000));
        marks.add(op.id);measure(op);
      }else if(type==='scale'){
        check(op.bar===null||plain(op.bar));
        if(op.bar){
          check(p===op.bar.points);
          scaleOf(op.bar);
          if(op.bar.from)check(typeof op.bar.from==='string'&&/^[a-f0-9]{64}$/.test(op.bar.from));
        }
      }else if(type==='tone'){
        check(integer(op.brightness,-100,100)&&integer(op.contrast,0,300)&&typeof op.mono==='boolean');
      }else if(type==='delete')check(marks.delete(op.id));
      else if(type==='threshold'){
        check(['manual','otsu','local'].includes(op.mode)&&integer(op.level,0,255)&&integer(op.radius,1,100)&&
          integer(op.offset,-255,255)&&[op.dark,op.edge,op.denoise].every(x=>typeof x==='boolean'));
        hasMask=true;
      }else if(type==='paint'||type==='erase'){
        check(op.points&&integer(op.radius,1,80));
        if(region)check(op.points.every(([x,y])=>x>=region.x&&y>=region.y&&
          x<=region.x+region.width&&y<=region.y+region.height));
        hasMask=true;
      }else if(type==='window'){
        const r=region=op.region;
        if(r!==null)check(plain(r)&&integer(r.x,0,f.width-1)&&integer(r.y,0,f.height-1)&&
          integer(r.width,1,f.width-r.x)&&integer(r.height,1,f.height-r.y));
        hasMask=false;
      }else if(type==='reset')hasMask=false;
      else if(type!=='rotate')check(maskTools.includes(type)&&hasMask);
      if(hasMask)check((region??f).width*(region??f).height<=8_388_608);
    }
    const a=f.analysis,active=derive(f);
    if(a!=null){
      const r=active.region??f;
      check(active.pipeline.length>0&&plain(a)&&integer(a.total,0,r.width*r.height)&&
        integer(a.count,0,a.total)&&integer(a.edge,0,a.count)&&
        a.fraction===a.total/(r.width*r.height)&&Array.isArray(a.distribution)&&a.distribution.length<=4096);
      let count=0,total=0,edge=0;
      for(const r of a.distribution){
        check(integer(r.px,1,f.width*f.height)&&integer(r.count,1,a.count)&&integer(r.edge,0,r.count));
        count+=r.count;total+=r.count*r.px;edge+=r.edge;
      }
      check(a.total===total&&a.count===count&&a.edge===edge&&
        (a.sensitivity==null||(integer(a.level,-255,255)&&Array.isArray(a.sensitivity)&&
          a.sensitivity.length===3&&a.sensitivity.every(v=>Number.isFinite(v)&&v>=0&&v<=1))));
    }
  }
  if(state.metadata!=null){
    check(plain(state.metadata));
    for(const [id,m] of Object.entries(state.metadata)){
      check(ids.has(id)&&plain(m)&&string(m.name??'',1000)&&string(m.label??'',100));
      if(m.notes!=null)check(plain(m.notes)&&Object.values(m.notes).every(v=>string(v,500)));
    }
  }
  if(state.images!=null){
    check(plain(state.images));
    let size=0;
    for(const [id,v] of Object.entries(state.images)){
      check(ids.has(id)&&string(v,Math.ceil(16*1024**2/3)*4));size+=v.length;
    }
    check(size<=44*1024**2);
  }
}
