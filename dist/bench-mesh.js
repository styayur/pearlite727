import { surfaceOffset } from './contact.js';
import { deformPoint, shapeKnots, supportBoxes } from './plasticity.js';

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// The public scene interface also permits isotropic {u,v,radius,depth} marks.
// Expand that shorthand on a private view, retaining actual cut-rim coefficients.
export function surfaceItem(item) {
  if (item.marks.every(m=>Number.isFinite(m.rx) && Number.isFinite(m.rz) && Number.isFinite(m.rim))) return item;
  function coverage(center,extent,radius) {
    const primitive=t=>t-2*t**3/3+t**5/5;
    const a=clamp(-center*extent/radius,-1,1), b=clamp((1-center)*extent/radius,-1,1);
    return radius*(primitive(b)-primitive(a));
  }
  return {...item,marks:item.marks.map(m=>{
    const rx=m.rx??m.radius, rz=m.rz??m.radius;
    const area=k=>coverage(m.u,item.size[0],k*rx)*coverage(m.v,item.size[2],k*rz);
    const rim=m.rim??(area(2)>0 ? area(1)/area(2) : 0);
    return {...m,rx,rz,rim};
  })};
}

// Axes are local centimetres. The origin is the centre of the undeformed prism.
// Section clips the roof against a sloping plane and explicitly fills the cut.
export function sectionHeight(u,v,progress=1,axis='z') {
  const along = axis.endsWith('x') ? u : v;
  const distance = axis.startsWith('-') ? 1-along : along;
  return .5-1.4*(distance-1+.59*progress);
}
export function buildMesh(item, section, axisLimit=112, axis='z') {
  if(item.fixture) return supportBoxes(item).flatMap(box=>
    buildMesh({...item,fixture:undefined,size:box.size},false,axisLimit,axis).map(face=>({
      ...face,points:face.points.map(point=>point.map((value,index)=>value+box.offset[index]))
    })));
  const [length, height, width] = item.size;
  const triangles = [];
  function face(points, side) {
    if (side==='top' && item.marks.length) {
      for (const p of points) {
        if (p.normal) continue;
        const u=p[0]/length+.5, v=p[2]/width+.5, step=.0001;
        const dx=(surfaceOffset(item,u+step,v)-surfaceOffset(item,u-step,v))/(2*step*length);
        const dz=(surfaceOffset(item,u,v+step)-surfaceOffset(item,u,v-step))/(2*step*width);
        const magnitude=Math.hypot(dx,1,dz);
        p.normal=[-dx/magnitude,1/magnitude,-dz/magnitude];
      }
    }
    for (let i = 2; i < points.length; i++) triangles.push({ points: [points[0], points[i-1], points[i]], side });
  }
  function ticks(axis, extent) {
    const cuts = axis==='u'?shapeKnots(item):[0,1];
    for (const mark of item.marks) {
      const center = mark[axis];
      const radius = (axis === 'u' ? mark.rx : mark.rz) ?? mark.radius;
      for (let i = -10; i <= 10; i++) {
        const value = center + i * radius / (5 * extent);
        if (value > 0 && value < 1) cuts.push(value);
      }
    }
    cuts.sort((a,b) => a-b);
    // Bound tessellation for a face with many overlapping impressions.
    const result = [0];
    for (const cut of cuts) if (cut < 1 && cut - result.at(-1) >= 1/axisLimit) result.push(cut);
    result.push(1);
    return result;
  }
  const us = ticks('u',length), vs = ticks('v',width);
  const base = -height/2;
  const plane = (x,z) => height*sectionHeight(x/length+.5,z/width+.5,Number(section),axis);
  const floor = ([x,,z]) => [x,base,z];
  const cap = ([x,,z]) => [x,plane(x,z),z];
  const clip = ([x,y,z]) => [x,section ? Math.min(y,plane(x,z)) : y,z];
  function splitRoof(points) {
    if (!section) { face(points,'top'); return; }
    const outer = [], inner = [];
    let previous = points.at(-1), before = previous[1]-plane(previous[0],previous[2]);
    for (const p of points) {
      const delta = p[1]-plane(p[0],p[2]);
      if ((delta > 0) !== (before > 0)) {
        const t = before/(before-delta);
        const joint = previous.map((n,i) => n+(p[i]-n)*t);
        outer.push(joint); inner.push(cap(joint));
      }
      if (delta > 0) inner.push(cap(p)); else outer.push(p);
      previous = p; before = delta;
    }
    face(outer,'top'); face(inner,'section');
  }
  function wall(a,b,side) {
    // A clipped edge can bend exactly where the inclined plane meets the roof.
    const points = [a];
    const da = a[1]-plane(a[0],a[2]), db = b[1]-plane(b[0],b[2]);
    if (section && da*db < 0) points.push(a.map((v,i)=>v+(b[i]-v)*da/(da-db)));
    points.push(b);
    for (let i=1; i<points.length; i++) {
      const p=points[i-1], q=points[i];
      face([clip(q),clip(p),floor(p),floor(q)],side);
    }
  }
  const rows = vs.map(v => us.map(u => [(u-.5)*length,height/2+surfaceOffset(item,u,v),(v-.5)*width]));
  for (let j=1; j<vs.length; j++) {
    const back=rows[j-1], front=rows[j];
    for (let i=1; i<us.length; i++) {
      splitRoof([back[i-1],front[i-1],front[i]]);
      splitRoof([back[i-1],front[i],back[i]]);
    }
    wall(back[0],front[0],'end');
    wall(front.at(-1),back.at(-1),'end');
  }
  const back=rows[0], front=rows.at(-1);
  for (let i=1; i<us.length; i++) {
    wall(back[i],back[i-1],'side');
    wall(front[i-1],front[i],'side');
  }
  if(item.plastic) {
    for(let row=1;row<rows.length;row++) for(let column=1;column<us.length;column++)
      face([rows[row-1][column-1],rows[row-1][column],rows[row][column],rows[row][column-1]].map(floor),'bottom');
    const mapped=new Map();
    for(const triangle of triangles) triangle.points=triangle.points.map(point=>{
      if(!mapped.has(point)) {
        const result=deformPoint(item,point);
        result.reference=[...point];mapped.set(point,result);
      }
      return mapped.get(point);
    });
  } else face([back[0],back.at(-1),front.at(-1),front[0]].map(floor),'bottom');
  return triangles;
}

export function channels(color) {
  if (typeof color === 'number') return [color>>16&255,color>>8&255,color&255];
  let hex=String(color).replace(/^#/, '');
  if (hex.length===3) hex=[...hex].map(c=>c+c).join('');
  return /^[a-f0-9]{6}$/i.test(hex) ? channels(parseInt(hex,16)) : [147,158,161];
}

// An illustrative 3D Voronoi tissue in normalized material coordinates. Site
// order never depends on active count. Cuts map back into the ancestral domain.
export function grainSites(seed,count) {
  let state=2166136261;
  for(const ch of String(seed))state=Math.imul(state^ch.charCodeAt(0),16777619);
  function random() {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return (state+.5)/4294967296;
  }
  return Array.from({length:count},(_,id)=>{
    const azimuth=random()*Math.PI*2, vertical=2*random()-1;
    const radius=Math.sqrt(1-vertical*vertical);
    return {id,x:random(),y:random(),z:random(),tone:.89+.21*random(),rank:random(),
      direction:[radius*Math.cos(azimuth),vertical,radius*Math.sin(azimuth)]};
  });
}

export function sectionAtlas(item,features,progress=1,axis='z') {
  const t=item.thermal??{}, fraction=t.solidFraction??1;
  const sites=grainSites(t.grainSeed??t.seed??item.seed,clamp(t.nuclei??96,0,512));
  const [start,end]=item.domain??[0,1], span=end-start;
  const width=clamp(Math.round(192*span),48,192),height=96;
  const pixels=new Uint8ClampedArray(width*height*3),labels=new Uint16Array(width*height);
  const grains=new Int16Array(width*height);
  const swatches=features.map(f=>channels(f.color));
  const liquid=features.findIndex(f=>f.id==='liquid');
  const solids=features.map((f,i)=>({index:i,weight:Math.max(.002,f.referenceMassFraction??f.fraction??1)}))
    .filter(f=>f.index!==liquid);
  const weight=solids.reduce((sum,f)=>sum+f.weight,0);
  for(const site of sites) {
    let rank=site.rank*weight;
    site.label=solids.find(f=>(rank-=f.weight)<=0)?.index??solids.at(-1)?.index??liquid;
  }

  // Along each scanline all squared distances share a quadratic term. The
  // lower envelope of the remaining lines gives exact nearest sites in O(N+W)
  // per row after a single sort. The plane can move without voxel resampling.
  const dy=sectionHeight(1,0,progress,axis)-sectionHeight(0,0,progress,axis);
  for(const site of sites)site.slope=-2*(span*site.x+dy*site.y);
  sites.sort((a,b)=>b.slope-a.slope);
  const envelope=[], starts=[];
  for(let j=0;j<height;j++) {
    const z=(j+.5)/height,y0=.5+sectionHeight(0,z,progress,axis);
    envelope.length=starts.length=0;
    for(const site of sites) {
      site.intercept=(start-site.x)**2+(y0-site.y)**2+(z-site.z)**2;
      let at=-Infinity, skip=false;
      while(envelope.length) {
        const last=envelope.at(-1);
        if(site.slope===last.slope && site.intercept>=last.intercept){skip=true;break}
        at=site.slope===last.slope ? -Infinity : (site.intercept-last.intercept)/(last.slope-site.slope);
        if(at>starts.at(-1))break;
        envelope.pop();starts.pop();
      }
      if(!skip){starts.push(envelope.length?at:-Infinity);envelope.push(site)}
    }
    let k=0;
    for(let i=0;i<width;i++) {
      const u=(i+.5)/width,x=start+u*span,y=y0+dy*u,p=j*width+i;
      while(k+1<starts.length && starts[k+1]<=u)k++;
      const site=envelope[k];
      let index=site?.label??Math.max(0,liquid),growth=1;
      if(liquid>=0) {
        if(fraction<=0 || !site)growth=0;
        else if(fraction<1) {
          const d2=(x-site.x)**2+(y-site.y)**2+(z-site.z)**2;
          const arrival=1-Math.exp(-4.19*sites.length*d2*Math.sqrt(d2));
          growth=clamp((fraction-arrival)/.025+.5,0,1);
        }
      }
      grains[p]=growth<.5 || !site ? -1 : site.id;
      labels[p]=growth<.5 ? liquid : index;
      let tone=site?.tone??1;
      if(site && growth>0) {
        const [dx,dy,dz]=site.direction,across=x*dx+y*dy+z*dz;
        const id=features[index]?.id;
        if(id==='pearlite')tone*=.86+.14*Math.cos(across*280);
        else if(id==='martensite'||id==='tempered')
          tone*=1-(.25-.20*(features[index].temperBand??0)/16)*Math.max(0,Math.cos(across*305+2*Math.sin(z*16)))**4;
        else tone+=.035*Math.cos(across*30);
        if((i>0 && grains[p-1]!==grains[p]) || (j>0 && grains[p-width]!==grains[p]))tone*=.79;
      }
      const solid=swatches[index]??[165,166,160], melt=swatches[liquid]??solid;
      for(let c=0;c<3;c++)pixels[3*p+c]=growth*solid[c]*tone+(1-growth)*melt[c];
    }
  }
  return {width,height,pixels,labels,grains,features};
}
