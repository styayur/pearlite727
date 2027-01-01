// Bilingual authoring helpers keep each pair beside its equation and data.
const tr=s=>s;
const mid=id=>'marine-'+id,refs=list=>list.split(' ').map(mid);
export const sources=[];
function cite(id,title,author,year,url,scope,license='Copyright retained · link only',doi){
  sources.push({id:mid(id),title,author,year,url,scope:tr(scope),license,checked:'2027-01-01',...(doi?{doi}:{})});
}
const ocw='https://ocw.mit.edu/courses/',mit='MIT OpenCourseWare · CC BY-NC-SA 4.0 · link only';
const cmu='https://www.cs.cmu.edu/~rapidproto/mechanisms/chpt';
for(const [key,n,title,scope] of [
  ['pairs',4,'Basic Kinematics of Constrained Rigid Bodies',['运动副与位形约束','Kinematic pairs and configuration constraints']],
  ['cams',6,'Cams',['从动件、运动阶段、反转作图','Followers, events and inverse construction']],
  ['gears',7,'Gears',['渐开线、共轭与轮系','Involutes, conjugacy and trains']]
])cite(key,'Introduction to Mechanisms · '+title,'Y. Zhang, S. Finger and S. Behrens · Carnegie Mellon','online edition',cmu+n+'.html',scope);
cite('design','2.72 Elements of Mechanical Design','Martin Culpepper · MIT',2009,ocw+'2-72-elements-of-mechanical-design-spring-2009/pages/lecture-notes/',['轴、轴承、预紧、紧固件、摩擦传动与振动','Shafts, bearings, preload, fasteners, friction drives and vibration'],mit);
cite('rigid','Mechanics Reference · Rigid bodies','University of Illinois Urbana-Champaign','online edition','https://mechref.engr.illinois.edu/dyn/rkg.html',['平面刚体运动的速度和加速度','Velocity and acceleration of rigid bodies']);
cite('tooth','Calculation of Gear Dimensions','KHK Kohara Gear Industry','online edition','https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html',['标准直齿圆柱齿轮几何','Standard spur gear geometry']);
cite('keys','Key Strength','RoyMech','online edition','https://roymech.org/Useful_Tables/Keyways/key_strength.html',['平键剪切与挤压','Key shear and bearing stress']);
cite('life','Basic Bearing Knowledge · Calculation of Service Life','JTEKT','online edition','https://www.jtekt.co.jp/products/bearing/en/support/bearing-knowledge/5-2000.html',['基本额定寿命与修正条件','Basic rating life and modifications']);
cite('seals','Rotary Seals','Trelleborg Sealing Solutions','online edition','https://www.trelleborg.com/en/seals/products-and-solutions/rotary-seals-or-shaft-seals',['旋转密封形式','Rotary seal configurations']);
cite('ocvirk','Short-Bearing Approximation for Full Journal Bearings · NACA TN 2808','F. W. Ocvirk',1952,'https://digital.library.unt.edu/ark:/67531/metadc56460/',['短轴承理论、压力与承载分量。本文仅实现简化边界','Short-bearing pressure and load components with simplified boundaries here'],'NACA report · archival link');
cite('archard','Contact and Rubbing of Flat Surfaces · J. Appl. Phys. 24, 981–988','J. F. Archard',1953,'https://doi.org/10.1063/1.1721448',['磨损量的尺度关系。仅核元数据，未转录全文','Wear scaling. Metadata verified without reproducing the article'],'AIP Publishing · DOI only','10.1063/1.1721448');
cite('rotor','Module 9 · Continuous and Finite Element Transverse Vibration Analyses of Simple Rotor Systems','NPTEL · IIT Guwahati','online edition','https://archive.nptel.ac.in/content/storage2/courses/112103024/module9/lec1/2.html',['连续轴横振动与边界条件','Continuous shaft vibration and boundaries']);
cite('engines','2.61 Internal Combustion Engines','Wai Cheng · MIT',2017,ocw+'2-61-internal-combustion-engines-spring-2017/pages/lecture-notes/',['柴油机特性、传热、摩擦与排放','Diesel operation, heat transfer, friction and emissions'],mit);
cite('air','Thermodynamics and Propulsion · §3.6 Diesel Cycle','MIT Unified Engineering','online edition','https://web.mit.edu/16.unified/www/FALL/thermodynamics/notes/node27.html',['空气标准循环与效率','Air-standard cycle and efficiency']);
cite('pump','Improving Pumping System Performance · 2nd edition, DOE/GO-102006-2079','US DOE and Hydraulic Institute',2006,'https://www.energy.gov/sites/prod/files/2014/05/f16/pump.pdf',['系统特性、节流、转速与汽蚀余量','System curves, throttling, speed and NPSH'],'DOE and Hydraulic Institute · link only');
cite('pipes','EPANET 2.2 User Manual · Analysis algorithms','US EPA and Open Water Analytics',2020,'https://epanet-manual.readthedocs.io/en/latest/analysis_algorithms.html',['水头、节点守恒与管路阻力。此处用单调求根','Head, continuity and losses. This lab uses scalar monotone roots']);
cite('water','Chemistry WebBook · SRD 69 · Water · Antoine equation','NIST · D. R. Stull coefficients',1947,'https://webbook.nist.gov/cgi/cbook.cgi?ID=C7732185&Mask=4',['255.9–373 K 的蒸气压关联式，单位 bar','Vapour pressure correlation at 255.9–373 K in bar'],'NIST compilation · link only');
cite('open','2.016 Hydrodynamics · Reading 10, Marine Propellers','A. H. Techet · MIT',2005,'https://web.mit.edu/2.016/www/handouts/2005Reading10.pdf',['进速系数、推力和扭矩的无量纲化','Nondimensional advance, thrust and torque']);
cite('ship','2.611 Marine Power and Propulsion','D. Burke and M. Triantafyllou · MIT',2006,ocw+'2-611-marine-power-and-propulsion-fall-2006/pages/lecture-notes/',['螺旋桨试验、特性曲线与推进系统','Propeller tests, curves and propulsion systems'],mit);

export const lessons=[];
function section(title,text,formula,variables,derivation,application){
  return {title:tr(title),text:tr(text),formula,variables:tr(variables),derivation:tr(derivation),...(application?{application:tr(application)}:{})};
}
function example(question,a,b,answer){return {question:tr(question),steps:[tr(a),tr(b)],answer:tr(answer)}}
function calc(value,unit,prompt,hint,solution,tolerance=.001){
  return {type:'calculate',value,unit,tolerance,prompt:tr(prompt),hint:tr(hint),solution:tr(solution),
    rubric:tr(['列出约束，转换单位，核对数值与量纲。','State the constraints, convert units and check the value and dimensions.'])};
}
function trial(prompt,hint,solution,rubric){
  return {type:'experiment',prompt:tr(prompt),hint:tr(hint),solution:tr(solution),rubric:tr(rubric)};
}
let course='design';
function chapter(id,route,title,lead,sections,example,boundary,mistake,sources,related,task,...tasks){
  lessons.push({id:mid(id),course,lab:route.split('/')[0],route,title:tr(title),lead:tr(lead),sections,example,
    boundary:tr(boundary),mistake:tr(mistake),refs:refs(sources),related:refs(related),task,tasks});
}

chapter('motion','diesel/mechanism',['从运动副到四杆闭环','From kinematic pairs to four-bar closure'],
['推开舱门，一个铰链决定门的转动轴。再装一根限位拉杆，门还转得动吗？先识别哪些零件一起运动，再数独立约束。','A hinge fixes the axis of a hatch. Can the hatch still turn after adding a stay? First group parts that move together, then count independent constraints.'],[
section(['构件、运动副与自由度','Links, pairs and mobility'],
['在同一构件内，任意两点间距不变。机架也是构件。运动副是两构件之间允许指定相对运动的连接。平面转动副与移动副各保留一个自由度，凸轮与尖顶从动件的高副在持续接触时只消去一个法向自由度。','Distances within a rigid link are fixed. The frame counts as a link. A kinematic pair permits a specified relative motion. A planar pin or slider retains one degree of freedom. Sustained contact between a cam and a knife edge removes one normal degree of freedom.'],
'F = 3(n − 1) − 2j₁ − j₂',
['n 含机架，j₁ 与 j₂ 分别是低副和单约束高副数。F 是无量纲的独立输入数。','n includes the ground. j₁ counts lower pairs and j₂ single-constraint higher pairs. F counts independent inputs.'],
['自由平面刚体用 x、y 和姿态角描述。固定一件就去掉三个坐标，其余每个独立标量方程再去掉一个。多杆合用同一销时，k 个构件按 k−1 个转动副计。','Each free planar body has x, y and orientation. Grounding one removes three coordinates and each independent scalar equation removes one more. A common pin joining k links counts as k−1 revolute pairs.'],
['联动舱盖两侧铰链若共线，两处约束并非全部独立。重复扣减会把能动的门算成结构。','Collinear hatch hinges supply redundant constraints. Counting both sets independently would misclassify a mobile hatch.']),
section(['装配分支、速度图与死点','Assembly branches, velocity diagram and toggles'],
['给定 A、D 和主动杆 AB 的角度后，B 已知。C 位于以 B、D 为圆心、以 BC、CD 为半径的两圆交点。镜像交点是另一种装配。C 的绝对速度垂直 DC，相对 B 的速度垂直 BC。','Given grounded A and D and the angle of AB, B is known. C lies on the intersection of circles about B and D with radii BC and CD. The mirror intersection is another assembly. Velocity of C is normal to DC and velocity relative to B normal to BC.'],
'vᴮ + ω₂ × BC = ω₃ × DC · aᶜ = aᴮ + α₂ × BC − ω₂² BC',
['杆向量以 m 计，角速度 rad/s，角加速度 rad/s²，速度 m/s，加速度 m/s²。','Link vectors in m, angular rates in rad/s, angular accelerations in rad/s² and linear quantities in SI.'],
['两种 C 点速度相等，沿两坐标投影就是两个未知角速度的方程。再求导出现向心项。若 BC 与 CD 共线，系数行列式为零，输入角不能唯一决定瞬时速度。','Equate the two velocities of C and project on two axes to solve two rates. Differentiation gives the centripetal terms. Collinear BC and CD make the determinant zero and the input angle alone no longer specifies instantaneous velocity.'])
],example(['示例四杆是否需要两个独立驱动？','Does the sample linkage need two independent drives?'],
['机架、曲柄、连杆、摇杆共四件，四个转动副。','Count four links including the ground and four revolute pairs.'],
['F = 3 × 3 − 2 × 4 = 1。给定曲柄角和装配分支可定位。','F = 3 × 3 − 2 × 4 = 1. Specify input angle and branch to locate the linkage.'],
['通常只需一个驱动，死点另查。','Usually one drive. Check toggles separately.']),
['适用于理想刚杆和独立约束，间隙、弹性或接触分离需要另建模型。','Ideal rigid links and independent constraints. Clearance, compliance and contact separation need other models.'],
['自由度为一不保证曲柄能转满一周。应对每个角度检查三角不等式。','Mobility one does not guarantee full rotation. Check the triangle inequalities at every angle.'],
'pairs design rigid','cam diesel',
calc(1,'1',['含机架四件、三个转动副和一个移动副的曲柄滑块有多少自由度？','How many DOF has a four-link slider crank with three pins and one prismatic joint?'],['移动副也消去两个坐标。','A slider also removes two coordinates.'],'3(4−1)−2(3+1) = 1'),
trial(['将 BC 改为 60 mm，缓慢拖动一周。为何会停止？','Set BC to 60 mm and turn slowly. Why does the linkage stop?'],
['比较 BD 与 BC + CD。','Compare BD with BC + CD.'],
['原示例在 180° 时 BD = 180 mm，而新 BC + CD = 150 mm。两圆先相切再分离。应缩短机架、加长连杆或限制输入行程。','With the supplied dimensions, BD reaches 180 mm at 180° but the new BC + CD is 150 mm. The circles touch then separate. Shorten the ground, lengthen BC or limit travel.'],
['记录最后可达角、两圆条件和修订方案。','Record the last reachable angle, circle criterion and a revision.']));

chapter('cam','diesel/cam',['从动件的运动与凸轮轮廓','Follower motion and cam profile'],
['让阀门升高相同距离，缩短开启时间为何更容易失去接触？位移曲线的斜率决定速度，曲率相关的二阶导数控制加速度。','Why can a valve lifting the same distance lose contact when opened faster? The slope of displacement sets speed and its second derivative controls acceleration.'],[
section(['升程、停歇与回程','Rise, dwell and return'],
['凸轮通过接触轮廓把转角映射到位移。升程将推杆从最低送到最高，远休保持开度，回程关闭，余角为近休。这里采用摆线运动，端点速度、加速度均为零。','Surface contact maps cam angle to follower displacement. Rise opens, high dwell holds, return closes and the unused angle is low dwell. A cycloidal rise has zero speed and acceleration at both ends.'],
'u = θ/β · s = h[u − sin(2πu)/(2π)] · v = hω[1 − cos(2πu)]/β',
['h 为行程 m，β 是升程角 rad，ω 为匀速输入 rad/s，u 无量纲。','h is lift in m, β rise angle in rad and ω constant speed in rad/s. u is dimensionless.'],
['把一周正弦加速度积分一次得到 1−cos 型速度，再积分并以 s(1)=h 定标。回程从 h 减去同一规律。','Integrate one sine period for a 1−cos velocity, integrate again and impose s(1)=h. Return subtracts the same law from h.']),
section(['反转法构造接触轮廓','Inverse rotation for the contact profile'],
['把凸轮想象成固定，从动件绕其中心反转。每一角度的接触点转回凸轮本体坐标，连成尖顶推杆的真实理论轮廓。','Imagine the cam fixed and the follower orbiting backwards. Rotate each contact point into cam coordinates to construct the profile for a knife-edge follower.'],
'r = r₀ + s · φ = π/2 − θ · aₘₐₓ = 2πhω²/β²',
['r₀ 是基圆半径，φ 从横轴量，aₘₐₓ 单位 m/s²。','r₀ is the base radius. φ starts on the horizontal axis. Peak acceleration is in m/s².'],
['对 v 再用 du/dt = ω/β 求导。由于加速度按 β⁻² 放大，压缩升程角要同时检查弹簧、接触应力和惯性。','Differentiate v using du/dt = ω/β. Peak acceleration grows as β⁻², so reducing the rise angle requires checks on spring force, contact stress and inertia.'])
],example(['行程 15 mm，升程角 120°，输入 60 rpm。中点速度是多少？','For 15 mm lift in 120° at 60 rpm, find mid-rise speed.'],
['60 rpm = 2π rad/s，β = 2π/3，u = 0.5。','60 rpm = 2π rad/s, β = 2π/3 and u = 0.5.'],
['1 − cos π = 2，v = 0.015 × 3 × 2。','1 − cos π = 2, so v = 0.015 × 3 × 2.'],
['中点位移 7.5 mm，速度 0.09 m/s。','Mid-rise gives 7.5 mm and 0.09 m/s.']),
['滚子从动件需要法向偏置并检查根切，实际接触还需正压力。','Roller followers require normal offset and an undercut check. Actual contact also requires positive normal force.'],
['端点加速度为零不保证跃度连续。','Zero endpoint acceleration does not guarantee continuous jerk.'],
'cams design','motion diesel',calc(4,'1',['转速、行程不变，升程角减半，峰值加速度增至几倍？','At fixed speed and lift, what is the acceleration factor if rise angle halves?'],['保留弧度制。','Use radians.'],'a₂/a₁ = (β₁/β₂)² = 4'));

chapter('gear','shaft',['渐开线、共轭和轮系','Involutes, conjugacy and gear trains'],
['两轮齿接触点在滑动，轴的转速比却能保持不变。关键量是沿接触公法线的速度，而非两个材料点的全部速度。','The tooth contact slides yet the speed ratio can stay constant. Compare the normal components of velocity at contact rather than the entire velocities.'],[
section(['从展开线到啮合定律','From an unwinding string to the law of gearing'],
['在基圆上绷紧一根线，放线端绘出的曲线就是渐开线。直线段始终与基圆相切，因而是渐开线的法线。两个基圆的公切线成为固定作用线。','A taut string unwound from a base circle traces an involute. Its straight span remains tangent to the base circle and normal to the flank. A common tangent of two base circles is a fixed line of action.'],
'd = mz · dᵦ = d cos α · x = rᵦ(cos u + u sin u) · y = rᵦ(sin u − u cos u)',
['m 为模数 mm，z 是整数齿数，α 为分度圆压力角，u 是放线角 rad。','m is module in mm, z integer tooth count, α reference pressure angle and u roll angle in rad.'],
['放出的线长为 rᵦu。把圆周切点的半径向量与切向线段相加得坐标。共同法线通过两中心连线上的固定节点，法向无穿透使角速度比恒定。','The unwrapped length is rᵦu. Add the radial vector at tangency and the tangent span for the coordinates. The common normal crosses the centre line at a fixed pitch point. Normal compatibility gives a constant angular ratio.'],
['在 Technē 选择同模数、同压力角齿轮，先核验中心距，再查看根切和干涉。将输出扭矩与转速带入轴系。','In Technē choose gears with matching module and pressure angle. Check centre distance, undercut and interference before entering output speed and torque in the shaft lab.']),
section(['定轴与行星传动','Fixed-axis and planetary trains'],
['外啮合两轮反向，内啮合两轮同向。串入一个惰轮会改变方向，齿数在传动比连乘中抵消。若行星架转动，先在架上观察相对转速。','External meshes reverse direction. Internal meshes preserve it. An idler changes direction and its tooth count cancels from the ratio. With a moving carrier, work with speeds relative to it.'],
'ω₂/ω₁ = −z₁/z₂ · (ωₛ − ω꜀)/(ωᵣ − ω꜀) = −zᵣ/zₛ',
['下标 s、r、c 表示太阳轮、内齿圈和行星架，所有角速度采用同一正向。','Subscripts s, r and c denote sun, internal ring and carrier, with a shared positive direction.'],
['从各角速度减去架速，轮系变成定轴问题。行星轮同时有一次外啮合与一次内啮合，符号为负。','Subtract carrier speed to obtain a fixed-axis train. A planet has one external and one internal mesh, giving a negative sign.'])
],example(['模数 2 mm 的 20 与 40 齿标准外齿轮，输入 900 rpm。求中心距和输出。','Standard module 2 mm external gears have 20 and 40 teeth. At 900 rpm find centre distance and output speed.'],
['两分度圆直径为 40 与 80 mm。','Reference diameters are 40 and 80 mm.'],
['a = (40+80)/2，n₂ = −900 × 20/40。','a = (40+80)/2 and n₂ = −900 × 20/40.'],
['60 mm，−450 rpm。','60 mm and −450 rpm.']),
['中心距公式只用于标准无变位外啮合。齿顶与基圆干涉、接触比、侧隙和强度另查。','This centre distance assumes unshifted standard external gears. Interference, contact ratio, backlash and strength require separate checks.'],
['齿数比正确仍可能发生齿廓干涉。低齿数警示与已识别的几何穿入应分别处理。','A correct tooth ratio can still have profile interference. Treat a low-count warning separately from detected penetration.'],
'gears tooth design','drives shaft',calc(200,'rpm',['太阳轮 20 齿以 800 rpm 转动，内齿圈 60 齿固定，求架速。','A 20-tooth sun turns at 800 rpm against a fixed 60-tooth ring. Find carrier rpm.'],['令 ωᵣ = 0。','Set ωᵣ = 0.'],'(800 − n꜀)/(−n꜀) = −3 → n꜀ = 200 rpm'));

chapter('drives','shaft',['带、链与机械效率','Belts, chains and efficiency'],
['辅助泵带轮打滑会发热。改用链轮可保持平均速比，但低齿数链轮仍会产生周期性速度波动。','A slipping auxiliary pump belt heats up. A chain can hold the mean ratio yet still introduce a speed ripple on a small sprocket.'],[
section(['张力差与牵引极限','Tension difference and traction limit'],
['带受预紧后同时存在紧边与松边张力。两边对轮心的力矩方向相反，只有张力差做净功。包角和摩擦限定可传张力比。','Initial tension creates forces on both spans. Their moments oppose, so only the difference transmits net work. Wrap and friction limit the tension ratio.'],
'P = (F₁ − F₂)v · F₁/F₂ ≤ exp(μθ) · η = Pₒᵤₜ/Pᵢₙ',
['F 单位 N，v 为带速 m/s，功率 W，μ 是摩擦系数，θ 为包角 rad。','F in N, belt speed v in m/s, power in W, friction coefficient μ and wrap θ in rad.'],
['在临界滑移时，微元法向力约 F dθ，故 dF/F = μ dθ。沿包角积分得上限。两级传动的效率相乘，损失化为热、声与振动。','At impending slip a small element has normal force F dθ. Integrate dF/F = μ dθ over the wrap for the limit. Stage efficiencies multiply. Losses appear as heat, sound and vibration.']),
section(['链节与多边形效应','Links and polygonal action'],
['链销依次坐在节圆上，链节连接相邻两点形成弦。每转送出 z 个节距。即便链轮角速度恒定，链速仍随有效半径改变。','Pins sit on a pitch circle and each link is a chord. One revolution delivers z pitches. At constant sprocket speed, chain speed changes with the effective radius.'],
'R = p/[2 sin(π/z)] · v̄ = pzn/60 · vₘᵢₙ/vₘₐₓ ≈ cos(π/z)',
['p 为节距 m，z 为齿数，n 为 rpm，平均速度 m/s。','p is pitch in m, z tooth count, n speed in rpm and mean velocity in m/s.'],
['半个链节、半径与弦心距构成直角三角形。理想绷紧直链段上，速度投影从 ωR 变到 ωR cos(π/z)。增加齿数能减小波动。','Half a link, the radius and the apothem form a right triangle. On an ideal taut span the speed projection ranges from ωR to ωR cos(π/z). More teeth reduce this ripple.'])
],example(['带速 8 m/s，两边张力 600 与 200 N，泵前有一级效率 0.95 的传动。','A belt runs at 8 m/s with tensions 600 and 200 N. The next stage before a pump has efficiency 0.95.'],
['传递功率 (600−200) × 8 = 3200 W。','Transferred power is (600−200) × 8 = 3200 W.'],
['输出端再乘 0.95。','Multiply by 0.95 at the output.'],
['可供泵轴 3040 W。','3040 W reaches the pump shaft.']),
['忽略带的离心力与弹性滑动。链条还需校核润滑、冲击、磨损伸长。','Centrifugal tension and belt creep are omitted. Chains also need checks on lubrication, shock and wear elongation.'],
['速比与效率定义不同。减速使扭矩增大，功率仍受损失限制。','Speed ratio is distinct from efficiency. Reduction increases torque while losses still limit power.'],
'design ship','gear coupling flow',calc(5,'m/s',['节距 12.5 mm，20 齿，1200 rpm，求链条平均速度。','Find mean chain speed for 12.5 mm pitch, 20 teeth and 1200 rpm.'],['每转前进 20 个节距。','Each turn delivers 20 pitches.'],'0.0125 × 20 × 1200 / 60 = 5 m/s'));

chapter('joints','shaft',['预紧螺栓、键与花键','Preloaded bolts, keys and splines'],
['法兰螺栓已经拉紧，外载为何只增加部分螺栓力？先把螺栓和夹持件看成共同变形的两个弹簧。','Why does a tightened flange bolt see only a fraction of the separating load? Model bolt and clamped members as two springs with compatible displacements.'],[
section(['刚度分配与分离','Stiffness sharing and separation'],
['预紧把螺栓拉长，把被夹件压短。外部拉力让螺栓进一步伸长，同时释放一部分原有压缩。接触尚未分离时，两者位移增量相同。','Preload stretches the bolt and compresses the members. External tension stretches the bolt further and relieves part of the original compression. Both experience the same displacement change before separation.'],
'C = kᵦ/(kᵦ+kₘ) · Fᵦ = F₀ + CF · F꜀ = F₀ − (1−C)F',
['kᵦ、kₘ 为轴向刚度 N/mm，F₀ 是预紧力 N，F 为单颗螺栓分配的拉力 N。','kᵦ and kₘ are axial stiffnesses in N/mm. F₀ is preload and F is separating load per bolt in N.'],
['平衡要求螺栓力增量加夹紧力减量等于外力。两项分别是 kᵦδ 与 kₘδ，消去 δ 得载荷比例。令 F꜀ = 0 得开始分离载荷。','Equilibrium adds the bolt force increase and clamping force decrease to the external load. Eliminate the common displacement from kᵦδ and kₘδ. Separation starts at F꜀ = 0.']),
section(['平键和花键如何承载','Load paths through keys and splines'],
['轴与毂借键侧面传递周向力。键截面受剪，工作侧面受挤压。花键把载荷分给多个齿侧，制造误差和弯曲使实际分配不均。','A shaft drives a hub through tangential load on a key flank. The key section shears and its working face bears pressure. Splines divide load among teeth but errors and bending make sharing uneven.'],
'Fₜ = 2T/d · τ = Fₜ/(bL) · p = Fₜ/(hₑL)',
['T 用 N·mm，轴径 d、键宽 b、有效高度 hₑ 和有效长 L 用 mm，名义应力 MPa。','T in N·mm. Shaft diameter d, width b, effective height hₑ and length L in mm yield nominal MPa.'],
['由扭矩臂 d/2 求周向力。剪切面投影是 bL，受压投影是啮合高度乘有效长。花键需再以有效承载齿数分配。','Use moment arm d/2 for tangential force. Shear area is bL and bearing area is engaged height times effective length. For splines divide by the effective tooth count.'])
],example(['40 mm 轴传 200 N·m，键宽 12 mm，有效长 50 mm，有效高 4 mm。','A 40 mm shaft transmits 200 N·m through a key of width 12 mm, effective length 50 mm and working height 4 mm.'],
'Fₜ = 2 × 200000 / 40 = 10000 N',
['τ = 10000 / 600，p = 10000 / 200。','τ = 10000 / 600 and p = 10000 / 200.'],
['τ ≈ 16.7 MPa，p = 50 MPa。','τ ≈ 16.7 MPa and p = 50 MPa.']),
['仅评估静载名义应力。螺纹根部疲劳、键槽应力集中和防松另查。轴系中的光轴近似不包含槽。','Nominal static stress only. Thread fatigue, keyway concentration and locking require separate checks. The shaft solver assumes no slots.'],
['拧紧力矩还消耗在螺纹和支承面摩擦中，不能把它直接等同于预紧力。','Tightening torque includes thread and underhead friction and is not itself preload.'],
'design keys','coupling shaft',calc(14,'kN',['预紧 12 kN，C = 0.2，拉力 10 kN。求螺栓力。','Preload 12 kN, C = 0.2, external tension 10 kN. Find bolt force.'],['先确认夹紧力仍为正。','First check that clamping remains positive.'],'F꜀ = 4 kN > 0 · Fᵦ = 12 + 0.2 × 10 = 14 kN'));

chapter('coupling','shaft',['传动轴、联轴器与离合器','Shafts, couplings and clutches'],
['主机和桨同时旋转，轴上各截面的角位置却有细小差别。把发动机突然断开，转动惯量仍会通过摩擦面传递能量。','The engine and propeller rotate together but neighbouring shaft sections can differ slightly in angle. During disengagement rotating inertia can still transfer energy through friction faces.'],[
section(['轴的功能和连接选择','Functions and joints'],
['心轴主要承弯，传动轴主要传扭，同时承担弯扭的转轴需组合校核。联轴器连接两段轴，刚性法兰要求良好校中。挠性联轴器可允许有限偏差，但会改变扭振频率。','An axle primarily carries bending. A transmission shaft primarily carries torque. Combined loading requires a joint check. A rigid flange coupling demands good alignment. A flexible coupling allows limited error but changes torsional frequencies.'],
'P = Tω · θ = TL/(GJ) · kₜ = T/θ',
['T 用 N·m，ω 为 rad/s，L 用 m，G 用 Pa，极惯性矩 J 用 m⁴。','T in N·m, ω in rad/s, L in m, G in Pa and polar area moment J in m⁴.'],
['半径 r 处的剪应变为 rθ/L。乘剪切模量得切应力，对截面取力矩，积分项 ∫r² dA 就是 J。串联时各段传同一扭矩，扭角相加。','Shear strain at radius r is rθ/L. Multiply by shear modulus and integrate moments over the section to obtain J = ∫r² dA. Add twists of sections carrying the same torque.']),
section(['接合、滑摩和热','Engagement, slip and heat'],
['离合器允许主动接合和分离。同步前的相对滑动将机械能转为热。摩擦片承载能力取决于法向夹紧、摩擦系数和有效半径。','A clutch permits controlled engagement and separation. Relative slip before synchronisation generates heat. Capacity depends on clamping force, friction coefficient and effective radius.'],
'Tₗᵢₘ = z μ F Rₘ · Pₗₒₛₛ = |T(ω₁ − ω₂)|',
['z 是工作界面数，F 用 N，Rₘ 用 m，发热功率 W。','z is the number of working interfaces, F in N, Rₘ in m and heat rate in W.'],
['将界面上各摩擦微元对轴线取矩，等效成 μF 作用在平均半径上。滑动时输入、输出功率之差为损耗。','Replace the integrated moments of interface friction by μF at an effective radius. Input minus output power during slip gives dissipation.'])
],example(['联轴器传递 2200 N·m，转速 360 rpm。求功率。','A coupling transmits 2200 N·m at 360 rpm. Find power.'],
['先除以 60 换为 6 转每秒。','Divide by 60 for six revolutions per second.'],'ω = 12π rad/s · P = 2200 × 12π W',['约 82.94 kW。','About 82.94 kW.']),
['忽略接合冲击和摩擦系数随温度变化。','Engagement shock and temperature dependence of friction are omitted.'],
['挠性联轴器也有偏移限值，不能代替支承校中。','A flexible coupling still has misalignment limits and cannot replace alignment.'],
'design ship','shaft joints vibration',calc(600,'W',['滑摩转矩 30 N·m，两轴相差 20 rad/s。损耗功率是多少？','At 30 N·m slip torque and a 20 rad/s speed difference, find dissipation.'],['用相对角速度。','Use the relative rate.'],'30 × 20 = 600 W'));

chapter('rolling','bearing',['轴承选择和密封','Selecting bearings and seals'],
['拆下两套同型号滚动轴承，只有一套出现剥落。寿命是一组试样的统计量，还应检查载荷、污染和润滑。','Two identical rolling bearings can differ in spalling. Rating life describes a population. Inspect load, contamination and lubrication too.'],[
section(['滚动接触与额定寿命','Rolling contact and rating life'],
['滚动体把内圈载荷经有限接触区传给外圈，重复接触可引起疲劳。基本额定寿命 L₁₀ 对应一组同类轴承在规定条件下约 90% 可达到的转数。','Rolling elements carry load through small contact patches. Repeated contact can cause fatigue. Basic rating life L₁₀ is the revolution count reached by about 90% of a comparable population under specified conditions.'],
'L₁₀ = (C/P)ᵖ · L₁₀ₕ = 10⁶ L₁₀/(60n)',
['C 与 P 为基本额定动载荷和当量动载荷，单位相同。球轴承 p=3，滚子轴承 p=10/3。L₁₀ 用百万转，n 用 rpm。','C and P are basic dynamic rating and equivalent dynamic load in the same units. p=3 for balls and 10/3 for rollers. L₁₀ in million revolutions, n in rpm.'],
['寿命幂律来自滚动接触疲劳的统计模型。乘百万得到转数，再除以每小时转数。组合载荷须按轴承类型和载荷比确定当量载荷。','A statistical rolling-fatigue model gives the power law. Convert millions to turns and divide by turns per hour. Equivalent load depends on bearing type and load ratio.']),
section(['油膜与密封唇','Fluid film and seal lips'],
['滑动轴承通过润滑膜分布载荷，低速起动尤其依赖边界膜。旋转唇形密封靠弹性接触限制外泄，迷宫密封以曲折间隙节流。选型还要考虑压差、偏摆、颗粒和材料相容性。','Journal bearings distribute load through a film and rely on boundary films during startup. Elastic lips restrict leakage by contact. A labyrinth throttles through tortuous clearances. Check pressure, runout, particles and material compatibility.'],
'U = πdn/60 · P𝒇 ≈ F𝒇 U',
['d 为密封接触直径 m，转速 rpm，摩擦力 N，热功率 W。','Seal diameter d in m, speed in rpm, friction force in N and heat rate in W.'],
['每转相对滑移距离为圆周长，乘转频得滑动速度。提高预紧可能降低泄漏，也可能升高发热并损害唇口。','One turn slides a circumference. Multiply by turns per second for sliding speed. More preload may reduce leakage while heating and damaging the lip.'])
],example(['球轴承 C=20 kN，P=5 kN，1000 rpm。求基本额定小时寿命。','A ball bearing has C=20 kN, P=5 kN at 1000 rpm. Find basic rating hours.'],
['L₁₀ = 4³ = 64 百万转。','L₁₀ = 4³ = 64 million turns.'],'64 × 10⁶ / (60 × 1000) h',['约 1067 h。','About 1067 h.']),
['额定寿命不覆盖污染压痕、腐蚀、静载塑性和装配损伤。润滑实验只求滑动轴承。','Rating life excludes corrosion, indentations, static yielding and installation damage. The lab solves plain bearings only.'],
['滚动轴承的额定动载荷不能作滑动轴承的油膜承载力。','Rolling bearing rating C is distinct from plain bearing film capacity.'],
'design life seals','bearing wear',calc(.125,'1',['球轴承载荷翻倍，其基本额定寿命变为原来的几倍？','How does doubling ball bearing load change life as a fraction of the original?'],['保持型号和转速不变。','Keep type and speed fixed.'],'(1/2)³ = 0.125'));

chapter('vibration','shaft',['扭转振动与临界转速','Torsional vibration and critical speed'],
['稳定的平均转速下，柴油机每次做功都可能激发轴扭振。先判断激励位于一个周期的哪个阶次，再比较系统固有频率。','Even at steady mean rpm, each firing pulse can excite shaft torsion. Identify excitation order before comparing natural frequencies.'],[
section(['相对扭转模态','Relative twist mode'],
['将主机和桨等效为两个转动惯量，轴等效为无质量扭簧。整体同转不扭轴，相对转动才产生回复力矩。','Represent engine and propeller by two inertias joined by a massless torsion spring. Common rotation causes no twist. Relative rotation supplies restoring torque.'],
'fₜ = √[kₜ(1/I₁ + 1/I₂)]/(2π) · fₑ = hn/60 · A = 1/√[(1−r²)² + (2ζr)²]',
['I 为 kg·m²，kₜ 为 N·m/rad，阶次 h，阻尼比 ζ，频比 r = fₑ/fₜ。','I in kg·m², kₜ in N·m/rad, order h, damping ratio ζ and frequency ratio r = fₑ/fₜ.'],
['两惯量分别受大小相等、方向相反的弹簧力矩。将运动方程除以各自惯量再相减，得到相对角单自由度方程。谐波稳态幅值相对静态幅值为 A。','Equal opposite spring torques act on the inertias. Divide each equation by its inertia and subtract for the relative mode. A is the steady harmonic amplitude relative to static deflection.']),
section(['弯曲临界转速','Bending critical speed'],
['不平衡离心力随轴转动。同步激励接近第一横向固有频率时可能放大挠度。实验用自重挠形试估第一阶，计算前令支座偏置为零。','Rotating imbalance can magnify deflection near the first lateral mode. The lab estimates that mode with a gravity trial shape and removes support offsets for this calculation.'],
'ω₁² ≈ 2U / [∫y² dm + mₚ yₚ²] · n꜀ = 30ω₁/π',
['U 含梁和支座应变能 J，mₚ 为末端桨质量 kg，yᵢ 用 m。','U includes beam and spring energy in J, mₚ propeller mass in kg and yᵢ in m.'],
['令同一试形的最大弹性势能与最大动能相等。形状整体放大时分子分母同倍平方增加，因此只需相对振型。','Equate peak strain and kinetic energies of a common shape. Scaling the shape squares both numerator and denominator, so only relative deflections matter.'])
],example(['360 rpm 的四阶激励与 57.64 Hz 扭转模态是否重合？','Does fourth order at 360 rpm coincide with a 57.64 Hz torsional mode?'],
'fₑ = 4 × 360/60 = 24 Hz','r = 24 / 57.64 ≈ 0.416',['该阶次未重合。其他阶次需分别检查。','This order is distinct. Check other orders separately.']),
['试形、分段刚度和桨端质量集中均为近似，未包含陀螺效应、油膜动系数与船体模态。','Trial shape, lumped propeller mass and stiffness are approximate. Gyroscopic effects, dynamic bearing coefficients and hull modes are omitted.'],
['高放大系数只表示对给定谐波敏感。没有谐波幅值，不能直接给出应力幅。','Large amplification means sensitivity. A stress amplitude also needs the excitation magnitude.'],
'rotor design','shaft coupling',calc(900,'rpm',['四阶激励与 60 Hz 模态重合时是多少 rpm？','At what rpm does fourth order coincide with 60 Hz?'],['先求每秒转数。','Find revolutions per second first.'],'60 Hz / 4 × 60 = 900 rpm'));

course='marine';
chapter('bearing','bearing',['轴颈油楔与短轴承方程','Journal wedge and the short-bearing equation'],
['转速从零升高，轴颈会在载荷下偏向一侧。油被卷入收敛间隙，薄膜内的压力合力能托起轴颈。为什么压力峰不恰好落在最薄处？','As speed rises from rest a loaded journal runs off centre. Entrained oil builds pressure in the converging gap. Why is the pressure peak displaced from the minimum film?'],[
section(['从直径间隙到油膜厚度','From diametral clearance to film'],
['以最大间隙处为 θ=0，沿表面运动方向增加。轴心相对孔心偏移 e，径向间隙 c 等于孔径减轴径的一半。当间隙远小于轴径，可用中心线投影描述油膜。','Start at maximum gap and increase θ with surface motion. The journal centre is offset by e. Radial clearance c is half the difference in diameters. For a narrow gap project eccentricity onto the local normal.'],
'ε = e/c · h(θ) = c(1 + ε cos θ) · hₘᵢₙ = c(1−ε)',
['e、c、h 均为长度，ε 为偏心率。间隙输入 mm，图上膜厚 μm。','e, c and h are lengths. ε is dimensionless. Inputs use mm and plots show μm.'],
['忽略 e²/R 的曲率修正。θ=π 时余弦最小。若 ε 接近 1，应检查粗糙峰接触和数值分辨率。','Neglect the curvature correction of order e²/R. Cosine is minimal at π. Near ε=1 inspect asperity contact and numerical resolution.'],
['导入实际工件后分别确定轴和套筒截面。若孔径不大于轴径，应先复查配合和温度。','For imported parts select journal and sleeve sections separately. If the bore does not exceed the journal, recheck fit and temperature.']),
section(['轴向泄流占主导','Axial leakage dominates'],
['稳态、等黏、不可压缩薄膜中，剪切拖动的流量变化由压力驱动的回流补偿。短轴承保留轴向压差流，忽略周向压差流。两端开口取零表压，发散半周表压截为零。','In a steady incompressible isoviscous film, pressure flow compensates variation of entrained flow. The short-bearing approximation keeps axial pressure flow and neglects circumferential pressure flow. Open ends have zero gauge pressure. Diverging-half gauge pressure is clipped to zero.'],
'h³ ∂²p/∂z² = 6μω ∂h/∂θ · p = 3μωcε sin θ [(L/2)²−z²]/h³',
['收敛区 0<θ<π，z 在 ±L/2 内。长度 m，μ 为 Pa·s，ω 为 rad/s，表压 Pa。','Use 0<θ<π and −L/2≤z≤L/2. Lengths in m, μ in Pa·s, ω in rad/s and gauge pressure in Pa.'],
['以 h 的周向导数代入，沿 z 积分两次得抛物线。压力还含 sin θ，故最小膜厚处在此边界下表压为零。数值解用轴向二阶差分与周向 Simpson 积分，并同解析合力比较。','Substitute the film derivative and integrate twice in z for a parabola. The sine factor forces zero pressure at minimum thickness under this boundary. The lab uses axial second differences and circumferential Simpson quadrature, checked against the analytic resultant.']),
section(['由合力反求偏心率','Inverting the load resultant'],
['表压沿圆周法线作用。先把各面元力分解为固定坐标的两个分量，再积分求大小。给定载荷时，在偏心率 0–0.95 内二分求根。','Gauge pressure acts normally. Resolve the force on each patch into fixed axes before integrating. For a target load the lab uses bisection in eccentricity ratio 0–0.95.'],
'K = μωRL³/(2c²) · W = K ε √[(2ε/(1−ε²)²)² + (π/(2(1−ε²)³ᐟ²))²]',
['R 是轴半径 m。K 与 W 用 N。','R is journal radius in m. K and W in N.'],
['压力乘面元 R dθ dz 得力。先对 z 积分消去抛物线，再对 θ 积分得两个正交分量。若上限承载仍不足，只报告边界值与残差。','Multiply pressure by R dθ dz. Integrate the axial parabola and then the angular projections. If the limit cannot carry the load, report the bound and residual.'])
],example(['轴径 80 mm，孔径 80.12 mm，偏心率 0.8。求最小膜厚。','Find minimum film at journal 80 mm, bore 80.12 mm and eccentricity ratio 0.8.'],
'c = (80.12−80)/2 = 0.06 mm','hₘᵢₙ = 0.06 × 0.2 = 0.012 mm',['最小油膜 12 μm。','Minimum film 12 μm.']),
['优先取 L/D ≤ 0.5 和小间隙。半周截断不满足破膜区质量守恒。未求姿态角、弹性变形、瞬态挤压或两相流。','Prefer L/D ≤ 0.5 and small clearance. Half-film clipping does not conserve mass at rupture. Attitude, deformation, squeeze and two-phase flow are omitted.'],
['不能把压力直接逐点相加当成合力，也不能把供油压力等同于动压峰值。','An unweighted pressure sum is not force. Supply pressure differs from the hydrodynamic peak.'],
'ocvirk design','wear shaft rolling',
calc(15,'μm',['直径间隙 0.12 mm、偏心率 0.75 时最薄油膜是多少？','Find the thinnest film for 0.12 mm diametral clearance and ε=0.75.'],['先取半间隙。','Halve the clearance.'],'0.12/2 × 0.25 × 1000 = 15 μm'),
trial(['给定偏心率，转速加倍、黏度减半、间隙加倍分别怎样影响承载力？','At fixed eccentricity ratio, separately double speed, halve viscosity and double clearance. Compare capacity.'],
['每次都从同一基准出发。','Return to the same baseline each time.'],
['同一几何比和温度下 W 正比于 μω/c²。三次分别为 2、0.5、0.25 倍。若选择载荷平衡模式，偏心率也会变化。','At fixed geometry and temperature W scales with μω/c². The factors are 2, 0.5 and 0.25. Load balance would also change eccentricity.'],
['记录工况、压力峰、承载力、网格和差异原因。','Record conditions, peak pressure, load, grid and reasons for deviations.']));

chapter('wear','bearing',['斯特里贝克曲线、温升和磨损','Stribeck curve, heating and wear'],
['起动时油膜薄，粗糙峰接触占主导。转速上升能减少接触，但继续提速时黏性剪切损耗增加。摩擦系数因此可能先降后升。','At startup asperities carry load through a thin film. More speed can reduce contact yet increase viscous shear. Friction may therefore pass through a minimum.'],[
section(['润滑状态与黏温关系','Regime and viscosity'],
['干摩擦无供油，边界润滑依靠表面膜，混合润滑同时有油膜与粗糙峰承载，流体润滑依靠连续膜隔开表面。膜厚比是筛查指标；本实验用 1 到 3 之间的线性插值估计接触份额。','Dry contact has no oil. Boundary lubrication relies on surface films. Mixed lubrication shares load with asperities. Full-film lubrication separates the solids. Film ratio is a screen. Here the contact fraction changes linearly between 1 and 3.'],
'λ = hₘᵢₙ/σ · μ(T) = μ₄₀ exp[−β(T−40)] · S = (μn/p̄)(R/c)²',
['σ 为综合均方根粗糙度 μm，β 为 K⁻¹，T 为 °C，n 为转每秒，投影压力 p̄=W/(LD) 为 Pa。','σ is combined RMS roughness in μm, β in K⁻¹, T in °C, n in turns per second and projected pressure p̄=W/(LD) in Pa.'],
['若 log μ 对温度在小区间近似线性，就得到局部指数式。温升使黏度降低，载荷恒定时通常需要更大偏心率。','A locally linear log viscosity gives the exponential form. Heating reduces viscosity and usually requires greater eccentricity at fixed load.']),
section(['分开核算剪切、热量和磨损','Separate shear, heat and wear'],
['以 μU/h 近似油膜剪应力并沿全周积分。另加接触载荷乘经验摩擦系数。把损失功率全部分配给通过轴承的油可估单程温升。','Approximate film shear by μU/h and integrate around the journal. Add contact load times an assumed friction coefficient. Assigning all losses to the passing oil estimates a single-pass rise.'],
'P = F𝒇 U · ΔT = P/(ṁ cₚ) · V = k W꜀ s/H',
['U 为 m/s，质量流量 kg/s，比热 J/(kg·K)，接触载荷 N，滑距 m，硬度 Pa，磨损体积 m³。','U in m/s, mass flow kg/s, heat capacity J/(kg·K), contact load N, distance m, hardness Pa and wear volume m³.'],
['Archard 尺度关系按接触载荷与硬度之比估真实接触面积。再乘滑距与无量纲磨损因子 k。k 随配副、颗粒、油品和磨损机制改变。','Archard scaling estimates real contact area from contact load divided by hardness, then multiplies by distance and dimensionless wear factor k. Material pair, particles, oil and mechanism all affect k.'])
],example(['120 W 损耗全部进入 2 L/min 的油，ρ=850 kg/m³，cₚ=2000 J/(kg·K)。','All 120 W enters 2 L/min of oil at 850 kg/m³ and 2000 J/(kg·K).'],
'ṁ = 850 × 0.002/60 ≈ 0.02833 kg/s','ΔT = 120 / (0.02833 × 2000)',['约 2.12 K。','About 2.12 K.']),
['摩擦、温升和磨损为 L1 教学估算。无黏温迭代，无实测 k 时不能预测寿命。','Friction, heating and wear are L1 estimates. No viscosity feedback or life prediction without measured k.'],
['Ra 与综合 RMS 粗糙度定义不同，不能直接互换。','Ra and combined RMS roughness are distinct measures.'],
'ocvirk archard design','bearing rolling',calc(2,'1',['接触载荷和硬度固定，滑距加倍时预测磨损体积增至几倍？','At fixed contact load and hardness, what factor follows from doubling distance?'],['保持磨损因子不变。','Hold wear factor fixed.'],'V₂/V₁ = s₂/s₁ = 2'));

chapter('shaft','shaft',['推进轴系的载荷与热校中','Propulsion loads and thermal alignment'],
['同一根轴，中间支座只垫高几十微米，艉轴承载荷就可能明显改变。超静定系统需要同时满足力平衡和变形协调。','Raising the middle support by a few tens of micrometres can shift aft bearing load. A statically indeterminate shaft must satisfy equilibrium and deformation compatibility.'],[
section(['把轴段和轴承放在同一模型里','Shaft and bearings in one model'],
['主机经联轴器向中间轴、艉轴和桨传扭。横向模型把支座当竖向弹簧，轴重为沿程载荷，桨重和附加径向力作用在末端。横力与传动扭矩分开输入。','The engine drives a coupling, intermediate shaft, tail shaft and propeller. Vertical springs support a beam under distributed shaft weight, end propeller weight and radial force. Enter radial force separately from torque.'],
'I = π(D⁴−d⁴)/64 · Rᵢ = kᵢ(hᵢ−yᵢ) · (EI y″)″ = q',
['D、d 为外内径 mm，E 为 MPa，q 为 N/mm，支座高度 h 和轴线位移 y 向上为正，k 用 N/mm。','Outer and inner diameters in mm, E in MPa and q in N/mm. Seat height h and deflection y are positive up. k in N/mm.'],
['各梁节点共享挠度和转角，支座刚度加入对应竖向方程。求解后检查 ΣR 能否平衡总重与端力，再对首端取矩。负反力提示单面接触可能已失效。','Nodes share displacement and slope. Add springs to vertical equations. After solution check force balance and moments about the first end. A negative reaction questions unilateral contact.'],
['选择 Technē 制造的轴和带孔配件，采用实件后移动后支点。台阶处的局部直径决定间隙。用基准比较支反力、挠度和弯矩。','Select a manufactured Technē shaft and bored mate. Bind the parts and move the aft support. Local diameter at a step sets clearance. Compare reactions, deflections and moments against a saved baseline.']),
section(['热态间隙和油膜','Hot clearance and film'],
['分别膨胀孔和轴，再做差。轴温高于轴套时，直径间隙可能缩小。轴线伸长还会消耗端部余量。后支座反力和局部热间隙共同进入油膜实验。','Expand bore and shaft separately before subtraction. A hotter shaft can reduce diametral clearance. Axial growth consumes end allowance. Feed the aft reaction and local hot clearance into the film model.'],
'ΔL = αₛ L ΔTₛ · Cₕ = Dᵦ(1+αᵦΔTᵦ) − Dₛ(1+αₛΔTₛ)',
['冷态基准 20 °C。α 用 K⁻¹，长度和直径用 mm，温差 K。','Cold reference 20 °C. α in K⁻¹, lengths in mm and temperature differences in K.'],
['由线应变 αΔT 分别得到两项变化。若 Cₕ ≤ 0，停止计算流体动压膜。若支座卸载，重新检查接触与校中。','Use linear strain αΔT for each member. Stop the fluid film calculation when Cₕ ≤ 0. If a support unloads, revisit contact and alignment.'])
],example(['3 m 钢轴从 20 升到 55 °C，α=12×10⁻⁶ K⁻¹，初始轴向余量 2 mm。','A 3 m steel shaft heats from 20 to 55 °C with α=12×10⁻⁶ K⁻¹ and 2 mm initial end allowance.'],
'ΔL = 3000 × 12 × 10⁻⁶ × 35 = 1.26 mm','2 − 1.26 = 0.74 mm',['自由伸长后还剩 0.74 mm。','0.74 mm remains after free expansion.']),
['小挠度梁和理想双向弹簧。未模拟支座脱离后的再分配、轴向约束热应力、船体变形或油膜反算支座刚度。','Small deflections and bilateral springs. No contact redistribution, constrained thermal stress, hull deformation or film-to-spring feedback.'],
['抬高中座可能改善一处挠度，同时让另一处支座卸载。要看全部反力。','A raised middle seat may improve one deflection while unloading another bearing. Inspect all reactions.'],
'design rotor ship','bearing vibration coupling',
calc(.052,'mm',['冷态轴 100 mm、孔 100.10 mm。孔不升温，轴温升 40 K，α=12×10⁻⁶ K⁻¹。热间隙多少？','Cold shaft 100 mm, bore 100.10 mm. The bore stays cold. Shaft rises 40 K at α=12×10⁻⁶ K⁻¹. Find hot clearance.'],['按直径计算。','Use diameters.'],'100.10 − 100(1 + 40 × 12 × 10⁻⁶) = 0.052 mm'),
trial(['将中座抬高 0.05 mm，比较三支反力，再将后支座向前移。','Raise the middle seat by 0.05 mm and compare all reactions, then shift the aft support forward.'],
['先固定轴、桨和端力。','Fix the shaft, propeller and end load.'],
['总反力应保持不变。中座抬升通常增加其反力，两侧重新分担。改变支座位置会改变力臂。若出现负反力，记录失去接触的可能性。','Total reaction stays constant. The raised seat generally takes more load. Moving a support changes lever arms. Negative reaction suggests possible contact loss.'],
['提交前后支反力、力矩平衡、卸载判断和工件版本。','Report both reaction sets, moment balance, contact warning and part revision.']));

chapter('diesel','diesel',['柴油机剖面和曲柄滑块','Diesel sections and slider-crank motion'],
['转动曲柄，活塞在上下止点瞬时静止，加速度却可能很大。看清力传递路径，才知道哪一组零件承受侧推力。','At dead centres piston speed vanishes while acceleration may be large. Follow the force path to identify the parts that carry side thrust.'],[
section(['十字头与筒形活塞','Crosshead and trunk piston'],
['大型低速二冲程机常用活塞杆把活塞连接到十字头，导板承受侧推力。扫气口进气、缸盖排气阀排气。四冲程筒形活塞机的活塞销直接连连杆，裙部把侧向载荷传给缸套，两个曲轴转数完成进气、压缩、做功和排气。','Large slow two-strokes often connect a piston rod to a crosshead. Guides take side thrust. Scavenge ports admit gas and a head valve discharges it. On a four-stroke trunk engine the wrist pin connects directly to the rod. The skirt loads the liner and two crank turns complete intake, compression, power and exhaust.'],
'ω = 2πn/60 · f = n/(60j) · Fᵢ = −ma',
['n 为 rpm，j 为每循环转数，f 为单缸循环频率 Hz，m 为往复等效质量 kg。','n in rpm, j turns per cycle, f single-cylinder cycles per second and m equivalent reciprocating mass in kg.'],
['转频除以每循环转数得到做功频率。惯性力按达朗贝尔形式与加速度反向，不能单独代表气体力和轴瓦合力。','Divide turns per second by turns per cycle. The d’Alembert inertia force opposes acceleration and alone cannot represent gas load or bearing reaction.']),
section(['刚体闭环和二阶近似','Rigid closure and second order'],
['从上止点顺时针量曲柄角 θ，活塞向下为正。曲柄销横坐标为 r sin θ。连杆长度固定，竖向投影由勾股关系决定。观察点 ξ 沿连杆从曲柄销量到滑块销。','Measure θ clockwise from top dead centre with piston travel positive downward. Pin offset is r sin θ. A fixed rod length determines its vertical projection by Pythagoras. ξ measures position along the rod from crankpin to slider.'],
's = r(1−cos θ) + l − √(l²−r²sin² θ) · s₂ = r(1−cos θ) + r²(1−cos 2θ)/(4l)',
['r 与 l 为曲柄半径和杆长，保持同一长度单位，l>r。对弧度角求导得 v=ωs′ 和 a=ω²s″。','Use consistent lengths for radius r and rod l with l>r. Differentiate in radians for v=ωs′ and a=ω²s″.'],
['令 u=(r/l)²sin²θ，展开 √(1−u)=1−u/2−u²/8… 并保留一阶 u。利用半角公式得二倍频项。若 l 接近 r，舍去项在四分之一转附近不可忽略。','Expand √(1−u) with u=(r/l)²sin²θ to first order in u. The double-angle identity gives the second harmonic. For l close to r, discarded terms matter around quarter turns.'],
['固定观察点时，它相对连杆的速度为零。若改为沿旋转槽运动的滑块，绝对加速度还应含 2ω×vᵣₑₗ。','A fixed material point has zero velocity relative to the rod. For a shoe sliding in a rotating slot include 2ω×vᵣₑₗ in absolute acceleration.'])
],example(['r=160 mm，l=650 mm，θ=45°。比较精确与二阶位移。','At r=160 mm, l=650 mm and θ=45°, compare exact and second-order travel.'],
['一阶项 46.8629 mm，二阶项 9.8462 mm。','First harmonic 46.8629 mm, second 9.8462 mm.'],
['精确式给出 56.7848 mm，近似为 56.7091 mm。','Exact travel is 56.7848 mm against 56.7091 mm approximate.'],
['近似少算约 0.0757 mm。','The approximation is low by about 0.0757 mm.']),
['恒速、无偏置刚杆模型。图示阀相位不提供配气、燃烧或动力预测。','Constant-speed centred rigid links. Illustrated valve events do not predict exchange, combustion or power.'],
['上止点速度为零，加速度仍为 rω²(1+r/l)。','TDC velocity is zero but acceleration is rω²(1+r/l).'],
'rigid engines pairs','motion cycle vibration',
calc(320,'mm',['r=160 mm，曲柄从 0° 转到 180°，活塞行程是多少？','For r=160 mm, what is travel from 0° to 180°?'],['端点连杆均竖直。','The rod is vertical at both endpoints.'],'s = 2r = 320 mm'),
trial(['固定 θ=45°，转速从 420 变为 840 rpm。比较位移、速度、加速度与方向。','Hold θ=45° and change 420 to 840 rpm. Compare travel, velocity, acceleration and direction.'],
['从角度导数到时间导数。','Convert angular to time derivatives.'],
['几何位移不变，速度向下加倍，加速度向下增为四倍。回到上止点核对瞬时静止。','Travel is unchanged. Downward speed doubles and downward acceleration quadruples. Return to TDC to check instantaneous rest.'],
['给出单位、方向、倍数以及恒速前提。','Include units, signs, ratios and constant-speed assumption.']));

chapter('cycle','diesel/cycle',['从示功图到理想效率','From an indicator loop to ideal efficiency'],
['曲轴转动时气缸内压强推动活塞。压缩也需要功。示功图的闭合面积给出每循环净边界功。','Cylinder pressure moves the piston while compression also requires work. The area enclosed by the indicator loop is net boundary work per cycle.'],[
section(['压缩与等效加热','Compression and equivalent heat addition'],
['空气标准模型用外部加热代替燃烧。等熵压缩 A→B 后，先定容升压 B→C，再定压膨胀 C→D，这就是混合循环。令升压比为一得到理想柴油循环。','An air-standard model replaces combustion with external heat. Isentropic compression A→B precedes constant-volume heating B→C and constant-pressure addition C→D. This is the dual cycle. Unit pressure ratio gives the ideal Diesel cycle.'],
'ε = Vₐ/Vᵦ · α = p꜀/pᵦ · β = Vᴅ/V꜀ · Tᵦ = Tₐ εᵞ⁻¹',
['ε 为压缩比，α 升压比，β 截止比，γ 比热比。压强取绝压，温度用 K。','ε compression ratio, α pressure rise ratio, β cutoff ratio and γ heat capacity ratio. Use absolute pressure and kelvin.'],
['等熵理想气体满足 pVᵞ 不变。用 pV=mRT 消去压强得到 TVᵞ⁻¹ 不变。后两段分别有 T꜀ = αTᵦ 和 Tᴅ = βT꜀。','For an isentropic ideal gas pVᵞ is constant. Substitute pV=mRT to get constant TVᵞ⁻¹. Heating gives T꜀ = αTᵦ and Tᴅ = βT꜀.']),
section(['热量与功的双重核算','Two checks on cycle work'],
['等熵膨胀到初始容积，定容放热回到 A。内能是状态量，完整循环内能变化为零。于是净热量等于净功。','Expand isentropically to initial volume and reject heat at fixed volume. Internal energy is a state function. Its net change vanishes, so net heat equals net work.'],
'Qᵢₙ = m[cᵥ(T꜀−Tᵦ)+cₚ(Tᴅ−T꜀)] · W = Qᵢₙ − mcᵥ(Tₑ−Tₐ) = ∮p dV · η = W/Qᵢₙ',
['比热 J/(kg·K)，质量 kg。以 kPa 和 L 积分直接得 J。','Specific heats in J/(kg·K) and mass in kg. Integrating kPa against L gives J.'],
['定容段边界功为零。定压段功为 pΔV。等熵段积分为 Δ(pV)/(1−γ)。三项相加可独立检查热量法。','Constant volume yields zero boundary work. Constant pressure gives pΔV. Each isentrope gives Δ(pV)/(1−γ). Their sum checks the heat balance.'])
],example(['示例混合模型设 α=1，ε=16，β=2，γ=1.4。以示例缸径及行程求效率。','For default dimensions set α=1, ε=16, β=2 and γ=1.4. Find efficiency.'],
'Qᵢₙ ≈ 13949.1 J · Qₒᵤₜ ≈ 5387.1 J','η = (13949.1−5387.1)/13949.1',['理想效率约 61.38%，净功约 8562 J。','Ideal efficiency about 61.38%, net work about 8562 J.']),
['定比热与等熵假设在高温和强换热时偏差明显。实际示功图还含泵气、漏气和有限燃烧时间。','Constant heat capacities and isentropes lose accuracy with high temperatures and heat transfer. Real loops include pumping, leakage and finite combustion duration.'],
['理想指示功不直接给出有效轴功。','Ideal indicated work cannot directly determine useful shaft work.'],
'air engines','diesel coupling',calc(40,'%', ['净功 4 kJ、输入热量 10 kJ，热效率是多少百分比？','What percentage efficiency follows from 4 kJ net work and 10 kJ input?'],['净功除以加热量。','Divide work by heat input.'],'4/10 × 100% = 40%'));

chapter('flow','flow',['水头、阻力与泵工作点','Head, resistance and pump operating point'],
['关小阀门，泵出口压力可能上升，流量却下降。把泵提供的水头与管网所需的水头画在同一坐标中即可追踪这一变化。','Closing a valve can increase discharge pressure while flow falls. Plot supplied and required heads on common axes to follow the shift.'],[
section(['从静水压力到能量线','From hydrostatics to the energy line'],
['静水柱由压强梯度支撑。流动时，单位重量的机械能还包括速度水头。水力坡线表示标高加压强水头，能量线比它高一个速度水头。','Pressure gradient supports a static water column. Flowing water also carries velocity head. Hydraulic grade combines elevation and pressure head. Energy grade lies one velocity head above it.'],
'p = p₀ + ρgh · Q = Av · E = z + p/(ρg) + v²/(2g)',
['p 用 Pa，ρ 为 kg/m³，h 为水深 m，流量 Q 用 m³/s。E 用 m。','p in Pa, density in kg/m³, depth h in m, Q in m³/s and E in m.'],
['对静止微元作竖向平衡得 dp/dz = −ρg。对定常不可压流沿管段做机械能平衡，泵增加 E，黏性耗散减少 E。','Vertical equilibrium gives dp/dz = −ρg. In steady incompressible flow a pump increases E and viscous dissipation reduces E.']),
section(['串并联和流态','Series, parallel and flow regime'],
['相同直径的长管主要消耗沿程水头。弯头、入口与节流阀还带来局部损失。串联管段流量相同、损失相加。并联管段共享端点能量差，支路流量相加。','Straight pipes dissipate head along the wall. Bends, entrances and throttles add local losses. Series elements share flow and add loss. Parallel paths share end heads and add flows.'],
'Re = ρvD/μ · hₗ = (fL/D + ΣK)v²/(2g) · 1/√f = −2 log₁₀[ε/(3.7D) + 2.51/(Re√f)]',
['μ 为动力黏度 Pa·s，D、L、粗糙度 ε 用同一长度单位，K 为局部系数，f 为 Darcy 摩阻因子。','μ dynamic viscosity in Pa·s. Use common units for D, L and roughness ε. K is local loss coefficient, f Darcy friction factor.'],
['圆管充分发展层流积分得到 f=64/Re。湍流用 Colebrook 隐式式。2300–4000 的平滑连接只用于过渡演示。','Developed laminar pipe flow gives f=64/Re. Turbulent flow uses implicit Colebrook. A smooth blend at 2300–4000 only illustrates transition.']),
section(['交点和可行性','Intersection and feasibility'],
['从静扬程开始加上损失即为系统曲线。假设泵扬程随流量下降，则单调上升的系统曲线至多与之相交一次。交点附近流量略增，会出现水头不足的恢复趋势。','Add losses to static lift for the system curve. A descending pump curve intersects an increasing system curve at most once. A small flow increase above the intersection produces a restoring head deficit.'],
'Hₚ(Q) = Δz + Δp/(ρg) + Σhₗ(Q) · P = ρgQHₚ/η',
['扬程 m，水力效率取泵总效率 η，轴功率 W。','Head in m, overall pump efficiency η and shaft power in W.'],
['给定总流量先对分流量二分，使支路损失相等。再对总流量二分，使所需水头等于泵扬程。静扬程超过关死扬程时无正向工作点。','Bisect branch flow for equal path loss, then total flow for head balance. Lift exceeding shutoff head prevents forward delivery.'])
],example(['示例 1450 rpm，开度 0.9，静扬程 10 m。工作流量约 16.205 L/s。核查能量。','At 1450 rpm and opening 0.9 with 10 m static lift, flow is about 16.205 L/s. Check energy.'],
'Hₚ ≈ 13.3265 m · hₗ ≈ 3.3265 m','P = 998 × 9.80665 × 0.016205 × 13.3265 / 0.68423',['水头闭合，轴功率约 3.09 kW。','Head closes and shaft power is about 3.09 kW.']),
['单相稳态清水，出口为大容器，忽略水锤和反向流。假设特性曲线不可用于实际选泵。','Steady single-phase water with reservoir boundaries. No surge or reverse flow. Assumed curves do not support pump selection.'],
['并联总损失不能把两条支路重复相加。','Do not count parallel losses twice.'],
'pump pipes water','propeller drives',calc(20,'L/s',['并联两支路流量为 8 与 12 L/s。总流量是多少？','Parallel flows are 8 and 12 L/s. Find total flow.'],['节点无储存。','No node storage.'],'8 + 12 = 20 L/s'));

chapter('propeller','flow/propeller',['敞水特性、汽蚀与腐蚀','Open-water performance, cavitation and corrosion'],
['螺旋桨叶背和水泵叶轮入口都可能产生低压。凹坑可能来自气泡溃灭，也可能来自电化学腐蚀。判别需要联合压力、材料和环境证据。','Both a propeller suction face and a pump eye can develop low pressure. Pits may arise from bubble collapse or electrochemical corrosion. Distinguish them with pressure, material and environmental evidence.'],[
section(['以进速系数组织试验','Organising tests by advance ratio'],
['敞水试验在规定来流中测推力与转矩。进速系数给出每转相对进距与直径之比。把负载无量纲化后，可在相似条件下比较不同尺度的桨。','Open-water tests measure thrust and torque in a specified inflow. Advance ratio compares axial distance per turn to diameter. Nondimensional loads support comparisons under similar conditions.'],
'J = Vₐ/(nD) · Kₜ = T/(ρn²D⁴) · Kq = Q/(ρn²D⁵) · η₀ = JKₜ/(2πKq)',
['n 用转每秒，D 用 m，进速用 m/s，推力 T 用 N，转矩 Q 用 N·m。','n in turns per second, D in m, advance in m/s, thrust T in N and torque Q in N·m.'],
['速度尺度 nD 给出动压尺度 ρn²D²。乘面积得到推力尺度，再乘 D 得转矩尺度。把有效功率 TVₐ 除以轴功率 2πnQ 即得效率。','Velocity scale nD gives a pressure scale ρn²D². Multiply by area for thrust and another D for torque. Divide TVₐ by 2πnQ for efficiency.']),
section(['压力余量与损伤机制','Pressure reserve and damage mechanisms'],
['泵可用汽蚀余量为吸入口绝对总压头超过蒸气压头的部分。对桨则常用压力差与参考动压的比值。局部低压产生蒸气泡，进入高压区后溃灭会引起近壁冲击。','Available NPSH is suction absolute total head above vapour head. Propeller cavitation number scales pressure reserve by reference dynamic pressure. Vapour forms at local low pressure and collapse on pressure recovery can load nearby walls.'],
'NPSHₐ = (p₀ − pᵥ)/(ρg) − zₛ − hₛ · σ = (p∞ − pᵥ)/(ρW²/2)',
['pᵥ 为水温对应的蒸气压 Pa，zₛ 是泵高出液面的距离 m，hₛ 是吸入损失 m，W 为 0.7R 的合速度 m/s。','pᵥ vapour pressure in Pa, zₛ suction lift and hₛ inlet loss in m, W resultant velocity at 0.7R in m/s.'],
['从水面到泵入口写能量平衡得到 NPSHₐ。桨的 p∞ 取轴心处绝压。热水提高 pᵥ，浅浸没降低 p∞，两者都减少压力余量。','Balance head from the surface to the pump for NPSHₐ. For the propeller use hub absolute pressure. Hotter water raises pᵥ and shallow immersion reduces p∞. Both reduce reserve.'],
['检查空蚀时记录坑位、转速、吃水和噪声。检查腐蚀时记录异种金属连接、介质、电位和保护膜。冲击破膜与电化学溶解可能相互促进。','For erosion record pit location, rpm, draft and noise. For corrosion check galvanic connections, medium, potential and films. Impact and dissolution can reinforce one another.'])
],example(['桨径 1.25 m，360 rpm，进速 4 m/s。求 J。','Find J for 1.25 m diameter, 360 rpm and 4 m/s advance.'],
'n = 360/60 = 6 s⁻¹','nD = 7.5 m/s','J = 4 / 7.5 ≈ 0.5333'),
['敞水实验的通用系数为教学假设。空化数取决于速度定义，起蚀还取决于局部压力和气核。','Generic coefficients here are illustrative. Cavitation number depends on velocity convention. Inception also needs local pressures and nuclei.'],
['系泊时进速为零，可有推力但有效推进功率为零。','At bollard pull thrust can be finite while useful propulsive power vanishes.'],
'open ship water pump','flow shaft',calc(4,'1',['固定 J、直径和密度，保持相同系数，转速加倍会使推力增至几倍？','At fixed J, diameter, density and coefficients, how does doubling rpm scale thrust?'],['进速也需加倍。','Double advance speed too.'],'T₂/T₁ = (n₂/n₁)² = 4'));

export const ratings=[];
function rate(id,lab,level,output,scope,material,dataset){
  ratings.push({id:mid('rating-'+id),lab,level:'L'+level,output,scope,material,dataset});
}
const ideal=['解析特例与独立数值复算','Analytic cases and independent computation'];
const synthetic=['假设参数，无实测标定','Assumed parameters without measurement calibration'];
rate('journal','bearing',2,['短轴承油膜、表压与合力','Film, gauge pressure and resultant'],
  ['对中稳态短轴承，半周截断，L/D ≤ 0.5，小间隙','Steady aligned short journal, half-film, L/D ≤ 0.5 and narrow clearance'],['等黏牛顿流体','Isoviscous Newtonian fluid'],ideal);
rate('wear','bearing',1,['接触、摩擦、磨损与温升','Contact, friction, wear and heating'],
  ['接触份额插值与单程热平衡，未耦合回算','Blended contact and one-pass heat balance without feedback'],['假定油品与配副','Assumed oil and material pair'],synthetic);
rate('shaft','shaft',2,['支反力、挠度、弯矩、扭转与自由热胀','Reactions, bending, twist and free expansion'],
  ['线弹性小挠度、三支座弹簧、分段圆轴','Linear small deflection, three spring supports and circular segments'],['均质各向同性轴','Homogeneous isotropic shaft'],ideal);
rate('modes','shaft',2,['弯曲临界转速与扭振频率估算','Bending critical speed and torsional frequency estimates'],
  ['自重试形、轴身分布质量与双惯量扭振','Gravity trial shape, distributed shaft mass and two-inertia torsion'],['无陀螺效应的理想轴','Ideal shaft without gyroscopic effects'],ideal);
rate('motion','diesel',2,['曲柄滑块、四杆、凸轮运动','Slider crank, linkage and cam kinematics'],
  ['恒速、无间隙、平面刚体，凸轮接触保持','Uniform speed, rigid planar links, sustained cam contact'],['刚体','Rigid bodies'],ideal);
rate('section','diesel',0,['结构剖面、配气与冷却路径','Structure, valve timing and cooling path'],
  ['结构图示，不能分析零件干涉','Illustrative section without collision checks'],['无指定机型','No specific engine'],synthetic);
rate('heat','diesel',2,['理想循环状态、功与效率','Ideal states, work and efficiency'],
  ['定比热闭式空气循环，等熵压缩与膨胀','Closed constant-property air cycle with isentropes'],['理想空气','Ideal air'],ideal);
rate('balance','flow',2,['管网流量、压力与损失平衡','Flow, pressure and head balance'],
  ['给定阻力与泵特性下的稳态单向流','Steady forward flow for supplied loss and pump curves'],['不可压清水','Incompressible water'],ideal);
rate('pump','flow',1,['泵效率与汽蚀裕量','Pump efficiency and NPSH margin'],
  ['假定泵与阀门特性和 NPSHᵣ','Illustrative pump, valve and NPSHᵣ curves'],['清水','Water'],synthetic);
rate('prop','flow/propeller',1,['敞水推力、转矩与空化数','Open-water thrust, torque and cavitation number'],
  ['假设系数，0 ≤ J ≤ 1，全浸没，速度取 0.7R','Assumed coefficients, 0 ≤ J ≤ 1, submerged, speed at 0.7R'],['均匀来流','Uniform inflow'],synthetic);
