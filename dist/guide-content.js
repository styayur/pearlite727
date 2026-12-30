import {labs} from './lab-directory.js';
import {atlasIndex} from './guide-atlas-index.js';
// Offline reading text. Link sources for their specific claims; illustrations are drawn locally.
export const references = {
  limits: ["ISO 286-1:2010 · Limits, deviations and fits","https://www.iso.org/standard/45975.html"],
  grades: ["ISO 286-2:2010 · Standard tolerance classes","https://www.iso.org/standard/54915.html"],
  example: ["De Anza College · Engineering Graphics, Table 16.4","https://www.deanza.edu/dmt/documents/books/egd_lamit/EGD_Chapter_16.pdf#page=55"],
  nist: ["NIST · Measurement uncertainty","https://physics.nist.gov/cuu/Uncertainty/basic.html"],
  nistB: ["NIST · Type B evaluation","https://pml.nist.gov/cuu/Uncertainty/typeb.html"],
  tool: ["Mitutoyo · Quick Guide to Precision Measuring Instruments","https://www.mitutoyo.com/webfoo/wp-content/uploads/US-1005_Mitutoyo_Catalog.pdf#page=178"],
  shape: ["Keyence · Form tolerance","https://www.keyence.com/ss/products/measure-sys/gd-and-t/type/form-tolerance.jsp"],
  roughness: ["NIST · Surface texture","https://www.nist.gov/system/files/documents/calibrations/asm-hb18.pdf"],
  recovery: ["MIT OCW · Recovery and recrystallization","https://ocw.mit.edu/courses/3-40j-physical-metallurgy-fall-2009/resources/mit3_40jf09_lec1011/"],
  weld: ["TWI · Arc energy and heat input","https://www.twi-global.com/technical-knowledge/faqs/faq-what-is-the-difference-between-heat-input-and-arc-energy"],
  castingProcess: ["Open University · Casting processes","https://www.open.edu/openlearn/science-maths-technology/design-innovation/manufacturing/content-section-2.4"],
  tension: ["Michigan Tech · Tensile test","https://www.mtu.edu/materials/k12/experiments/tensile/"],
  okamoto: ['H. Okamoto · The C-Fe (Carbon-Iron) System (1992), Table 1, Figs. 1 & 7, p. 550', 'https://doi.org/10.1007/BF02665767'],
  diagram: ['Iowa State · 铁碳平衡图，教学坐标（wt%C、°C）', 'https://faculty.sites.iastate.edu/tec/files/inline-files/L19%20-%20Phase%20Equilibria%205.pdf#page=29'],
  heat: ['Speer 与 Gaster · 钢的奥氏体化、温度与动力学', 'https://wpfiles.mines.edu/wp-content/uploads/aspprc/ResearchMaterials/Publications/566-Speer.pdf'],
  lattice: ['Iowa State · 晶胞、最近邻与密排堆垛', 'https://faculty.sites.iastate.edu/tec/files/inline-files/L5%20-%20Crystal%20Structures%203.pdf'],
  iron: ['曼彻斯特大学 · 常压纯铁的结构与磁性转变', 'https://pure.manchester.ac.uk/ws/portalfiles/portal/60831967/FULL_TEXT.PDF#page=125'],
  cementite: ['Bhadeshia · 渗碳体的化学计量与正交结构', 'https://www.phase-trans.msm.cam.ac.uk/2003/Lattices/cementite.html'],
  pearlite: ['Bhadeshia · 珠光体团与层片的空间形态', 'https://www.phase-trans.msm.cam.ac.uk/2001/slides.IB/photo.html'],
  steel: ['Bhadeshia · 钢的显微组织与转变', 'https://www.phase-trans.msm.cam.ac.uk/2008/Steel_Microstructure/SM.html'],
  temper: ['Bhadeshia · 淬火钢中马氏体的回火', 'https://www.phase-trans.msm.cam.ac.uk/2004/Tempered.Martensite/tempered.martensite.html'],
  nuclei: ['Perepezko 与 Uttormark · 过冷、形核与凝固竞争', 'https://doi.org/10.2355/isijinternational.35.580'],
  strength: ['MIT · 位错运动、晶界和强化机制', 'https://ocw.mit.edu/courses/3-40j-physical-metallurgy-fall-2009/pages/lecture-notes/'],
  copper: ['英国皇家化学学会 · 铜的熔点与密度', 'https://periodic-table.rsc.org/element/29/copper'],
  aluminium: ['英国皇家化学学会 · 铝的熔点与密度', 'https://periodic-table.rsc.org/element/13/aluminium'],
  kinetics: ['Bloder 等 · 贝氏体等温与连续冷却动力学数据集 v1.0（BerndSchuscha 归档 · Zenodo · CC BY 4.0）', 'https://zenodo.org/records/15487157'],
  'kinetics-paper': ['Bloder 等 · Modeling the bainite transformation kinetics（Materialia · DOI 10.1016/j.mtla.2025.102637）', 'https://doi.org/10.1016/j.mtla.2025.102637'],
};

function chapter(id, title, group, intro, paragraphs, related, sources = [], figure = null) {
  return { id, title, group, intro, paragraphs, related, sources, figure };
}

export const topics = [
  chapter('discover','从一度温差开始','学习路径','打开相图，选共析转变，再点低 1 °C。找一找有几种相，珠光体又在哪里？',
    ['想亲手做？返回台面，用左右键选择钢块，按 E 打开热处理。指向一个选项按 i 看说明，触屏可长按。Esc 逐层返回。'],["phase-diagram","praxis","handling"],["steel","strength"],'discover'),
  chapter('praxis','材料实验','学习路径','先看基线，预测会发生什么，再改变一个条件。用同一试样的起点重复实验。',
    ['试算独立于台面。要追踪一件真实的沙盒试样，返回台面后按 E 打开试样对照。'],["discover","phase-diagram","measurement","notebook"],["strength","recovery","kinetics","kinetics-paper","weld","castingProcess","tension"],'praxis'),
  chapter('engineering','制造与服役','学习路径','选一件零件，从毛坯到装配，改变一道工序，再看尺寸与工况如何决定结果。',
    ['保留方案后可在工件履历中并列比较。模型仅供教学，不可用于船舶或机械安全认证。'],['dossier','atlas-12','fits','precision','marine'],['limits','nist'],'engineering'),
  chapter('dossier','工件履历与实验报告','学习路径','选取台面工件，沿来源、工序和材料状态复核结果。保留多个方案，记录支持与反对假设的证据。',
    ['试样副本不增加台面质量。只有经确认的兼容工序才会提交到原件。导出报告前，请注明测量条件与误差。'],['engineering','notebook','craft','saving','atlas-11'],['nist'],'dossier'),
  chapter('measurement','量具与读数','学习路径','先校零，再装入工件。重复接触，检查读数的离散程度。',
    ['本实验使用理想基准和可重复的合成误差。生产检验还要考虑校准、温度、接触力和工件几何。'],["fits","geometry","precision","discover"],["tool","nist","nistB"],'measurement'),
  chapter('fits','尺寸公差与配合','学习路径','把孔和轴的尺寸放在同一条零线上，试着让每一对都能滑入。',
    ['极限尺寸按最坏情况组合。轴与孔同轴、正圆且刚性。图中径向差异已放大。'],["measurement","geometry","precision","discover"],["limits","grades","example"],'fits'),
  chapter('geometry','几何公差与粗糙度','学习路径','把实测形状与理想轮廓对齐，观察最先越界的位置。',
    ['按指定的合成几何与有限采样演示公差带。真实验收需要明确基准、滤波、提取和评价方法。'],["fits","measurement","precision","discover"],["shape","roughness"],'geometry'),
  chapter('precision','精密制造沙盒','学习路径','选加工和检验方案。相同种子下，再做一批，比较每对成功装配的成本。',
    ['散差、工时和费用都是可检查的教学假设。更换工艺后，对比错收和错拒造成的损失。'],["fits","measurement","geometry","discover"],["limits","nist"],'precision'),
  chapter('foundry','坩埚、分流与脱模','动手','在 B 的工具页取坩埚和模具，把同一批材料分配成可以继续加工的铸件。',[
    '对空容器用 E → 装入材料，选择能放进空腔的独立固体，或已完全熔清的物料。用批次热处理加热，等加热结束并确认完全液态后拿起坩埚。E → 浇注到…选择开口朝上、已经落稳的模具，拿持弹簧会抬升、移动并倾转容器。碰到阻挡会脱手并停止。',
    '液面随重力改变方向，填充量读取实际批次质量。Esc 可随时停止，已进入模具的质量保留。扶正供料容器后可换另一模具，余料仍可使用。满容量时停止，倾倒到空处时物料仍保留在容器中。流速和受约束液面属于教学示意，自由飞溅及铸造缺陷尚未建模。',
    '保存记录已经提交的质量转移。刷新恢复后，先拿起供料容器，再重新选择接收模具继续浇注。打开物品栏、阅读手册、取消、掉落或切到后台都会结束当前浇注动作。模型只允许完全液态且热过程已结束的物料转移，固液共存和未覆盖相区需要先处理到支持状态。',
    '完全液态的铁碳原料可以连续混合，碳含量按实际提交质量计算。B 的自配取材可按克取用，浇注时可指定质量，Esc 随时停止。150 g、0.18 wt%C 与 90 g、0.90 wt%C 完全混合后得到 240 g、0.45 wt%C。查看菜单列出铁、碳质量、来源与材料空间。',
    '混合采用理想均匀液体与归一化焓 H=m[T+100(1−固相比例)]，由合并焓求温度。部分凝固、未覆盖相区和铁铜铝跨体系混合会拒绝。纯铁碳含量为零，铜铝的碳字段不适用。容器采用教学耐火陶瓷，上限 1600°C，容量沿用室温参考密度；热膨胀、凝固收缩、偏析及氧化烧损未建模。',
    '对接收批次选择缓冷，可以调节相对散热强度。纯铁另可选择形核条件和孕育处理，并进入批次内部观察凝固。完全凝固且温度降至 100°C 以下后脱模，铸件高度由实际质量与模腔底面积决定。料层至少需要 0.1 cm，过薄时可重熔后汇入较小模具。',
    '不同接收批次各有独立的凝固空间。向同一全液态批次继续注入时，保留接收身份。脱模保留该材料场和全部来源，之后可压扁、弯折、切分、剖视、收藏或再熔炼。完全熔清结束旧晶粒、压痕、塑变及当前冷作，来源质量和加工经历继续保存。',
  ],['handling','melting','solidification','metallogenesis','plasticity']),
  chapter('metallogenesis','进入材料内部','动手','用 E → 进入材料内部观察当前物品，拖动旋转，滚轮或双指缩放，点击选取晶粒与相。',[
    '材料与晶粒、局部组织、相、晶胞四个尺度共用当前物品的材料坐标。剖面方向与保留深度决定可见区域。返回后恢复原来的台面镜头、剖面和菜单焦点。E 或 Esc 返回，B 打开物品栏，i 查看解释。',
    '纯铁完全熔清后，选缓冷并设置相对散热强度、均质或异质形核以及孕育处理。在材料内部可暂停和继续热过程，观察晶核出现、生长和晶界形成。热过程曲线保留温度、潜热、过冷及相对晶粒尺度的入口。异质形核位置示意为六个边界，孕育提供分布于体内的形核位置。',
    '这是确定性三维教学形貌，标记为 illustrative。它依据热模型的有效晶核数与固相状态，用有界生长和 Voronoi 分区重建空间，不提供真实相场、粒径或工程性能。理想相图的质量分数与显示体素占比各有含义，图像面积不可充当体积分数。实际淬火与回火沿已支持的热历史模型计算，未建模比例保留未知。',
    '珠光体是铁素体与渗碳体组成的组织，两相在同一空间形成弯曲层片，可以分别选取。回火组织显示铁素体基体和碳化物，示意析出形貌随已有回火处理量变化。碳化物种类、粒径和体积分数未定量。马氏体显示板条对照，晶格的畸变与残余奥氏体量仍未建模。',
    '强化机制提供晶界、固溶、加工硬化和第二相阻碍位错运动的操作示意。位错是晶格中的线状缺陷。加工硬化读取实际工件的当前冷作状态，累计节点加工历史另列。支持的铁基材料受热到 550°C 以上沿既有参考步回复，历史记录继续保留。当前冷作、真实塑性应变、位错密度和强度之间尚无标定换算。',
    '加热和缓冷二元钢时，晶界附近的前沿按示意步移动。拖动热历史只回看本代材料，展开前后对比检查同一剖面。点选位置后查看局部形成历史，或单独筛选晶粒、相和界面。行程不是实验秒或相比例。',
    '切分继承祖先材料空间，收藏、回收恢复和重载沿用原身份。独立复制品有新身份，并记录复制来源。完全熔清建立新的凝固代次，旧固态组织与冷作清除，物品来源及历史仍可追踪。旧档缺少的组织记录标为既往未知，仅初始化可重复的示意场。',
    '晶胞入口复用可旋转的 BCC、FCC、HCP 与固溶体模型。Fe₃C 显示三比一化学计量，当前模型未纳入真实正交晶胞原子坐标。',
  ],['section','solidification','cooling-curves','pearlite','tempering','strengthening','plasticity'],['pearlite','temper','nuclei','strength']),
  chapter('notebook','试样对照与实验记录','动手','在台面或独立材料上按 E → 试样对照。打开时暂停推进，退出时恢复。',[
    '选择一件试样并记录关键状态。退出后加工，再将当前实物与标有 ◆ 的快照比较。冻结的快照不会增加台面质量。最多可以保留八份。',
    '用相同碳含量的两件材料对照不同冷却路径，或用相同工艺对照不同成分。热曲线从各自保留的首步对齐，实线是 A，虚线是 B。中面剖视按材料坐标取样，按相同厘米比例投影主轴变形。面积不表示质量分数。',
    '实验记录 JSON 携带可重新导入的现场、工艺条件、来源和选择。热历史 CSV 分列示意步与实测秒。曲线 PNG 可用于课堂。归一化焓仅用于沙盒能量账本。横向阻力对照与厂家数据使用不同证据等级。'
  ],['craft','foundry','strengthening'],['strength','steel']),
  chapter('craft','加工工艺与自由实验','动手','在台面空处按 E → 自由实验，选择一组试样。对单件材料按 E → 加工工艺。',[
    '比较时一次只改一个条件。对同尺寸试样施加相同相对力度，比较塑性响应。平轧使厚度减小、长度增加。局部锻造可以选择落点。矫直逐步减小已有弯曲。切削沿横截面分割，余料保留，未模拟刀具发热或切屑。',
    '加热后趁热加工或在室温加工，再查看冷作积累。冷作增加压入阻力，热回复降低当前冷作，历史仍保留。充分冷作后的退火在峰温引入新的示意晶粒。正火用较快的相对冷却与较细晶粒作对照。原有形变保留。',
    '本菜单适用于纯铁、铜、铝和至多 1 wt%C 的二元教学钢。正火示意限 0.08 至 1 wt%C。淬火和随后回火限 0.40 至 0.50 wt%C。淬火可保留过饱和碳，回火可析出碳化物。固溶和析出障碍在强化机制中单独探索，未标定其强度增量。',
    '路径的温度、速度、晶粒细化和再结晶条件用于课堂对照。示意步没有实验时间含义。任意手动热处理会替换正在运行的路径，暂停与存档则保留进度。'
  ],['plasticity','strengthening','foundry'],['strength','steel','temper']),
  chapter('plasticity','压扁与弯折','动手','工具接触后留下的形状可以继续拿持、加工、剖视与切开。',[
    '按 B，在工具页取平面压具。拿起后点另一件固态材料的表面，接触一次提交一次压扁。E → 加工方式可选择局部接触、压扁或支承弯折。翻转工件再加工，可改变局部受压方向。Esc 在接触前取消。',
    '弯折先取弯折支承，再对棒或片用 E → 成形与装配 → 放到弯折支承。待工件落稳，将工具切到支承弯折并点两支点之间的上表面。支承是可拿取的复合刚体，中间留有弯曲空间。工件需要足够长、宽度能放入支承。移走支承或工件尚未放平时会拒绝弯折。',
    '工具和工件分别读取自己的配方、温度、处理状态与冷作量。较软的一方承担更多永久形变；两者都保留自己的历史。冷作的示意阻力会累积，完全熔清后清除旧形状。力度是无量纲交互量。',
    '形状采用有界分段位移与等体积映射。局部截面压缩伴随横向扩展，支承弯折使用有界中心线位移。材料坐标随实体保留，切分继承祖先区间。剖视沿参考材料面展开，弯曲后的观察面也随材料弯曲。',
    '这是未标定的教学模型，支持固态铜、铝、纯铁及已有钢状态的对照。未知钢组织仍标示为未覆盖。最小截面、曲率和局部变化有上限，触及上限会保留加工前状态。宏观体积账本守恒，离散网格与有限凸体存在近似误差。该模型不预测真实应力、回弹、韧性、裂纹或工程承载力。',
  ],['contact','handling','section','melting'],['strength']),
  chapter('index', '材料手册', '阅读', '从桌面上的一件材料出发，可以看它留下的压痕，也可以一路看到晶胞里的原子。这里的图都能单独操作。', [
    '指向现场选项按 i，可直接读到相关小节。用目录找一章，或输入术语搜索正文。阅读时可随时返回现场。',
  ], ['inventory', 'handling', 'collision', 'phase-diagram', 'structures', 'cooling-curves', 'solidification']),
  chapter('handling', '拿起、放下与移位', '在桌面上', '指向一件物品按 E，菜单会记住这一件。移入菜单再选动作，或指向选项按 i 读说明。触屏可以长按唤出操作。', [
    '拿起后，移动指针带动物品。Q 和 R 沿不同轴旋转，按住 Shift 可反转方向。Page Up 和 Page Down 调整高度，空格放手。也可以在物品菜单中调整拿持姿态。试着让长棒两端分别靠近障碍物，观察同一次转动扫过的范围。',
    '从锤头菜单进入柄，查看、处理和按 i 阅读的都是柄。退出手册会回到刚才的选项，沿菜单退回锤头后，选项与解释也随之指向锤头。',
    '在空白处打开操作可取新料或找回收起的物品。用 Esc 逐层返回；只想继续观察时，合上菜单即可。',
  ], ['collision', 'storage', 'scene']),
  chapter('collision', '碰到障碍以后', '在桌面上', '侧着拿锤靠近一块材料，留意先碰到它的是锤头还是柄。放手后，重心和接触位置会影响它落下时的姿态。', [
    '刚体用简化的外形判断接触。拿持或转动物品时，移动路径上的明显阻挡会使它脱手。自然下落后，摩擦和碰撞会消耗运动能量，物品落稳后可以休眠。',
    '对照两次接触。先让工具落到材料上，再拿起工具主动敲击或压入同一处。普通碰撞影响运动，主动加工在确认接触后才记录一次压痕。接触前取消可以收回这一击。',
    '刚体近似适合观察阻挡、滑动与翻转。浅压痕由独立的表面函数描述。声音提示接触发生，力度和音色只供比较。',
  ], ['handling', 'contact', 'assembly']),
  chapter('inventory', '从物品栏取材', '在桌面上', '按 B 打开物品栏。想比较两片铜，可以从资源库连续取两片，各自拿到台面上观察。', [
    '每次从资源库取用，都会生成一件有独立编号的新物品。材料和成品工具可直接取用，也可以亲自装配。资源库中的选项可按 i 阅读，Esc 返回。',
    '要接着加工自己敲过的那一片，到个人收藏里找它。重新取出会带回原来的部件、热历史和压痕。复制后，两件可以沿不同路径加工。',
    '收进收藏的物品退出台面的运动计算。台面或收藏满时，可在个人收藏回收原件（含部件）。最近一件可在本次现场恢复，原编号、压痕和热历史随件返回。',
  ], ['storage', 'handling', 'materials']),
  chapter('storage', '收起、取回与复制', '在桌面上', '桌面太挤时可以把一件物品收起。取回后，之前加工出的表面仍属于它。', [
    '回收会移除所选原件及部件，基础供应和已存配方独立保留。本次现场可撤销最近回收。收藏件回到收藏，台面件恢复原姿态后交给重力。',
    '复制适合比较。先保留两份相同起点的材料，只给其中一份热处理，再用同一工具在相同位置压入。复制是一次沙盒操作，两件物品从此有各自的记录。',
  ], ['handling', 'quenching', 'saving']),
  chapter('scene', '视角、时间与撤销', '在桌面上', '转动物品或改变观察距离，可以分清表面的高低。切换视角和打开教程都属于观察。', [
    '打开时间控制可暂停或调节热过程，拿持和重力照常。物品栏、手册或后台会同时暂停物理与热过程。不同图上的横轴另有单位，例如凝固图使用归一化时间 τ。教程里的进度滑块只回看该图示。',
    '暂停或调速控制材料演变，挥锤和压入手势按自己的时长播放。工具接触材料时才留下压痕，开启声音时也是在这时发声。接触前按 Esc、打开菜单或切到后台会取消动作。接触后可用撤销恢复加工前的现场。保存只记录当时已经发生的变化。',
    '做完加工想比较前后时，撤销可回到操作前。重新开始另起现场；希望保留已有物品时先保存或导出。声音等偏好可从设置调整。',
  ], ['section', 'cooling-curves', 'saving']),
  chapter('saving', '保存现场与交换配方', '在桌面上', '想下次拿起同一把锤，保存整个现场。只想重用成分，保存配方就够了。', [
    '现场记录包含物品、部件关系、几何、热状态和加工痕迹。载入时按记录版本恢复这些关系。浏览器本地数据与当前站点有关；导出 JSON 可以把记录带到另一处。',
    'v0.2.0 和 v0.2.1 的现场可以直接读入。旧台面坐标确定水平位置，缺少的高度和姿态由几何恢复。旧锤的头、柄和旧压痕会随现场恢复。若热曲线还记得到达淬火终点的那一步，可以按记录的温度重算示意处理量。',
    '若近期曲线已丢失淬火起点，查看材料时会标出“旧版进度”。旧进度决定原有接触基线，再回火会从该基线累计新增处理量。保存会写入新版格式，想用旧版重新打开时请保留原始文件。',
  ], ['materials', 'storage']),
  chapter('materials', '取材与碳含量', '在桌面上', '取两块同样大小的材料，换成铜或铝，质量就会改变。质量等于密度乘体积；比较材料时要把尺寸也记下来。', [
    '组元是描述成分所需的独立物质。铁和碳是二元铁碳合金系的两个组元。0.45 wt%C 表示每 100 克合金中有 0.45 克碳；它和原子个数百分比使用不同的分母。',
    '纯铁、低碳钢、中碳钢和高碳钢提供不同起点。改变教学配方可以比较碳含量，它不模拟向冷钢中加入碳后的扩散。铜和铝遵从各自的材料模型；多元合金需要独立资料，不能把元素硬度加权求和。',
  ], ['phase-diagram', 'structures', 'strengthening'], ['diagram']),
  chapter('section', '从剖视到切开', '在桌面上', '想看内部，先选剖视。观察面从物体中穿过，能看见外表遮住的区域，合回视图即可再看外表。', [
    '剖视只移动观察面，原件的质量、碰撞边界和部件关系保持原状。切开会产生能分别拿起和碰撞的两件材料，各自保留所分到的表面和母件来源。锤头与柄也各自保存配方和加工经历。',
    '观察切面时先辨认尺度。物品表面可定位敲击留下的痕迹；显微组织图用线条和颜色表示相的分布；晶胞图才画出原子占位。各图的放大倍数与颜色不能互相换算。',
    '剖面按材料种子重建同一组三维晶粒位置，平面经过哪里，就显示哪里的截面。晶界用最近种子点之间的分界近似。形貌用于追踪空间关系，不能从图上量出真实晶粒尺寸、体积分数或硬度。',
  ], ['structures', 'pearlite', 'assembly']),
  chapter('assembly', '成形、装配与换件', '在桌面上', '块、棒、片提供不同的接触面和比例。快速造型可选出需要的几何；用工具压入才会留下相应的加工痕迹。', [
    '把合适的部件用作锤头与柄。装配体的质量来自各部件；换头会改变质量和接触面，也会带入新锤头自己的热处理状态。拆卸后可把一个部件再加工，再接回去。',
    '压头集中作用在较小区域。比较压头与锤时，把目标、落点与作用程度保持一致，观察坑的宽度、深度和周边隆起。',
  ], ['contact', 'section', 'materials']),
  chapter('contact', '压痕、硬度与接触面', '在桌面上', '在目标表面选一个落点压入，工具抬起后仍能看见凹陷和周边材料的隆起。卸载后留下的形状变化称为塑性变形。', [
    '相同作用力分配在较小面积时，平均压力较大。沙盒的接触示意同时考虑工具质量、接触面、相对抗变形能力、落点和作用程度。换工具或换材料时只改一个条件，坑的形状才好比较。',
    '预设和自配钢共用一种规则。理想缓冷钢在 0–2.14 wt%C 内，用 727 °C 刚下方的珠光体和先共析渗碳体质量分数给压入计算选取权重。纯铁取铁素体端点；铜、铝各有独立系数。超出钢范围或组织待定时，工具采用统一的占位值，材料实际响应未知。',
    '存档的压痕深度参数控制下凹形状。周围隆起也抬高了中心，现场记录的是这次命中在落点新增的净凹深。重复敲击时，看见的是各次表面变化的总和。',
    '硬度反映材料抵抗指定压头压入的能力，要注明方法和载荷。弹性模量描述可恢复变形阶段的应力与应变之比，屈服标志着明显塑性变形的开始，韧性涉及断裂前吸收能量的能力。这里的压痕不能直接读成布氏或洛氏硬度。',
  ], ['strengthening', 'tempering', 'assembly'], ['strength']),
  chapter('structures', '晶胞里的原子', '从晶胞到组织', '转动下面的晶胞，看一个被前排遮住的原子究竟坐在体心、面心，还是两层之间。晶胞是能平移重复构成晶体的空间单元。', [
    '体心立方（BCC）有八个角点和一个体心；相邻晶胞共用角点，常规晶胞等效为 2 个原子。面心立方（FCC）再看六个面心，连同角点等效为 4 个原子。BCC 最近邻为 8 个，FCC 为 12 个。',
    '密排六方（HCP）沿紧密排列的平面以 ABAB 重复，FCC 沿密排面以 ABCABC 重复。这里画的 HCP 六棱柱等效含 6 个原子。常温的铜、铝可用 FCC 举例，镁可用 HCP 举例；常压纯铁的冷却路径只经过 BCC 与 FCC。',
    '晶核是开始稳定长大的小晶体；晶粒是取向大致一致的一片晶体。形成一个晶粒可以涉及极多晶胞。枝晶是晶体长大时呈分枝状的形态，珠光体的片层间距则量在相邻层片之间。',
  ], ['solutions', 'pearlite', 'solidification'], ['lattice'], 'lattice'),
  chapter('solutions', '固溶体、化合物与多相混合', '从晶胞到组织', '同样是两种元素，原子可以共用一种晶格，也可以分布在不同的相里。相指结构与成分性质相对均一的部分。', [
    '在置换固溶体里，溶质原子占据原来属于溶剂原子的晶格位置。在间隙固溶体里，较小的原子占据晶格间隙；碳在铁中的固溶就属于这种情况。选择图中两种占位，看看亮色原子出现在哪里。',
    '金属化合物有其特有的成分与结构。渗碳体 Fe₃C 是正交结构的碳化物相，每三个铁原子对应一个碳原子。图中的四颗球只表达数比。传统教材中的机械混合物指多相共存，例如珠光体中的铁素体和渗碳体，各自仍保有晶体结构。',
  ], ['structures', 'pearlite', 'phase-diagram'], ['cementite', 'lattice'], 'solution'),
  chapter('pearlite', '珠光体的两种层片', '从晶胞到组织', '在珠光体团内换一个方向看，两类层片交替延伸。铁素体和渗碳体是组成它的两个相；这些相怎样排列、分布，称为组织。', [
    '铁素体（α）是以 BCC 铁为基体的固溶体，能溶的碳很少。奥氏体（γ）以 FCC 铁为基体，能溶下较多碳。奥氏体缓慢冷过共析温度时，碳重新分配，贫碳的铁素体与富碳的渗碳体能相邻长大。',
    '在本数据集中，0.76 wt%C 的钢理想缓冷到 727 °C 刚下方可以全为珠光体，其中仍约有 11.1% 质量的渗碳体。亚共析钢可先析出铁素体，过共析钢可先析出渗碳体。层片的粗细、图上的面积与上述质量分数不能直接换算。',
  ], ['phase-diagram', 'ledeburite', 'slow-cooling'], ['pearlite', 'steel'], 'pearlite'),
  chapter('ledeburite', '从液体长出的莱氏体', '从晶胞到组织', '沿亚稳铁碳路径冷却共晶成分的熔体，到约 1147 °C，奥氏体和渗碳体从液相中一起形成。这一共晶组织称为莱氏体。', [
    '继续缓冷，奥氏体中可以析出二次渗碳体。在共析温度附近，剩余奥氏体又会转变为珠光体。两次转变发生在不同温度，起始相也不同。切换图中的阶段，可跟踪原先奥氏体所在的位置。',
    '这一讨论取渗碳体路径，适用于理解白口铸铁。石墨的形核与长大需要另外的模型；图中的岛状轮廓只用来识别组成。',
  ], ['pearlite', 'phase-diagram'], ['diagram', 'cementite'], 'ledeburite'),
  chapter('phase-diagram', '沿铁碳相图读一次冷却', '成分与温度', 'Fe–Fe₃C · 常压亚稳平衡，分段直线近似。点图选样，拖动平移，滚轮或双指缩放。', [
    '图采用常压 Fe–Fe₃C 亚稳平衡与分段直线边界。单相区的成分等于整体成分。在两相区画一条水平线，两端读出的成分 C₁、C₂ 决定各相质量分数：右端相的质量分数 w₂ = (C₀ − C₁)/(C₂ − C₁)，左端为 1 − w₂。C₀ 是试样的整体成分。',
    '共析是一个固相生成两个固相；共晶是液相生成两个固相；包晶是液相和一个固相生成另一固相。用反应按钮精确定位到反应点。比较刚上方和刚下方可读转变方向；恰在反应温度还需知道反应走了多远才能给出各相的量。',
    '全图覆盖 0–6.67 wt%C、20–1600 °C。虚线 CD 以 Okamoto 表 1 的亚稳同成分熔化估值 1252 °C 为端点，另有 1227 °C 的估算。Fe₃C 取 6.67 wt%C。图中不含稳定石墨平衡。对淬火钢，实际组织还取决于扩散能否及时进行。铜、铝以及任意多元配方须用它们自己的相图。',
  ], ['slow-cooling', 'pearlite', 'ledeburite', 'quenching'], ['okamoto', 'diagram', 'heat'], 'phase'),
  chapter('cooling-curves', '读曲线上的一个时刻', '成分与温度', '沿曲线向右移动，观察一小段时间内温度怎样变化。先确认横轴和数据来源，再判断一个平台或回升段的含义。', [
    '纯铁的理想慢冷顺序为液相 → δ 铁素体（BCC）→ 奥氏体（FCC）→ α 铁素体（BCC）。常压下对应约 1538、1394、912 °C。相变进行时释放潜热，纯物质的理想平衡冷却曲线可出现平台；平台长度在此只表示先后。',
    '约 770 °C 的居里转变使铁在继续冷却后进入铁磁有序状态，此处的 α 铁仍为 BCC。把光标移到其两侧，看磁性读数与晶格读数分别如何变化。',
    '要看形核前的过冷和放热后的短时回温，打开凝固实验。它逐步求温度与固相量，使用归一化时间 τ。样品若有留存的热历史，可另读现场轨迹；稀疏采样之间的连线仅指示记录顺序。',
  ], ['solidification', 'structures', 'phase-diagram'], ['iron', 'heat'], 'curve'),
  chapter('solidification', '第一粒晶体出现时', '成分与温度', '从熔体开始，把时间移到第一粒晶体出现的前后。液体可以冷到平衡凝固温度以下仍保持液态，这段温差叫过冷度。', [
    '形成固液界面要付出能量。均质形核在液体内部发生；异质形核借助已有界面，可降低形核的能垒。孕育提供更多有效的异质形核条件。保持种子和散热强度不变，切换形核条件，对比首次形核温度和最终晶核数。',
    '凝固释放的结晶潜热补偿一部分散热，曲线会变平，有时出现短暂回温（再辉）。本模型将试样温度视为均匀，在每个时间步从散失的热量和新增固相量求下一温度。散热强度是输入，温度随时间的斜率是输出。',
    '提高散热强度通常会改变达到有效形核条件的时刻和晶核数量。在固定体积、等轴晶近似中，相对晶粒尺度随最终晶核数 N 按 N⁻¹ᐟ³ 变化。单位为相对长度。归一化时间 τ、散热倍率和相对粒径分别不能换算成秒、实测冷速和微米。',
    '机械振动、超声和电磁搅拌可以通过熔体流动、颗粒分散或晶体碎化等机制影响凝固。效果依赖合金、装置与过程参数，本实验只计算无处理和孕育两种条件，多种处理没有可相加的通用细化比例。',
  ], ['cooling-curves', 'structures', 'boundaries'], ['nuclei', 'iron'], 'solid'),
  chapter('heating', '加热、奥氏体化与重熔', '加工经历', '加热钢时，温度升高与组织转变是两件可以分别追踪的事。奥氏体化指加热时形成奥氏体，碳需要时间在各处重新分配。', [
    '起始组织、加热速度、成分和保温时间都会影响奥氏体化。平衡相图说明哪些相可能存在；实际加热达到转变所需的温度还与过程有关。',
    '完全熔化后，先前固态晶粒的取向和加工硬化状态不能原样带入熔体。重新凝固时会经历新的形核与长大。一次加热也不能据此判断所有真实缺陷都已消失。',
  ], ['solidification', 'quenching', 'phase-diagram'], ['heat']),
  chapter('copper-thermal', '铜的加热与凝固', '加工经历', '铜片升温后仍可保持固态。达到常压熔点约 1084.62 °C 时，继续输入热量会使更多铜转入液相。', [
    '先把目标设在熔点以下，再设到熔点以上。在这件铜的热过程曲线上回看熔化的几步，比较温度与固相比例。热量用于改变物态时，模型可以在温度几乎不变时继续熔化。',
    '缓冷时可看到这个方向反过来，固相比例逐步增加。凝固后的纯铜具有面心立方晶格。铜的曲线记录温度和物态，当前模型未计算铜的形核数或实际晶粒尺寸。',
  ], ['cooling-curves', 'fcc', 'melting'], ['copper']),
  chapter('aluminium-thermal', '铝的加热与凝固', '加工经历', '铝的常压熔点约为 660.323 °C。把纯铝片加热到略高于这个温度，可以看到固相逐步消失。', [
    '打开这片铝的热过程曲线，在熔点前后移动光标。温度刻度相近的两个时刻可以有不同的固相比例。降低目标温度后，再看熔体如何凝固。',
    '凝固后的纯铝为面心立方结构。模型以均匀温度和示意潜热区间追踪固液状态。形核数、氧化膜厚度和试片内部温差需要其他模型。',
  ], ['cooling-curves', 'fcc', 'melting'], ['aluminium']),
  chapter('iron-thermal', '纯铁加热与冷却', '加工经历', '纯铁在熔化前已经可以改变晶格。把剖面与热历史放在一起看，可以将固态转变和开始熔化的时刻分开。', [
    '常压下，升温经过约 912 °C 和 1394 °C 时可分别进入 γ 铁和 δ 铁区。约 770 °C 的居里转变改变磁性，此时晶格仍为体心立方。',
    '高于约 1538 °C 使纯铁熔清后，选择缓冷并追踪首次形核。与理想慢冷曲线相比，现场模型还可以出现过冷和潜热引起的回温。曲线的归一化时间和晶粒尺度用于比较条件。',
  ], ['pure-iron', 'solidification', 'melting'], ['iron', 'nuclei']),
  chapter('melting', '熔清与受控浇铸', '加工经历', '先看固相比例。固相降到零时，这一批材料已经熔清。它仍有质量、成分和热历史，可以在容器约束下改变外形。', [
    '普通加热沿用原件的参考外形。受控浇铸则将一整批熔清材料转入一个矩形模腔。模底给定长和宽，液面高度等于参考体积除以模底面积。装不下的整批材料留在原处。',
    '等加热结束，从材料菜单选择浇入模具。方锭模、长条模和平板模的容量分别为 100、60 和 72 cm³。若铺在模底的料层薄于 0.1 cm，当前几何模型无法保留这一层，可以改用较小的模底。',
    '最后一部分固相熔化时，旧压痕和冷作硬化消失。若切口只分到压痕的一部分，模型先按留下的凹坑和隆起计算质量，再求液面高度。浇铸保留这一批材料的编号和履历，模壁限定新的外表面。等到固相比例回到一，再比较形状。',
    '体积按质量和室温参考密度换算。模型省略飞溅、自由液流、氧化损耗和凝固收缩。表面的热色提示温度变化，从颜色读出真实温度还需辐射校准和表面条件。',
  ], ['cooling-curves', 'solidification', 'boundaries']),
  chapter('slow-cooling', '缓冷留下了什么', '加工经历', '先形成奥氏体，再给碳足够的扩散时间，缓冷钢中可以出现先共析相和珠光体。固定热路径只改成分，可比较两者各占多少。', [
    '以 0.45 wt%C 为例，缓冷到 727 °C 刚上方，先共析铁素体已经形成，剩余奥氏体的成分趋近 0.76 wt%C。继续越过共析线，这部分奥氏体形成珠光体。',
    '用相图页的样点查看“理想缓冷至 727 °C 刚下方”的组织质量分数。这是规定温度一侧的极限估算；继续冷至室温，碳的溶解度还会变化。也可以让相同成分经历淬火，保留热历史来比较。',
  ], ['phase-diagram', 'quenching', 'pearlite'], ['diagram', 'steel']),
  chapter('quenching', '同一块钢为何记得淬火', '加工经历', '将已奥氏体化的适用钢快速冷却，碳来不及按平衡路径重新分配。奥氏体可通过以晶格切变为主的转变形成马氏体。', [
    '马氏体中的碳过饱和，组织和缺陷状态会影响压入响应。若从未形成适当的奥氏体，仅把冷块降温不会重现这条路径。试比较两件成分相同、回到相近温度而处理经历不同的试样。',
    '沙盒把这条路径限定在 0.40–0.50 wt%C 的二元教学配方。从单相奥氏体开始淬火并冷到 20 °C 后，记录为马氏体状态。这个范围属于模型选择。实际结果还与截面、冷却介质和速率有关；马氏体比例、残余奥氏体及硬度需要动力学或试验依据。铜和铝不进入钢的这条路径。',
  ], ['tempering', 'contact', 'heating'], ['heat', 'steel']),
  chapter('tempering', '回火时碳去了哪里', '加工经历', '淬火后再在低于奥氏体化的温度加热，碳有机会扩散和析出，缺陷结构也可调整。这样的后续处理称为回火。', [
    '温度、保温时间与成分共同决定析出和回复的程度。同一钢种在不同回火条件下，硬度与韧性可能各有变化。要比较两件工具，除成分外还应核对它们此前是否淬过火。',
    '可复制一块已淬火的 0.40–0.50 wt%C 钢，分别选 350、500 或 650 °C 回火。各自在峰温保持 24 个沙盒步再冷却。进入有效温区的每一步都增加示意处理量，温度较高时增加较快，接近上限 1 时增加较慢。',
    '冷回室温再比较：处理量较大的试样在相同压头下较易压入，剖面中的板条纹理也较淡。再回火或普通再加热经过有效温区都会继续累计。重新进入共析转变区后，模型另行追踪新组织；再从单相奥氏体淬火就有新的起点。已有几何压痕仍在。',
    '处理量、纹理和工具系数都用于比较沙盒中的路径。实际保温时间、析出物比例、硬度和韧性需要试验来确定。厂家的资料只适用于其牌号、热处理和尺寸条件。',
  ], ['quenching', 'strengthening', 'contact'], ['temper']),
  chapter('kinetics', '贝氏体等温动力学 · 实验参考钢', '加工经历', 'MC-2-2 是一炉有公开实测数据的中碳多元钢。取一件参考钢，选一个实测等温温度保温，转变量按实验记录推进真实实验秒。', [
    '成分与条件来自数据集：C 0.20、Si 1.46、Mn 0.89、Cr 1.18、Mo 0.67 wt%（另含 Al 0.021、V 0.10、P 0.0037、S 0.002），先经 960 °C × 1800 s 奥氏体化，奥氏体晶粒约 50.5 µm。它与自由轨道的二元铁碳配方相互独立；等温动力学曲线不得按碳含量移植到其他成分。',
    '取件后在「等温贝氏体处理」中选一个实测温点（425–530 °C）或 540 °C 未转变对照，并选回放倍率。保温沿该温点的实测曲线推进：转变分数直接读取实验记录，时间轴显示实验秒，与沙盒归一化时间、浏览器帧时间和回放加速相区分。可暂停、继续或终止；保存与刷新按实验秒恢复。',
    '分数是实验测得的转变量：数据集自述为相分数，同组论文描述其实验为膨胀法杠杆规则计算已分解奥氏体的分数；全部等温曲线的贝氏体分数与总分数相等、马氏体分数为零，残余奥氏体未单独计量。三维剖视中的贝氏体几何与纹样为示意；进入材料内部可看到贝氏体区随实测分数生长，晶粒分区由固定种子决定。',
    '模型校准状态：v0.8.0 尝试了 JMAK 温度插值与全局 sigmoid 转变两类模型，按整条曲线留出验证。425/450 °C 折 MAE 约 0.03，475 °C 折 0.054 超出 0.05 门槛（未通过），500–530 °C 折 0.07–0.17 且多数劣于最近邻曲线基线。原因是 500→525 °C 之间的转变陡坎两侧没有测量曲线。v0.8.1 又按冻结协议尝试了两族可沿任意温度路径积分的弛豫 ODE（F1/F2）：475 °C 留出 0.058 仍未过门槛，两条从未参与拟合的实测 CCT 曲线的一次性终验全路径 MAE 0.094–0.118、平台被高估到 1.000，判定为未通过。因此本版未标记任何 calibrated-model：运行时只重放实测曲线，不做跨温度插值、外推或任意冷速预测。完整的拟合脚本、留出误差与基线见仓库 tools/kinetics-research/。',
    '540 °C 对照为实测路径：在记录条件与实验时长（约 3 小时）内未观察到转变，这不等于永久不会转变。连续冷却页提供两条实测参考曲线（1.0 与 0.5 °C/s）的对照，不代表任意冷速；曲线自约 519 °C 起记录，读数为总转变分数 f（贝氏体 fB、马氏体 fM；本数据集全部记录点 fB = f、fM = 0）。数据集与论文均以 CC BY 4.0 提供，出处见下方链接；取材菜单的密度显示为 7.8 g/cm³ 近似（数据集未给出密度）。',
  ], ['metallogenesis', 'quenching', 'cooling-curves'], ['kinetics', 'kinetics-paper'], 'kinetics'),
  chapter('strengthening', '材料为何更难压动', '加工经历', '许多金属在塑性变形时，晶体中的线状缺陷沿滑移面移动。这些缺陷叫位错。阻碍位错运动的办法有好几种。', [
    '细化晶粒增加晶界，使滑移在一个晶粒内较快遇到障碍。固溶强化来自溶质原子附近的局部畸变对位错的影响。加工硬化则源于塑性变形带来的位错增殖及相互阻碍。',
    '第二相强化涉及另一相的粒子对滑移的阻碍，效果取决于粒子尺寸、间距和界面。热加工时还可同时发生回复与再结晶，不能照搬冷加工积累硬化的规律。',
    '可在凝固图比较相对晶粒尺度，再在现场比较同样作用留下的压痕。这两种观察使用不同模型；沙盒没有从晶粒数或四种机制相加推算屈服强度。',
  ], ['solutions', 'solidification', 'contact'], ['strength']),
  chapter('boundaries', '资料、示意与模型边界', '阅读', '看一个数值时，先问它属于哪种材料、什么状态，用了什么单位，又是量得的还是算得的。', [
    '资料参考（reference）是有出处的事实或在指定试样上报告的数据。教学示意（illustrative）使用便于辨认机制的几何或参数。标定模型（calibrated-model）还需要拟合数据、独立验证和误差说明。',
    '相图采用 fe-fe3c-teaching-v2 的整套教学坐标。两相区给出质量分数；换算体积分数还需要相应温度下各相的密度。三相线上的“未定”表示反应进度未知，“未覆盖”表示缺少适用模型，二者都不能写成零。',
    '凝固插图沿用固定种子的集中温度模型；同样的输入可重现同一条曲线。球、线条和纹理均为程序绘制。正文、公式与插图随包提供，以下文献用于联网核查。',
  ], ['phase-diagram', 'solidification', 'contact'], Object.keys(references)),
];

const actions = {
  plasticity:'plasticity',press:'plasticity',bend:'plasticity',support:'plasticity',workMode:'plasticity',
  take: 'handling', drop: 'handling', move: 'handling', held: 'handling', rotate: 'handling', release: 'handling',
  physics: 'collision', impact: 'collision', collection: 'storage', library: 'inventory',
  supply: 'inventory', forgetRecipe: 'inventory',
  recycle: 'storage', store: 'storage', retrieve: 'storage', copy: 'storage',
  melt: 'melting', cast: 'melting', pour: 'melting', mold: 'melting', crucible: 'melting',
  part: 'assembly', hammer: 'assembly', handle: 'assembly', head: 'assembly',
  create: 'materials', recipe: 'materials', material: 'materials', heat: 'heating', slow: 'slow-cooling',
  kinetics: 'kinetics', reference: 'kinetics',
  quench: 'quenching', temper: 'tempering', shape: 'assembly', assemble: 'assembly', disassemble: 'assembly',
  replace: 'assembly', tool: 'assembly', punch: 'contact', strike: 'contact', contact: 'contact',
  section: 'section', sectionAxis: 'section', cut: 'section', inspect: 'section', phase: 'phase-diagram', structure: 'structures',
  curve: 'cooling-curves', settings: 'scene', time: 'scene', undo: 'scene', restart: 'scene', scene: 'scene',
  save: 'saving', load: 'saving', export: 'saving', import: 'saving', guide: 'index', process: 'heating',
  ferrite: 'ferrite', alpha: 'ferrite', gamma: 'austenite', delta: 'delta-ferrite', hardness: 'contact',
  nucleation: 'undercooling', latent: 'latent-heat', curie: 'pure-iron', martensite: 'quenching',
  'proeutectoid-ferrite': 'proeutectoid-ferrite', 'proeutectoid-cementite': 'proeutectoid-cementite', tempered: 'tempering',
  quenching: 'quenching', liquid: 'solidification', copper: 'fcc', aluminium: 'fcc', carbide:'tempering',
  unresolved: 'boundaries', elemental: 'materials', bcc: 'ferrite', hcp: 'hcp', fcc: 'fcc', effort: 'contact',
};
export function anchorFor(action) {
  const key = typeof action === 'string' ? action.replace(/^#?guide\//, '') : '';
  return Object.hasOwn(actions, key) ? actions[key] : topics.some(t => t.id === key) ? key : 'index';
}

// These anchors open the corresponding teaching representation with that specimen selected.
for (const [id, title, parent, figure, intro] of [
  ['ferrite','铁素体 · α 铁','structures','bcc','铁素体中的铁原子排成体心立方晶格，碳只能少量溶于间隙。先看立方体内部那颗原子，再换到奥氏体看面心。'],
  ['delta-ferrite','δ 铁素体 · 高温体心立方','structures','delta','纯铁开始凝固时，先长出的 δ 铁素体具有体心立方晶格。继续缓冷过约 1394 °C 才变为面心立方的 γ 铁。'],
  ['austenite','奥氏体 · γ 铁','structures','fcc','奥氏体是以面心立方铁为基体的固溶体。在铁碳相图中沿 γ 区冷却，碳重新分配所能获得的时间会影响产物。'],
  ['cementite','渗碳体 · 化学计量','solutions','compound','渗碳体 Fe₃C 有自己的正交晶体结构。图中每三颗铁球配一颗碳球，表示化学计量。回看珠光体时，辨认富碳的渗碳体层片。'],
  ['proeutectoid-ferrite','先共析铁素体','pearlite','bcc','亚共析钢缓冷时，一部分铁素体在共析反应之前就从奥氏体中形成。它排出的大部分碳留在其余奥氏体中。先看这个相的 BCC 晶格，再读剩余奥氏体怎样形成珠光体。'],
  ['proeutectoid-cementite','先共析渗碳体','pearlite','compound','过共析钢缓冷时，富碳的渗碳体可在共析反应之前析出，剩余奥氏体的碳含量降低。图中看的是碳化物的原子数比；它与后来在珠光体中形成的渗碳体属于同一种相。'],
  ['fcc','铜、铝与面心立方','structures','fcc','常压下纯铜与纯铝的固相都是面心立方结构。同一块纯金属中可有许多取向不同的晶粒；穿过晶界，两边的面心立方晶格朝向不同。'],
  ['hcp','密排六方的堆垛','structures','hcp','六方密排层有两种交替位置。转动图中的六棱柱，从角点一路看到中间错开的那一层。'],
  ['primary-austenite-products','初生奥氏体的转变区','ledeburite','ledeburite','亚共晶铸铁在液体中先长出初生奥氏体。剩余熔体后来形成莱氏体。继续缓冷时，两处来源不同的奥氏体都可发生共析转变；下图只追踪共晶部分。'],
  ['primary-cementite','初生渗碳体','ledeburite','compound','过共晶成分沿亚稳白口铸铁路径冷却时，先从熔体析出初生渗碳体，随后剩余液体形成莱氏体。“初生”指形成顺序；这部分渗碳体的化学计量仍为 Fe₃C。'],
  ['pure-iron','纯铁冷却与居里转变','cooling-curves','pure','在纯铁慢冷曲线上选一个平台，看液体、δ 铁、γ 铁、α 铁如何交接。再定位到 770 °C，观察这次转变改变的是哪种性质。'],
  ['undercooling','过冷与首次形核','solidification','first-nucleus','液体温度越过平衡熔点后，第一粒稳定晶核仍可能尚未出现。图中光标定位到首次记录到晶核的采样点。形核过冷度按模型内部的首次激活温度计算，比回看的采样更细。'],
  ['latent-heat','潜热与曲线回温','solidification','growth','凝固时，新增的固相释放潜热。若一小段时间内放出的潜热超过向外散失的热量，温度就会短暂上升。光标定位在固液共存阶段，可回看前后采样点。'],
  ['grain-size','凝固后的相对晶粒尺度','solidification','completion','把光标移到凝固完成处，查看最终晶核数。固定体积内由更多晶核形成晶粒，按这个模型的近似，平均晶粒所占的体积就会更小。'],
]) {
  const base = topics.find(t => t.id === parent);
  topics.push({ ...base, id, title, figure, intro, related: [parent, ...base.related] });
}
topics.splice(topics.findIndex(t=>t.group==='动手'),0,...labs,...atlasIndex);
for(const [chapter,link] of Object.entries({discover:'curriculum',praxis:'thermodynamics',
  engineering:'continuity',dossier:'continuity','phase-diagram':'thermodynamics','index':'curriculum'}))
  topics.find(t=>t.id===chapter).related.push(link);
topics.find(t=>t.id==='engineering').keywords='传动轴 齿轮 滑动轴承 铸铁机座 失效 船用 shaft gear bearing cast iron base failure';
topics.find(t=>t.id==='dossier').keywords='工艺路线 复制 回放 试样 失效 诊断 CSV JSON HTML PDF SVG report inspection failure replay';
