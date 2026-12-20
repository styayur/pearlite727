import {frontsOf,localProduct} from './solid-state.js';
import {slowCooled} from './science.js';
import { constituents } from './material-sections.js';
import { materialCoordinate, samplePlastic } from './plasticity.js';
import { isReference, fractionOf } from './kinetics.js';

export const microVersion = 'metallogenesis-1';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fields = new Map();
let builds = 0;

// Only the reconstruction contract is saved. Spatial indices belong to an
// observation and can be discarded without changing any material identity.
export function initializeMicro(item, initialization = 'supplied') {
  if (isReference(item)) {
    return item.micro = {
      version:microVersion, evidence:'illustrative', owner:item.id,
      generation:0, seed:item.seed, initialization:'kinetics',
      copiedFrom:null, previous:[]
    };
  }
  let owner = item.materialOrigin ?? item.plastic?.ancestor ?? item.origin ?? item.id;
  if(initialization === 'legacy-unknown') {
    const history = item.history ?? [], copied = history.findLastIndex(entry=>entry.action === '沙盒复制');
    const firstCut = history.slice(copied + 1).find(entry=>entry.action === '切开');
    // Old copies retained the source's materialOrigin. A later cut records
    // the copied parent's ID, which recovers the independent branch.
    if(copied >= 0) owner = firstCut?.detail.match(/^(p[1-9]\d*) → /)?.[1] ?? item.id;
    else if(!item.domain) owner = item.id;
  }
  return item.micro = {
    version:microVersion, evidence:'illustrative', owner,
    generation:0, seed:item.thermal.grainSeed, initialization,
    copiedFrom:null, previous:[]
  };
}
export function fieldIdentity(item) {
  const m = item.micro;
  return `${m?.owner ?? item.materialOrigin ?? item.origin ?? item.id}@${m?.generation ?? 0}`;
}
export function remeltMicro(item) {
  const previous = item.micro ?? initializeMicro(item, 'legacy-unknown');
  item.micro = {...previous, owner:item.id, generation:previous.generation + 1,
    seed:item.thermal.grainSeed, initialization:'solidification',
    previous:[...previous.previous, fieldIdentity(item)].slice(-16)};
}
export function copyMicro(source, copy) {
  const state = source.micro ?? initializeMicro(source, 'legacy-unknown');
  copy.micro = {...structuredClone(state), owner:copy.id, copiedFrom:fieldIdentity(source)};
  if(isReference(copy)) return;
  copy.materialOrigin = copy.id;
  if(copy.plastic) copy.plastic.ancestor = copy.id;
}
export function validMicro(item) {
  const m = item.micro, id = x => typeof x === 'string' && /^p[1-9]\d{0,8}$/.test(x);
  const identity = x => typeof x === 'string' && /^p[1-9]\d{0,8}@\d{1,12}$/.test(x);
  if(isReference(item))
    return !!m && m.version === microVersion && m.evidence === 'illustrative' &&
      id(m.owner) && m.owner === item.id && m.seed === item.seed &&
      m.generation === 0 && m.initialization === 'kinetics' &&
      m.copiedFrom === null && m.previous.length === 0;
  return !!m && m.version === microVersion && m.evidence === 'illustrative' &&
    id(m.owner) && Number.isSafeInteger(m.generation) && m.generation >= 0 && m.generation < 1e12 &&
    m.seed === item.thermal.grainSeed &&
    ['supplied','legacy-unknown','solidification'].includes(m.initialization) &&
    (m.copiedFrom === null || identity(m.copiedFrom)) &&
    Array.isArray(m.previous) && m.previous.length <= 16 && m.previous.every(identity);
}
export function grainSites(seed, count, mode = 'initial') {
  let state = 2166136261;
  for(const ch of String(seed)) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function random() {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return (state + .5) / 4294967296;
  }
  return Array.from({length:count}, (_,id) => {
    const azimuth = random()*Math.PI*2, vertical = 2*random()-1;
    const radius = Math.sqrt(1-vertical*vertical);
    const site = {id,x:random(),y:random(),z:random(),tone:.89+.21*random(),rank:random(),
      direction:[radius*Math.cos(azimuth),vertical,radius*Math.sin(azimuth)]};
    // Initial ranks grow in a stable order. Boundary-assisted nuclei live on
    // six existing interfaces. Inoculants provide distributed internal sites.
    if(mode === 'heterogeneous') site[['x','y','z'][id%3]] = Math.floor(id/3)%2 ? .98 : .02;
    return site;
  });
}
function siteMode(item) {
  const input = item.thermal?.front ?? item.thermal?.lastSolidification;
  return input?.treatment === 'inoculation' ? 'inoculation' : input?.nucleation ?? 'initial';
}
function tree(sites, depth = 0) {
  if(!sites.length) return null;
  const axis = ['x','y','z'][depth%3], ordered = sites.slice().sort((a,b)=>a[axis]-b[axis]);
  const mid = ordered.length >> 1;
  return {site:ordered[mid],axis:depth%3,
    left:tree(ordered.slice(0,mid),depth+1),right:tree(ordered.slice(mid+1),depth+1)};
}
export function materialField(item) {
  const t = item.thermal ?? {};
  const count = clamp(t.grains?(t.grains.route==='normalize'?192:136):t.nuclei ?? 96,0,512), mode = siteMode(item);
  const seed = item.micro?.seed ?? t.grainSeed ?? t.seed ?? item.seed;
  const epoch=t.grains?.epoch??0,metric=t.grains?.metric;
  const key = [seed,count,mode,epoch,metric?.join()].join('/');
  let field = fields.get(key);
  if(!field) {
    const sites = grainSites((seed+Math.imul(epoch,0x9e3779b9))>>>0,count,mode);
    field = {sites,tree:tree(sites),metric};
    if(fields.size >= 8) fields.delete(fields.keys().next().value);
    fields.set(key,field); builds++;
  }
  return field;
}
export function nearestGrain(field, point, pair=false) {
  let best = null, distance = Infinity, second=Infinity;
  function visit(node) {
    if(!node) return;
    const s = node.site, m=field.metric;
    const d=m?((point[0]-s.x)*m[0])**2+((point[1]-s.y)*m[1])**2+((point[2]-s.z)*m[2])**2:
      (point[0]-s.x)**2+(point[1]-s.y)**2+(point[2]-s.z)**2;
    if(d < distance || d === distance && s.id < best.id) {second=distance;distance=d;best=s}
    else if(d<second)second=d;
    const delta = (point[node.axis]-s[['x','y','z'][node.axis]])*(field.metric?.[node.axis]??1);
    visit(delta < 0 ? node.left : node.right);
    if(delta*delta <= (pair?second:distance)) visit(delta < 0 ? node.right : node.left);
  }
  visit(field.tree);
  return pair?{site:best,distance,second}:{site:best,distance};
}
const phaseInfo = {
  alpha:['铁素体','#bacbd0','bcc'], gamma:['奥氏体','#77aaa8','fcc'],
  delta:['δ 铁素体','#91bdb6','bcc'], cementite:['渗碳体','#c49b6a','compound'],
  martensite:['马氏体','#728898',null], carbide:['碳化物（种类未定）','#ba8656',null],
  bainite:['贝氏体','#7d958f','bcc'],
  copper:['铜固相','#cb9774','fcc'], aluminium:['铝固相','#b9c8c9','fcc'],
  liquid:['液相','#ce876c',null], unresolved:['相待定','#a8a29c',null]
};
const phaseDescriptions = Object.fromEntries(Object.entries(phaseInfo).map(([id,[name,color,cell]])=>
  [id,Object.freeze({id,name,color,cell,kind:id==='unresolved'?'unknown':'phase'})]));
export function phaseDescription(id) {
  return phaseDescriptions[id] ?? phaseDescriptions.unresolved;
}
export function microFeatures(item) {
  const rows = constituents(item);
  const result = [...rows];
  for(const f of rows) {
    const ids = f.id === 'pearlite' ? ['alpha','cementite'] :
      f.id === 'tempered' ? ['alpha','carbide'] : [];
    for(const id of ids) if(!result.some(row=>row.id===id))
      result.push({...phaseDescription(id),description:'同一材料场中的相。空间占比为形貌示意。',evidence:'illustrative',fraction:null});
  }
  const f=frontsOf(item);
  if(f) {
    for(const id of ['alpha','cementite','gamma'])if(!result.some(p=>p.id===id))
      result.push({...phaseDescription(id),evidence:'illustrative',fraction:null});
  }
  return result;
}
export function fieldSignature(item) {
  const t = item.thermal ?? {};
  // Quantizing the measured fraction bounds rebuilds while it advances.
  const kinetics = isReference(item) ? ['kinetics',item.kinetics.holdT,item.kinetics.phase,Math.round(fractionOf(item)*100)] : [];
  return [fieldIdentity(item),item.micro?.seed ?? t.grainSeed,t.nuclei,t.solidFraction,siteMode(item),
    JSON.stringify(frontsOf(item)),JSON.stringify(t.grains),t.structure,item.plastic?.revision,t.coldWork,...kinetics,
    ...constituents(item).map(f=>`${f.id}/${f.color}/${f.referenceMassFraction}`)].join('|');
}
export function createSampler(item, features = constituents(item)) {
  const field = materialField(item), fraction = item.thermal?.solidFraction ?? 1;
  const identity = fieldIdentity(item), family=item.thermal?.grains, grainIds = field.sites.map(site=>identity+(family?'/r'+family.epoch:'')+'/g'+site.id);
  const fronts=frontsOf(item);
  const initial=fronts && slowCooled(item.recipe.carbon).constituents;
  const solids = features.filter(f=>f.id!=='liquid');
  const total = solids.reduce((sum,f)=>sum+Math.max(.002,f.referenceMassFraction??f.fraction??1),0);
  const labels = field.sites.map(site=>{
    let rank = site.rank*total;
    return solids.find(f=>(rank-=Math.max(.002,f.referenceMassFraction??f.fraction??1))<=0) ?? solids.at(-1);
  });
  return (coordinate, nearest, output) => {
    const near=fronts?nearestGrain(field,coordinate,true):nearest??nearestGrain(field,coordinate);
    const {site,distance}=near;
    const arrival = site ? 1-Math.exp(-4.19*field.sites.length*distance*Math.sqrt(distance)) : 1;
    const grown = fraction === 1 || fraction > arrival;
    const feature = grown && site ? labels[site.id] : null;
    let structure = feature?.id ?? 'liquid';
    if(fronts && grown && site) {
      const parent=site.rank<initial[0].fraction?initial[0].id:initial.at(-1).id;
      structure=localProduct(fronts,site,near,parent);
    }
    let phase = structure, morphology = 'grain';
    const across = site ? coordinate[0]*site.direction[0]+coordinate[1]*site.direction[1]+coordinate[2]*site.direction[2] : 0;
    if(structure === 'pearlite') {
      // The lamellar spacing and 18% display thickness are illustrative.
      // Neither is a volume fraction inferred from a lever-rule mass fraction.
      const wave = across*36 + .2*Math.sin(coordinate[0]*18)*Math.sin(coordinate[2]*18);
      phase = ((wave%1)+1)%1 < .18 ? 'cementite' : 'alpha';
      morphology = 'lamellae';
    } else if(structure === 'tempered') {
      const band = (feature.temperBand??1)/16;
      const particles = Math.sin(coordinate[0]*95+site.direction[0]*7)**2+
        Math.sin(coordinate[1]*95+site.direction[1]*7)**2+Math.sin(coordinate[2]*95+site.direction[2]*7)**2;
      phase = particles < .18+.55*band ? 'carbide' : 'alpha';
      morphology = 'precipitates';
    } else if(structure === 'bainite') {
      // Sheaf contrast is illustrative; the fraction shown elsewhere is measured.
      phase = 'bainite'; morphology = 'sheaves';
    } else if(structure === 'martensite') morphology = 'laths';
    if(structure.includes('ferrite')) phase = 'alpha';
    if(structure.includes('cementite')) phase = 'cementite';
    const info = phaseDescription(phase);
    let tone = site?.tone ?? 1;
    if(morphology === 'laths') tone *= .75+.25*Math.abs(Math.sin(across*130+coordinate[2]*5));
    // Raster callers may reuse one output record. Public point samples own
    // their coordinate/orientation arrays and remain safe to retain.
    const value = output ?? {};
    value.coordinate = output ? coordinate : [...coordinate];
    value.field = identity;
    value.grain = grown && site ? grainIds[site.id] : null;
    value.grainIndex = grown && site ? site.id : -1;
    value.orientation = grown && site ? output ? site.direction : [...site.direction] : null;
    value.structure = structure;
    value.phase = info.id;
    value.name = info.name;
    value.color = info.id==='unresolved' ? feature?.color??info.color : info.color;
    value.cell = info.cell;
    value.tone = tone;
    value.morphology = morphology;
    value.evidence = 'illustrative';
    value.fraction = null;
    return value;
  };
}
export const sampleMaterial = (item, coordinate) => createSampler(item)(coordinate);
export const sampleLocal = (item, point) => sampleMaterial(item,materialCoordinate(item,point).coordinate);
export function strengtheningState(item, coordinate = [.5,.5,.5]) {
  const domain = item.domain ?? [0,1], u = clamp((coordinate[0]-domain[0])/(domain[1]-domain[0]),0,1);
  return {evidence:'illustrative',historyWork:item.plastic ? samplePlastic(item.plastic,u).work : 0,
    coldWork:item.thermal?.coldWork ?? 0,localState:'schematic',density:null,strength:null};
}
export function clearMicroCache() {fields.clear()}
export function microResources() {
  return {fields:fields.size,sites:[...fields.values()].reduce((n,f)=>n+f.sites.length,0),builds};
}
