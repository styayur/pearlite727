// Short entries and the science text are paired at authoring time. Keep the
// language-neutral IDs in geometry, selections and calculations.
import {pair} from './i18n.js';

export const concepts={
  PQ:[
    ['铁素体溶碳极限','Carbon solvus in ferrite'],
    ['碳从 α 扩散到渗碳体，可能出现三次渗碳体。','Carbon leaves α to form tertiary cementite.'],
    ['α 溶碳量升高，少量碳化物可溶回。','Solubility rises and a small amount of carbide can dissolve in α.'],
    ['评估极低碳钢冷却后析出的可能性。','Identify the possibility of precipitation in very low carbon steels.'],
    ['低温扩散慢，直线只连接教学端点，不能给出时效时间。','Diffusion is slow at low temperature. The straight segment gives no ageing time.']
  ],
  GP:[
    ['铁素体侧的 α／α + γ 边界','Ferrite side of the α / α + γ field'],
    ['最后的 γ 消失，碳全溶于 α。','The last γ disappears and α contains all the carbon.'],
    ['首批富碳 γ 在 α 中形成。','The first carbon-rich γ forms in α.'],
    ['判断极低碳成分是否进入两相区。','Check whether a dilute alloy enters the two-phase field.'],
    ['GP 给出 α 端成分，GS 给出与之平衡的 γ 端成分。','GP gives the α endpoint. GS gives the γ endpoint in equilibrium with it.']
  ],
  GS:[
    ['奥氏体与铁素体共存区的上界','Upper limit of ferrite coexistence with austenite'],
    ['析出先共析 α，余下的 γ 富碳。','Proeutectoid α forms and enriches residual γ in carbon.'],
    ['最后的 α 转为 γ，碳重新均匀化仍需时间。','The last α turns to γ. Carbon homogenisation still takes time.'],
    ['比较亚共析钢的两相区退火与完全奥氏体化。','Contrast intercritical and fully austenitic treatments in hypoeutectoid steel.'],
    ['实测加热 Ac₃ 和冷却 Ar₃ 随速率、初始组织与合金元素而变。','Measured Ac₃ and Ar₃ depend on rate, initial structure and alloying.']
  ],
  ES:[
    ['奥氏体溶碳上限','Carbon solvus in austenite'],
    ['富余碳进入二次渗碳体，γ 逐渐贫碳。','Secondary cementite removes carbon from γ.'],
    ['残留渗碳体逐步溶入 γ，越线后平衡态只余 γ。','Cementite dissolves into γ. Only γ remains above the line at equilibrium.'],
    ['评估过共析钢加热时是否仍有未溶碳化物。','Assess whether carbide can persist in heated hypereutectoid steel.'],
    ['实际溶解还受颗粒大小与扩散距离的制约。','Actual dissolution also depends on particle size and diffusion distance.']
  ],
  HN:[
    ['高温铁素体侧的 δ／δ + γ 边界','δ side of the δ / δ + γ field'],
    ['δ 中开始形成较富碳的 γ。','Carbon-enriched γ begins to form in δ.'],
    ['最后的 γ 消失，恢复高温体心立方 δ。','The last γ transforms to high-temperature BCC δ.'],
    ['分辨低碳铸坯中的固态转变和凝固。','Separate a solid-state transformation from freezing of a low-carbon casting.'],
    ['δ 与 α 同属体心立方，相图上的温度区间不同。','δ and α are both BCC but occupy different temperature intervals.']
  ],
  JN:[
    ['奥氏体侧的 γ／δ + γ 边界','Austenite side of the γ / δ + γ field'],
    ['最后的 δ 转为面心立方 γ，碳重新分配。','The last δ transforms to FCC γ as carbon redistributes.'],
    ['γ 中开始出现贫碳的 δ。','Carbon-lean δ begins to form in γ.'],
    ['判断铸后进入单相奥氏体区的时刻。','Locate entry to single-phase γ on cooling after casting.'],
    ['此线两侧都没有液体，不能当作液相线。','Neither side contains liquid. The liquidus lies elsewhere.']
  ],
  JE:[
    ['奥氏体固相线','Austenite solidus'],
    ['富碳的末端液体凝固，余下 γ。','The last enriched liquid freezes, leaving γ.'],
    ['γ 的晶间可能先出现富碳液体。','Carbon-rich liquid may first appear between γ grains.'],
    ['用与 BC 的温差理解凝固区间。','Compare with BC to find the freezing range.'],
    ['偏析可能导致实际局部熔化温度更低。','Segregation can lower the local onset of melting.']
  ],
  AH:[
    ['高温铁素体固相线','δ ferrite solidus'],
    ['余液凝固，全部碳进入 δ。','The last liquid freezes and δ contains all the carbon.'],
    ['富碳液体开始从固态 δ 中出现。','Carbon-rich liquid first appears in solid δ.'],
    ['判断低碳熔体能否先完全凝成 δ。','Check whether a carbon-lean melt can freeze entirely as δ.'],
    ['δ 的含碳量与共存液体的含碳量不同。','The carbon content of δ differs from that of coexisting liquid.']
  ],
  AB:[
    ['初生 δ 液相线','Liquidus for primary δ'],
    ['先结晶贫碳 δ，剩余液体富碳。','Primary δ rejects carbon into the residual melt.'],
    ['最后的 δ 熔化并与液体混合。','The last δ melts and mixes into the liquid.'],
    ['识别低碳熔体的初生相。','Identify the first solid in a carbon-lean melt.'],
    ['首批晶体的成分应沿系线读 AH。','Read AH across the tie line for the first solid composition.']
  ],
  BC:[
    ['初生 γ 液相线','Liquidus for primary γ'],
    ['γ 开始结晶，溶质富集于余液。','γ starts to crystallise, enriching the residual liquid.'],
    ['最后的 γ 熔化，进入均一液体区。','The last γ melts to give a homogeneous liquid.'],
    ['识别亚共晶白口铸铁先结晶的奥氏体。','Identify primary austenite in hypoeutectic white iron.'],
    ['轴上的总成分保持不变，改变的是余液成分。','Bulk composition stays fixed while the residual liquid changes.']
  ],
  CD:[
    ['初生渗碳体液相线 · 估算','Primary cementite liquidus · estimate'],
    ['初生 Fe₃C 富集碳，余液向共晶成分移动。','Primary Fe₃C draws carbon out of the melt toward eutectic liquid composition.'],
    ['最后的初生渗碳体溶入液体。','The last primary cementite dissolves in liquid.'],
    ['比较过共晶白口铸铁与石墨化路径。','Contrast hypereutectic white iron with graphitisation.'],
    ['D 取 1252 °C 的亚稳估值，也有 1227 °C 的评估。整段为线性近似。','D uses a metastable estimate of 1252 °C. Another assessment gives 1227 °C. The segment is linearised.']
  ],
  theta:[
    ['渗碳体化合物端界','Cementite compound limit'],
    ['固定成分的 Fe₃C 保持为固相，左侧共存相随温度改变。','At fixed composition Fe₃C stays solid. Its neighbour to the left changes with temperature.'],
    ['沿端界加热至 D 才达到同成分熔化估值。','Heating along the limit reaches the estimated congruent melt at D.'],
    ['辨认渗碳体在钢和白口铸铁中的不同来源。','Distinguish the origins of cementite in steel and white iron.'],
    ['6.67 wt% 是教学舍入。真实高温渗碳体可能分解，图右侧超出模型。','6.67 wt% is rounded for teaching. Hot cementite may decompose. The model ends here.']
  ],
  eutectoid:[
    ['共析等温线','Eutectoid isotherm'],
    ['γ 分解为 α 和 Fe₃C，碳在共同前沿扩散。','γ decomposes to α and Fe₃C as carbon diffuses along the coupled front.'],
    ['α 和 Fe₃C 生成 γ，偏离 S 时可有剩余相。','α and Fe₃C form γ. Outside S a phase may remain.'],
    ['比较 727 °C 刚下方的珠光体质量与渗碳体质量。','Compare pearlite and cementite mass just below 727 °C.'],
    ['珠光体是层片组织，包含两种相。相律不确定反应进度。','Pearlite is a two-phase constituent. The phase rule leaves reaction progress unspecified.']
  ],
  eutectic:[
    ['共晶等温线','Eutectic isotherm'],
    ['剩余液体同时生成 γ 和 Fe₃C，形成莱氏体。','Residual liquid forms γ and Fe₃C together as ledeburite.'],
    ['γ 和 Fe₃C 共同生成富碳液体。','γ and Fe₃C combine to make carbon-rich liquid.'],
    ['分析白口铸铁末端液体的凝固。','Analyse the final freezing of white iron.'],
    ['共晶有液体参与。石墨共晶属于另一套稳定系。','A eutectic involves liquid. The graphite eutectic belongs to the stable system.']
  ],
  peritectic:[
    ['包晶等温线','Peritectic isotherm'],
    ['富碳液体与贫碳 δ 在界面形成 γ。','Enriched liquid and lean δ form γ at their interface.'],
    ['γ 分解为液体与贫碳 δ。','γ decomposes into liquid and carbon-lean δ.'],
    ['考察 J 两侧，比较残留的 δ 与液体。','Compare residual δ and liquid on either side of J.'],
    ['包覆层会阻碍扩散，实际铸坯未必完成反应。','Diffusion through a product rim can prevent completion during casting.']
  ],
  Curie:[
    ['纯铁居里转变','Curie transition in iron'],
    ['α 中自发磁化出现，保持体心立方结构。','Spontaneous magnetisation develops in BCC α.'],
    ['热扰动破坏铁磁长程有序，α 转为顺磁。','Thermal agitation destroys long-range magnetic order in α.'],
    ['将纯铁磁性转变与 912 °C 的晶格转变分开。','Separate the magnetic transition of iron from its lattice change at 912 °C.'],
    ['这里只标纯铁约 770 °C 的磁转变，不能沿等温线推广。','This mark is for pure iron near 770 °C. Do not extend it as an isotherm.']
  ],
  A:[
    ['纯铁熔点','Melting of pure iron'],
    ['纯铁液体结晶为 δ，释放潜热。','Iron freezes as δ and releases latent heat.'],
    ['δ 吸热熔化。','δ absorbs heat and melts.'],
    ['在纯铁慢冷曲线上识别凝固平台。','Find the freezing plateau of pure iron.'],
    ['有潜热释放时温度不直接给出剩余液量。','The temperature at the arrest cannot determine the residual liquid mass.']
  ],
  G:[
    ['纯铁 α／γ 转变','α / γ transition in pure iron'],
    ['γ 转为体心立方 α。','γ transforms to BCC α.'],
    ['α 转为面心立方 γ。','α transforms to FCC γ.'],
    ['定位纯铁进入奥氏体区的低温端。','Locate the low-temperature end of the γ field in pure iron.'],
    ['不要把晶格转变与磁性转变混同。','Lattice change and magnetic ordering occur separately.']
  ],
  N:[
    ['纯铁 γ／δ 转变','γ / δ transition in pure iron'],
    ['δ 转为面心立方 γ。','δ transforms to FCC γ.'],
    ['γ 转为体心立方 δ。','γ transforms to BCC δ.'],
    ['在纯铁曲线上分辨两个固态转变平台。','Distinguish the two solid-state arrests in pure iron.'],
    ['相变发生在固态，铁的熔点更高。','This transformation is solid-state. Iron melts at a higher temperature.']
  ],
  D:[
    ['渗碳体亚稳熔化估值','Estimated metastable melting of cementite'],
    ['模型中同成分液体凝固为 Fe₃C。','In this model liquid freezes as Fe₃C of the same composition.'],
    ['模型中 Fe₃C 吸热熔化。','Fe₃C melts in the metastable model.'],
    ['与稳定系的石墨析出路径对照。','Compare with graphite precipitation in the stable system.'],
    ['估值 1252 °C 不代表石墨系的稳定熔点。','The 1252 °C estimate is specific to metastable cementite.']
  ]
};

export const labels={
  Q:['室温 α 溶碳近似','Approximate room-temperature α solubility'],
  P:['共析 α 端点','Eutectoid α endpoint'],
  S:['共析 γ 成分','Eutectoid γ composition'],
  K:['共析 Fe₃C 端点','Eutectoid Fe₃C endpoint'],
  E:['共晶 γ 端点','Eutectic γ endpoint'],
  C:['共晶液体成分','Eutectic liquid composition'],
  F:['共晶 Fe₃C 端点','Eutectic Fe₃C endpoint'],
  H:['包晶 δ 端点','Peritectic δ endpoint'],
  J:['包晶 γ 成分','Peritectic γ composition'],
  B:['包晶液体端点','Peritectic liquid endpoint'],
  base:['渗碳体低温端点','Low-temperature cementite limit'],
  alpha:['铁素体','Ferrite'],gamma:['奥氏体','Austenite'],delta:['高温铁素体','δ ferrite'],
  cementite:['渗碳体','Cementite'],liquid:['液体','Liquid'],
  thermo:['在固定温压和总成分下取允许相组合的最低吉布斯自由能。两相共存时，公切线给出平衡成分。','At fixed temperature, pressure and bulk composition the allowed mixture minimises Gibbs energy. A common tangent gives coexisting compositions.'],
  reaction:['定压二元三相平衡的自由度为零，温度与各相成分确定。碳守恒还留一个反应进度。','At fixed pressure three phases in a binary system have zero degrees of freedom. Temperature and phase compositions are fixed. Carbon balance still leaves one reaction extent.'],
  pure:['同一成分的两相在转变点有相等的摩尔吉布斯自由能，相量取决于焓。','At the transformation the two phases of equal composition have equal molar Gibbs energy. Enthalpy sets their amounts.'],
  magnet:['交换作用有利于自旋有序，升温时熵的作用增强。','Exchange favours spin order. The entropy term gains importance as temperature rises.'],
  limit:['常压二元 Fe–Fe₃C 亚稳平衡，分段直线。温度与碳质量百分比均为教学近似。','Atmospheric binary Fe–Fe₃C, metastable equilibrium. Straight segments, approximate temperatures and carbon mass percentages.'],
  time:['平衡路径假定充分扩散。形核、扩散和热传输决定实际转变温度与时间。','Equilibrium assumes sufficient diffusion. Nucleation, diffusion and heat transport control actual transformation temperature and time.'],
  magTime:['图中没有磁滞或外场响应模型。','No hysteresis or applied-field response is modelled.'],
  endpoint:['等温线外端的总成分已达到三相中的最低或最高碳含量。碳守恒要求另外两相的质量均为零。','At the outer end of the isotherm the bulk carbon content equals the lowest or highest of the three phase compositions. Carbon balance forces the other two masses to zero.'],
  endpointTip:['此点为单相，没有可调的三相反应进度。','Single phase here. No three-phase extent can be varied.'],
  endpointTrial:['沿等温线向内选一点，比较端点和内部的相量约束。','Move along the isotherm and compare the constraints on amounts inside and at the end.'],
  two:['两端相的成分由等温系线与相界的交点给出。移动总成分改变质量比例。','The tie line meets the boundaries at the two phase compositions. Varying bulk carbon changes their mass fractions.'],
  one:['该区只含一种平衡相，其含碳量等于总含碳量。','There is one equilibrium phase. Its carbon content equals that of the alloy.'],
  noArea:['质量分数、体积分数与图示面积不能直接互换。','Mass fraction, volume fraction and sketched area are distinct.'],
  track:['定成分路径','Fixed composition path'], tie:['等温系线','Isothermal tie line'],
  sample:['试算样点','Trial point'], history:['现场热历史','Specimen history'],
  sampleNote:['坐标只用于平衡试算。现场组织与热历史保持不变。','Coordinates query equilibrium only. Specimen history and structure are preserved.'],
  trackNote:['沿竖线读定成分的相变顺序，横向位置固定。此处没有时间轴。','Trace phase changes vertically at fixed composition. Temperature is independent of elapsed time here.'],
  historyNote:['圆点来自保存的现场温度。相同温度可能对应不同热历史。','Dots are recorded specimen temperatures. Identical temperatures can have different histories.'],
  outer:['模型范围外','Outside model'], upper:['上方','Above'],lower:['下方','Below'],lean:['左侧','Left'],rich:['右侧','Right'],
  click:['点选查看机理和实验','Select for mechanisms and trials'],
  choose:['邻近对象','Nearby objects'], clear:['解除锁定','Unlock'], clean:['纯净读图','Clean view'],
  move:['指向相界看解释，点选锁定。聚焦图后用方向键浏览、回车选择、Esc 退出。','Point to inspect and click to lock. Focus the chart, use arrow keys to browse, Enter to select, Esc to dismiss.'],
  heating:['平衡加热','Heating'],cooling:['平衡缓冷','Cooling'],basis:['为什么','Mechanism'],
  scope:['条件与限制','Conditions and limits'],practice:['工艺中的用途','In practice'],
  misconception:['易混之处','Watch for'],sources:['参考文献','References'],
  origin:['出处与适用范围','Source and scope'], compare:['对照另一条相界','Compare a boundary'],
  counter:['另选相界','Second boundary'], atCarbon:['固定碳含量穿越','Cross at fixed carbon'],
  off:['这条线不穿过所选成分。可选线段中点。','This boundary misses the chosen composition. Try its midpoint.'],
  along:['路径与端界重合。用左侧低碳样点比较。','The path runs along the compound limit. Compare with a leaner sample.'],
  center:['取中点','Use midpoint'], atLow:['取左端','Left end'],atHigh:['取右端','Right end'],
  locked:['锁定','Locked'], previous:['已选相界','Selected boundary'], nearby:['点此试算','Try this point'],
  model:['机理、计算与文献','Mechanisms, calculations and references'], conserve:['质量守恒','Mass balance'],
  pearlite:['珠光体','Pearlite'],
  lineNote:['沿线段按温度或成分进行线性插值。两相时用同温系线，L、R 分别表示左右端，w 为质量分数。','Interpolate along each segment in temperature or composition. In a two-phase field, L and R denote the tie-line ends and w denotes mass fraction.'],
  precision:['读数位数仅用于复算，不代表实验精度。','Digits aid reproducibility. They do not imply experimental precision.'],
  next:['同成分上下各一度','One degree on either side'],read:['阅读相关章节','Related chapter'],
  leverDerivation:['杠杆定律推导','Lever rule derivation'],phaseDerivation:['相律推导','Phase rule derivation'],
  indeterminate:['相量未定','Amounts undetermined'], closeUp:['放大此处','Zoom here'],
  progress:['调节下方进度观察三相变化。','Vary the reaction extent below to inspect all three phases.'],
  sketches:['程序生成组织示意，无尺寸标定，颜色面积不表示相比例。','Generated schematic. No length scale. Colour area does not measure fractions.'],
  diagram:['相图导航','Diagram navigation'], adjacent:['相邻相区','Neighbouring fields'],
  extent:['恒温反应','Isothermal reaction'], boundary:['相界','Boundary'],
  location:['特征点','Landmark'],region:['相区','Field'],step:['逐点读取','Read samples'],
  keys:['方向键逐点读数，回车锁定，Esc 取消。','Arrows browse, Enter locks, Esc releases.'],
  first:['起点','Start'],last:['终点','End'],
  independent:['独立试算','Independent trial'], localHeat:['现场模型的温度轨迹。横轴为保存的模拟步，不能换算秒。','Model temperature history indexed by recorded steps. No conversion to seconds.'],
  ironCurve:['纯铁常压教学曲线，平台位置为参考温度，宽度无时间标定。','Teaching curve for pure iron at atmospheric pressure. Plateau temperatures are references. Durations are schematic.'],
  solidCurve:['纯铁示意凝固，归一化时间 τ，释放潜热可使降温变慢。','Illustrative iron solidification over normalised time τ. Latent heat slows cooling.'],
  thermalCurve:['台面教学热循环，以模拟步记录温度。无时间标定。','Illustrative workshop heat cycle, temperature by simulation step without time calibration.'],
  steelCurve:['MC-2-2 实测曲线重采样，960 °C 奥氏体化 1800 s，原奥氏体晶粒 50.5 μm。仅在各自记录内读数。','Resampled MC-2-2 data only. Austenitised at 960 °C for 1800 s with 50.5 μm prior grains. Read each record within its own range.'],
  interpolated:['各记录内线性插值，— 表示记录外。','Linear interpolation within each record. A dash means outside the record.'],
  stressCurve:['工程应力与工程应变的假定折线。峰值和断裂应变由输入指定，面积近似单位初始体积吸收功。','Assumed engineering stress–strain polyline. Inputs specify peak and fracture strain. Area approximates work per initial volume.'],
  vickers:['维氏压痕示意，假设理想的 136° 正四棱锥压头。d 为两对角线均值，F 为试验力。','Ideal Vickers impression with a 136° square pyramid. d is the mean diagonal, F the test force.'],
  elastic:['弹性段','Elastic segment'],hardening:['塑性硬化段','Plastic hardening'],necking:['颈缩至断裂示意','Schematic necking to fracture'],
  fraction:['固相百分比','Solid percentage'],baseline:['对照组','Control run'],trial:['本次','This run'],
  main:['主尺','Main scale'],vernier:['游标','Vernier'],spindle:['套筒','Sleeve'],thimble:['微分筒','Thimble'],
  gauge:['通止端仅比较理想极限。忽略磨损和量规制造公差。','GO and NO-GO compare ideal limits. Wear and gauge tolerances are omitted.'],
  contact:['教学刻度。示值受分辨力、零偏与接触波动影响。','Teaching scale. Resolution, zero offset and contact variation affect readings.'],
  cmm:['给定高度三点求圆，只能判断此截面。坐标单位为毫米。','Three points define one section circle at a given height. Coordinates in mm.'],
  dial:['相对位移','Relative displacement'],centerMark:['基准中心','Reference centre'],
  hFit:['仅用于大于 18 至 30 mm 的 IT6、IT7、IT8 教学例。自由偏移不对应标准代号。','Teaching subset for 18 < D ≤ 30 mm, IT6–IT8. Free offsets do not encode standard deviations.'],
  chain:['独立尺寸链。按最短槽减最长两件求最小余量。','Independent dimension chain. The shortest slot minus the two longest members gives minimum clearance.'],
  actual:['试算偏差','Trial deviation'],width:['公差宽度','Tolerance width'],gap:['带符号间隙','Signed gap'],
  bins:['独立正态偏差的教学抽样，柱高为分箱件数。','Teaching sample of independent normal deviations. Bar height counts parts per interval.'],
  shapes:['离散测点的教学示例。显示可放大，偏差以微米计算。','Illustrative sampled geometry. Deviations in micrometres regardless of visual magnification.'],
  heights:['等距采样，假定已去除形状和波纹。横坐标为点序。','Equally spaced samples after assumed removal of form and waviness. Horizontal axis is sample index.'],
  trace:['截线','Trace'],gaugeLine:['公差边界','Tolerance boundary'],ideal:['理想几何','Ideal geometry'],
  zero:['零位','Zero mark'], rule:['换算','Reading rule'],sampleNo:['测点','Sample'],ticks:['格','div'], timeStep:['模拟步','Simulation step'],
  data:['数据依据','Data source'],lock:['回车锁定','Enter to lock'],axis:['等温线端点','Tie-line ends']
};

export const phaseTerms=Object.fromEntries([...Object.values(labels),...Object.values(concepts).flat()]);
export const say=(id,compact=false)=>pair(...labels[id],compact);
