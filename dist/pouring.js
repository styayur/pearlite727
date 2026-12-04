import { batchOf, fullyLiquid, transfer, pourGeometry, pourLip, available } from './material-flow.js';
import { rotateVector } from './containers.js';
import { density } from './materials.js';

// Runtime-only gesture. A fixed simulation tick commits bounded transactions.
// Alignment uses the normal swept holding spring, including collision release.
export function createPouring({getScene,physics,onStop=()=>{}}) {
  let gesture=null;
  function stop(message) {
    const active=!!gesture;
    delete getScene().pourStream;
    gesture=null;
    if(active)onStop(message);
  }
  function start(sourceId,targetId,grams=null) {
    stop();
    const scene=getScene(),source=scene.items.find(p=>p.id===sourceId),target=scene.items.find(p=>p.id===targetId);
    if(!source?.container || !target?.container || source===target || source.stored || target.stored)
      throw Error('请选择不同的台面容器');
    if(scene.held!==sourceId)throw Error('先拿起供料容器，再选择接收模具');
    if(scene.paused)throw Error('继续模拟时间后再浇注');
    fullyLiquid(batchOf(source));
    if(grams!==null && (!Number.isFinite(grams)||grams<=0||grams>batchOf(source).flow.mass+1e-8))
      throw Error('浇注质量须为不超过当前余量的有限正数');
    if(batchOf(target))fullyLiquid(batchOf(target));
    const up=rotateVector(source.motion.rotation,[0,1,0]);
    if(rotateVector(target.motion.rotation,[0,1,0])[1]<.98)throw Error('请先将接收容器开口朝上放稳');
    const aligned=pourGeometry(source,target);
    if(!aligned && up[1]<.98)throw Error('先将供料容器扶正，或将倾斜开口移到模腔上方');
    const radius=Math.hypot(...source.size)/2;
    const height=Math.max(source.motion.position[1],target.motion.position[1]+target.size[1]/2+radius+3);
    gesture={scene,sourceId,targetId,remaining:grams,phase:aligned?'pour':'lift',height,
      origin:[...source.motion.position],ticks:0};
  }
  function step(dt) {
    if(!gesture)return false;
    const scene=getScene(),g=gesture;
    const source=scene.items.find(p=>p.id===g.sourceId),target=scene.items.find(p=>p.id===g.targetId);
    if(scene!==g.scene || scene.paused || scene.held!==g.sourceId || !source || !target ||
      source.stored || target.stored) {stop('浇注已停止，已转移物料保留');return false}
    if(++g.ticks>60*45) {stop('对准超时，已停止浇注');return false}
    const position=source.motion.position;
    if(g.phase==='lift') {
      physics.target([g.origin[0],g.height,g.origin[2]]);
      if(Math.abs(position[1]-g.height)<.05)g.phase='move';
      return false;
    }
    if(g.phase==='move') {
      physics.target([target.motion.position[0],g.height,target.motion.position[2]]);
      if(Math.hypot(position[0]-target.motion.position[0],position[2]-target.motion.position[2])<.05) {
        physics.turn('x',Math.PI/3);g.phase='tilt';
      }
      return false;
    }
    const up=rotateVector(source.motion.rotation,[0,1,0]);
    if(g.phase==='tilt' && Math.abs(up[1]-.5)<.02)g.phase='pour';
    if(g.phase==='tilt')return false;
    const lip=pourLip(source),top=target.motion.position[1]+target.size[1]/2;
    physics.target([target.motion.position[0]-lip[0],top+4-lip[1],target.motion.position[2]-lip[2]]);
    const geometry=pourGeometry(source,target);
    if(!geometry) {delete scene.pourStream;return false}
    try {
      const batch=batchOf(source);
      fullyLiquid(batch);
      // 7 cm³ per simulation second at this tilt. No real flow calibration.
      const room=available(target,batch.recipe);
      if(room<=1e-8) {stop('接收容器已满，转移停止');return false}
      const rate=7*Math.max(.1,Math.sin(geometry.tilt))*density(batch.recipe);
      const grams=Math.min(rate*Math.min(dt,1/60),batch.flow.mass,room,g.remaining??Infinity);
      transfer(scene,source,target,grams);
      scene.pourStream=geometry;
      physics.updateLoads();
      if(g.remaining!==null)g.remaining=Math.max(0,g.remaining-grams);
      if(!batchOf(source))stop('供料批次已全部转移');
      else if(g.remaining!==null && g.remaining<1e-8)stop('已达到指定浇注质量');
      return true;
    } catch(error) {stop(error.message);return false}
  }
  return {start,stop,step,get active(){return !!gesture}};
}
