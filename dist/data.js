// Original summaries and selected factual values; no third-party images or prose.
// Reference data are NOT measurements performed by PearLite727.
export const VERSION = '0.1.0';
export const COLORS = {alpha:'#b8c9d0',gamma:'#75a3a4',delta:'#8cbcb9',cementite:'#d1a06d',liquid:'#dc8468',pearlite:'#d1a06d','proeutectoid-ferrite':'#b8c9d0','proeutectoid-cementite':'#b8875c'};
export const SOURCES = [
  {name:'Cambridge · 铁碳相图与珠光体',url:'https://www.phase-trans.msm.cam.ac.uk/2022/EMS523U_book.pdf',scope:'相与组织、共析转变。模型使用自绘图形与教材近似参数。'},
  {name:'ASM / Colorado School of Mines · Austenitizing in Steels',url:'https://wpfiles.mines.edu/wp-content/uploads/aspprc/ResearchMaterials/Publications/566-Speer.pdf',scope:'平衡边界、奥氏体化与实际转变温度的区别。'},
  {name:'Iowa State · Crystal Structures',url:'https://faculty.sites.iastate.edu/tec/files/inline-files/L5%20-%20Crystal%20Structures%203.pdf',scope:'BCC / FCC / HCP 的排布与密排结构。'},
  {name:'Cambridge · 纯铁与同素异构',url:'https://www.phase-trans.msm.cam.ac.uk/2007/Rees/Pt1.pdf',scope:'1538、1394、912°C 的教学转变温度与居里变化。'},
  {name:'Ovako · C45 材料资料',url:'https://steelnavigator.ovako.com/steel-grades/c45/',scope:'047A 圆棒：正火与淬火回火的指定尺寸数据；典型热物性。资料修订2025-01-30，读取2026-11-30。'},
  {name:'NIST · Alloy Data',url:'https://www.nist.gov/mml/acmd/trc/nist-alloy-data',scope:'后续热物性数据扩展及数据溯源方法；首版未集成其全库。'},
  {name:'ISIJ · Undercooling and Nucleation during Solidification',url:'https://www.jstage.jst.go.jp/article/isijinternational1989/35/6/35_6_580/_article/-char/en',scope:'过冷与形核机制；首版热参数未经实际材料标定。'},
  {name:'Cambridge MAP · TTT to CCT',url:'https://www.phase-trans.msm.cam.ac.uk/map/steel/subs/tttcct-b.html',scope:'热处理扩展方向；首版不以相图推算淬火组织。'}
];
export const LATTICES = {
  bcc:{name:'体心立方',short:'BCC',subtitle:'角点与体心，共同构成重复单元。',count:'2',coordination:'8',packing:'68%',note:'常规立方晶胞内等效2个原子；配位数（最近邻原子数）为8。α铁与δ铁采用BCC。球半径和晶格尺度为教学示意。'},
  fcc:{name:'面心立方',short:'FCC',subtitle:'面心上的原子，让排列更紧密。',count:'4',coordination:'12',packing:'74%',note:'常规立方晶胞内等效4个原子；理想等径硬球密排，配位数12。奥氏体采用FCC。密排不意味着碳一定更难进入：还要看间隙几何与能量。'},
  hcp:{name:'密排六方',short:'HCP',subtitle:'ABAB 堆垛，另一种密排方式。',count:'6',coordination:'12',packing:'74%',note:'这里画常规六棱柱单元，等效6个原子，非最小原胞。理想c/a约1.633，ABAB堆垛。镁等可作例子，常压纯铁冷却流程中不包含HCP。'},
  substitutional:{name:'置换固溶',short:'SUBSTITUTION',subtitle:'溶质替代一个原有的晶格位置。',count:'—',coordination:'—',packing:'—',note:'固溶体（溶质进入溶剂晶格而保持其基本结构）的一种：溶质占据正常晶格位置。局部应变场可阻碍位错。颜色与原子尺寸夸张显示，不代表某具体牌号或实际浓度。'},
  interstitial:{name:'间隙固溶',short:'INTERSTITIAL',subtitle:'小原子，进入晶格的间隙。',count:'—',coordination:'—',packing:'—',note:'溶质进入晶格原子之间的间隙。钢中的碳是典型间隙溶质。图中浓度为演示需要，不等于左侧铁碳沙盒的质量百分比。'},
  compound:{name:'金属化合物',short:'Fe₃C',subtitle:'有自己的结构与成分特征。',count:'3 : 1',coordination:'—',packing:'—',note:'渗碳体Fe₃C是碳化物相。此图仅显示Fe:C的原子数比3:1，并不重建渗碳体的正交晶体结构；渗碳体不是3个铁球包着1个碳球的分子。'},
  mixture:{name:'多相混合',short:'MULTIPHASE',subtitle:'多个相共存，不组成一个新晶格。',count:'≥ 2',coordination:'—',packing:'—',note:'机械混合物是传统教材对不同相组成组织的称呼，既可以包含固溶体也可以包含化合物。相（结构与成分性质均一的部分）和组织（相的形态、数量与空间配置）是不同层级。'}
};

// Selected reference rows: same Ovako C45 variant 047A, round bar with nominal
// diameter 20 mm inside both cited dimension intervals. Producer data are not
// a controlled paired experiment or a batch-specific test certificate.
export const MATERIALS = {
  normalized:{id:'ovako-c45-047a-n',name:'C45 · 正火',condition:'+N · 047A 圆棒',dimension:'10 < d < 50 mm',nominalDiameter:20,carbonRange:[.46,.50],yieldMin:300,tensile:[630,630],tensileKind:'典型值',elongation:16,hardness:[190,190],hardnessKind:'典型值',E:210,density:7800,sourceUrl:SOURCES[4].url,evidence:'reference',path:'加热至840–870°C，再于静止空气中冷却。',structure:'铁素体与珠光体为教学预期；本数据表没有逐批金相定量。'},
  tempered:{id:'ovako-c45-047a-qt',name:'C45 · 淬火＋回火',condition:'+QT · 047A 圆棒',dimension:'10 < d < 40 mm',nominalDiameter:20,carbonRange:[.46,.50],yieldMin:370,tensile:[690,770],tensileKind:'资料范围',elongation:14,hardness:[210,240],hardnessKind:'资料范围',E:210,density:7800,sourceUrl:SOURCES[4].url,evidence:'reference',path:'厂家建议油淬奥氏体化840–870°C或水淬820–850°C，随后立即回火。该资料行未给定回火温度和保温时间，不补造工艺配方。',structure:'回火组织的教学预期；不能从二元平衡相图推算其马氏体量或硬度。'}
};

export const TASKS = [
  {id:'pearlite',title:'找到珠光体',brief:'缓冷到共析温度刚下方，让组织中全是珠光体。',hint:'共析成分采用0.76 wt%C。珠光体仍含铁素体与渗碳体两个相。',mode:'microstructure'},
  {id:'half',title:'一半的珠光体',brief:'在727°C刚下方，让珠光体质量分数落在49–51%。',hint:'使用杠杆定律，目标成分接近0.39 wt%C。不是把碳含量直接减半到0.38。',mode:'microstructure'},
  {id:'austenite',title:'进入奥氏体',brief:'在0.76 wt%C附近升温，使平衡状态只含奥氏体。',hint:'尝试900°C。这是平衡状态浏览，实际转变还需要时间。',mode:'microstructure'},
  {id:'interstitial',title:'碳的位置',brief:'在晶胞观察中找到“间隙固溶”，并打开它的信息。',hint:'碳进入晶格间隙，不能用“角点被替换”表示。',mode:'lattice'},
  {id:'solidify',title:'捕捉第一粒晶体',brief:'运行一次凝固实验，回看固相刚出现的曲线段。',hint:'播放后点击曲线前部。过冷度用熔点减去开始形核时的温度。',mode:'solidification'},
  {id:'deliver',title:'给试样选一个状态',brief:'选择资料中屈服下限≥350 MPa、伸长率≥14%的20 mm圆棒状态。',hint:'比较同一C45变体的正火与淬火回火资料；这些是厂家参考数据，不是程序预测。',mode:'specimen'}
];
