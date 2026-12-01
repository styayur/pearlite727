import { surfaceOffset } from './contact.js';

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
export function buildMesh(item, section, axisLimit=112) {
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
    const cuts = [0, 1];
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
  const plane = z => height * (0.5 - 1.4 * (z/width + 0.5 - 0.41));
  const floor = ([x,,z]) => [x,base,z];
  const cap = ([x,,z]) => [x,plane(z),z];
  const clip = ([x,y,z]) => [x,section ? Math.min(y,plane(z)) : y,z];
  function splitRoof(points) {
    if (!section) { face(points,'top'); return; }
    const outer = [], inner = [];
    let previous = points.at(-1), before = previous[1]-plane(previous[2]);
    for (const p of points) {
      const delta = p[1]-plane(p[2]);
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
    const da = a[1]-plane(a[2]), db = b[1]-plane(b[2]);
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
  face([back[0],back.at(-1),front.at(-1),front[0]].map(floor),'bottom');
  return triangles;
}

function randomSequence(seed) {
  let n=2166136261;
  for (const ch of String(seed)) n=Math.imul(n^ch.charCodeAt(0),16777619);
  return () => {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
}

export function channels(color) {
  if (typeof color === 'number') return [color>>16&255,color>>8&255,color&255];
  let hex=String(color).replace(/^#/, '');
  if (hex.length===3) hex=[...hex].map(c=>c+c).join('');
  return /^[a-f0-9]{6}$/i.test(hex) ? channels(parseInt(hex,16)) : [147,158,161];
}

// A deterministic diagram in section coordinates. Display and picking consult the
// same texel. Cell areas and spacings are illustrative, not measured fractions.
export function sectionAtlas(item, features) {
  const thermal=item.thermal||{}, rng=randomSequence(thermal.grainSeed??thermal.seed??item.seed), [l,h,w]=item.size;
  const [start,end]=item.domain??[0,1];
  const originalLength=l/(end-start);
  const grainCount=thermal.grainSize>0 ? clamp(2/thermal.grainSize**2,3,112) : 55;
  const aspect=clamp(originalLength/Math.hypot(w,h),.2,10);
  const nx=Math.max(2,Math.round(Math.sqrt(grainCount*aspect))), ny=Math.max(2,Math.round(grainCount/nx));
  const width=clamp(nx*36,120,720), height=clamp(ny*36,72,420);
  const cells=[], pixels=new Uint8ClampedArray(width*height*3), labels=new Uint16Array(width*height);
  const swatches=features.map(f=>channels(f.color));
  const liquid=features.findIndex(f=>f.id==='liquid');
  const fraction=thermal.solidFraction??1;
  const weights=features.map(f=>{
    if (f.id==='liquid' && features.length>1) return 0;
    return clamp(f.referenceMassFraction??f.fraction??1,.001,1);
  });
  const sum=weights.reduce((a,b)=>a+b,0);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
    let choice=rng()*sum, index=0;
    while(index<weights.length-1 && choice>weights[index]) choice-=weights[index++];
    const angle=rng()*Math.PI;
    cells.push({x:i+.12+.76*rng(),y:j+.12+.76*rng(),index,tone:.91+.16*rng(),cos:Math.cos(angle),sin:Math.sin(angle)});
  }
  // Keep each identified solid constituent discoverable on the visible cut.
  const solids=features.map((_,i)=>i).filter(i=>i!==liquid);
  solids.forEach((index,i)=>{
    const row=Math.floor(ny*.75), col=Math.min(nx-1,Math.floor((i+.5)*nx/solids.length));
    cells[row*nx+col].index=index;
  });
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const u=x*nx/width, v=y*ny/height;
    let best=Infinity, second=Infinity, site;
    for(let j=Math.max(0,Math.floor(v)-2);j<=Math.min(ny-1,Math.floor(v)+2);j++) {
      for(let i=Math.max(0,Math.floor(u)-2);i<=Math.min(nx-1,Math.floor(u)+2);i++) {
        const cell=cells[j*nx+i], d=(u-cell.x)**2+(v-cell.y)**2;
        if(d<best){second=best;best=d;site=cell;} else if(d<second) second=d;
      }
    }
    const index=liquid>=0 && (fraction===0 || best>fraction*second) ? liquid : site.index;
    const feature=features[index], color=swatches[index] || [165,166,160];
    let tone=site.tone*(.76+.24*clamp((second-best)*18,0,1));
    const across=u*site.cos+v*site.sin;
    if (feature?.id==='pearlite') {
      tone*=.87+.13*Math.cos(across*44);
    } else if (feature?.id==='martensite' || feature?.id==='tempered') {
      const lath=clamp(Math.cos(across*55+2*Math.sin(v*4)),0,1);
      tone*=1-(feature.id==='martensite' ? .22 : .09)*lath**4;
    } else if (feature?.id==='liquid' || feature?.kind==='unknown') {
      tone=.97+.035*Math.cos(x/width*5+y/height*2);
    }
    const p=y*width+x;
    labels[p]=index;
    for(let c=0;c<3;c++) pixels[3*p+c]=color[c]*tone;
  }
  return {width,height,pixels,labels,features};
}
