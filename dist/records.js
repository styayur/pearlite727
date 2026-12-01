import { VERSION, LATTICES, MATERIALS, TASKS } from './data.js';
import { CONST } from './science.js';

// Decode into a new object before applying anything to the running experiment.
// Do not accept inherited object keys or import arbitrary HTML/source metadata.
export function decodeExperimentRecord(record) {
  if(!record || record.application!=='PearLite727' || record.version!==VERSION || record.dataset!==CONST.DATASET) throw new Error('需要当前版本与数据集的珠熹727记录');
  const s=record.state;
  if(!s || typeof s!=='object' || Array.isArray(s))throw new Error('记录缺少有效状态');
  const ownChoice=(table,value)=>typeof value==='string'&&Object.hasOwn(table,value);
  if(!['microstructure','lattice','solidification','specimen'].includes(s.mode))throw new Error('无效观察模式');
  if(!ownChoice(LATTICES,s.lattice)||!ownChoice(MATERIALS,s.material))throw new Error('未知晶胞或材料资料');
  if(!['heterogeneous','homogeneous'].includes(s.nucleation)||!['none','inoculation'].includes(s.treatment))throw new Error('未知形核或处理方式');
  const numbers={carbon:[0,6.67],temperature:[20,1600],cooling:[.25,4],stress:[0,290],cursor:[0,320],seed:[0,4294967295]};
  for(const [key,[min,max]]of Object.entries(numbers)) if(!Number.isFinite(s[key])||s[key]<min||s[key]>max)throw new Error('参数超出范围：'+key);
  if(!Number.isInteger(s.seed)||!Number.isInteger(s.cursor))throw new Error('种子与时间索引必须为整数');
  for(const key of ['cutaway','auto','wide'])if(typeof s[key]!=='boolean')throw new Error('开关类型无效：'+key);
  const result={mode:s.mode,carbon:s.carbon,temperature:s.temperature,lattice:s.lattice,grainCount:48,seed:s.seed,cutaway:s.cutaway,auto:s.auto,wide:s.wide,
    plotView:s.plotView==='pure'?'pure':'phase',cooling:s.cooling,nucleation:s.nucleation,treatment:s.treatment,coolingPlot:['time','grain','undercooling'].includes(s.coolingPlot)?s.coolingPlot:'time',cursor:s.cursor,material:s.material,stress:s.stress,activeTask:TASKS.some(t=>t.id===s.activeTask)?s.activeTask:'pearlite'};
  // Enforce the same cross-field rules as the interactive controls.
  if(result.plotView==='pure')result.carbon=0;
  if(result.treatment==='inoculation')result.nucleation='heterogeneous';
  if(result.carbon>2.14)result.wide=true;
  let baselineInputs=null;
  if(record.baseline){
    const b=record.baseline.inputs;
    if(!b||!Number.isFinite(b.cooling)||b.cooling<.25||b.cooling>4||!Number.isInteger(b.seed)||b.seed<0||b.seed>4294967295||!['none','inoculation'].includes(b.treatment)||!['homogeneous','heterogeneous'].includes(b.nucleation))throw new Error('对照实验参数无效');
    baselineInputs={cooling:b.cooling,seed:b.seed,treatment:b.treatment,nucleation:b.treatment==='inoculation'?'heterogeneous':b.nucleation};
  }
  return {state:result,baselineInputs};
}
