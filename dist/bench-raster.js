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

function sampleAtlas(atlas,u,v) {
  const x=clamp(Math.floor(u*atlas.width),0,atlas.width-1);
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
  let width=0,height=0,depth,owners,behind,image,triangles=[];
  const bounds=new Map();
  let thermalCache=null, coefficients=null, staticCache=null;
  let dirtyLeft=0,dirtyTop=0,dirtyRight=-1,dirtyBottom=-1;
  function begin(w,h,hasHeld=true,captureThermal=false) {
    if(w!==width || h!==height) {
      width=layer.width=w; height=layer.height=h;
      depth=new Float32Array(w*h); owners=new Uint32Array(w*h); behind=null;
      image=ctx.createImageData(w,h);
    } else image.data.fill(0);
    if(!hasHeld)behind=null;
    depth.fill(-Infinity);owners.fill(0);triangles=[];
    bounds.clear();dirtyLeft=w;dirtyTop=h;dirtyRight=dirtyBottom=-1;
    thermalCache=null;
    staticCache=null;
    coefficients=captureThermal ? new Float32Array(w*h*5) : null;
  }

  // Orthographic projection makes all interpolants affine. The same depth-tested
  // triangle and barycentric coordinates resolve a visible pixel and its hit.
  function paint(body,project,eye,hover) {
    const {item,mesh,atlas,color,world,temperature}=body;
    const [length,tall,wide]=item.size;
    // Held bodies paint last. Remember the winning non-held triangle on
    // covered pixels, including cases where two held parts cover each other.
    if(body.held && !behind)behind=new Uint32Array(width*height);
    const fluid=1-(item.thermal?.solidFraction??1);
    const hot=clamp((temperature-480)/850,0,1);
    const rGain=1-.82*hot,gGain=1-.85*hot,bGain=1-.92*hot;
    const emitR=hot*255,emitG=hot*hot*143,emitB=hot**3*37;
    const selected=hover?.id===body.id && (!hover.part || hover.part===body.part);
    const points=new Map();
    const origin=world(0,0,0);
    function vertex(p) {
      let result=points.get(p);
      if(!result) {
        const xyz=world(...p);
        result={xyz, screen:project(...xyz), local:p,reference:p.reference??p};
        if(p.normal) {
          const n=world(...p.normal);
          result.light=studioLight(n[0]-origin[0],n[1]-origin[1],n[2]-origin[2],eye);
        }
        points.set(p,result);
      }
      return result;
    }
    const opacity=body.opacity??1;
    let extent=bounds.get(body.id);
    if(!extent){extent=[width,height,-1,-1];bounds.set(body.id,extent)}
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
      dirtyLeft=Math.min(left,dirtyLeft);dirtyRight=Math.max(right,dirtyRight);
      dirtyTop=Math.min(top,dirtyTop);dirtyBottom=Math.max(bottom,dirtyBottom);
      extent[0]=Math.min(left,extent[0]);extent[1]=Math.min(top,extent[1]);
      extent[2]=Math.max(right,extent[2]);extent[3]=Math.max(bottom,extent[3]);
      const ex=b.xyz[0]-a.xyz[0], ey=b.xyz[1]-a.xyz[1], ez=b.xyz[2]-a.xyz[2];
      const fx=c.xyz[0]-a.xyz[0], fy=c.xyz[1]-a.xyz[1], fz=c.xyz[2]-a.xyz[2];
      let nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx;
      const norm=Math.hypot(nx,ny,nz);
      nx/=norm; ny/=norm; nz/=norm;
      const curved=face.side==='top' && a.light && b.light && c.light;
      const shade=curved ? a.light : studioLight(nx,ny,nz,eye);
      const {light,diffuse}=shade, polish=(1+.65*fluid)*(1-.25*hot), sheen=shade.sheen*polish;
      const di=curved ? b.light.diffuse-diffuse : 0, dj=curved ? c.light.diffuse-diffuse : 0;
      const si=curved ? (b.light.sheen-shade.sheen)*polish : 0, sj=curved ? (c.light.sheen-shade.sheen)*polish : 0;
      const glow=selected && !hover.feature ? 10 : 0;
      const red=color[0]*diffuse+sheen+glow;
      const green=color[1]*diffuse+sheen+glow;
      const blue=color[2]*diffuse+sheen*1.05+glow;
      const side=face.side, end=side==='end', wall=end || side==='side';
      const spanA=end?wide:length, spanB=wall?tall:wide;
      const aCol=end?2:0, bCol=wall?1:2;
      const ua=a.reference[aCol]/spanA+.5, va=a.reference[bCol]/spanB+.5;
      const ub=(b.reference[aCol]-a.reference[aCol])/spanA, uc=(c.reference[aCol]-a.reference[aCol])/spanA;
      const vb=(b.reference[bCol]-a.reference[bCol])/spanB, vc=(c.reference[bCol]-a.reference[bCol])/spanB;
      const ix=dy2/det, iy=-dx2/det, jx=-dy1/det, jy=dx1/det;
      const rowU=ub*ix+uc*jx,rowV=vb*ix+vc*jx;
      const label=triangles.push({body,side,a:a.local,b:b.local,c:c.local,ax,ay,ix,iy,jx,jy,normal:[nx,ny,nz]});
      const exposed=side==='section' && atlas;
      const data=image.data;
      for(let y=top;y<=bottom;y++) {
        let i=(left+.5-ax)*ix+(y+.5-ay)*iy, j=(left+.5-ax)*jx+(y+.5-ay)*jy;
        let u=ua+i*ub+j*uc,v=va+i*vb+j*vc;
        for(let x=left;x<=right;x++,i+=ix,j+=jx,u+=rowU,v+=rowV) {
          if(i<-.000001 || j<-.000001 || i+j>1.000001) continue;
          const z=az+i*(bz-az)+j*(cz-az), p=y*width+x;
          if(z<depth[p]) continue;
          if(opacity<=0)continue;
          if(body.held && !triangles[owners[p]-1]?.body.held)behind[p]=owners[p];
          depth[p]=z; owners[p]=label;
          const k=p*4;
          const blend=opacity<1 && data[k+3]>0;
          const previousR=blend?data[k]:0,previousG=blend?data[k+1]:0,previousB=blend?data[k+2]:0;
          if(exposed) {
            const idx=sampleAtlas(atlas,u,v);
            const lift=selected && hover.feature && atlas.features[atlas.labels[idx]]?.id===hover.feature ? 26 : glow;
            data[k]=atlas.pixels[3*idx]*(.82+.22*light)+lift;
            data[k+1]=atlas.pixels[3*idx+1]*(.82+.22*light)+lift;
            data[k+2]=atlas.pixels[3*idx+2]*(.82+.22*light)+lift;
          } else {
            const grainX=(Math.floor(u*spanA*15)+seed)&255, grainY=(Math.floor(v*spanB*89)+seed)&127;
            const dEdge=Math.min(u*spanA,(1-u)*spanA,v*spanB,(1-v)*spanB);
            const glint=19*Math.max(0,1-dEdge/.045);
            const extraDiffuse=i*di+j*dj;
            const texture=grain[grainY*256+grainX]+band[Math.floor((u*.43+v*.32)*512)&511];
            const finish=texture*(1-.88*fluid)+glint+i*si+j*sj;
            if(coefficients) {
              const at=p*5, extraSheen=curved ? i*(b.light.sheen-shade.sheen)+j*(c.light.sheen-shade.sheen) : 0;
              coefficients[at]=diffuse+extraDiffuse;
              coefficients[at+1]=shade.sheen+extraSheen;
              coefficients[at+2]=shade.sheen*1.05+extraSheen;
              coefficients[at+3]=texture;
              coefficients[at+4]=glint+glow;
            }
            data[k]=(red+color[0]*extraDiffuse+finish)*rGain+emitR;
            data[k+1]=(green+color[1]*extraDiffuse+finish)*gGain+emitG;
            data[k+2]=(blue+color[2]*extraDiffuse+finish)*bGain+emitB;
          }
          if(blend) {
            data[k]=previousR+(data[k]-previousR)*opacity;
            data[k+1]=previousG+(data[k+1]-previousG)*opacity;
            data[k+2]=previousB+(data[k+2]-previousB)*opacity;
          }
          data[k+3]=blend ? 255 : opacity*255;
        }
      }
    }
  }
  // Cache only settled opaque scenes. Temperature and liquid fraction change
  // the shader, while depth, picking, grain sampling and lighting stay valid.
  function remember(bodies,key) {
    if(!key || !coefficients)return;
    const index=new Map(bodies.map((b,i)=>[b.item.id,i])),pixels=bodies.map(()=>[]);
    for(let p=0;p<owners.length;p++) {
      const triangle=triangles[owners[p]-1];
      if(triangle && !(triangle.side==='section' && triangle.body.atlas))
        pixels[index.get(triangle.body.item.id)].push(p);
    }
    thermalCache={key,shapes:bodies.map(b=>[b.mesh,b.atlas]),
      regions:pixels.map(p=>new Uint32Array(p)),
      states:bodies.map(b=>[b.temperature,b.item.thermal?.solidFraction])};
  }
  function reuse(bodies,key) {
    if(!key || thermalCache?.key!==key || bodies.some((b,i)=>
      thermalCache.shapes[i]?.[0]!==b.mesh || thermalCache.shapes[i]?.[1]!==b.atlas))return false;
    const index=new Map(bodies.map(b=>[b.item.id,b])),data=image.data;
    for(const triangle of triangles)triangle.body=index.get(triangle.body.item.id);
    for(let i=0;i<bodies.length;i++) {
      const b=bodies[i],state=[b.temperature,b.item.thermal?.solidFraction];
      if(state.every((v,j)=>v===thermalCache.states[i][j]))continue;
      thermalCache.states[i]=state;
      const fluid=1-(state[1]??1),hot=clamp((state[0]-480)/850,0,1);
      const polish=(1+.65*fluid)*(1-.25*hot),finishGain=1-.88*fluid;
      const rGain=1-.82*hot,gGain=1-.85*hot,bGain=1-.92*hot;
      const emitR=hot*255,emitG=hot*hot*143,emitB=hot**3*37;
      for(const p of thermalCache.regions[i]) {
        const c=p*5,k=p*4,diffuse=coefficients[c];
        const finish=coefficients[c+3]*finishGain+coefficients[c+4];
        const sheen=coefficients[c+1]*polish;
        data[k]=(b.color[0]*diffuse+sheen+finish)*rGain+emitR;
        data[k+1]=(b.color[1]*diffuse+sheen+finish)*gGain+emitG;
        data[k+2]=(b.color[2]*diffuse+coefficients[c+2]*polish+finish)*bGain+emitB;
      }
    }
    return true;
  }
  // Preserve the opaque settled prefix of a moving scene. Restoring depth and
  // triangle owners keeps dynamic occlusion and held-tool pick-through exact.
  function rememberStatic(bodies,key) {
    staticCache={key,shapes:bodies.map(b=>[b.mesh,b.atlas]),
      pixels:image.data.slice(),depth:depth.slice(),owners:owners.slice(),
      triangles:triangles.slice(),bounds:[...bounds].map(([id,box])=>[id,[...box]]),
      dirty:[dirtyLeft,dirtyTop,dirtyRight,dirtyBottom]};
  }
  function reuseStatic(bodies,key) {
    if(!key || staticCache?.key!==key || bodies.some((b,i)=>
      staticCache.shapes[i]?.[0]!==b.mesh || staticCache.shapes[i]?.[1]!==b.atlas))return false;
    image.data.set(staticCache.pixels);depth.set(staticCache.depth);owners.set(staticCache.owners);
    triangles=staticCache.triangles.slice();
    const index=new Map(bodies.map(b=>[b.item.id,b]));
    for(const triangle of triangles)triangle.body=index.get(triangle.body.item.id);
    bounds.clear();
    for(const [id,box] of staticCache.bounds)bounds.set(id,[...box]);
    [dirtyLeft,dirtyTop,dirtyRight,dirtyBottom]=staticCache.dirty;
    behind=null;thermalCache=coefficients=null;
    return true;
  }
  function hit(x,y,skipHeld=false) {
    const pixelX=Math.floor(x),pixelY=Math.floor(y);
    if(pixelX<0 || pixelX>=width || pixelY<0 || pixelY>=height) return null;
    const p=pixelY*width+pixelX;
    let tri=triangles[owners[p]-1];
    if(skipHeld && tri?.body.held)tri=triangles[behind[p]-1];
    if(!tri || tri.body.opacity<1) return null;
    const {a,b,c,body,side}=tri;
    const dx=pixelX+.5-tri.ax,dy=pixelY+.5-tri.ay;
    const i=dx*tri.ix+dy*tri.iy, j=dx*tri.jx+dy*tri.jy;
    const coordinate=axis=>a[axis]+i*(b[axis]-a[axis])+j*(c[axis]-a[axis]);
    const size=body.displaySize??body.item.size;
    const reference=axis=>{
      const first=a.reference??a,second=b.reference??b,third=c.reference??c;
      return first[axis]+i*(second[axis]-first[axis])+j*(third[axis]-first[axis]);
    };
    const point=[0,1,2].map(axis=>clamp(reference(axis)/size[axis]+.5,0,1));
    const [u,,v]=point;
    const result={id:body.id,part:body.part,u,v,worldPoint:body.world(coordinate(0),coordinate(1),coordinate(2)),normal:[...tri.normal],surface:side==='end'?'side':side};
    if(side!=='section') {
      const axis=side==='top'||side==='bottom'?1:side==='end'?0:2;
      result.materialHit={axis,sign:point[axis]<.5?-1:1,point};
    }
    if(side==='section' && body.atlas) {
      const atlas=body.atlas;
      const label=atlas.labels[sampleAtlas(atlas,u,v)];
      if(atlas.features[label]) result.feature=atlas.features[label].id;
    }
    return result;
  }
  function composite(context,w,h) {
    const dw=dirtyRight-dirtyLeft+1,dh=dirtyBottom-dirtyTop+1;
    if(dw<=0 || dh<=0)return;
    ctx.putImageData(image,0,0,dirtyLeft,dirtyTop,dw,dh);
    context.drawImage(layer,dirtyLeft,dirtyTop,dw,dh,dirtyLeft*w/width,dirtyTop*h/height,dw*w/width,dh*h/height);
  }
  // Snapshot only previously visible pixels. The fade owns a bounded bitmap
  // with no references to triangles, poses, picking buffers, or material state.
  function snapshot(id) {
    const box=bounds.get(id);
    if(!box || box[2]<box[0] || box[3]<box[1])return null;
    const [x,y]=box,w=box[2]-x+1,h=box[3]-y+1;
    const scale=Math.min(1,256/Math.max(w,h));
    const bitmap=canvas.ownerDocument.createElement('canvas');
    bitmap.width=Math.max(1,Math.round(w*scale));bitmap.height=Math.max(1,Math.round(h*scale));
    const target=bitmap.getContext('2d'),pixels=target.createImageData(bitmap.width,bitmap.height);
    const src=new Uint32Array(image.data.buffer),dst=new Uint32Array(pixels.data.buffer);
    for(let j=0;j<bitmap.height;j++) {
      const row=(y+Math.floor((j+.5)*h/bitmap.height))*width;
      for(let i=0;i<bitmap.width;i++) {
        const p=row+x+Math.floor((i+.5)*w/bitmap.width);
        if(triangles[owners[p]-1]?.body.id===id)dst[j*bitmap.width+i]=src[p];
      }
    }
    target.putImageData(pixels,0,0);
    return {bitmap,left:x/width,top:y/height,width:w/width,height:h/height};
  }
  function dispose() {
    thermalCache=coefficients=staticCache=null;
    width=height=0;layer.width=layer.height=1;
    depth=owners=behind=image=null;triangles=[];bounds.clear();
  }
  return {begin,paint,composite,hit,snapshot,dispose,remember,reuse,rememberStatic,reuseStatic};
}
