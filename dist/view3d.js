import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { SoftwareRenderer } from './software-renderer.js';

/* PearLite727's visual layer. Geometry illustrates structure; it does not
 * calculate phase equilibria, crystallisation kinetics, or material properties. */
const PALETTE = {
  ferrite: 0xc5d2d7, austenite: 0x668b9a, cementite: 0xa66b51,
  pearlite: 0xd4bd8d, delta: 0x8dafad, liquid: 0xb88458,
  carbon: 0xd3a16b, iron: 0xbecbd1, solvent: 0x84aaa9, unknown:0x87949a,
};
const DEFAULTS = {
  mode: 'microstructure', carbon: 0.45, temperature: 20, phases: [],
  lattice: 'bcc', grainCount: 48, seed: 727, solidFraction: 1,
  nuclei: 0, cutaway: false, stress: 0,
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function seeded(seed) {
  let n = (Number(seed) || 727) >>> 0;
  return () => {
    n += 0x6D2B79F5;
    let v = n;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

function initialFaces(x = 2.7, y = 1.85, z = 2.05) {
  const v = (a,b,c) => new THREE.Vector3(a,b,c);
  return [
    [v(-x,-y,-z),v(-x,-y,z),v(-x,y,z),v(-x,y,-z)],
    [v(x,-y,z),v(x,-y,-z),v(x,y,-z),v(x,y,z)],
    [v(-x,-y,z),v(-x,-y,-z),v(x,-y,-z),v(x,-y,z)],
    [v(-x,y,-z),v(-x,y,z),v(x,y,z),v(x,y,-z)],
    [v(x,-y,-z),v(-x,-y,-z),v(-x,y,-z),v(x,y,-z)],
    [v(-x,-y,z),v(x,-y,z),v(x,y,z),v(-x,y,z)],
  ];
}

// Convex polygon clipping forms genuine, gap-separated Voronoi cells.
// Their shapes and arrangement are illustrative, never a micrograph reconstruction.
function clipPolyhedron(faces, normal, constant) {
  const output = [], cuts = [];
  const eps = 1e-7;
  for (const face of faces) {
    const polygon = [];
    for (let i=0;i<face.length;i++) {
      const a=face[i], b=face[(i+1)%face.length];
      const da=normal.dot(a)-constant, db=normal.dot(b)-constant;
      const ina=da<=eps, inb=db<=eps;
      if (ina) polygon.push(a);
      if (ina !== inb) {
        const p=a.clone().lerp(b, da/(da-db));
        polygon.push(p); cuts.push(p);
      }
    }
    if (polygon.length>=3) output.push(polygon);
  }
  const unique=[];
  for (const p of cuts) if (!unique.some(q=>q.distanceToSquared(p)<1e-10)) unique.push(p);
  if (unique.length>=3) {
    const center=new THREE.Vector3();
    unique.forEach(p=>center.add(p)); center.divideScalar(unique.length);
    const axis=Math.abs(normal.y)<0.9 ? new THREE.Vector3(0,1,0) : new THREE.Vector3(1,0,0);
    const u=new THREE.Vector3().crossVectors(axis,normal).normalize();
    const v=new THREE.Vector3().crossVectors(normal,u).normalize();
    unique.sort((a,b)=> {
      const pa=a.clone().sub(center), pb=b.clone().sub(center);
      return Math.atan2(pa.dot(v),pa.dot(u))-Math.atan2(pb.dot(v),pb.dot(u));
    });
    output.push(unique);
  }
  return output;
}

function buildCells(count, seed, cutaway=false) {
  const rng=seeded(seed), sites=[];
  const nx=Math.ceil(Math.cbrt(count*1.3));
  const ny=Math.max(2,Math.round(nx*0.72));
  const nz=Math.ceil(count/(nx*ny));
  const candidates=[];
  for(let ix=0;ix<nx;ix++) for(let iy=0;iy<ny;iy++) for(let iz=0;iz<nz;iz++) {
    candidates.push(new THREE.Vector3(
      ((ix+0.5+(rng()-0.5)*0.65)/nx-0.5)*5.4,
      ((iy+0.5+(rng()-0.5)*0.65)/ny-0.5)*3.7,
      ((iz+0.5+(rng()-0.5)*0.65)/nz-0.5)*4.1,
    ));
  }
  // Deterministic removal avoids an unfilled final layer when the count is irregular.
  while(candidates.length>count) candidates.splice(Math.floor(rng()*candidates.length),1);
  sites.push(...candidates);
  return sites.map((site,index)=> {
    let faces=initialFaces();
    const neighbors=sites.map((other,i)=>({other,i,d:site.distanceToSquared(other)})).sort((a,b)=>a.d-b.d);
    for(const {other,i} of neighbors) {
      if(i===index) continue;
      const normal=other.clone().sub(site).normalize();
      const constant=normal.dot(site.clone().add(other).multiplyScalar(0.5));
      faces=clipPolyhedron(faces,normal,constant);
      if(!faces.length) break;
    }
    if(cutaway) faces=clipPolyhedron(faces,new THREE.Vector3(0.65,0.12,1).normalize(),0.5);
    return {site,faces,index,orientation:rng()*Math.PI};
  }).filter(cell=>cell.faces.length);
}

function geometryFromCell(cell, gap=0.018) {
  const positions=[], uvs=[];
  const cs=Math.cos(cell.orientation), sn=Math.sin(cell.orientation);
  const push=(p)=> {
    const local=p.clone().sub(cell.site).multiplyScalar(1-gap);
    positions.push(local.x,local.y,local.z);
    // A coherent oblique lamellar section on every face, rather than arbitrary UVs.
    const world=local.clone().add(cell.site);
    uvs.push((world.x*cs+world.z*sn+world.y*0.24)*0.75,world.y*0.5-world.z*0.2);
  };
  for(const face of cell.faces) for(let i=1;i<face.length-1;i++) {
    push(face[0]);push(face[i]);push(face[i+1]);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.userData.softwareFaces=cell.faces.map(face=>face.map(p=> {
    const local=p.clone().sub(cell.site).multiplyScalar(1-gap),world=local.clone().add(cell.site);
    return [local.x,local.y,local.z,(world.x*cs+world.z*sn+world.y*.24)*.75,world.y*.5-world.z*.2];
  }));
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

function canonicalPhase(id) {
  const p=String(id||'').toLowerCase();
  if(/pearl|珠光/.test(p)) return 'pearlite';
  if(/gamma|austen|奥氏|γ/.test(p)) return 'austenite';
  if(/cement|fe3c|渗碳|carbide/.test(p)) return 'cementite';
  if(/liquid|液|^l$/.test(p)) return 'liquid';
  if(/delta|δ/.test(p)) return 'delta';
  return 'ferrite';
}

function phaseForGrain(state,index,count,rng) {
  const phases=Array.isArray(state.phases)?state.phases:[];
  const valid=phases.filter(p=>Number(p.fraction)>0);
  const supplied=state.pearliteFraction;
  if(state.quantitativeMicrostructure===true && Number(state.temperature)<727 && supplied!==null&&supplied!==undefined&&Number.isFinite(Number(supplied))) {
    const c=Number(state.carbon)||0;
    const p=clamp(Number(supplied),0,1);
    // This controls visual motifs, not a quantitative phase-volume measurement.
    if(((index*0.61803398875)%1)<p) return 'pearlite';
    return c<=0.76?'ferrite':'cementite';
  }
  if(valid.length) {
    const total=valid.reduce((sum,p)=>sum+Number(p.fraction),0);
    let r=((index*0.61803398875+0.11)%1)*total;
    for(const p of valid) {r-=Number(p.fraction);if(r<=0) return canonicalPhase(p.id||p.name);}
  }
  return 'unknown';
}

function makeLamellarTexture() {
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#e1d9c1';ctx.fillRect(0,0,256,64);
  for(let x=0;x<256;x+=16) {
    ctx.fillStyle='#514b43';ctx.fillRect(x,0,3,64);
    ctx.fillStyle='#f3ebd7';ctx.fillRect(x+3,0,2,64);
  }
  const t=new THREE.CanvasTexture(canvas);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;return t;
}

function createEnvironment(renderer) {
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,512);
  gradient.addColorStop(0,'#718b9d');gradient.addColorStop(0.42,'#a7adb0');
  gradient.addColorStop(0.52,'#1b2933');gradient.addColorStop(1,'#0d141d');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1024,512);
  ctx.fillStyle='#ede3ce';ctx.fillRect(120,70,140,180);
  ctx.fillStyle='#7c9fb4';ctx.fillRect(640,110,210,110);
  const texture=new THREE.CanvasTexture(canvas);
  texture.mapping=THREE.EquirectangularReflectionMapping;texture.colorSpace=THREE.SRGBColorSpace;
  const pmrem=new THREE.PMREMGenerator(renderer);
  const env=pmrem.fromEquirectangular(texture);
  pmrem.dispose();texture.dispose();return env;
}

export function createLabScene(container,onPick=()=>{}) {
  let renderer;
  try {
    const canvas=document.createElement('canvas');
    const attributes={antialias:true,alpha:true,powerPreference:'high-performance'};
    const context=canvas.getContext('webgl2',attributes);
    if(!context)throw new Error('WebGL unavailable');
    renderer=new THREE.WebGLRenderer({canvas,context,...attributes});
  } catch(error) {
    try { renderer=new SoftwareRenderer(); }
    catch(canvasError) {
      const notice=document.createElement('div');
      notice.className='webgl-fallback';notice.setAttribute('role','status');
      notice.textContent='此设备暂时无法显示模型。成分、相图、曲线与材料信息仍可使用。';
      Object.assign(notice.style,{padding:'28px',color:'#c8d2d8',lineHeight:'1.8',maxWidth:'320px',margin:'auto'});
      container.appendChild(notice);
      return {update(){},setCutaway(){},setAutoRotate(){},dispose(){notice.remove();}};
    }
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
  renderer.localClippingEnabled=true;
  renderer.domElement.setAttribute('aria-label','可旋转的三维材料模型，拖动旋转，滚轮或双指缩放');
  renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none;outline:none';
  container.appendChild(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(34,1,0.1,100);
  camera.position.set(8.7,6.2,11.7);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.dampingFactor=0.075;
  controls.minDistance=6;controls.maxDistance=23;
  controls.enablePan=false;controls.autoRotate=false;controls.autoRotateSpeed=0.45;
  controls.minPolarAngle=0.12;controls.maxPolarAngle=Math.PI-0.12;
  controls.target.set(0,-0.08,0);
  scene.add(new THREE.HemisphereLight(0xe5edf2,0x17212e,2.0));
  const key=new THREE.DirectionalLight(0xffedcf,3.2);key.position.set(4,7,6);scene.add(key);
  const fill=new THREE.DirectionalLight(0xaac9dc,2.2);fill.position.set(-6,3,-2);scene.add(fill);
  const rim=new THREE.DirectionalLight(0xd3dfd7,2.4);rim.position.set(2,5,-7);scene.add(rim);
  const env=renderer.isSoftware?null:createEnvironment(renderer);if(env)scene.environment=env.texture;
  container.dataset.renderer=renderer.isSoftware?'software':'webgl';
  const model=new THREE.Group();scene.add(model);
  const lamellar=makeLamellarTexture();
  const ground=new THREE.Mesh(new THREE.CircleGeometry(5.2,80),new THREE.MeshBasicMaterial({color:0x243644,transparent:true,opacity:0.2,depthWrite:false}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-2.4;scene.add(ground);
  const groundRing=new THREE.Mesh(new THREE.RingGeometry(4.0,4.014,100),new THREE.MeshBasicMaterial({color:0x82969c,transparent:true,opacity:0.13,side:THREE.DoubleSide,depthWrite:false}));
  groundRing.rotation.x=-Math.PI/2;groundRing.position.y=-2.395;scene.add(groundRing);
  let state={...DEFAULTS}, currentKey='',disposed=false,raf=0;
  let solidMeshes=[],liquidMesh=null,specimen=null,specimenOriginal=null,grips=[];
  const cellCache=new Map();
  const cutPlane=new THREE.Plane(new THREE.Vector3(-0.65,-0.12,-1).normalize(),0.5);
  function material(color,extra={}) {
    return new THREE.MeshStandardMaterial({color,metalness:0.55,roughness:0.36,envMapIntensity:0.8,side:THREE.DoubleSide,...extra});
  }
  function removeModel() {
    const geometries=new Set(),materials=new Set();
    model.traverse(obj=> {
      if(obj.geometry) geometries.add(obj.geometry);
      if(obj.material) (Array.isArray(obj.material)?obj.material:[obj.material]).forEach(m=>materials.add(m));
    });
    model.clear();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    solidMeshes=[];liquidMesh=null;specimen=null;specimenOriginal=null;grips=[];
  }
  function getCells() {
    const count=clamp(Math.round(Number(state.grainCount)||48),12,72);
    const key=[count,state.seed,state.cutaway].join(':');
    if(!cellCache.has(key)) {
      if(cellCache.size>7) cellCache.clear();
      cellCache.set(key,buildCells(count,state.seed,!!state.cutaway));
    }
    return cellCache.get(key);
  }
  function addLiquid(opacity=0.16) {
    const mat=material(PALETTE.liquid,{transparent:true,opacity,roughness:0.23,metalness:0.25,depthWrite:false});
    if(state.cutaway) mat.clippingPlanes=[cutPlane];
    const liquid=new THREE.Mesh(new THREE.BoxGeometry(5.4,3.7,4.1),mat);
    liquid.renderOrder=2;liquid.userData={type:'phase',id:'liquid',name:'液相'};
    model.add(liquid);
    const line=new THREE.LineSegments(new THREE.EdgesGeometry(liquid.geometry),new THREE.LineBasicMaterial({color:0xb6aa8d,transparent:true,opacity:0.28}));
    line.userData={decorative:true};model.add(line);return liquid;
  }
  function buildMicrostructure() {
    const cells=getCells(),rng=seeded(state.seed+43);
    const phaseLabels={ferrite:'铁素体',austenite:'奥氏体',cementite:'渗碳体',pearlite:'珠光体 · 片层组织示意',delta:'δ 铁素体',liquid:'液相',unknown:state.unsupported?'定量模型未覆盖 · 中性组织示意':'组织比例未定 · 中性组织示意'};
    cells.forEach((cell,index)=> {
      const phase=state.unsupported||state.indeterminate?'unknown':phaseForGrain(state,index,cells.length,rng);
      if(phase==='liquid') return;
      const color=new THREE.Color(PALETTE[phase]);
      color.multiplyScalar(0.80+rng()*0.32);
      const mat=material(color,{roughness:0.29+rng()*0.2,metalness:phase==='cementite'?0.3:0.58});
      if(phase==='unknown'){mat.transparent=true;mat.opacity=0.7;mat.metalness=0.2;}
      if(phase==='pearlite') {mat.map=lamellar;mat.roughness=0.43;mat.metalness=0.32;}
      const mesh=new THREE.Mesh(geometryFromCell(cell),mat);mesh.position.copy(cell.site);
      mesh.userData={type:phase==='pearlite'||phase==='unknown'?'microstructure':'phase',id:phase,name:phaseLabels[phase],grain:cell.index};
      model.add(mesh);
      const edges=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,28),new THREE.LineBasicMaterial({color:0x0e1d28,transparent:true,opacity:0.4}));
      edges.userData={decorative:true};mesh.add(edges);
    });
    if(model.children.length===0) liquidMesh=addLiquid(0.32);
  }
  function addAtom(position,color,radius=0.29,name='Fe 原子',id='iron',geometry=null) {
    const mesh=new THREE.Mesh(geometry||new THREE.SphereGeometry(radius,24,18),material(color,{roughness:0.27,metalness:0.6}));
    mesh.position.copy(position);mesh.userData={type:'atom',id,name};model.add(mesh);return mesh;
  }
  function addSegment(a,b,color=0x76939e,radius=0.018,opacity=0.6) {
    const dir=b.clone().sub(a),length=Math.max(0,dir.length()-0.5);
    if(length<0.0001)return;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,8),material(color,{transparent:true,opacity,roughness:0.65,metalness:0.15}));
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    mesh.userData={decorative:true};model.add(mesh);
  }
  function cubeFrame(half=1.65) {
    const geometry=new THREE.BoxGeometry(half*2,half*2,half*2);
    const line=new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial({color:0x9eb5ba,transparent:true,opacity:0.72}));
    geometry.dispose();line.userData={decorative:true};model.add(line);
  }
  function buildLattice() {
    const type=state.lattice||'bcc',atoms=[],a=1.65;
    if(type==='hcp') {
      const height=a*1.633;
      for(const y of [-height/2,height/2]) {
        atoms.push(new THREE.Vector3(0,y,0));
        for(let i=0;i<6;i++) atoms.push(new THREE.Vector3(a*Math.cos(i*Math.PI/3),y,a*Math.sin(i*Math.PI/3)));
      }
      for(let i=0;i<3;i++) atoms.push(new THREE.Vector3(a/Math.sqrt(3)*Math.cos(Math.PI/6+i*2*Math.PI/3),0,a/Math.sqrt(3)*Math.sin(Math.PI/6+i*2*Math.PI/3)));
      for(let i=0;i<6;i++) {
        const j=(i+1)%6;
        for(const y of [-height/2,height/2]) addSegment(new THREE.Vector3(a*Math.cos(i*Math.PI/3),y,a*Math.sin(i*Math.PI/3)),new THREE.Vector3(a*Math.cos(j*Math.PI/3),y,a*Math.sin(j*Math.PI/3)),0x9eb5ba,0.014,0.8);
        addSegment(new THREE.Vector3(a*Math.cos(i*Math.PI/3),-height/2,a*Math.sin(i*Math.PI/3)),new THREE.Vector3(a*Math.cos(i*Math.PI/3),height/2,a*Math.sin(i*Math.PI/3)),0x9eb5ba,0.014,0.8);
      }
      atoms.forEach(p=>addAtom(p,PALETTE.iron,0.28,'金属原子 · 密排六方示意','metal'));
      for(let i=0;i<atoms.length;i++)for(let j=i+1;j<atoms.length;j++)if(atoms[i].distanceTo(atoms[j])<a*1.03)addSegment(atoms[i],atoms[j],0x6f9399,0.015,0.35);
      return;
    }
    if(type==='compound') {
      for(let row=0;row<4;row++)for(let col=0;col<4;col++) {
        const isCarbon=col===3;
        addAtom(new THREE.Vector3((col-1.5)*0.95,(row-1.5)*0.95,(row%2)*0.35-0.175),isCarbon?PALETTE.carbon:PALETTE.iron,isCarbon?0.2:0.32,isCarbon?'C · 计量示意':'Fe · 计量示意',isCarbon?'carbon':'iron');
      }
      return;
    }
    if(type==='mixture') {
      for(let side=0;side<2;side++)for(let x=0;x<2;x++)for(let y=0;y<3;y++)for(let z=0;z<2;z++) {
        const p=new THREE.Vector3((side?1.25:-1.25)+(x-.5)*.68,(y-1)*.68,(z-.5)*.68);
        addAtom(p,side?PALETTE.carbon:PALETTE.iron,side?.24:.3,side?'组分 B · 空间示意':'组分 A · 空间示意',side?'constituent-b':'constituent-a');
      }
      return;
    }
    if(type==='substitutional') {
      const spacing=1.55;
      for(let x=0;x<3;x++)for(let y=0;y<3;y++)for(let z=0;z<3;z++)atoms.push(new THREE.Vector3((x-1)*spacing,(y-1)*spacing,(z-1)*spacing));
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++)atoms.push(new THREE.Vector3((x-.5)*spacing,(y-.5)*spacing,(z-.5)*spacing));
      atoms.forEach((p,i)=> {const solute=i%7===2;addAtom(p,solute?PALETTE.carbon:PALETTE.iron,solute?.29:.24,solute?'置换溶质原子':'溶剂原子',solute?'substitutional-solute':'solvent');});
      cubeFrame(spacing);return;
    }
    for(const x of [-a,a])for(const y of [-a,a])for(const z of [-a,a])atoms.push(new THREE.Vector3(x,y,z));
    if(type==='fcc'||type==='interstitial') {
      for(let axis=0;axis<3;axis++)for(const sign of [-1,1]) {const p=new THREE.Vector3();p.setComponent(axis,sign*a);atoms.push(p);}
    } else atoms.push(new THREE.Vector3());
    atoms.forEach(p=>addAtom(p,PALETTE.iron,0.32,'晶格原子', 'host-atom'));
    cubeFrame(a);
    if(type==='bcc')for(let i=0;i<8;i++)addSegment(atoms[i],atoms[8],0x99a9a8,0.018,0.42);
    if(type==='interstitial') {
      for(const p of [new THREE.Vector3(0,0,0),new THREE.Vector3(a,a,0),new THREE.Vector3(-a,0,a)])addAtom(p,PALETTE.carbon,0.145,'间隙溶质原子 · 放大示意','interstitial-solute');
    }
  }
  function buildSolidification() {
    const rng=seeded(state.seed+91);
    getCells().forEach(cell=> {
      const color=new THREE.Color(PALETTE.ferrite).lerp(new THREE.Color(PALETTE.delta),rng()*0.5);
      const mesh=new THREE.Mesh(geometryFromCell(cell,0.04),material(color,{roughness:0.4}));
      mesh.position.copy(cell.site);mesh.userData={type:'grain',id:`grain-${cell.index}`,name:'生长中的晶粒 · 教学示意'};
      model.add(mesh);solidMeshes.push(mesh);
    });
    liquidMesh=addLiquid(0.17);updateSolidification();
  }
  function updateSolidification() {
    const sf=clamp(Number(state.solidFraction)||0,0,1);
    const count=solidMeshes.length;
    const nuclei=Number(state.nuclei)||0;
    const active=nuclei>0?Math.min(count,Math.max(1,Math.round(nuclei))):Math.ceil(count*sf);
    solidMeshes.forEach((mesh,i)=> {
      const local=clamp((sf*count-i*0.12)/Math.max(1,count-i*0.12),0,1);
      const growth=sf===1?1:Math.max(nuclei>0?0.045:0,Math.cbrt(local));
      mesh.visible=i<active&&growth>0;
      mesh.scale.setScalar(growth);
    });
    if(liquidMesh) {liquidMesh.material.opacity=(1-sf)*0.19;liquidMesh.visible=sf<0.999;}
  }
  function buildSpecimen() {
    const s=new THREE.Shape();
    s.moveTo(-2.75,-.72);s.lineTo(-1.85,-.72);s.bezierCurveTo(-1.5,-.72,-1.6,-.33,-1.2,-.33);
    s.lineTo(1.2,-.33);s.bezierCurveTo(1.6,-.33,1.5,-.72,1.85,-.72);s.lineTo(2.75,-.72);
    s.lineTo(2.75,.72);s.lineTo(1.85,.72);s.bezierCurveTo(1.5,.72,1.6,.33,1.2,.33);
    s.lineTo(-1.2,.33);s.bezierCurveTo(-1.6,.33,-1.5,.72,-1.85,.72);s.lineTo(-2.75,.72);s.closePath();
    const geometry=new THREE.ExtrudeGeometry(s,{depth:.46,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.055,bevelThickness:.055,curveSegments:14});
    geometry.translate(0,0,-.23);
    const mat=material(0xb5c4cd,{metalness:.7,roughness:.29});
    if(state.cutaway)mat.clippingPlanes=[new THREE.Plane(new THREE.Vector3(0,0,-1),0)];
    specimen=new THREE.Mesh(geometry,mat);specimen.userData={type:'specimen',id:'tensile',name:'拉伸试样 · 变形放大示意'};
    specimenOriginal=geometry.attributes.position.array.slice();model.add(specimen);
    for(const sign of [-1,1]) {
      const group=new THREE.Group();group.position.x=sign*2.65;
      const grip=new THREE.Mesh(new THREE.BoxGeometry(.55,1.8,.95),material(0x344550,{roughness:.52,metalness:.45}));
      grip.userData={decorative:true};group.add(grip);
      for(const y of [-.48,.48]) {
        const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.08,6),material(0x9a9c91));
        bolt.rotation.x=Math.PI/2;bolt.position.set(0,y,.52);bolt.userData={decorative:true};group.add(bolt);
      }
      const arrow=new THREE.ArrowHelper(new THREE.Vector3(sign,0,0),new THREE.Vector3(sign*.4,0,0),.8,0xc5a46f,.23,.16);group.add(arrow);
      group.userData={decorative:true,sign};model.add(group);grips.push(group);
    }
    model.rotation.y=-.12;updateSpecimen();
  }
  function updateSpecimen() {
    if(!specimen)return;
    const raw=Number(state.stress)||0;
    // `stress` is a demonstration control: expected 0..1, not a constitutive law.
    const load=clamp(raw,0,1);
    const modulusMPa=(Number(state.elasticModulusGPa)||210)*1000;
    const elongation=load*290/modulusMPa*100;
    const pos=specimen.geometry.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=specimenOriginal[i*3],y=specimenOriginal[i*3+1],z=specimenOriginal[i*3+2];
      const gauge=clamp(1-Math.max(0,Math.abs(x)-1.2)/.65,0,1);
      const extension=clamp(x,-1.35,1.35)*elongation;
      pos.setXYZ(i,x+extension,y*(1-elongation*.28*gauge),z*(1-elongation*.28*gauge));
    }
    pos.needsUpdate=true;specimen.geometry.computeVertexNormals();
    grips.forEach(group=> {group.position.x=group.userData.sign*(2.65+1.35*elongation);});
  }
  function rebuild() {
    removeModel();model.rotation.set(0,0,0);model.scale.setScalar(state.mode==='lattice'?1.25:1);
    if(state.mode==='lattice')buildLattice();
    else if(state.mode==='solidification')buildSolidification();
    else if(state.mode==='specimen')buildSpecimen();
    else buildMicrostructure();
    if(state.cutaway&&state.mode==='lattice')model.traverse(obj=>{if(obj.material&&obj.isMesh)obj.material.clippingPlanes=[cutPlane];});
  }
  function update(next={}) {
    if(disposed)return;
    state={...state,...next};
    const phases=(state.phases||[]).map(p=>`${p.id||p.name}:${Math.round((Number(p.fraction)||0)*100)}`).join(',');
    const phaseBand=Number(state.temperature)<727?'low':Number(state.temperature)>1538?'liquid':Number(state.temperature)>1394?'delta':Number(state.temperature)>912?'gamma':'other';
    const baseKey=[state.mode,state.grainCount,state.seed,state.cutaway];
    const key=(state.mode==='solidification'||state.mode==='specimen'?baseKey:state.mode==='lattice'?[...baseKey,state.lattice]:[...baseKey,Math.round(Number(state.carbon)*100),state.pearliteFraction,state.quantitativeMicrostructure,phaseBand,phases,state.unsupported,state.indeterminate]).join('|');
    if(key!==currentKey){currentKey=key;rebuild();}
    if(state.mode==='solidification')updateSolidification();
    if(state.mode==='specimen')updateSpecimen();
  }
  const resize=()=> {
    const width=Math.max(1,container.clientWidth),height=Math.max(1,container.clientHeight||420);
    renderer.setSize(width,height,false);camera.aspect=width/height;
    camera.fov=width<500?42:34;camera.updateProjectionMatrix();
  };
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
  if(observer)observer.observe(container);else window.addEventListener('resize',resize);
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerStart=null;
  const down=e=>{pointerStart={x:e.clientX,y:e.clientY};};
  const up=e=> {
    if(!pointerStart||Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>7)return;
    pointerStart=null;
    const rect=renderer.domElement.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(model.children,true).find(h=>h.object.isMesh&&!h.object.userData.decorative&&h.object.userData.id&&h.object.visible);
    if(hit&&typeof onPick==='function')onPick({...hit.object.userData});
  };
  renderer.domElement.addEventListener('pointerdown',down);
  renderer.domElement.addEventListener('pointerup',up);
  let lastFrame=0;
  const animate=(time=0)=> {
    if(disposed)return;raf=requestAnimationFrame(animate);
    if(document.hidden)return;
    if(renderer.isSoftware&&time-lastFrame<50)return;
    lastFrame=time;
    controls.update();renderer.render(scene,camera);
  };
  resize();update(DEFAULTS);animate();
  return {
    update,
    setCutaway(value){update({cutaway:!!value});},
    setAutoRotate(value){controls.autoRotate=!!value;},
    dispose(){
      if(disposed)return;disposed=true;cancelAnimationFrame(raf);
      if(observer)observer.disconnect();else window.removeEventListener('resize',resize);
      renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);
      controls.dispose();removeModel();lamellar.dispose();if(env)env.dispose();
      ground.geometry.dispose();ground.material.dispose();groundRing.geometry.dispose();groundRing.material.dispose();
      renderer.dispose();renderer.domElement.remove();cellCache.clear();
    },
  };
}
