import {diameter} from './tech-geometry.js';
import {cuts} from './tech-process-cut.js';
import {fmt} from './tech-process-labels.js';

const maxD=g=>Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
const accent='#963d26',dark='#24463c',green='#256d56';

function outline(c,shape,at,y,color){
  c.fillStyle=color;
  for(const s of shape.sections)for(const sign of [-1,1]){
    c.beginPath();c.moveTo(at(s.x0),y(sign*s.d0));c.lineTo(at(s.x1),y(sign*s.d1));
    c.lineTo(at(s.x1),y(sign*s.b1));c.lineTo(at(s.x0),y(sign*s.b0));c.closePath();c.fill();
  }
}
function line(c,x,y,X,Y,color,width=2){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
}
function disk(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
function turning(c,part,r,op,f){
  const g=part.actual,blank=part.original,R=maxD(blank);
  const at=x=>84+476*x/blank.length,y=d=>116-63*d/R;
  const cutOff=op.type==='part'||op.type==='face';
  const x=cutOff?g.length:Math.min(g.length,r.x0+f*(r.x1-r.x0));
  const toolX=at(x);
  const z=g.length>x?Math.max(0,x-1e-7):x;
  const toolY=cutOff?y(diameter(g,z)*(1-f)+diameter(g,z,true)*f):y(op.diameter??diameter(g,z,r.inner));
  const cutting=!r.contacts?.length||r.contacts.some(q=>q.inner===r.inner&&z>=q.x0&&z<=q.x1);
  // Pre-cut silhouette is visible until the tool reaches each station.
  outline(c,blank,at,y,'#e1dbc9');
  const progressX=cutOff&&f<1?560:toolX;
  c.save();c.beginPath();c.rect(0,0,progressX,216);c.clip();
  outline(c,g,at,y,'#73988b');c.restore();
  if(!cutOff||f<1){
    c.save();c.beginPath();c.rect(cutOff?toolX:progressX,0,600,216);c.clip();
    outline(c,blank,at,y,'#92aa9d');c.restore();
  }
  c.fillStyle='#92a79f';c.fillRect(60,37,24,158);
  c.setLineDash([10,7]);line(c,14,116,585,116,dark);c.setLineDash([]);
  // Show jaw phase at a limited display speed to avoid temporal aliasing.
  const angle=2*Math.PI*f*Math.min(5,r.travel/r.feed);
  disk(c,43,116,30,dark);disk(c,43,116,17,'#dce6dc');
  for(let j=0;j<3;j++){
    const a=angle+j*2*Math.PI/3;
    disk(c,43+22*Math.sin(a),116+22*Math.cos(a),4,'#fff');
  }
  if(r.inner){
    line(c,34,116,toolX,116,accent,9);
    line(c,toolX,116,toolX,toolY,accent,6);
  }else{
    const rake=r.rake*Math.PI/180,relief=r.clearance*Math.PI/180;
    c.fillStyle=accent;c.beginPath();c.moveTo(toolX,toolY);
    c.lineTo(toolX-46,toolY-46*Math.tan(relief));
    c.lineTo(toolX-40,toolY-38);
    c.lineTo(toolX-38*Math.tan(rake),toolY-38);
    c.closePath();c.fill();
    if(cutting&&f>0&&f<1&&r.ra!==null){
      c.strokeStyle='#b4642b';c.lineWidth=Math.min(7,1+r.chipThickness*10);c.beginPath();
      c.moveTo(toolX+2,toolY);c.bezierCurveTo(toolX-5,toolY-52,toolX+38,toolY-50,toolX+20,toolY-20);c.stroke();
    }
  }
  c.fillStyle=dark;
  c.fillText('X '+fmt(x,2)+' mm',10,23);
  c.fillText(fmt(r.rpm,0)+' rpm',456,23);
  c.fillText('Ø '+fmt(diameter(g,z,r.inner),3),230,206);
}
function toolpath(c,g,r,type,f){
  const additive=type==='additive',W=additive?r.width:g.block.width,L=g.length;
  const scale=Math.min(525/L,154/W),ox=300-L*scale/2,oy=109+W*scale/2;
  c.fillStyle='#d6dfd5';c.fillRect(ox,oy-W*scale,L*scale,W*scale);
  const paths=r.paths.map(p=>{
    const [x,y,X,Y]=additive?p:[p[0],p[1]+W/2,p[2],p[1]+W/2];
    return [ox+x*scale,oy-y*scale,ox+X*scale,oy-Y*scale];
  });
  const layers=r.levels??1,depth=Math.min(layers-1,Math.floor(layers*f));
  const cursor=(layers*f-depth)*paths.length;
  c.lineCap='round';
  for(const [i,[x,y,X,Y]] of paths.entries()){
    const weight=Math.max(1.4,(additive?r.layer:r.tool)*scale);
    line(c,x,y,X,Y,i<cursor?'#94b4a5':'#c1ccc5',weight);
  }
  for(const [i,[x,y,X,Y]] of paths.entries()){
    const f0=Math.min(1,Math.max(0,cursor-i));
    line(c,x,y,X,Y,i<cursor?green:'#6f7e77',additive?1:1.8);
    if(!additive&&i>0)line(c,paths[i-1][2],paths[i-1][3],x,y,green);
    if(!additive&&Math.abs(X-x)>32&&paths.length<=14){
      const m=(x+X)/2,sign=Math.sign(X-x);
      line(c,m-6*sign,y-4,m,y,dark);line(c,m-6*sign,y+4,m,y,dark);
    }
    if(i===Math.max(0,Math.ceil(cursor)-1)){
      const u=x+(X-x)*f0,v=y+(Y-y)*f0;
      c.strokeStyle=accent;c.lineWidth=2.5;c.beginPath();c.arc(u,v,Math.max(4,(r.tool??0)*scale/2),0,2*Math.PI);c.stroke();
      disk(c,u,v,3.5,accent);
    }
  }
  c.fillStyle=dark;
  c.fillText(fmt(L,2)+' × '+fmt(W,2)+' mm',11,23);
  c.fillText(additive?fmt(r.angle)+'°':(depth+1)+' / '+layers,480,23);
  c.fillText(additive?'ΔZ '+fmt(r.layer)+' mm':'Ø '+fmt(r.tool)+' mm',11,210);
}
function thermal(c,r,f){
  const all=r.trace.map(row=>row[1]),min=Math.min(...all),max=Math.max(...all);
  const px=t=>88+480*t/r.trace.at(-1)[0],py=v=>22+144*(max-v)/Math.max(1,max-min);
  for(const v of [min,max])c.fillText(fmt(v,0)+'°',12,py(v)+6);
  c.fillText(fmt(r.trace.at(-1)[0],2)+' s',448,203);
  line(c,88,17,88,169,dark);line(c,88,169,579,169,dark);
  [accent,'#916523','#245d52'].forEach((color,i)=>{
    c.strokeStyle=color;c.lineWidth=3.5;c.beginPath();
    c.setLineDash(i===1?[8,6]:i===2?[3,4]:[]);
    r.trace.forEach(row=>c.lineTo(px(row[0]),py(row[i+1])));c.stroke();
    const row=r.trace[Math.round((r.trace.length-1)*f)];
    disk(c,px(row[0]),py(row[i+1]),4,color);
  });
}
function forming(c,part,r,type,f){
  const g=part.actual,blank=part.original;
  if(type==='weld'){
    const H=g.block.height,n=g.relief.nx;
    const scale=150/Math.max(H,...g.relief.depths.map(d=>H-d));
    const u=524/g.length,x=38+u*r.seam;
    c.fillStyle='#91aaa0';
    for(let i=0;i<n;i++)c.fillRect(38+524*i/n,188,524/n+1,-(H-g.relief.depths[i])*scale);
    c.fillStyle='#d19363';c.fillRect(x-u*r.haz,188,2*u*r.haz,-H*scale);
    c.fillStyle=accent;c.fillRect(x-3,188,6,-(H+r.bead/2)*scale*f);
    c.fillStyle=dark;c.fillText('HAZ ±'+fmt(r.haz,2)+' mm',12,23);return;
  }
  if(type==='cast'){
    const k=1-r.shrink,D=maxD(g);
    const at=x=>44+508*x/g.length*r.fill;
    c.fillStyle='#506b61';c.fillRect(20,16,560,184);
    c.fillStyle='#faf9f3';c.fillRect(38,32,524,152);
    c.save();c.beginPath();c.rect(38,20,524*Math.min(1,f*2)*r.fill,176);c.clip();
    const m=f<.7?1:k;
    outline(c,g,x=>at(x*m),d=>108-72*d*m/D,f<.55?'#bf6839':'#738f84');
    c.restore();
    if(f>=.98){
      c.strokeStyle='#eef1ea';c.lineWidth=25;c.strokeRect(24,18,553,180);
    }
    return;
  }
  const D=Math.max(maxD(g),maxD(blank)),L=Math.max(g.length,blank.length);
  const at=x=>300+(x-blank.length/2)*500/L;
  outline(c,blank,at,d=>110-78*d/D,'#d3bea7');
  const length=blank.length*(1-f)+g.length*f;
  outline(c,g,x=>300+(x/g.length-.5)*500*length/L,d=>110-78*d/D*(g.length/length)**(g.block?1:.5),'#759e8d');
  c.fillStyle=dark;c.fillText('L '+fmt(blank.length,2)+' → '+fmt(g.length,2)+' mm',12,23);
}
export function pathView(canvas,part,r,op,f){
  const c=canvas.getContext('2d');
  c.save();c.fillStyle='#eef1e9';c.fillRect(0,0,600,216);
  c.fillStyle=dark;c.font='19px system-ui, sans-serif';
  if(r.paths)toolpath(c,part.actual,r,op.type,f);
  else if(cuts.includes(op.type))turning(c,part,r,op,f);
  else if(r.trace&&op.type!=='weld')thermal(c,r,f);
  else forming(c,part,r,op.type,f);
  c.restore();
}
