// Bind a visible top-surface hit before the tool can obscure it. Workshop commands
// replace the scene; thermal steps can change solid fractions in the same scene.
export function bindStrike(scene,hit) {
  const get=id=>scene.items.find(p=>p.id===id);
  const tool=get(scene.held),root=get(hit?.id),target=hit?.part?get(hit.part):root;
  if(!tool || !root || !target || (!['top','side','bottom'].includes(hit.surface)) ||
     !['hammer','punch'].includes(tool.kind) || ![hit.u,hit.v].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null;
  const kind=tool.kind, members=tool.parts.map(get), slot=root.parts.indexOf(target.id);
  const point={id:target.id,u:hit.u,v:hit.v};
  if(hit.materialHit)Object.assign(point,structuredClone(hit.materialHit));
  function valid(current) {
    return current===scene && scene.held===tool.id && get(tool.id)===tool &&
      tool.kind===kind && !tool.parent && !tool.stored && root!==tool &&
      get(root.id)===root && !root.parent && !root.stored && get(target.id)===target &&
      !target.parts.length && !target.stored && target.thermal?.solidFraction===1 &&
      (root===target || (slot>=0 && root.parts[slot]===target.id && target.parent===root.id)) &&
      (kind==='punch' ? !members.length && tool.thermal?.solidFraction===1 : members.length===2) &&
      tool.parts.length===members.length && members.every((p,i)=>p && get(tool.parts[i])===p &&
        p.parent===tool.id && !p.stored && p.thermal?.solidFraction===1);
  }
  return valid(scene)?{tool,root,target,kind,point,valid}:null;
}
