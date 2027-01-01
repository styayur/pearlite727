# 轴承油膜与摩擦学 · Journal bearings

在 `thalassa.html?lang=zh#bearing` 打开油膜实验。理论、例题和练习在 `#read/marine-bearing`、`#read/marine-wear` 和 `#read/marine-rolling`。英文入口使用 `lang=en`，双语使用 `lang=bi`。

## 从实件开始

1. 从 Technē 工件库发送副本，或在工程菜单打开副本。选择轴和有孔配件。展开“从实物取截面”，指定两件各自的相对位置。默认取轴的 0.25、孔的 0.5 位置。
2. 选择“采用所选工件”。读取 `actual`，在所选段线性插值。台阶位置取右段，末端取末段。直径间隙等于孔径减轴径。有效长度取两段较短者，默认轴向重合。无配件时可手填间隙和长径比。
3. 指定偏心率或给定载荷反求偏心率。选压力峰、在周向图上移动或点击，也可用角度和轴向滑块读数。橙色短线表示表压，蓝箭头给油膜合力方向。图中间隙经过放大。
4. 设基准后，每次改变一项。工程菜单可保留结果并下载 ZIP。更换工件后应重新确认截面、版本、冷态和热态。锥度仅在取样处等径化。齿轮、键槽、偏心孔、非圆截面及不正的直径间隙不能用于此解。

The lab reads actual diameters at the selected stations and keeps manual settings separate. Choose a fixed eccentricity for parameter sweeps, a prescribed load for equilibrium, or dry contact for comparison. The drawing exaggerates clearance. Both plots and sliders expose the sampled values. A report keeps the part identifiers, revisions, inputs, output units and scope.

## 方程、单位和边界

求解对象为对中、稳态、等黏、不可压缩的短滑动轴承。请优先选 L/D ≤ 0.5 和 C/D ≤ 0.01。这里 C 为直径间隙。轴向两端通大气，发散半周的负表压截为零。模型没有求解破裂和重建边界的流量守恒。旋转方向从最大膜厚处开始沿图面顺时针。表压零点为环境压力。

| 符号 | 计算 |
|---|---|
| 半径、径向间隙、长度 | R = D/2，c = C/2，L = D(L/D)，内部统一用 m |
| 偏心率和膜厚 | ε = e/c，h = c(1 + ε cos θ)，hₘᵢₙ = c(1−ε) |
| 转速和表面速度 | ω = π rpm / 30 rad/s，U = Rω m/s |
| 油温与黏度 | μ = μ₄₀ exp[−β(T−40)] Pa·s，T 为 °C，β 为 K⁻¹ |
| 收敛半周 | h³ ∂²p/∂z² = 6 μω ∂h/∂θ |
| 解析特例 | p = 3 μω c ε sin θ [(L/2)² − z²] / h³ Pa |
| 载荷 | 对 −p R dθ dz 分别投影到 cos θ 与 sin θ，合成 N |

短轴承近似忽略周向压差驱动的流动，保留轴向泄流和表面拖动。无量纲轴向方程 −u″=1 采用二阶中心差分和三对角消元。同一几何只需解一次轴向抛物线。周向在收敛半周作复合 Simpson 积分，分段数为 4 的倍数。轴向分段数为偶数。取 ε=0 时全周压力为零。给定载荷时在 [0,0.95] 上对下列解析合力二分。超出上限仍显示极限和残差，标为不能平衡。

~~~text
K = μωRL³/(2c²)
W = K ε hypot( 2ε/(1−ε²)², π/[2(1−ε²)^(3/2)] )
~~~

网格未必含峰值点。由 sin θ / (1 + ε cos θ)³ 的导数为零得到 cos θₚ = −6ε / [1 + √(1+24ε²)]。在此角求中截面连续峰压，另报网格峰压。两者的差别可用于选择角度分辨率。

## 摩擦、温升与磨损

油膜几何和上述压力合力在假设域内为 **L2**。润滑分区、摩擦、磨损和热量分配为 **L1**。Sommerfeld 数采用 μ(rpm/60)DL(R/c)²/W。斯特里贝克扫描对每个转速重求载荷平衡，排除无平衡工况。

- λ = hₘᵢₙ/σ，σ 为两表面的综合均方根粗糙度。不能用单侧 Ra 直接代入。λ 在 1 至 3 之间时，接触载荷比例从 1 线性减到 0。停转时使用接触支承。
- 全周 Couette 剪切阻力 2πRL μU/[c√(1−ε²)] 忽略压差剪切。另加接触载荷的 0.10 倍。干摩擦比较取 0.25、无液体拖曳和油压。
- 假设热量全部进入给定流量的油。用 850 kg/m³ 和 2000 J/(kg·K) 估算单程温升，未反馈迭代黏度。磨损率由 kW꜀U/H 算得，W꜀ 单位 N，H 转 Pa，结果换为 mm³/h。须对真实配副测定 k。

## 独立校验

四个海事实验共用复算入口。源码根目录运行以下命令，需 Node 22+、Python、NumPy、SciPy。Notebook 为 `scripts/t_marine_reference.ipynb`，从根目录或 scripts 启动。另可向 Python 指定 `--observations marine-observations.json` 复核既有记录。

~~~sh
node --test tests/t-marine.test.mjs
python scripts/t_marine_validate.py --out artifacts/marine
python tests/t-marine-browser.py http://127.0.0.1:17801 artifacts/marine-browser chromium
~~~

最后一项使用 Playwright，需先在另一终端运行 `python -m http.server --bind 127.0.0.1 -d dist 17801`。九类模型共 208 个输入组合，1274 项带门限核查、152 项粗网格探索。Python 直接积分解析压力并独立搜索极大值。ε=0.95 的首轮 1024 格峰压少算 0.15225 MPa，超过当次 0.06202 MPa 门限。解析定位后，12 个细网格峰压最大绝对差 9.1×10⁻¹² MPa，合力差最大 0.00887 N。数值复算只验证指定方程的实现。

## 依据与许可

- F. W. Ocvirk，[NACA TN 2808，1952](https://digital.library.unt.edu/ark:/67531/metadc56460/)。参考其端泄主导近似和表压积分。
- [ROSS 1.5.4 bearing coefficients](https://github.com/petrobras/ross/blob/v1.5.4/ross/fluid_flow/fluid_flow_coefficients.py) 的长短轴承分支用于核对载荷分量。[许可证](https://github.com/petrobras/ross/blob/main/LICENSE.md)为 Apache 2.0。
- [CoolProp 不可压缩流体文档](https://coolprop.org/fluid_properties/Incompressibles.html)区分指数型黏度拟合和不同适用温区。这里采用用户给定的局部斜率，未引用其物性库。[MIT 许可](https://github.com/CoolProp/CoolProp/blob/master/LICENSE)。
- J. F. Archard，[Contact and Rubbing of Flat Surfaces](https://doi.org/10.1063/1.1721448)，1953。本次原站全文访问受限，核实 Crossref 元数据，未复制全文或数据表。

以上研究资料仅供溯源。没有引入外部软件、代码、训练数据或联网依赖。
