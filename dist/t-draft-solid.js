// Orthographic z buffer. The pick buffer uses the very same triangles as the
// displayed body, including the inner wall, end faces and exposed shoulders.
import {geometryMesh,cross,difference,dot} from './tech-geometry-mesh.js';
import {sectionAt} from './t-draft-paper.js';
import {degrees} from './t-draft-engine.js';
import {el,tag,clamp} from './t-draft-ui.js';

export function meshFaces(g){
  const {vertices,faces}=geometryMesh(g,80);
  const strips=faces.map(([a,b,c])=>{
    const A=vertices[a],B=vertices[b],C=vertices[c];
    const norm=cross(difference(B,A),difference(C,A));
    const normal=norm.map(v=>v/Math.hypot(...norm));
    const x=(A[0]+B[0]+C[0])/3;
    let i=g.sections.findIndex(s=>x<s.x1-1e-8);
    if(i<0)i=g.sections.length-1;
    const s=g.sections[i];
    const r=Math.hypot(A[1],A[2])+Math.hypot(B[1],B[2])+Math.hypot(C[1],C[2]);
    const u=(x-s.x0)/(s.x1-s.x0);
    const threshold=(s.d0+s.b0+(s.d1+s.b1-s.d0-s.b0)*u)*.75;
    const end=Math.abs(normal[0])>1-1e-10;
    let bore=!end&&r<threshold;
    if(end&&i>0&&Math.abs(x-s.x0)<1e-8){
      const previous=g.sections[i-1];
      bore=r<=Math.max(s.b0,previous.b1)*1.5+1e-7;
      if(bore&&!s.b0)i--;
    }
    return {a,b,c,normal,id:2*i+(bore?1:0)};
  });
  return {vertices,strips};
}
export const keyOf=id=>(id%2?'i':'f')+Math.floor(id/2);
export function axes(yaw,pitch){
  const a=yaw*degrees,b=pitch*degrees;
  const x=[Math.cos(a),-Math.sin(a),0];
  const z=[-Math.sin(a)*Math.cos(b),-Math.cos(a)*Math.cos(b),Math.sin(b)];
  return [x,cross(z,x),z];
}
export function picture(mesh,g,width,height,yaw,pitch,focus,zoom=1){
  const [right,up,toward]=axes(yaw,pitch);
  const pixels=new Uint8ClampedArray(width*height*4);
  const pick=new Int16Array(width*height).fill(-1);
  const Z=new Float64Array(width*height).fill(-Infinity);
  const D=Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  const extent=axis=>Math.abs(axis[0])*g.length+Math.hypot(axis[1],axis[2])*D;
  const k=.86*Math.min(width/extent(right),height/extent(up))*zoom;
  const project=p=>{
    const q=[p[0]-g.length/2,p[1],p[2]];
    return [width/2+k*dot(q,right),height/2-k*dot(q,up),dot(q,toward)];
  };
  const pts=mesh.vertices.map(project);
  for(const {a,b,c,id,normal} of mesh.strips){
    const A=pts[a],B=pts[b],C=pts[c],u=difference(B,A),v=difference(C,A);
    const det=u[0]*v[1]-u[1]*v[0];
    if(Math.abs(det)<1e-12)continue;
    const xb=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),xe=Math.min(width-1,Math.ceil(Math.max(A[0],B[0],C[0])));
    const yb=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),ye=Math.min(height-1,Math.ceil(Math.max(A[1],B[1],C[1])));
    const l=dot(normal,up)*.68+dot(normal,toward)*.67-dot(normal,right)*.29;
    const shade=(.53+.39*l+.14*Math.pow(Math.max(0,l),15))*(id%2?.83:1);
    const base=focus===keyOf(id)?[113,192,159]:[203,213,211];
    const [r,green,blue]=base.map(v=>Math.round(v*shade));
    for(let y=yb;y<=ye;y++){
      const dy=y+.5-A[1];
      for(let x=xb;x<=xe;x++){
        const dx=x+.5-A[0],f=(dx*v[1]-dy*v[0])/det,h=(dy*u[0]-dx*u[1])/det;
        if(f< -1e-8||h< -1e-8||f+h>1.00000001)continue;
        const j=y*width+x,z=A[2]+f*u[2]+h*v[2];
        if(z<Z[j])continue;
        Z[j]=z;pick[j]=id;
        pixels[j*4]=r;pixels[j*4+1]=green;pixels[j*4+2]=blue;pixels[j*4+3]=255;
      }
    }
  }
  for(let y=1;y<height-1;y++)for(let x=1,i=y*width+1;x<width-1;x++,i++){
    if(pick[i]>=0&&(pick[i]!==pick[i+1]||pick[i]!==pick[i+width])){
      pixels[i*4]=35;pixels[i*4+1]=71;pixels[i*4+2]=63;
    }
  }
  return {pixels,pick,project,k};
}

export function solid(host,ctx,onSelect){
  const canvas=tag(el(host,'canvas','','dr-solid'),'solid');
  const t=ctx.t;
  canvas.tabIndex=0;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',t('三维工件。方向键转动，回车选中下一表面，Home 复位。','3D workpiece. Arrows rotate. Enter selects the next surface. Home resets.'));
  const c=canvas.getContext('2d');
  let yaw=33,pitch=19,g,mesh,focus,station,pick,zoom=1,frame=0;
  function paint(){
    frame=0;
    if(!g||ctx.signal.aborted)return;
    const factor=Math.max(1.5,Math.min(devicePixelRatio,2));
    const w=canvas.width=Math.max(100,Math.min(1200,Math.round(canvas.clientWidth*factor)));
    const h=canvas.height=Math.max(100,Math.min(900,Math.round(canvas.clientHeight*factor)));
    const p=picture(mesh,g,w,h,yaw,pitch,focus,zoom);
    pick=p.pick;c.putImageData(new ImageData(p.pixels,w,h),0,0);
    const D=Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
    const cut=sectionAt(g,station);
    function stroke(points,color,width,fill){
      c.beginPath();
      for(const [i,q] of points.entries()){
        const [x,y]=p.project(q);
        if(!i)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.strokeStyle=color;c.lineWidth=width*factor;
      if(fill){c.fillStyle=fill;c.fill()}
      c.stroke();
    }
    const ring=(x,r)=>Array.from({length:101},(_,i)=>[x,r*Math.cos(i*Math.PI/50),r*Math.sin(i*Math.PI/50)]);
    const ext=D*.57;
    stroke([[station,-ext,-ext],[station,ext,-ext],[station,ext,ext],[station,-ext,ext],
      [station,-ext,-ext]],'#9d532fa6',.8,'#c6814821');
    for(const r of [cut.d/2,cut.b/2])if(r)stroke(ring(station,r),'#974220',1.35);
    const i=Number(focus?.slice(1)),s=g.sections[i],bore=focus?.startsWith('i');
    if(s){
      c.setLineDash([3*factor,2*factor]);
      for(const j of [0,1])stroke(ring(s['x'+j],s[(bore?'b':'d')+j]/2),'#004e37',1.2);
      c.setLineDash([]);
    }
    canvas.dataset.station=String(station);
    canvas.dataset.faceId=focus??'';
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
  const observer=new ResizeObserver(schedule);observer.observe(canvas);
  let drag=null;
  function reset(){yaw=33;pitch=19;zoom=1;schedule()}
  function turn(y,p){yaw=(y+360)%360;pitch=clamp(p,-89,89);schedule()}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>3){drag.moved=true;turn(drag.yaw+dx*.55,drag.pitch+dy*.5)}
  };
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const box=canvas.getBoundingClientRect();
    const id=pick?.[Math.floor((e.clientY-box.top)*canvas.height/box.height)*canvas.width+
      Math.floor((e.clientX-box.left)*canvas.width/box.width)];
    if(!drag.moved&&id>=0)onSelect(keyOf(id));
    drag=null;
  };
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(e.key==='Enter'){
      const faces=g.sections.flatMap((s,i)=>s.b0+s.b1?['f'+i,'i'+i]:['f'+i]);
      onSelect(faces[(faces.indexOf(focus)+1)%faces.length]);
    }else if(e.key==='Home')reset();
    else if(e.key==='+'||e.key==='-'){zoom=clamp(zoom*(e.key==='+'?1.2:1/1.2),.5,4);schedule()}
    else if(e.key.startsWith('Arrow'))turn(yaw+(e.key==='ArrowRight'?8:e.key==='ArrowLeft'?-8:0),
      pitch+(e.key==='ArrowUp'?8:e.key==='ArrowDown'?-8:0));
    else return;
    e.preventDefault();
  };
  const close=()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame)};
  ctx.signal.addEventListener('abort',close,{once:true});
  return {reset,close,update(body,key,location){
    if(g!==body){mesh=meshFaces(body);g=body}
    focus=key;station=location;schedule();
  }};
}
