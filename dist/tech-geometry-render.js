// Opaque orthographic rasterizer. Local z-buffer keeps bores and hidden
// contours correct on machines without WebGL; no painter's-order sorting.
import {sections,envelope} from './tech-geometry-drawing.js';
import {diameter} from './tech-geometry.js';
const fmt=x=>String(+x.toFixed(3));
const axes=(a,b)=>{
  const c=Math.cos(a),s=Math.sin(a),v=Math.sin(b),u=Math.cos(b);
  return [[c,s,0],[-s*v,c*v,u],[s*u,-c*u,v]];
};
function line(ctx,x,y,u,v,color='#50645b',weight=1,dash=[]){
  ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.setLineDash(dash);
  ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();ctx.setLineDash([]);
}
function fill(ctx,text,x,y,align='center',color='#28483f'){
  ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(text,x,y);
}
function label(ctx,x,y,u,v,text){
  line(ctx,x,y,u,v);
  line(ctx,x-3,y-3,x+3,y+3);line(ctx,u-3,v-3,u+3,v+3);
  const X=(x+u)/2,Y=(y+v)/2,w=ctx.measureText(text).width;
  ctx.fillStyle='#f7faf6';ctx.fillRect(X-w/2-4,Y-9,w+8,18);
  fill(ctx,text,X,Y);
}
function section(ctx,g,style,W,H,S,X,Y){
  const paths=sections(g);
  ctx.save();ctx.translate(X,Y);ctx.scale(S,-S);ctx.translate(-g.length/2,0);
  ctx.beginPath();
  for(const points of paths){
    ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.closePath();
  }
  if(style==='design'){
    ctx.strokeStyle='#ac512c';ctx.lineWidth=1.5/S;ctx.setLineDash([5/S,3/S]);ctx.stroke();
  }else{
    ctx.fillStyle='#e0ece5';ctx.fill('evenodd');ctx.strokeStyle='#2a4b42';ctx.lineWidth=1.4/S;ctx.stroke();
    ctx.clip('evenodd');ctx.setTransform(ctx.__dpr,0,0,ctx.__dpr,0,0);
    for(let x=-H;x<W;x+=9)line(ctx,x,H,x+H,0,'#92a89b',.8);
  }
  ctx.restore();
}
function paint(ctx,mesh,W,H,D,originX,originY,scale,axes,length,metal){
  const {vertices,faces}=mesh,w=Math.round(W*D),h=Math.round(H*D);
  const point=mesh.screen??=new Float64Array(3*vertices.length);
  const [ex,ey,ez]=axes;
  for(let j=0,k=0;j<vertices.length;j++){
    const p=vertices[j],x=p[0]-length/2,y=p[1],z=p[2];
    point[k++]=D*(originX+scale*(x*ex[0]+y*ex[1]+z*ex[2]));
    point[k++]=D*(originY-scale*(x*ey[0]+y*ey[1]+z*ey[2]));
    point[k++]=D*scale*(x*ez[0]+y*ez[1]+z*ez[2]);
  }
  const buffer=ctx.getImageData(0,0,w,h),rgba=buffer.data;
  let depth=mesh.depth;
  if(!depth||depth.length!==w*h)depth=mesh.depth=new Float32Array(w*h);
  depth.fill(-Infinity);
  const bronze=['copper','bronze','brass'].includes(metal);
  for(let n=0;n<faces.length;n++){
    const f=faces[n],i=3*f[0],j=3*f[1],k=3*f[2];
    const ax=point[i],ay=point[i+1],az=point[i+2];
    const bx=point[j],by=point[j+1],cx=point[k],cy=point[k+1];
    const u=bx-ax,v=by-ay,p=cx-ax,q=cy-ay;
    const det=u*q-v*p;
    if(det>=-1e-8)continue;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
    if(x1<x0||y1<y0)continue;
    const bz=point[j+2]-az,cz=point[k+2]-az;
    const zx=(bz*q-v*cz)/det,zy=(u*cz-bz*p)/det;
    const magnitude=Math.sqrt(zx*zx+zy*zy+1);
    const lambert=Math.max(0,(.32*zx+.72*zy+.61)/magnitude);
    const glint=Math.max(0,(.18*zx+.42*zy+.89)/magnitude)**25;
    const c=62+119*lambert+56*glint;
    const red=bronze?c*1.13+9:c*.92,green=bronze?c*.82:c+8,blue=bronze?c*.57:c*1.02+12;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const dx=x-ax,dy=y-ay;
      const a=dx*q-dy*p,b=u*dy-v*dx;
      if(a>1e-7||b>1e-7||a+b<det-1e-7)continue;
      const pos=y*w+x,z=az+zx*dx+zy*dy;
      if(z<=depth[pos])continue;
      depth[pos]=z;
      const t=4*pos;
      rgba[t]=red;rgba[t+1]=green;rgba[t+2]=blue;rgba[t+3]=255;
    }
  }
  for(let i=w+1;i<depth.length-w-1;i++){
    const z=depth[i];
    if(z!==-Infinity&&z-Math.min(depth[i-1],depth[i+1],depth[i-w],depth[i+w])>Math.max(5*D,scale*D*2)){
      const p=i*4;rgba[p]=42;rgba[p+1]=63;rgba[p+2]=59;
    }
  }
  ctx.putImageData(buffer,0,0);
}
export function renderSolid(canvas,mesh,g,state,metal,other,dragging){
  const W=canvas.clientWidth,H=canvas.clientHeight;
  if(W<2||H<2)return;
  const D=Math.min(Math.max(devicePixelRatio||1,1.5),dragging?1:2,Math.sqrt((dragging?400000:1800000)/(W*H)));
  const w=Math.round(W*D),h=Math.round(H*D);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.__dpr=D;ctx.setTransform(D,0,0,D,0,0);
  ctx.fillStyle='#f7faf6';ctx.fillRect(0,0,W,H);
  const {view,angle,elevation,zoom,panX,panY}=state;
  const [a,b]=view==='iso'?[angle,elevation]:view==='side'?[Math.PI/2,0]:view==='top'?[0,Math.PI/2]:[0,0];
  const triad=axes(a,b),{width:B,height:T,length:L,centreZ}=envelope(g);
  let dx=B,dy=T;
  if(view!=='side'){
    dx=Math.abs(Math.cos(a))*L+Math.abs(Math.sin(a))*B;
    dy=Math.abs(Math.sin(a)*Math.sin(b))*L+Math.abs(Math.cos(a)*Math.sin(b))*B+Math.abs(Math.cos(b))*T;
  }
  if(view==='iso'&&!g.block){
    dx=Math.abs(triad[0][0])*L+Math.hypot(triad[0][1],triad[0][2])*B;
    dy=Math.abs(triad[1][0])*L+Math.hypot(triad[1][1],triad[1][2])*B;
  }
  const compact=view==='iso'&&W<485;
  const frameLength=other?Math.max(L,other.length):dx;
  const frameHeight=other?Math.max(T,envelope(other).height):dy;
  const S=zoom*Math.min((W-54)/frameLength,(H-(compact?59:view==='iso'?40:67))/frameHeight);
  const X=W/2+panX-(frameLength-dx)*S/2,midY=H/2-(compact?18:4)+panY,Y=midY+centreZ*S*triad[1][2];
  const pitch=10**Math.floor(Math.log10(65/S))*S;
  const grid=pitch<18?pitch*5:pitch<34?pitch*2:pitch;
  for(let x=X%grid;x<W;x+=grid)line(ctx,x,0,x,H,'#e5ebe4');
  for(let y=Y%grid;y<H;y+=grid)line(ctx,0,y,W,y,'#e5ebe4');
  if(view==='section'){
    section(ctx,g,'actual',W,H,S,X,Y);
    if(other)section(ctx,other,'design',W,H,S,X+(other.length-L)*S/2,Y);
  }else paint(ctx,mesh,W,H,D,X,Y,S,triad,L,metal);
  ctx.font='13px system-ui,sans-serif';ctx.textBaseline='middle';
  if(view!=='iso'){
    const xr=dx*S/2,yr=dy*S/2;
    if(!g.block){
      line(ctx,X-xr-16,Y,X+xr+16,Y,'#8e4a2b',1,[9,4,2,4]);
      if(view==='side')line(ctx,X,Y-yr-16,X,Y+yr+16,'#8e4a2b',1,[9,4,2,4]);
    }
    if(view!=='side'){
      const x=X+(state.station-.5)*L*S;
      line(ctx,x,midY-yr-12,x,midY+yr+12,'#1c6350',1.3,[3,3]);
      const d=diameter(g,state.station*L);
      const text=g.block?'x '+fmt(state.station*L):'Ø '+fmt(d);
      fill(ctx,text,Math.max(42,Math.min(W-42,x)),midY-yr-18);
    }
    label(ctx,X-xr,midY+yr+19,X+xr,midY+yr+19,(view==='side'&&!g.block?'Ø ':'')+fmt(dx)+' mm');
  }else{
    for(const [i,name] of ['X','Y','Z'].entries()){
      const x=triad[0][i],y=-triad[1][i],color=['#8d482d','#205d49','#254d71'][i];
      const left=compact?26:39,base=H-(compact?21:37),r=compact?13:23;
      line(ctx,left,base,left+r*x,base+r*y,color,1.8);
      fill(ctx,name,left+(r+9)*x,base+(r+9)*y,'center',color);
    }
    fill(ctx,fmt(grid/S)+' mm',W-12,H-30,'right');
    line(ctx,W-12-grid,H-17,W-12,H-17,'#2a5246',1.5);
    for(const x of [W-12-grid,W-12])line(ctx,x,H-20,x,H-14);
  }
}
