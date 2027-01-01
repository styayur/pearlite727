import {fitLessons} from './t-draft-fit-course.js';
import {drawingLessons} from './t-draft-draw-course.js';
export {sources} from './t-draft-sources.js';
export const lessons=[...fitLessons,...drawingLessons];
export const ratings=[
 {id:'draft-fit',output:['极限与热态装配','Limits and thermal assembly'],level:'L2',lab:'fits',
  scope:['同轴分段几何、均匀自由膨胀和极值，不计算压装弹性。','Coaxial sections, uniform free expansion and limiting dimensions. No press elasticity.']},
 {id:'draft-chain',output:['闭合环及概率区间','Closure and statistical interval'],level:'L2',lab:'fits',
  scope:['一维有向尺寸，概率区间另假定独立居中正态。','Signed one-dimensional stack. Statistical band assumes centred independent normal inputs.']},
 {id:'draft-inspection',output:['几何公差模拟','Simulated geometric inspection'],level:'L2',lab:'fits',
  scope:['九种指定合成形状和理想基准，非任意点云优化。','Nine synthetic models and ideal references. No arbitrary cloud optimisation.']},
 {id:'draft-gauge',output:['测量不确定度估算','Measurement uncertainty estimate'],level:'L2',lab:'fits',
  scope:['线性独立分量和示例保护带。','Independent linear components with a teaching guard band.']},
 {id:'draft-profile',output:['轮廓高度统计','Profile heights'],level:'L2',lab:'fits',
  scope:['等距周期采样和滑动平均，不执行标准滤波。','Equally spaced periodic samples and a moving mean. No normative filtering.']},
 {id:'draft-projection',output:['正投影与断面','Projection and cuts'],level:'L2',lab:'drawing',
  scope:['直线母线、同轴回转件和毫米图幅。','Coaxial linear-profile solids of revolution and sheet dimensions in mm.']},
 {id:'draft-solid',output:['三维面高亮和剖切示意','3D face and cut display'],level:'L0',lab:'drawing',
  scope:['显示使用角向离散三角面，尺寸和剖切独立计算。','Faceted display. Dimensions and sections are calculated separately.']}
];
export {figure} from './t-draft-figures.js';
