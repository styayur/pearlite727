// Authored vector sections. Only validated numbers and escaped local labels
// enter the SVG. No external resources, styles, user names or DOM identifiers.
const green='#245e49',rust='#9b4d2a',ink='#26332e',muted='#54685c',paper='#fcfbf7';
const num=(x,n=2)=>String(+x.toFixed(n));
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const line=(x,y,X,Y,c=muted,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+c+'" stroke-dasharray="'+(dash||'none')+'"/>';
const rect=(x,y,w,h,fill,stroke=green)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const disc=(x,y,r,fill,stroke=green)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const text=(x,y,label,anchor='middle',color=ink)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+color+'">'+xml(label)+'</text>';
const path=(d,fill='none',stroke=green,width=1.5)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round"/>';
function svg(body,label,h=212){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 '+h+'" role="img" aria-label="'+xml(label)+
    '" font-family="Segoe UI, sans-serif" font-size="15" stroke-width="1.3">'+rect(0,0,500,h,paper,'none')+body+'</svg>';
}
function horizontal(a,b,y,label){
  return line(a,y,b,y)+line(a,y-5,a,y+5)+line(b,y-5,b,y+5)+text((a+b)/2,y-7,label);
}
function hatching(x,y,w,h){
  let drawing='';
  for(let i=0;i<w+h;i+=10){
    drawing+=line(x+Math.max(i-h,0),y+Math.min(i,h),x+Math.min(i,w),y+Math.max(0,i-w),'#a1b4a8');
  }
  return drawing;
}
function gearShape(z,r){
  // Trapezoidal symbol only. No involute accuracy is implied.
  const points=[];
  for(let i=0;i<z;i++)for(const [u,rad] of [[0,r-9],[.21,r],[.57,r],[.78,r-9]]){
    const a=(i+u)*Math.PI*2/z;
    points.push(num(115+rad*Math.cos(a))+','+num(106+rad*Math.sin(a)));
  }
  return 'M'+points.join(' L')+' Z';
}
export function section(run,s,label){
  const {id,params:p}=run;
  const d=s.outer??p.basic;
  const gap=s.assembled?(s.served?s.hotGap:s.coldGap):null;
  const layer=s.surface!=='plain';
  const part=s.formed?'#d7e4db':'#e6e7e1',edge=layer?rust:green;
  let body='';
  if(id==='gear'){
    const z=p.teeth,m=p.module,pitch=m*z;
    const radius=62+pitch/10;
    const bore=radius*p.basic/(pitch+2*m);
    body+=s.teeth?path(gearShape(z,radius),part,edge,layer?3:1.5):disc(115,106,radius,part);
    if(s.rough)body+=disc(115,106,bore,paper);
    if(s.assembled)body+=disc(115,106,bore-2,'#adc2b6');
    body+=line(14,106,215,106,muted,'14 4 2 4')+line(115,11,115,195,muted,'14 4 2 4');
    const width=60+p.length*.53,x=365-width/2;
    for(const y of [46,126]){
      body+=rect(x,y,width,40,part)+hatching(x,y,width,40);
      if(layer)body+=rect(x,y===46?y:y+40-Math.min(14,4+s.caseLeft*8),width,Math.min(14,4+s.caseLeft*8),'#e1af8b',rust);
    }
    if(s.assembled)body+=rect(247,91,234,30,'#bfd5c5');
    body+=line(235,106,488,106,muted,'14 4 2 4')+horizontal(x,x+width,36,'b '+p.length+' mm')+
      text(365,219,layer?'δ '+num(s.caseLeft)+' mm':'Ø '+num(s.bore??p.basic,3)+' mm')+
      text(115,219,s.teeth?'z '+z+'   ·   m '+m+' mm':'Ø '+num(pitch+2*m)+' mm');
  }else if(id==='base'){
    const width=225+p.length*1.1,x=250-width/2,h=1.8*d,y=130-h;
    const rise=(s.drift??s.flatness??0)*.6;
    body+=path('M'+x+' 130V'+y+' Q250 '+(y-2*rise)+' '+(x+width)+' '+y+'V130Z',part);
    if(s.formed)body+=hatching(x,y,width,h);
    if(s.voidVolume>1e-8){
      body+=path('M266 104q9 -10 19 -4l7 8 -10 7 -8 -2 -8 6 -9 -8Z',paper,rust)+line(281,103,310,61,rust)+
        text(311,56,'ΔV '+num(s.voidVolume)+' cm³','start',rust);
    }
    if(s.formed&&p.gradient>=7)for(let j=0;j<4;j++)body+=line(162+j*7,121,173+j*7,y+6,rust);
    if(s.assembled){
      body+=rect(x-15,132,width+30,18,'#dfe0d8',muted);
      for(const i of [x+25,x+width-25])body+=rect(i-4,y-10,8,h+24,'#a0b8af')+rect(i-12,y-13,24,9,'#a0b8af');
    }
    body+=horizontal(x,x+width,34,'L '+p.length+' mm')+text(250,181,'h '+num(d,3)+' mm · '+num(s.drift??s.flatness??0)+' µm');
  }else{
    const shaft=id==='shaft';
    const x=shaft?48:66,rod=shaft?264+p.length*.74:358;
    const r=d*1.42,upper=105-r;
    const collar=shaft?149:100+p.length*.78,cx=shaft?x+rod-collar:250-collar/2;
    if(!s.rough)body+=rect(x,upper-12,rod,r*2+24,part);
    else{
      if(shaft||s.assembled)body+=path('M'+x+' '+(upper-11)+' H'+(cx-20)+' v11 H'+(x+rod)+' v'+2*r+
        ' H'+(cx-20)+' v11 H'+x+' Z','#d7e4db',edge,layer?3:1.5);
      if(s.assembled||!shaft){
        const g=gap==null?7:Math.max(-5,Math.min(12,gap/3));
        const c=gap!=null&&gap<=0?rust:green;
        for(const j of [upper-22-g,105+r+g]){
          body+=rect(cx,j,collar,22,'#e5d9c8',c)+hatching(cx,j,collar,22);
        }
      }
      body+=line(x-18,105,x+rod+26,105,muted,'14 4 2 4');
      if(shaft&&s.served)body+=path('M30 64q24 44 0 82m-2 -12 2 12 10 -5', 'none',rust,2)+text(38,180,p.torque+' N·m','start',rust);
    }
    const a=shaft?x:cx;
    body+=horizontal(a,shaft?x+rod:cx+collar,26,'L '+p.length+' mm')+
      text(250,216,'Ø '+num(d,3)+' mm'+(gap==null?'':'     ·     Δ '+num(gap)+' µm'));
  }
  return svg('<g font-size="20">'+body+'</g>',label,234);
}
export function plotData(run,kind){
  const p=run.params;
  if(kind==='path')return {points:run.thermal,x:'i',y:'°C'};
  if(kind==='sn')return {points:[[0,0],[p.countA,p.countA/p.lifeA],[p.countA+p.countB,run.results.damage]],x:'n',y:'D'};
  return {points:run.trace,x:'ε',y:'σ / MPa'};
}
export function probePoint(data,fraction){
  const x=data.points.at(-1)[0]*Math.max(0,Math.min(1,fraction));
  const j=data.points.findIndex(([u],i)=>i>0&&u>=x);
  const [u,v]=data.points[j-1], [a,b]=data.points[j];
  return {x,y:a===u?b:v+(b-v)*(x-u)/(a-u),j};
}
const left=84, right=427;
export const plotFraction=x=>(x-left)/(right-left);
export function plotScale(data){
  const {points}=data;
  const xmax=points.at(-1)[0]||1,ymax=Math.max(1,...points.map(q=>q[1]));
  const x=u=>left+(right-left)*u/xmax,y=v=>172-136*v/ymax;
  return {x,y,xmax,ymax};
}
export function chart(data,label,fraction=null){
  const {points}=data;
  const {x,y,xmax,ymax}=plotScale(data);
  let body='';
  for(let i=0;i<=4;i++){
    const value=ymax*i/4;
    body+=line(left,y(value),right,y(value),'#d5ded7')+text(left-7,y(value)+5,num(value,ymax>=100?2:3),'end',muted);
    if(i%2===0)body+=text(x(i*xmax/4),194,num(xmax*i/4,4));
  }
  body+=text(left,21,data.y,'start')+text(491,195,data.x,'end')+
    line(left,31,left,172)+line(left,172,right,172)+path('M'+points.map(([u,v])=>num(x(u))+','+num(y(v))).join('L'),'none',green,2.5);
  for(const [u,v] of points)body+=disc(x(u),y(v),3.2,paper);
  if(fraction!==null){
    const point=probePoint(data,fraction);
    body+='<g class="eng-reading">'+line(x(point.x),32,x(point.x),172,rust,'5 4')+
      disc(x(point.x),y(point.y),4.5,rust,paper)+'</g>';
  }
  return svg(body,label);
}
