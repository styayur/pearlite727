# 水力管路与敞水螺旋桨 · Hydrodynamics

在 `thalassa.html?lang=zh#flow` 调整泵、阀和管段，在 `#flow/propeller` 查看敞水特性。教材在 `#read/marine-flow` 和 `#read/marine-propeller`。语言可切换 en、bi。

## 七个测点

水箱 → 吸入口 → 泵排出口 → 阀后 → A、B 两管中点 → 出口。并联时两条分支各自接到出口。串联时依次经过 A、B。选择图上的测点或编号按钮，读取绝压、标高、能量线与水力坡线。位置图只表示连接关系。坡线横轴按测点编号排列，两个分支分别跨过另一分支。测点之间的线仅用于引导读图。

Select any of seven taps for absolute pressure, hydraulic grade and energy head. Pipe A and pipe B can be in series or parallel. The valve acts on total discharge before the split. Pressure is evaluated at defined stations. The connecting lines do not resolve local pressure minima. The source and sink are large reservoirs with negligible endpoint velocities.

## 一维模型

- 泵曲线的输入流量标尺为 L/s，内部 m³/s。管径和等效壁面粗糙度由 mm 换 m。绝压由 kPa 换 Pa。水温 0–90 °C，ρ 可指定，g=9.80665 m/s²。
- 管内 v=4Q/(πD²)，Re=ρvD/μ，E=z+p/(ρg)+v²/(2g)，HGL=z+p/(ρg)。损失 h=(fL/D+ΣK)v²/(2g)。
- 充分发展层流使用 Darcy 因子 64/Re。Re≥4000 时以显式估计为初值，对 1/√f 的 Colebrook 方程作三步 Newton 更新。2300–4000 以三次平滑函数连接，仅为示意。输入的 μ(T) 采用 2.414×10⁻⁵ × 10^[247.8/(T+133.15)] Pa·s 的清水近似。更换密度不会使 μ 自动成为另一种液体的物性。
- 吸入段入口 K=0.5。公共阀门开度 a 的教学阻力系数 K=0.2+3(1/a−1)²，每弯头加 0.38。并联支路各加 1.6，串联 A 加 0.3，B 加 1.6。开度为零时通路关闭。大于 0 而小于 0.0001 的近闭输入超出数值域。
- 给定总流量后，并联内层二分使 hA(QA)=hB(Q−QA)。串联两段均取 Q。外层二分使泵扬程等于 Δz+Δp/(ρg)+沿任一路的损失。两个残差分别检查流量和能量，另报并联损失差。单调泵曲线与阻力曲线使此特定问题最多有一个正向交点。

### 泵与汽蚀余量

取 s=rpm/1450，b=Q/Qᵣ，z=b/s。以下泵、阀和效率曲线为 **L1** 假设。给定曲线后的质量守恒和机械能平衡为 **L2**。Q 与 Qᵣ 必须使用同一单位。

~~~text
Hp = H0 (s² − 0.32 b²)
η = ηmax z(2−z)
Pshaft = ρgQ Hp / η
NPSHa = (pin − pv)/(ρg) − zs − hs
NPSHr = NPSHr,ref (0.3 s² + 0.7 b²)
~~~

只求正向、正扬程区。停泵、关阀、静扬程达到关死扬程，或重力流超过适用域时，不显示虚构的运行读数。原始模型返回 `feasible=false` 及原因，调用方必须先检查该标志。单相交点的汽蚀余量非正或测点绝压低于蒸气压时，结果仅供诊断，无两相、气含量、水锤或实际叶轮流场预测。

蒸气压按 [NIST Chemistry WebBook](https://webbook.nist.gov/cgi/cbook.cgi?ID=C7732185&Mask=4) 中 Stull 的 255.9–373 K 关联式 log₁₀(pᵥ/bar)=4.6543−1435.264/(Tₖ−64.848)。20 °C 取约 2.331 kPa。该项采用低阶近似，不能替代高精度水蒸气表。

### 示例结果

S20 的 1450 rpm 并联例，阀开度 0.90 时约 16.205 L/s，0.25 时约 13.659 L/s。恢复 0.90 后切为串联约 11.859 L/s。吸上高度增至 10 m 时，单相模型的余量约 −3.151 m。先降低吸上高度，再复查温度和入口压力。

## 敞水桨

输入桨径 D 用 m，进速 Vₐ 用 m/s，n=rpm/60。采用下列 **L1 假设曲线**。只有完整浸没、均匀轴向来流、0≤J≤1 和效率小于 1 的条件才有对应物理解释。

~~~text
J = Va/(nD)
KT = KT0 (1 − 0.76J − 0.17J²)
KQ = KQ0 (1 − 0.48J − 0.15J²)
T = KT ρ n²D⁴
Q = KQ ρ n²D⁵
P = 2πnQ
η0 = J KT/(2π KQ)
W² = Va² + (0.7πnD)²
σ = [pair + ρg depth − pv]/(ρW²/2)
~~~

此处 Q 表示转矩 N·m。图中绘制 10KQ，数值栏显示 KQ。W 是 0.7R 处速度，环境压力采用轴心深度。停桨不计算 J，系泊点的有效功率为零。为避免速度平方下溢，非零转速至少 10⁻⁶ rpm，非零进速至少 10⁻⁹ m/s。进速比越界或假设效率违反能量边界时停报推力和转矩。叶尖出水时只供比较全浸没假设。空化数不能独自判定起蚀。

S21 保持 1.25 m、360 rpm 和 4 m/s，将轴深由 3 增至 9 m，σ 约从 0.875 升至 1.283。进入海洋材料页，对照低压成泡、溃灭冲击和金属溶解。外部 VP1304 试验的来源、划分与误差属于实证页专用模型，不能挪作通用曲线的标定等级。

## 验证与技术选择

[复算步骤](TRIBOLOGY.md)在 24 个串并联工况使用独立双变量最小二乘和带括区间的摩擦因子求根，流量最大绝对差 8.18×10⁻¹⁴ L/s。36 个桨工况独立展开量纲式检查缩放关系。初次发现 D=0.3 m、360 rpm、1.8 m/s 时二进制除法给 J=1.0000000000000002，误判越界。现只在 1 附近四个机器精度内归到端点，保留真实越界拒绝。

- [US DOE 与 Hydraulic Institute，2006](https://www.energy.gov/sites/prod/files/2014/05/f16/pump.pdf)提供系统曲线、节流、变速和吸入余量的工程背景。
- [EPANET 2.2 水力算法](https://epanet-manual.readthedocs.io/en/latest/analysis_algorithms.html)和[水力系数实现](https://github.com/OpenWaterAnalytics/EPANET/blob/dev/src/hydcoeffs.c)采用网络节点守恒和阻力系数矩阵。[MIT 许可](https://github.com/OpenWaterAnalytics/EPANET/blob/dev/LICENSE)。本实验只有一处可切换分流，先消去一个支路未知量，可直接展示残差与失败边界。
- [OpenFOAM v13 离散格式](https://doc.cfd.direct/openfoam/user-guide-v13/fvschemes)强调对流离散、稳定性与有界性。[GPL-3.0-or-later](https://github.com/OpenFOAM/OpenFOAM-dev/blob/master/COPYING)。管网没有速度场网格，选用沿程守恒模型，不提供 CFD 解。
- [A. H. Techet，MIT 2.016，Marine Propellers](https://web.mit.edu/2.016/www/handouts/2005Reading10.pdf)和 [MIT 2.611 Marine Power and Propulsion](https://ocw.mit.edu/courses/2-611-marine-power-and-propulsion-fall-2006/pages/lecture-notes/)用于核对推力、转矩、效率与进速定义。

程序未打包上述第三方代码、课件和报告。
