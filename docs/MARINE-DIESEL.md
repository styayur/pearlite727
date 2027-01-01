# 柴油机与机构运动学 · Engines and mechanisms

`#diesel` 为剖面，`#diesel/cycle` 为热力循环，`#diesel/mechanism` 为四杆，`#diesel/cam` 为凸轮。上述片段接在 `thalassa.html?lang=zh` 后，可切换 en 和 bi。对应章节为 marine-diesel、marine-cycle、marine-motion 和 marine-cam。

## 看清载荷路径

四冲程筒形机用活塞销直连连杆，两个曲轴转数完成一次循环，裙部向缸套传侧推。低速二冲程十字头机用活塞杆穿过填料函，十字头销与导板传力，下部扫气口进气、缸盖排气。图上选择活塞、环、缸盖、主轴瓦、冷却、供油或换气部件可固定说明。

拖动金色曲柄销、用滑块、在图上按点选角，或直接输入角度。播放只在主动启动后运行，切页、切换构型、手工编辑与标签隐藏都会停止。角度每帧从一个自由度重新计算。演示速率按度每秒限制，仅控制显示，物理速度始终由 rpm 决定。相位从做功上止点开始。阀相位、剖面厚度、缸径示意比例、供油和冷却结构为 **L0**，不作碰撞和气体交换计算。

Choose a four-stroke trunk piston or a two-stroke crosshead. Drag the gold crankpin, use the keyboard or enter a holding angle. The angular display rate limits playback only. Every update recomputes the constraint solution. Probe fraction ξ runs from crankpin to slider pin. Blue velocity and ochre acceleration vectors use separate peak scales. Use the numeric readings for magnitudes.

## 曲柄滑块

在剖面上以主轴心为原点，x 向右，y 向上，曲柄角 θ 从正 y 轴顺时针量。输入长度 mm，曲柄半径 r，连杆长 l，必须 l>r。曲柄角数值用度，导数用弧度。W 为曲柄匀角速度 π rpm/30。

~~~text
B = (r sin θ, r cos θ)
D = √[(l − r sin θ)(l + r sin θ)]
C = (0, Bᵧ + D)
P = (1 − ξ) B + ξ C
s = r(1−cos θ) + r² sin²θ/(l+D)
A = r² sin θ cos θ
v = W [r sin θ + A/D] / 1000
a = W² [r cos θ + r² cos(2θ)/D + A²/D³] / 1000
β = asin[(r/l) sin θ]
β̇ = W r cos θ / D
β̈ = −W² r sin θ (l²−r²)/D³
~~~

s 从上止点向下为正，v 用 m/s，a 用 m/s²，β 图示度，角速度与角加速度为 rad/s 和 rad/s²。观察点分量使用向上的 y 轴。点速与加速度沿两销向量线性插值。固定材料点在连杆坐标内没有相对运动，科里奥利项为零。如果滑块在旋转槽内发生相对滑动，应计入 2ω×vᵣₑₗ。改变 ξ 表示另选观察点。

二阶近似 s₂ = r(1−cos θ)+r²(1−cos 2θ)/(4l)。精确减近似得到位移、速度和加速度差。峰值按 2° 间隔采样。活塞惯性力采用 −ma，忽略转动部件的动平衡、弹性、气体压力和摩擦。恒速无偏置运动学为 **L2**。

## 其他机构

- 四杆 AB、BC、CD 与机架 AD 在 B 和 D 处分别构造半径 BC 和 CD 的圆。取两个交点之一，闭环速度和加速度共用 2×2 雅可比，二阶方程含向心项。严格三角不等式失败或传动角退化时，运动停止，图上留空。实际改变装配分支前应另查装配路径和碰撞。
- 对心尖顶推杆凸轮的升程按摆线 h[u−sin(2πu)/(2π)]，u 为阶段角度分数。回程反向，停歇速度与加速度为零。把各接触点逆旋回凸轮坐标求轮廓。基圆半径 35 mm，未检查压力角、脱开、滚子偏置和接触疲劳。

## 理想压燃和混合循环

缸径 B 与行程 2r 决定单缸排量 Vₛ。空气为定比热理想气体，R=287.05 J/(kg·K)，γ 可调。A→B 等熵压缩，B→C 定容加热，C→D 定压加热，D→E 等熵膨胀，E→A 定容放热。升压比 α=1 给出柴油循环，截止比 β=1 给出定容循环极限。须 β<ε，ε 为压缩比，且至少一种加热为正。

~~~text
Qin = m [cv(TC−TB) + cp(TD−TC)]
Qout = m cv(TE−TA)
Wi = Qin−Qout = ∮ p dV
η = Wi / Qin
IMEP = Wi / Vs
~~~

1 kPa·L = 1 J。极微加热时直接使用比值增量和 expm1 求热量，避免相近温度相减造成有效位损失。每循环净指示功由热量差和各段边界功分别核算。空气标准状态和热效率为 **L2**。实际换气、散热、燃烧持续时间、摩擦、缸压、排放和寿命须另有实验或机理依据。

## 核查记录与资料

[复算命令](TRIBOLOGY.md)采用独立圆交点求根、余弦定理、五点角度差分、加速度双积分与 p–V 面积积分。48 个滑块工况包含 r=160 mm、l=161 mm 的接近退化例。加速度最大绝对差 1.28×10⁻⁵ m/s²。18 个双分支四杆样本中连杆角加速度最大差 4.55×10⁻⁸ rad/s²。8 个凸轮角和 9 个热力循环也通过门限。

S18 在 r=135 mm、45° 时把连杆从 620 改为 315 mm，二阶位移误差约由 0.04408 增至 0.34827 mm。S19 在 420 rpm、234° 时读得 −3.514 m/s、−184.74 m/s²，活塞向上。这些数值来自合成机构。

| 查阅资料 | 采用与边界 |
|---|---|
| [Project Chrono slider crank](https://api.projectchrono.org/tutorial_pychrono_demo_crank_plot.html) · [BSD-3-Clause](https://github.com/projectchrono/chrono/blob/main/LICENSE) | 研究驱动转速、转动副与移动副的定义。单输入理想机构可直接求交，每次改角独立求位形。 |
| [Simbody Pin](https://github.com/simbody/simbody/blob/master/Simbody/include/simbody/internal/MobilizedBody_Pin.h)、[Slider](https://github.com/simbody/simbody/blob/master/Simbody/include/simbody/internal/MobilizedBody_Slider.h) · [Apache 2.0](https://github.com/simbody/simbody/blob/master/LICENSE.txt) | 核对局部坐标和单一广义坐标。这里明确图面轴向、物理正向与角度单位。 |
| [Cantera 发动机示例](https://cantera.org/stable/examples/python/reactors/ic_engine.html) · [BSD-3-Clause](https://github.com/Cantera/cantera/blob/main/License.txt) | 该例采用正弦近似活塞速度和反应器网络。这里用精确几何研究运动，以闭式空气循环单独研究能量，未集成化学动力学。 |
| [MIT 内燃机课程](https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/pages/lecture-notes/)、[柴油循环](https://web.mit.edu/16.unified/www/FALL/thermodynamics/notes/node27.html) | 参考压缩、加热、换气与实机热损失的区分。 |
| [CMU 运动副](https://www.cs.cmu.edu/~rapidproto/mechanisms/chpt4.html)、[凸轮](https://www.cs.cmu.edu/~rapidproto/mechanisms/chpt6.html)、[齿轮](https://www.cs.cmu.edu/~rapidproto/mechanisms/chpt7.html) | 对照自由度、反转法、渐开线和行星轮系术语。 |

图形与程序均在本项目内绘制和实现，只链接外部资料。
