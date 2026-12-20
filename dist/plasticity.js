export const plasticVersion = 'plasticity-1';
export const segmentCount = 16;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function plasticState(item) {
  return item.plastic ?? {
    version:plasticVersion, evidence:'illustrative', ancestor:item.materialOrigin??item.origin??item.id, revision:0, scale:[1,1,1],
    nodes:Array.from({length:segmentCount+1},(_,index)=>({u:index/segmentCount,q:0,y:0,z:0,work:0})),
    events:[]
  };
}

export function samplePlastic(state, u) {
  const nodes=state.nodes;
  const index=Math.max(1,nodes.findIndex(node=>node.u>=u));
  const right=nodes[u>=1?nodes.length-1:index], left=nodes[u>=1?nodes.length-2:index-1];
  const fraction=clamp((u-left.u)/(right.u-left.u),0,1);
  return {q:left.q+fraction*(right.q-left.q),y:left.y+fraction*(right.y-left.y),
    z:left.z+fraction*(right.z-left.z),work:left.work+fraction*(right.work-left.work)};
}

export function deformPoint(item, point) {
  if(!item.plastic) return [...point];
  const state=item.plastic, local=samplePlastic(state,point[0]/item.size[0]+.5);
  return [point[0]*state.scale[0],point[1]*state.scale[1]*Math.exp(-local.q)+local.y,
    point[2]*state.scale[2]*Math.exp(local.q)+local.z];
}

export function referencePoint(item, point) {
  if(!item.plastic) return [...point];
  const state=item.plastic, x=point[0]/state.scale[0], local=samplePlastic(state,x/item.size[0]+.5);
  return [x,(point[1]-local.y)/state.scale[1]*Math.exp(local.q),
    (point[2]-local.z)/state.scale[2]*Math.exp(-local.q)];
}

export function materialCoordinate(item, point) {
  const reference=referencePoint(item,point), domain=item.domain??[0,1];
  return {ancestor:item.plastic?.ancestor??item.materialOrigin??item.origin??item.id,
    coordinate:[domain[0]+(reference[0]/item.size[0]+.5)*(domain[1]-domain[0]),
      reference[1]/item.size[1]+.5,reference[2]/item.size[2]+.5],
    evidence:'illustrative',model:plasticVersion};
}

export function shapeKnots(item) {
  if(!item.plastic) return [0,1];
  return item.plastic.nodes.some(node=>node.q || node.y || node.z) ? item.plastic.nodes.map(node=>node.u) : [0,1];
}

export function validPlastic(item, state=item.plastic) {
  if(!state) return true;
  const finite=(values,low,high)=>Array.isArray(values)&&values.every(value=>Number.isFinite(value)&&value>=low&&value<=high);
  if(state.version!==plasticVersion || state.evidence!=='illustrative' || typeof state.ancestor!=='string' || !/^p[1-9]\d{0,8}$/.test(state.ancestor) ||
    !Number.isSafeInteger(state.revision) || state.revision<0 ||
    !finite(state.scale,.2,5) || state.scale.length!==3 || Math.abs(state.scale.reduce((a,b)=>a*b,1)-1)>1e-9 ||
    !Array.isArray(state.nodes) || state.nodes.length<2 || state.nodes.length>19 ||
    !Array.isArray(state.events) || state.events.length>48) return false;
  if(state.nodes[0].u!==0 || state.nodes.at(-1).u!==1) return false;
  for(const [index,node] of state.nodes.entries()) {
    if(!node || !finite([node.u],0,1) || !finite([node.q],-.65,.65) ||
      !finite([node.y,node.z],-12,12) || !finite([node.work],0,1)) return false;
    const width=item.size[2]*state.scale[2]*Math.exp(node.q);
    const height=item.size[1]*state.scale[1]*Math.exp(-node.q);
    if(Math.min(width,height,item.size[0]*state.scale[0])<.1-1e-9 || Math.max(width,height,item.size[0]*state.scale[0])>48) return false;
    if(index) {
      const previous=state.nodes[index-1], span=(node.u-previous.u)*item.size[0]*state.scale[0];
      if(span<=0 || Math.hypot(node.y-previous.y,node.z-previous.z)>span*.8+1e-9 ||
        Math.abs(node.q-previous.q)>.16+1e-9) return false;
    }
  }
  return state.events.every(event=>event && ['press','bend','contact','tool','roll','draw','straighten'].includes(event.mode) &&
    Number.isInteger(event.axis) && event.axis>=0 && event.axis<=2 &&
    finite(event.point,0,1) && event.point.length===3 && Number.isFinite(event.amount) && event.amount>=0 && event.amount<=.3);
}

export function deform(item, {mode,axis=1,point=[.5,1,.5],amount,sign=-1,span=.38}) {
  if(item.fixture) throw Error('支承的几何固定，请加工放在其上的材料');
  if(!['press','bend','contact','tool','roll','draw','straighten'].includes(mode) || ![0,1,2].includes(axis) ||
    !Number.isFinite(amount) || amount<0 || !Number.isFinite(span) || span<=0)
    throw Error('变形参数无效');
  const state=structuredClone(plasticState(item));
  const dose=clamp(amount,0,.25);
  if(mode==='straighten') {
    if(!state.nodes.some(n=>Math.abs(n.y)+Math.abs(n.z)>1e-6))throw Error('请先选择已弯折的材料');
    for(const n of state.nodes) {
      n.work=clamp(n.work+dose*Math.min(1,Math.hypot(n.y,n.z)),0,1);
      n.y*=1-dose*4;n.z*=1-dose*4;
    }
  } else if(mode==='roll'||mode==='draw') {
    const strain=mode==='draw'?[dose,-dose/2,-dose/2]:[dose*.9,-dose,dose*.1];
    state.scale=state.scale.map((x,i)=>x*Math.exp(strain[i]));
    for(const node of state.nodes)node.work=clamp(node.work+dose,0,1);
  } else if(mode==='bend') {
    if(axis===0 || item.size[0]*state.scale[0]<3*item.size[axis]*state.scale[axis])
      throw Error('弯折需要沿长度放置的棒或片，并从侧向压入');
    for(const node of state.nodes) {
      const profile=Math.max(0,1-((node.u-.5)/span)**2);
      node[axis===1?'y':'z']+=sign*dose*item.size[0]*state.scale[0]*profile;
      node.work=clamp(node.work+dose*profile,0,1);
    }
  } else {
    const spread=axis===0?1:0;
    state.scale[axis]*=Math.exp(-dose);
    state.scale[spread]*=Math.exp(dose*.5);
    state.scale[3-axis-spread]*=Math.exp(dose*.5);
    for(const node of state.nodes) {
      const influence=mode==='contact'?Math.max(0,1-Math.abs(node.u-point[0])/.3):1;
      if(mode==='contact' && axis!==0) node.q+=(axis===1?1:-1)*dose*.5*influence;
      node.work=clamp(node.work+dose*influence,0,1);
    }
  }
  state.revision++;
  state.events.push({mode,axis,point:[...point],amount:dose});
  if(state.events.length>48) state.events.shift();
  if(!validPlastic(item,state)) throw Error('已到本模型的厚度、曲率或局部变形边界，可换方向或切分后继续');
  item.plastic=state;
  return dose;
}

export function cutPlastic(parent, child, start, end) {
  if(!parent.plastic) return;
  const state=structuredClone(parent.plastic), middle=(start+end)/2;
  const center=deformPoint(parent,[(middle-.5)*parent.size[0],0,0]);
  const locations=[start,...state.nodes.map(node=>node.u).filter(u=>u>start&&u<end),end];
  state.nodes=locations.map(u=>({...samplePlastic(parent.plastic,u),u:(u-start)/(end-start)}));
  for(const node of state.nodes) {node.y-=center[1];node.z-=center[2]}
  state.events=state.events.filter(event=>event.point[0]>=start&&event.point[0]<=end)
    .map(event=>({...event,point:[(event.point[0]-start)/(end-start),event.point[1],event.point[2]]}));
  child.plastic=state;
  child.cutOffset=center;
}

export function supportBoxes(item) {
  const [length,height,width]=item.size;
  return [
    {size:[length,height*.2,width],offset:[0,-height*.4,0]},
    ...[-1,1].map(sign=>({size:[length*.12,height*.8,width],offset:[sign*length*.38,height*.1,0]}))
  ];
}
