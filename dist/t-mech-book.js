import lessons from './t-mech-notes.json' with {type:'json'};
export {lessons};
const citations=[];
function cite(id,title,author,year,url,scope,license='All rights reserved · link only',doi){
  citations.push({id:'mech-'+id,title,author,year,url,scope,license,checked:'2027-01-01',...(doi?{doi}:{})});
}
const mit='https://ocw.mit.edu/courses/';
const ocw='MIT OpenCourseWare · CC BY-NC-SA 4.0 · link only';
cite('statics','Engineering Statics · Free-Body Diagrams','Daniel W. Baker and William Haynes','online edition',
  'https://engineeringstatics.org/Chapter_05-free-body-diagrams.html',['隔离与支座约束','Isolation and support reactions']);
cite('dynamics','Mechanics Reference · Rigid bodies','University of Illinois Urbana-Champaign','online edition',
  'https://mechref.engr.illinois.edu/dyn/rkg.html',['平面运动与刚体加速度','Planar motion and rigid-body acceleration']);
cite('energy','8.01SC Classical Mechanics · Readings','MIT Physics',2016,
  mit+'8-01sc-classical-mechanics-fall-2016/pages/readings/',['冲量、角动量与功率','Impulse, angular momentum and power'],ocw);
cite('solid','1.050 Solid Mechanics · Lecture notes','Louis Bucciarelli',2004,
  mit+'1-050-solid-mechanics-fall-2004/pages/lecture-notes/',['应力、内力、挠度与稳定性','Stress, internal forces, deflections and stability'],ocw);
cite('fea','2.092 Finite Element Analysis of Solids and Fluids I','Klaus-Jürgen Bathe',2009,
  mit+'2-092-finite-element-analysis-of-solids-and-fluids-i-fall-2009/pages/lecture-notes/',['虚功、装配和动力学','Virtual work, assembly and dynamics'],ocw);
for(const [key,ch,title,scope] of [
  ['tensor','2_3','Forces in solids',['牵引向量、应力张量','Traction and stress tensor']],
  ['elastic','3_2','Linear elastic materials',['各向同性本构与热应变','Isotropic elasticity and thermal strain']],
  ['plastic','3_7','Small strain plasticity',['屈服面与塑性流动','Yield surfaces and flow']],
  ['fatigue','9_2','Stress and strain based failure criteria',['强度与疲劳边界','Strength and fatigue limits']],
  ['tube','4_1','Linear elasticity with symmetry',['线弹性轴对称圆筒','Linear axisymmetric cylinder']]])
  cite(key,'Applied Mechanics of Solids · '+ch.replace('_','.')+' '+title,'Allan F. Bower','online edition',
    'https://solidmechanics.org/Text/Chapter'+ch+'/Chapter'+ch+'.php',scope);
cite('gauge','Stress, Strain, and Strain Gages','John M. Cimbala',2013,
  'https://www.me.psu.edu/cimbala/me345/lectures/Strain_gages.pdf',['应变片读数和坐标变换','Gauge readings and coordinate transformations']);
cite('hole','Stress Concentrations at Holes','Bob McGinty','online edition',
  'https://www.fracturemechanics.org/hole.html',['无限域圆孔解','Circular hole in an infinite domain']);
const tours='https://comet-fenics.readthedocs.io/en/latest/demo/';
cite('axis','Axisymmetric formulation for elastic structures of revolution','Jeremy Bleyer',2016,tours+'elasticity/axisymmetric_elasticity.html',
  ['环向应变和体积权重','Hoop strain and volume weight'],'CC BY-SA 4.0 · link only');
cite('modal','Modal analysis of an elastic structure','Jeremy Bleyer',2016,tours+'modal_analysis_dynamics/cantilever_modal.html',
  ['一致质量与悬臂频率核查','Consistent mass and cantilever frequency check'],'CC BY-SA 4.0 · link only');
cite('thermal','The FEniCSx tutorial · The heat equation','Jørgen S. Dokken',2023,
  'https://jsdokken.com/dolfinx-tutorial/stable/chapter2/heat_equation.html',['后向欧拉与弱形式','Backward Euler and weak form'],'Link only · see source notice');
cite('cg','Methods of Conjugate Gradients for Solving Linear Systems','Magnus R. Hestenes and Eduard Stiefel',1952,
  'https://nvlpubs.nist.gov/nistpubs/jres/049/jresv49n6p409_A1b.pdf',['稀疏线性方程的共轭方向','Conjugacy for sparse linear equations'],'NBS Research Paper 2379 · link only','10.6028/jres.049.044');
cite('mesh','Gmsh, a three-dimensional finite element mesh generator with built-in pre- and post-processing facilities',
  'Christophe Geuzaine and Jean-François Remacle',2009,'https://gmsh.info/doc/preprints/gmsh_paper_preprint.pdf',
  ['网格生成与几何关联','Mesh generation and geometric entities'],'Wiley · linked preprint','10.1002/nme.2579');
export const sources=citations;
export const ratings=[
  ['tensor','stress',['应力、主值、切面牵引与屈服比','Stress, principal values, traction and yield ratios'],
    ['温度补偿的应变或给定载荷。只判定初始屈服。','Compensated strains or prescribed loads. Initial yield only.']],
  ['bar','fem',['杆件轴力、伸长与反力','Axial force, extension and reactions'],['双段棱柱杆，均匀热应变。','Two prismatic regions with uniform thermal strains.']],
  ['beam','fem',['梁挠度、弯矩与反力','Deflection, moment and reactions'],['细长梁，忽略转动惯量与剪切。','Slender beams without rotary inertia or shear.']],
  ['plate','fem',['平板应力与位移','Plate stresses and displacement'],['小应变三角形。缺口峰值随网格变化。','Small-strain triangles. Notch peaks depend on mesh.']],
  ['tube','fem',['径向位移与环向应力','Radial displacement and hoop stress'],['均匀压力、同轴光滑接触，不含端效应。','Uniform pressure and smooth coaxial contact, no end effects.']],
  ['heat','fem',['温度场与热流','Temperature and heat flux'],['一维分层传热，常物性。','Layered 1D heat flow with constant properties.']],
  ['mode','fem',['固有频率和振型','Natural frequencies and modes'],['线弹性无阻尼梁，自由边界略去刚体模态。','Undamped elastic beams, omitting free rigid modes.']]
].map(([id,lab,output,scope])=>({id:'mech-'+id,lab,output,scope,level:'L2',
  material:['用户给定的各向同性均匀分段','User-specified piecewise isotropic media'],dataset:['理论输入，未独立实验标定','Theoretical input, no independent experimental calibration']}));
export {figure} from './t-mech-figure.js';
