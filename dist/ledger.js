// The legacy recent-event window remains readable. Earlier operations belong
// to the same specimen and are copied with it, never shared mutable state.
export const events=p=>[...(p.priorOperations??[]),...p.history];
export function appendEvent(p,action,detail='') {
  p.history.push({action,detail});
  if(p.history.length>48)(p.priorOperations??=[]).push(p.history.shift());
}
export function validEvents(p) {
  const event=e=>e && typeof e.action==='string' && e.action.length<=48 &&
    typeof e.detail==='string' && e.detail.length<=240;
  return Array.isArray(p.history)&&p.history.length<=48&&p.history.every(event)&&
    (p.priorOperations===undefined||Array.isArray(p.priorOperations)&&p.priorOperations.every(event));
}
export const eligible=p=>!!p && !p.parent&&!p.fixture&&!p.parts.length&&
  (!!p.thermal||!!p.reference||!!p.container?.batches.length);
export const pinLimit=8;
export function checkpoint(scene,id) {
  const root=scene.items.find(p=>p.id===id);
  if(!eligible(root))throw Error('请选择独立试样或已装料的容器');
  const pins=scene.milestones??=[];
  if(pins.length>=pinLimit)throw Error('关键状态已满，请先导出或移除一项');
  const copy=structuredClone(root);
  delete copy.support;
  pins.push(copy);
  return id;
}
