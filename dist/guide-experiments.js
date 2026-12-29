import {holdCurves,cctReferenceCurves} from './kinetics.js';
const effort=["相对力度",.1,1,.1,.6];
const passes=["变形道次",1,4,1,2];
const fraction=["贝氏体目标分数",5,90,5,30,'%'];
const crossing="首次达到目标的时间";
const options=curves=>curves.map(c=>[String(c.temperature??c.rate),String(c.temperature??c.rate)]);
// title, observable, unit, chapter, controlled parameters, interpretation
export const experiments={
 lattice:["晶胞与空位","占据晶格位置的原子数",'','structures',{
  packing:["晶胞类型",[['bcc','BCC'],['fcc','FCC']]],
  empty:["空位数",0,20,1,2]},
  "5³ 个常规晶胞，周期边界。角点按八分之一计，体心计一，面心按一半计。图是局部投影。"],
 freeze:["形核与晶粒生长","最终晶核数",'','grain-size',{
  rate:["散热倍率",.25,4,.25,1],
  inoculate:["可用形核位置",[['none',"原熔体"],['inoculation',"孕育处理"]]]},
  "比较相同体积。孕育增加异质核心，多个晶粒同时长大并相遇。尺度按晶核数的负三分之一次方估计。"],
 alloy:["固溶方式","溶质原子百分比",'at%','solutions',{
  site:["溶质位置",[['replace',"置换"],['insert',"间隙"]]],
  solute:["溶质原子数",1,15,1,5]},
  "从一百个基体原子出发。置换会移走同数基体原子，间隙固溶增加原子总数。这里只数位置，不判断溶解度。"],
 steel:["钢的缓冷组织","珠光体质量占比",'%','phase-diagram',{
  carbon:["每百克钢的碳量",.01,2.1,.01,.45,'g']},
  "缓冷到共析温度刚下方。先共析相改变剩余奥氏体的量，后者转为珠光体。渗碳体也存在于珠光体内部。"],
 cold:["冷轧与再结晶","铜的冷作记录",'','plasticity',{effort,passes,
  anneal:["后续热处理",[['no',"保留冷作"],['yes',"退火"]]]},
  "位错相互阻碍使继续塑变更难。充分退火可形成低位错新晶粒，保留宏观变形。记录是示意指标。"],
 heat:["中碳钢热处理","台面相对压入阻力",'','quenching',{
  route:["热处理路径",[['anneal',"退火"],['normalize',"正火"],['harden',"奥氏体化与淬火"],['temper',"淬火后回火"]]],
  effort:["预冷轧力度",...effort.slice(1)]},
  "先冷轧。退火慢冷，正火冷却较快。淬火抑制扩散，可形成马氏体，随后回火使碳重新分配。台面阻力不能换算硬度。"],
 ttt:["TTT · 等温转变",crossing,'s','kinetics',{
  condition:["等温温度"+' °C',options(holdCurves)],percent:fraction},
  "MC-2-2 实测等温保持段。逐条找首次过线时刻。只画实测温点，缺失表示记录内没达到。"],
 cct:["CCT · 连续冷却",crossing,'s','kinetics',{
  condition:["冷却速率"+' °C/s',options(cctReferenceCurves)],percent:fraction},
  "MC-2-2 实测，计时从约 519 °C 的记录起点开始。点为目标转变量，两条路径不足以推算整张图。"],
 tensile:["强度、塑性与韧性","断裂前单位体积功",'MJ/m³','strengthening',{
  peak:["设定抗拉强度",200,950,50,500,'MPa'],ductility:["断后伸长率示意",4,50,2,20,'%']},
  "对假设的工程应力应变折线积分。峰值表示强度，断裂应变反映塑性，面积反映拉伸韧性，不能替代断裂韧度。"],
 indent:["维氏压痕","维氏硬度示值",'HV','contact',{
  force:["试验力",10,100,10,50,'N'],diagonal:["两对角线均值",.1,.8,.01,.3,'mm']},
  "理想 136° 金刚石正四棱锥，HV ≈ 0.1891 F/d²。在同一试验力下，压痕越小，硬度越高。"],
 casting:["铸造与补缩","未补足体积",'cm³','foundry',{
  cavity:["型腔体积",50,300,10,100,'cm³'],shrink:["液态至固态体积收缩",1,8,.5,5,'%'],feed:["可供补液",0,20,.5,3,'cm³']},
  "假设通道始终畅通。型腔液与补液都收缩，缺少的固体体积是缩孔风险的提示，不能定位缺陷。"],
 forge:["锻压与体积守恒","压缩后长度",'','craft',{effort,passes},
  "轴向压缩初长为 6 的钢棒。两横向尺寸增大，三个伸缩倍率乘积为一。忽略飞边和氧化。"],
 weld:["电弧焊线能量","单位长度电弧能量",'J/mm','heating',{
  current:["恒定电流",60,250,10,120,'A'],voltage:["恒定电压",15,35,1,20,'V'],speed:["焊接速度",2,20,1,6,'mm/s']},
  "电功率除以移动速度得到 UI/v。只有一部分传入工件，热影响区还与热传导有关。"],
 turning:["车削与切屑","材料去除率",'mm³/min','craft',{
  rpm:["主轴转速",100,1200,50,500,'r/min'],feed:["每转进给",.05,.4,.05,.15,'mm'],depth:["径向切深",.25,4,.25,1,'mm']},
  "从直径 20 mm 的圆棒切去一圈。环形截面积乘每分钟进给距离，忽略空行程和刀具磨损。"]
};
