# 有限元实验室

## 在浏览器里复算

选择模型后先观察默认工况。参数输入框允许保留未完成的修改，按 Enter 或求解后更新。支承和网格选择会重新计算。点击单元或用键盘调整单元位置，再按“跟踪选中单元”，即可按本次选点检查七个步骤。整体矩阵只显示与所选自由度对应的子块，其中包含相邻单元的贡献。节点和自由度从 1 开始显示。原始 JavaScript 数组从 0 开始。

| 实验 | 可以先核对的结果 | 作用范围 |
|---|---|---|
| [S10 轴向杆](../dist/thalassa.html#fem/bar) | 25 kN 拉力下，600 mm 杆伸长 0.285714 mm，左端反力 −25 kN | 两段等长、独立面积、弹性模量及热应变。中点可另加集中力 |
| [S11 梁](../dist/thalassa.html#fem/beam) | 跨中 1000 N 向下，跨度 1200 mm，简支时挠度 −1.07143 mm，峰值矩 300000 N·mm | 简支、悬臂、两跨连续、双支座外伸轴。集中力、力偶和均布载荷 |
| [S12 平板](../dist/thalassa.html#fem/plate) | 先算无孔整板，检查常应力。改用中心孔，逐级加密并观察峰值与能量 | 常应变三角形，平面应力或平面应变。双侧缺口含尖角 |
| [S13 厚壁筒](../dist/thalassa.html#fem/tube) | 内外半径 20、40 mm，内压 20 MPa，孔壁解析环向应力 33.333 MPa | 径向轴对称环，内外压、均匀温升或光滑实心轴过盈 |
| [导热](../dist/thalassa.html#fem/heat) | 两段导热加对流，默认稳态热功率 3.25424 W | 稳态与瞬态。左端定温，右端定温、热流或对流 |
| [S14 振型](../dist/thalassa.html#fem/mode) | 默认梁首频约 16.7103 Hz，改成两端简支约 46.9066 Hz | 均匀无阻尼梁，弯曲前三阶，含自由梁刚体模态检查 |

所有应力、热流、内力、位移及频率均按 **L2 理论结果** 使用。变形图另标倍率。振型按节点峰值归一化，动画周期约 2.1 秒，仅供观察节点和相位。频率须读数值栏。实际件仅提取相符的单段等截面几何和适用材料属性，材料模量、边界与载荷仍须核对。含台阶轴及支座偏移的模型可从轴系实验调用相同的梁内核。

## 弱式、单元和符号

结构采用 N、mm、MPa。正 x 向右，正 y 向上，正力偶逆时针。体积质量密度输入 kg/m³。动力学内部按 tonne/mm 线密度计算，数值等于 ρ A × 10⁻¹²，其中 A 用 mm²。热传导几何另换算为 m 和 m²。

1. 轴向杆令 u = N d，N = [1−ξ, ξ]，B = [−1,1]/ℓ。由虚功得 k = EAℓ BᵀB。均匀热应变对应等效节点载荷 EA α ΔT [−1,1]ᵀ。应力恢复时扣回自由应变。
2. 欧拉梁节点有挠度和斜率。用三次 Hermite 插值积分 EI N″ᵀN″。均布力 q 的一致载荷为 q[ℓ/2, ℓ²/12, ℓ/2, −ℓ²/12]。恢复场时由左端剪力和端矩积分，包含均布载荷的四次项。图中 V = dM/dx，正弯矩使下缘受拉。数值峰值栏仅列节点绝对值。跨内极值还应检查剪力零点。
3. 平板的工程应变列向量为 [εx,εy,γxy]ᵀ。线性三角形局部刚度 tA Bᵀ D B。端部面力按边长分给两个节点。左端中点约束两向，右端中点仅约束竖向，消除三个刚体自由度。平面应变下 σz = ν(σx+σy) 参与等效应力计算。网格按几何参数重建，孔板沿由圆周到矩形的射线排布，孔边径向加密。单元反向、退化或归一化面积质量不大于 10⁻⁴ 时拒绝。
4. 轴对称环的应变为 [du/dr,u/r]ᵀ。每单位轴长按 2πr 加权，用四点高斯积分。内外径向载荷分别为 2πa pi 和 −2πb po。轴向约束时等效面内自由应变为 (1+ν)αΔT，σz = ν(σr+σθ)−EαΔT。过盈按平面应力、无外压、实心轴与圆套径向柔度相加计算均匀接触压。径向过盈为直径过盈的一半，热差修正用共同名义界面半径。负重叠记为间隙。忽略摩擦、端效应与塑性。
5. 导热 K 由温度梯度项积分，热容 C 由 ρc A NᵀN 积分。右端对流向 K 加 hA，向热载荷加 hA T∞。后向欧拉系统为 (K+C/Δt)Tⁿ⁺¹ = fⁿ⁺¹ + CTⁿ/Δt。定温节点在初值时即按指定温度设置。末步能量差为输入净功率减储热率。不能以无条件稳定代替时间步收敛。稳态及每一瞬态步均检查所有节点。温度低于绝对零度时停止，并提示核对热流符号、边界条件与步长。
6. 一致质量 M 来自 ρA NᵀN。去掉约束后令 M = LLᵀ，通过小规模对称 Jacobi 旋转求 L⁻¹ K L⁻ᵀ 的特征对，再回代至原坐标并按质量归一化。自由梁跳过平移和刚体转动，保留其余弯曲模态。按节点平移峰值显示振型时要求单元数大于弯曲阶次，避免所有节点都落在零位移截面。求解前仍需加密检查。忽略剪切、阻尼、支承接触、转动惯量和陀螺效应。

均质薄板的孔边解析系数 3 只适用无限域远场单轴拉伸。有限板尺寸、孔边多边形、离散密度与后处理方式都会改变结果。尖角缺口的理论应力可能奇异，有限网格最大值不可作为材料强度保证。界面直接着色单元读数，不按颜色平滑虚构测点。

## 求解、取消和资源上限

逐单元向稀疏行映射累加，保留原始方程，在自由方程上对角缩放。给定位移的贡献移到右端，反力回原方程求 Ku−F。窄带模型用带状 Cholesky 分解。对角缩放后过小的枢轴触发奇异或病态提示。带状分解使用至多 300 万个双精度矩阵项并另限估算运算量。圆孔网格 n ≥ 8 时默认采用压缩行矩阵的缩放共轭梯度，以缩放残差 2 范数相对 10⁻¹⁰ 为目标，检查曲率、迭代数及解后的原方程残差。

实验内核的上限为杆或环 256 单元、静梁 128、热杆 160 与 500 步、模态 32、孔板或缺口基础划分 n ≤ 22。页面给出已知能对齐边界的较小选项。每次求解使用独立模块 Worker。取消、重算和离开页面均终止旧线程，并以请求编号拦截迟到结果。投影、节点筛选与报告在前台完成。自定义过细单元、缺少支承、非有限输入和超限矩阵均须先修正再求解。

## 独立复算

在源码根目录执行以下命令。黑箱样本程序需支持 JSON 模块的 Node，参考脚本需 Python、NumPy 与 SciPy。可选安装 scikit-fem 进行第三方刚度对照。Jupyter 版位于源码包的 `scripts/t_mech_validate.ipynb`。

```sh
node --test tests/t-mech.test.mjs
node scripts/t_mech_samples.mjs mechanics.json
python scripts/t_mech_validate.py mechanics.json independent.json
python tests/t-mech-browser.py http://127.0.0.1:8000 browser-results
```

最后一项使用 Playwright，预先按仓库说明启动站点。脚本支持 Chromium、Firefox 和 WebKit 的路径配置。独立算法读取原始工况、网格和输出，不读取应用内解析参考值。梁以积分后的连续挠曲线和支承反力为未知量，导热瞬态使用分离变量正弦级数，振型用边界特征方程独立求根。平板从节点坐标反求插值系数，另按稀疏三元组装配并以 SciPy LU 求解。scikit-fem 使用其自身的向量一次基与弹性弱式复验。两套平板对照共享网格，无法独立证明几何理想化合理。试验原始误差、网格序列和故障输入应随运行记录保存。

## 校核资料

- [MIT 2.092 的虚功与计算方法](https://ocw.mit.edu/courses/2-092-finite-element-analysis-of-solids-and-fluids-i-fall-2009/pages/lecture-notes/) 和 [Hestenes 与 Stiefel 的共轭梯度论文](https://nvlpubs.nist.gov/nistpubs/jres/049/jresv49n6p409_A1b.pdf)。
- [Gmsh 论文](https://gmsh.info/doc/preprints/gmsh_paper_preprint.pdf)、[FEniCSx 弹性示例](https://docs.fenicsproject.org/dolfinx/main/python/demos/demo_elasticity.html)、[deal.II 单元组装](https://github.com/dealii/dealii/blob/master/examples/step-8/step-8.cc)、[CalculiX 元素例程](https://github.com/Dhondtguido/CalculiX/blob/master/src/e_c3d.f) 和 [scikit-fem 论文](https://joss.theoj.org/papers/10.21105/joss.02369)。
- [轴对称弱式](https://comet-fenics.readthedocs.io/en/latest/demo/elasticity/axisymmetric_elasticity.html)、[模态分析](https://comet-fenics.readthedocs.io/en/latest/demo/modal_analysis_dynamics/cantilever_modal.html) 与 [导热后向欧拉](https://jsdokken.com/dolfinx-tutorial/stable/chapter2/heat_equation.html)。

浏览器使用项目内实现。上述工程软件仅用于方法研究与独立复核，没有随网页分发其求解器。
