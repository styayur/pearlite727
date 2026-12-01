import { clamp } from './bench-mesh.js';

const grain = new Float32Array(256*128);
let noise = 12727;
function sampleNoise() {
  noise=(Math.imul(noise,1664525)+1013904223)>>>0;
  return noise/4294967296-.5;
}
for(let y=0;y<128;y++) {
  let streak=sampleNoise();
  for(let x=0;x<256;x++) {
    streak=.91*streak+.09*sampleNoise();
    grain[y*256+x]=streak*19+sampleNoise()*3.2;
  }
}
const band = new Float32Array(512);
for(let i=0;i<band.length;i++) {
  const t=i/512;
  band[i]=10*Math.cos(2*Math.PI*t)+8*Math.exp(-((t-.62)**2)/.012);
}

function sampleAtlas(atlas,u,v,start,span) {
  const x=clamp(Math.floor((start+u*span)*atlas.width),0,atlas.width-1);
  const y=clamp(Math.floor(v*atlas.height),0,atlas.height-1);
  return y*atlas.width+x;
}

function studioLight(nx,ny,nz,eye) {
  const facing=nx*eye[0]+ny*eye[1]+nz*eye[2];
  const light=clamp(-.41*nx+.85*ny+.33*nz,0,1);
  const reflectionY=2*facing*ny-eye[1], reflectionX=2*facing*nx-eye[0];
  const sheen=38*Math.exp(-((reflectionY-.7)**2)/.095)+18*Math.exp(-((reflectionX+.54)**2)/.05);
  const diffuse=.44+.49*light+.09*Math.max(0,-nx)+.05*(1-facing);
  return {light,sheen,diffuse};
}

export function makeRaster(canvas) {
  const layer=canvas.ownerDocument.createElement('canvas');
  const ctx=layer.getContext('2d');
  let width=0,height=0,depth,owners,image,triangles=[];
  function begin(w,h) {
    if(w!==width || h!==height) {
      width=layer.width=w; height=layer.height=h;
      depth=new Float32Array(w*h); owners=new Uint32Array(w*h);
      image=ctx.createImageData(w,h);
    } else image.data.fill(0);
    depth.fill(-Infinity); owners.fill(0); triangles=[];
  }

  // Orthographic projection makes all interpolants affine. The same depth-tested
  // triangle and barycentric coordinates resolve a visible pixel and its hit.
  function paint(body,project,eye,hover) {
    const {item,mesh,atlas,color,world,temperature}=body;
    const [length,tall,wide]=item.size;
    const start=item.domain?.[0]??0, span=(item.domain?.[1]??1)-start;
    const hot=clamp((temperature-480)/850,0,1);
    const selected=hover?.id===body.id && (!hover.part || hover.part===body.part);
    const points=new Map();
    const origin=world(0,0,0);
    function vertex(p) {
      let result=points.get(p);
      if(!result) {
        const xyz=world(...p);
        result={xyz, screen:project(...xyz), local:p};
        if(p.normal) {
          const n=world(...p.normal);
          result.light=studioLight(n[0]-origin[0],n[1]-origin[1],n[2]-origin[2],eye);
        }
        points.set(p,result);
      }
      return result;
    }
    const seed=String(item.seed).split('').reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0);
    for(const face of mesh) {
      const [a,b,c]=face.points.map(vertex);
      const [ax,ay,az]=a.screen, [bx,by,bz]=b.screen, [cx,cy,cz]=c.screen;
      const dx1=bx-ax,dy1=by-ay,dx2=cx-ax,dy2=cy-ay;
      const det=dx1*dy2-dx2*dy1;
      if(det>=-.00001) continue;
      const left=clamp(Math.ceil(Math.min(ax,bx,cx)-.5),0,width);
      const right=clamp(Math.floor(Math.max(ax,bx,cx)-.5),-1,width-1);
      const top=clamp(Math.ceil(Math.min(ay,by,cy)-.5),0,height);
      const bottom=clamp(Math.floor(Math.max(ay,by,cy)-.5),-1,height-1);
      if(left>right || top>bottom) continue;
      const ex=b.xyz[0]-a.xyz[0], ey=b.xyz[1]-a.xyz[1], ez=b.xyz[2]-a.xyz[2];
      const fx=c.xyz[0]-a.xyz[0], fy=c.xyz[1]-a.xyz[1], fz=c.xyz[2]-a.xyz[2];
      let nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx;
      const norm=Math.hypot(nx,ny,nz);
      nx/=norm; ny/=norm; nz/=norm;
      const curved=face.side==='top' && a.light && b.light && c.light;
      const {light,sheen,diffuse}=curved ? a.light : studioLight(nx,ny,nz,eye);
      const di=curved ? b.light.diffuse-diffuse : 0, dj=curved ? c.light.diffuse-diffuse : 0;
      const si=curved ? b.light.sheen-sheen : 0, sj=curved ? c.light.sheen-sheen : 0;
      const glow=selected && !hover.feature ? 10 : 0;
      const red=color[0]*diffuse+sheen+glow;
      const green=color[1]*diffuse+sheen+glow;
      const blue=color[2]*diffuse+sheen*1.05+glow;
      const side=face.side, end=side==='end', wall=end || side==='side';
      const spanA=end?wide:length, spanB=wall?tall:wide;
      const aCol=end?2:0, bCol=wall?1:2;
      const ua=a.local[aCol]/spanA+.5, va=a.local[bCol]/spanB+.5;
      const ub=(b.local[aCol]-a.local[aCol])/spanA, uc=(c.local[aCol]-a.local[aCol])/spanA;
      const vb=(b.local[bCol]-a.local[bCol])/spanB, vc=(c.local[bCol]-a.local[bCol])/spanB;
      const ix=dy2/det, iy=-dx2/det, jx=-dy1/det, jy=dx1/det;
      const rowU=ub*ix+uc*jx,rowV=vb*ix+vc*jx;
      const label=triangles.push({body,side,a:a.local,b:b.local,c:c.local,ax,ay,ix,iy,jx,jy});
      const exposed=side==='section' && atlas;
      const data=image.data;
      for(let y=top;y<=bottom;y++) {
        let i=(left+.5-ax)*ix+(y+.5-ay)*iy, j=(left+.5-ax)*jx+(y+.5-ay)*jy;
        let u=ua+i*ub+j*uc,v=va+i*vb+j*vc;
        for(let x=left;x<=right;x++,i+=ix,j+=jx,u+=rowU,v+=rowV) {
          if(i<-.000001 || j<-.000001 || i+j>1.000001) continue;
          const z=az+i*(bz-az)+j*(cz-az), p=y*width+x;
          if(z<depth[p]) continue;
          depth[p]=z; owners[p]=label;
          const k=p*4;
          if(exposed) {
            const idx=sampleAtlas(atlas,u,v,start,span);
            const lift=selected && hover.feature && atlas.features[atlas.labels[idx]]?.id===hover.feature ? 26 : glow;
            data[k]=atlas.pixels[3*idx]*(.82+.22*light)+lift;
            data[k+1]=atlas.pixels[3*idx+1]*(.82+.22*light)+lift;
            data[k+2]=atlas.pixels[3*idx+2]*(.82+.22*light)+lift;
          } else {
            const grainX=(Math.floor(u*spanA*15)+seed)&255, grainY=(Math.floor(v*spanB*89)+seed)&127;
            const dEdge=Math.min(u*spanA,(1-u)*spanA,v*spanB,(1-v)*spanB);
            const glint=19*Math.max(0,1-dEdge/.045);
            const extraDiffuse=i*di+j*dj;
            const finish=grain[grainY*256+grainX]+band[Math.floor((u*.43+v*.32)*512)&511]+glint+i*si+j*sj;
            data[k]=(red+color[0]*extraDiffuse+finish)*(1-.82*hot)+hot*255;
            data[k+1]=(green+color[1]*extraDiffuse+finish)*(1-.85*hot)+hot*hot*143;
            data[k+2]=(blue+color[2]*extraDiffuse+finish)*(1-.92*hot)+hot**3*37;
          }
          data[k+3]=255;
        }
      }
    }
  }
  function hit(x,y) {
    const pixelX=Math.floor(x),pixelY=Math.floor(y);
    if(pixelX<0 || pixelX>=width || pixelY<0 || pixelY>=height) return null;
    const tri=triangles[owners[pixelY*width+pixelX]-1];
    if(!tri) return null;
    const {a,b,c,body,side}=tri;
    const dx=pixelX+.5-tri.ax,dy=pixelY+.5-tri.ay;
    const i=dx*tri.ix+dy*tri.iy, j=dx*tri.jx+dy*tri.jy;
    const coordinate=axis=>a[axis]+i*(b[axis]-a[axis])+j*(c[axis]-a[axis]);
    const u=clamp(coordinate(0)/body.item.size[0]+.5,0,1);
    const v=clamp(coordinate(2)/body.item.size[2]+.5,0,1);
    const result={id:body.id,part:body.part,u,v,surface:side==='end'?'side':side};
    if(side==='section' && body.atlas) {
      const atlas=body.atlas, start=body.item.domain?.[0]??0, span=(body.item.domain?.[1]??1)-start;
      const label=atlas.labels[sampleAtlas(atlas,u,v,start,span)];
      if(atlas.features[label]) result.feature=atlas.features[label].id;
    }
    return result;
  }
  function composite(context,w,h) {
    ctx.putImageData(image,0,0);
    context.drawImage(layer,0,0,w,h);
  }
  function dispose() {
    width=height=0;layer.width=layer.height=1;
    depth=owners=image=null;triangles=[];
  }
  return {begin,paint,composite,hit,dispose};
}
