import {recoveredStudies} from './lesson-retry.js';
// Only labels and routes are needed to search the directory at startup.
export const labs = [
  ['curriculum','textbook','学习路线与自测','Study routes and practice',
    '选择学习目标，沿同一套教材走到实验与自测。','Choose a goal and follow the same chapters into experiments and self-assessment.',
    '先独立写下判断，再展开提示并核对单位。','Write a prediction before looking at hints and checking units.',
    'atlas-1 discover marine','课程 练习 习题 revision course problems'],
  ['thermodynamics','thermodynamics','自由能与相平衡','Free energy and equilibrium',
    '拖动样点，追踪两个切点。','Drag the sample to track both contacts.',
    '虚构 A–B 体系的摩尔分数不能直接读作铁碳图的质量百分数。','The mole fraction of this hypothetical A–B system is distinct from mass percent in the iron–carbon diagram.',
    'atlas-3 phase-diagram diffusion validation','公切线 旋节线 双节线 化学势 正规溶液 binodal spinodal common tangent chemical potential regular solution'],
  ['crystal','crystal','晶胞与缺陷','Cells and defects',
    '转动晶胞，沿一个方向看原子，再选晶面。','Rotate a cell, look down a direction and cut a plane.',
    '改变晶格常数可以检验几何关系。相的稳定性还需要自由能等信息。','Vary lattice parameters to check geometry. Phase stability needs additional evidence such as free energy.',
    'atlas-1 atlas-2 diffusion grains','空位 位错 柏氏 渗碳体 晶面 密勒 Fe₃C Miller Burgers dislocation BCC HCP FCC cementite'],
  ['diffusion','diffusion','扩散与渗碳','Diffusion and carburizing',
    '比较同一截面在两种条件下的浓度分布。','Compare two concentration profiles across the same section.',
    '先区分封闭边界和外部供给，再检查物质守恒。','Identify closed and supplied boundaries before auditing the balance.',
    'atlas-2 crystal grains thermodynamics','菲克 守恒 通量 梯度 Fick gradient flux'],
  ['grains','grains','形核、晶粒与强化','Nucleation, grains and strength',
    '改变形核与长大条件，观察多晶组织的演化。','Change nucleation and growth conditions to examine a polycrystal.',
    '形貌、模型迭代和真实时间需要分别解释。','Distinguish morphology, model iterations and elapsed physical time.',
    'atlas-4 atlas-7 crystal diffusion','再结晶 过冷度 晶界 Hall–Petch polycrystal recrystallization'],
  ['continuity','continuity','从毛坯到装配','From stock to assembly',
    '选一件工件，沿工序追踪实际尺寸、检验记录和装配结果。','Follow one workpiece through machining, inspection and assembly.',
    '改变工艺前先保留原路线，比较材料去向、测量和失效原因。','Keep the original route before changing it. Compare material balance, measurements and failure mechanisms.',
    'engineering dossier marine atlas-11','轴承 车削 传动轴 干涉 公差 几何 shaft bearing service manufacture uncertainty'],
  ['validation','validation','实测数据与模型核查','Evidence and model checks',
    '从一个读数追到公式、材料条件和实验依据。','Trace a reading back to its equation, material conditions and experimental evidence.',
    '先看试样是否独立，再用残差判断模型在哪些条件下失效。','Check specimen independence before using residuals to identify where a model fails.',
    'atlas-7 thermodynamics continuity','证据 标定 来源 可信度 残差 误差 数据集 validation calibration data references confidence residual'],
  ['marine','marine','轮机材料与服役','Marine materials in service',
    '选择零件，比较制造条件和服役环境如何改变失效线索。','Select a part and compare how manufacture and service conditions alter the evidence for failure.',
    '仅供课堂推理。不能用于船舶设计、检验签发、维修放行或安全操作。','For classroom reasoning only. Never use these results for ship design, inspection approval, maintenance release or safe operation.',
    'engineering continuity atlas-12 validation','曲轴 气缸套 活塞环 排气阀 螺旋桨 艉轴 锅炉管 叶轮 crankshaft liner ring valve propeller stern tube boiler impeller']
].map(([id,entry,title,enTitle,intro,enIntro,body,enBody,links,keywords])=>({
  id,entry,title,intro,paragraphs:[body],group:'专题研习',related:links.split(' '),
  keywords,sources:[],figure:'study',en:[enTitle,enIntro,enBody]
}));

const sheets=new Map();
function stylesheet(doc,base) {
  const url=new URL('./'+base+'.css',import.meta.url);
  const revision=new URL(import.meta.url).searchParams.get('rev');
  if(revision)url.searchParams.set('rev',revision);
  if(!sheets.has(url.href))sheets.set(url.href,new Promise((resolve,reject)=>{
    const link=doc.createElement('link');
    link.rel='stylesheet';
    link.href=url.href;
    link.onload=resolve;
    link.onerror=()=>{
      sheets.delete(url.href);
      link.remove();
      reject(new Error('Style unavailable: '+base));
    };
    doc.head.append(link);
  }));
  return sheets.get(url.href);
}

export async function loadStudy(doc,topic,retry) {
  if(!labs.includes(topic))throw new RangeError('Unknown study');
  const base=topic.entry;
  retry=retry||recoveredStudies.has(base);
  const css=['crystal','diffusion','grains'].includes(base)?'microstructure-lab':base;
  const [api]=await Promise.all([import('./'+base+'-view.js'+(retry?'?retry':'')),
    stylesheet(doc,'lab-ui'),stylesheet(doc,css)]);
  if(retry)recoveredStudies.add(base);
  return api;
}
