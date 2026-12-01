import * as THREE from './vendor/three.module.js';

// A small CPU projection renderer for browsers whose graphics context is disabled.
// It consumes the same scene, cameras, meshes, and clipping planes as WebGL.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rgb=(c,k=1)=>`rgb(${Math.round(clamp(c[0]*k,0,255))},${Math.round(clamp(c[1]*k,0,255))},${Math.round(clamp(c[2]*k,0,255))})`;
const light=new THREE.Vector3(0.5,0.8,0.7).normalize();
const fill=new THREE.Vector3(-0.7,0.4,-0.25).normalize();

function colorArray(color) {
  const value=color?.getHex(THREE.SRGBColorSpace)??0xb8c7cf;
  return [value>>16&255,value>>8&255,value&255];
}

function clipFace(vertices,planes) {
  let polygon=vertices;
  for(const plane of planes||[]) {
    const next=[];
    for(let i=0;i<polygon.length;i++) {
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      const da=plane.distanceToPoint(a.p),db=plane.distanceToPoint(b.p);
      const ina=da>=-1e-7,inb=db>=-1e-7;
      if(ina)next.push(a);
      if(ina!==inb) {
        const t=da/(da-db);
        next.push({p:a.p.clone().lerp(b.p,t),uv:a.uv&&b.uv?a.uv.clone().lerp(b.uv,t):null});
      }
    }
    polygon=next;
    if(polygon.length<3)return [];
  }
  return polygon;
}

export class SoftwareRenderer {
  constructor() {
    this.domElement=document.createElement('canvas');
    this.domElement.dataset.renderer='software';
    this.context=this.domElement.getContext('2d',{alpha:true});
    if(!this.context)throw new Error('Canvas rendering is unavailable');
    this.isSoftware=true;this.width=1;this.height=1;this.pixelRatio=1;
    this.patternCache=new Map();this.colorCache=new Map();
    this.projection=new THREE.Matrix4();
  }
  setPixelRatio(value){this.pixelRatio=Math.min(value||1,1.5);}
  setClearColor(){}
  setSize(width,height,updateStyle=true) {
    this.width=Math.max(1,width);this.height=Math.max(1,height);
    this.domElement.width=Math.round(this.width*this.pixelRatio);
    this.domElement.height=Math.round(this.height*this.pixelRatio);
    if(updateStyle){this.domElement.style.width=`${width}px`;this.domElement.style.height=`${height}px`;}
  }
  _project(point) {
    const p=point.clone().applyMatrix4(this.projection);
    return {x:(p.x+1)*this.width/2,y:(1-p.y)*this.height/2,z:p.z};
  }
  _color(material) {
    const key=material.color?.getHex(THREE.SRGBColorSpace)??0xb8c7cf;
    if(!this.colorCache.has(key))this.colorCache.set(key,colorArray(material.color));
    return this.colorCache.get(key);
  }
  _sphere(mesh,material,camera,primitives) {
    const center=new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    const scale=new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
    const radius=mesh.geometry.parameters.radius*Math.max(scale.x,scale.y,scale.z);
    const planes=material.clippingPlanes||[];
    if(planes.some(plane=>plane.distanceToPoint(center)<-radius))return true;
    if(planes.some(plane=>plane.distanceToPoint(center)<radius))return false;
    const projected=this._project(center);
    if(projected.z<-1||projected.z>1)return true;
    const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar(radius).add(center);
    const edge=this._project(right),screenRadius=Math.hypot(edge.x-projected.x,edge.y-projected.y);
    if(screenRadius<0.2)return true;
    primitives.push({kind:'sphere',z:projected.z,p:projected,radius:screenRadius,color:this._color(material),opacity:material.opacity??1});
    return true;
  }
  _mesh(mesh,camera,primitives) {
    const g=mesh.geometry,position=g?.attributes?.position;
    if(!position)return;
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(materials.length===1&&g.type==='SphereGeometry'&&this._sphere(mesh,materials[0],camera,primitives))return;
    if(materials.length===1&&g.userData.softwareFaces){this._polygons(mesh,materials[0],camera,primitives);return;}
    const uv=g.attributes.uv,index=g.index,points=[],cameraPosition=new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    for(let i=0;i<position.count;i++) {
      points.push({p:new THREE.Vector3(position.getX(i),position.getY(i),position.getZ(i)).applyMatrix4(mesh.matrixWorld),uv:uv?new THREE.Vector2(uv.getX(i),uv.getY(i)):null});
    }
    const count=index?index.count:position.count;
    const groups=g.groups?.length?g.groups:[{start:0,count,materialIndex:0}];
    for(const group of groups) {
      const material=materials[group.materialIndex]||materials[0];
      if(!material||material.visible===false||(material.opacity??1)<0.005)continue;
      const color=this._color(material);
      const end=Math.min(count,group.start+group.count);
      for(let i=group.start;i+2<end;i+=3) {
        const a=points[index?index.getX(i):i],b=points[index?index.getX(i+1):i+1],c=points[index?index.getX(i+2):i+2];
        const normal=new THREE.Vector3().subVectors(b.p,a.p).cross(new THREE.Vector3().subVectors(c.p,a.p)).normalize();
        const facing=normal.dot(new THREE.Vector3().subVectors(cameraPosition,a.p));
        // All model solids have outward winding; culling avoids translucent rear
        // surfaces obscuring the growing crystals inside the melt.
        if(facing<=0&&material.side!==THREE.BackSide)continue;
        if(facing>0&&material.side===THREE.BackSide)continue;
        if(facing<0)normal.negate();
        const polygon=clipFace([a,b,c],material.clippingPlanes);
        if(polygon.length<3)continue;
        const view=new THREE.Vector3().subVectors(cameraPosition,a.p).normalize();
        const half=light.clone().add(view).normalize();
        const specular=Math.pow(Math.max(0,normal.dot(half)),28)*(material.metalness??0.2)*0.24;
        const shade=material.isMeshBasicMaterial?1:0.47+Math.max(0,normal.dot(light))*0.49+Math.max(0,normal.dot(fill))*0.17+specular;
        for(let j=1;j<polygon.length-1;j++) {
          const vertices=[polygon[0],polygon[j],polygon[j+1]],projected=vertices.map(v=>this._project(v.p));
          if(projected.every(p=>p.z<-1||p.z>1))continue;
          if(projected.every(p=>p.x<0)||projected.every(p=>p.x>this.width)||projected.every(p=>p.y<0)||projected.every(p=>p.y>this.height))continue;
          const z=(projected[0].z+projected[1].z+projected[2].z)/3;
          primitives.push({kind:'triangle',z,points:projected,uv:vertices.map(v=>v.uv),color,shade,opacity:material.opacity??1,map:material.map});
        }
      }
    }
  }
  _polygons(mesh,material,camera,primitives) {
    if(material.visible===false||(material.opacity??1)<.005)return;
    const cameraPosition=new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld),color=this._color(material);
    for(const face of mesh.geometry.userData.softwareFaces) {
      let vertices=face.map(v=>({p:new THREE.Vector3(v[0],v[1],v[2]).applyMatrix4(mesh.matrixWorld),uv:new THREE.Vector2(v[3],v[4])}));
      if(vertices.length<3)continue;
      const normal=new THREE.Vector3().subVectors(vertices[1].p,vertices[0].p).cross(new THREE.Vector3().subVectors(vertices[2].p,vertices[0].p)).normalize();
      if(normal.dot(new THREE.Vector3().subVectors(cameraPosition,vertices[0].p))<=0)continue;
      vertices=clipFace(vertices,material.clippingPlanes);
      if(vertices.length<3)continue;
      const points=vertices.map(v=>this._project(v.p));
      if(points.every(p=>p.z<-1||p.z>1))continue;
      const view=new THREE.Vector3().subVectors(cameraPosition,vertices[0].p).normalize(),half=light.clone().add(view).normalize();
      const specular=Math.pow(Math.max(0,normal.dot(half)),28)*(material.metalness??.2)*.24;
      const shade=.47+Math.max(0,normal.dot(light))*.49+Math.max(0,normal.dot(fill))*.17+specular;
      primitives.push({kind:'triangle',z:points.reduce((s,p)=>s+p.z,0)/points.length,points,uv:vertices.map(v=>v.uv),color,shade,opacity:material.opacity??1,map:material.map});
    }
  }
  _line(object,primitives) {
    const g=object.geometry,position=g?.attributes?.position;
    if(!position)return;
    const material=Array.isArray(object.material)?object.material[0]:object.material;
    if(!material||material.visible===false)return;
    const count=g.index?g.index.count:position.count,step=object.isLineSegments?2:1;
    const color=this._color(material);
    for(let i=0;i+1<count;i+=step) {
      const ia=g.index?g.index.getX(i):i,ib=g.index?g.index.getX(i+1):i+1;
      const a=new THREE.Vector3(position.getX(ia),position.getY(ia),position.getZ(ia)).applyMatrix4(object.matrixWorld);
      const b=new THREE.Vector3(position.getX(ib),position.getY(ib),position.getZ(ib)).applyMatrix4(object.matrixWorld);
      const p=this._project(a),q=this._project(b);
      if(p.z<-1||p.z>1||q.z<-1||q.z>1)continue;
      // The tiny bias places a grain boundary on its own metal surface.
      primitives.push({kind:'line',z:(p.z+q.z)/2-0.00001,p,q,color,opacity:material.opacity??1,width:Math.max(0.65,material.linewidth||1)});
    }
  }
  _trianglePath(points) {
    const ctx=this.context;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.closePath();
  }
  _texturedTriangle(item) {
    const ctx=this.context,image=item.map?.image;
    if(!image||!item.uv.every(Boolean))return false;
    let pattern=this.patternCache.get(image);
    if(!pattern){pattern=ctx.createPattern(image,'repeat');this.patternCache.set(image,pattern);}
    if(!pattern)return false;
    const source=item.uv.map(p=>({x:p.x*image.width,y:(1-p.y)*image.height}));
    const [p0,p1,p2]=item.points,[t0,t1,t2]=source;
    const u1=t1.x-t0.x,v1=t1.y-t0.y,u2=t2.x-t0.x,v2=t2.y-t0.y,det=u1*v2-u2*v1;
    if(Math.abs(det)<0.001)return false;
    const x1=p1.x-p0.x,y1=p1.y-p0.y,x2=p2.x-p0.x,y2=p2.y-p0.y;
    const a=(x1*v2-x2*v1)/det,b=(y1*v2-y2*v1)/det,c=(x2*u1-x1*u2)/det,d=(y2*u1-y1*u2)/det;
    const e=p0.x-a*t0.x-c*t0.y,f=p0.y-b*t0.x-d*t0.y;
    ctx.save();this._trianglePath(item.points);ctx.clip();ctx.transform(a,b,c,d,e,f);ctx.fillStyle=pattern;
    const minx=Math.min(...source.map(p=>p.x))-2,maxx=Math.max(...source.map(p=>p.x))+2,miny=Math.min(...source.map(p=>p.y))-2,maxy=Math.max(...source.map(p=>p.y))+2;
    ctx.fillRect(minx,miny,maxx-minx,maxy-miny);ctx.restore();
    this._trianglePath(item.points);
    ctx.fillStyle=item.shade<1?`rgba(7,14,20,${clamp((1-item.shade)*0.9,0,0.65)})`:`rgba(255,236,193,${clamp((item.shade-1)*0.6,0,0.15)})`;
    ctx.fill();return true;
  }
  _draw(item) {
    const ctx=this.context;ctx.globalAlpha=item.opacity;
    if(item.kind==='triangle') {
      this._trianglePath(item.points);ctx.fillStyle=rgb(item.color,item.shade);ctx.fill();
      // A fine same-colour seam prevents hairline cracks between coplanar faces.
      if(item.opacity>.99){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=0.45;ctx.stroke();}
      if(item.map)this._texturedTriangle(item);
    } else if(item.kind==='line') {
      ctx.strokeStyle=rgb(item.color);ctx.lineWidth=item.width;ctx.beginPath();ctx.moveTo(item.p.x,item.p.y);ctx.lineTo(item.q.x,item.q.y);ctx.stroke();
    } else if(item.kind==='sphere') {
      const {p,radius:r,color}=item;
      const gradient=ctx.createRadialGradient(p.x-r*.27,p.y-r*.34,r*.04,p.x,p.y,r);
      const highlight=color.map(v=>v+(255-v)*.6);
      gradient.addColorStop(0,rgb(highlight));gradient.addColorStop(.22,rgb(color,1.1));
      gradient.addColorStop(.67,rgb(color,.78));gradient.addColorStop(1,rgb(color,.33));
      ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=rgb(color,.85);ctx.lineWidth=.5;ctx.stroke();
    }
  }
  render(scene,camera) {
    scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const primitives=[];
    scene.traverseVisible(object=> {
      if(object.isMesh)this._mesh(object,camera,primitives);
      else if(object.isLine)this._line(object,primitives);
    });
    primitives.sort((a,b)=>b.z-a.z);
    const ctx=this.context;ctx.setTransform(this.pixelRatio,0,0,this.pixelRatio,0,0);
    ctx.clearRect(0,0,this.width,this.height);ctx.lineJoin='round';ctx.lineCap='round';
    for(const item of primitives)this._draw(item);
    ctx.globalAlpha=1;
  }
  dispose(){this.patternCache.clear();this.colorCache.clear();this.domElement.width=1;this.domElement.height=1;}
}
