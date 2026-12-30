# 交互式工程教材 · Academic handbook

从手册的「学术手册」组进入十二篇课程。中文、English 和中英对照使用同一主题与公式编号。输入「晶界」「相律」「Burgers」「CCT」「uncertainty」可定位章节。当前版本共有 108 个主题和 25 组可操作推导。每篇都有练习入口和可追溯的[参考文献](REFERENCES.md)。

## 从直觉走到证据

- **L1 直观**给出现象或问题。点标题下面的「展开机理与边界」可以只展开当前主题。
- **L2 机理**打开本篇的定义、物理解释、适用条件和关联章节。正文方括号中的编号是本篇的引文序号。
- **L3 推导与边界**转到公式。先读假设，沿推导检查单位，再改变一个输入。沿图移动鼠标可预览，点击、触屏点按或用滑块方向键改变输入。Home 与 End 访问两端。恢复算例可重新核算。空心圆和虚线标出当前读数。离散的晶胞和相数没有连续插值。
- **L4 文献**打开本篇资料，列出题名、作者、定位、支持的结论和限制。复制单条引文或下载本篇、全书 BibTeX 与完整 JSON。原始文献需联网，教材、图解、公式与书目均可离线使用。

打印前打开要保留的层次。数学表达式采用原生 MathML，复制公式得到可粘贴的线性文本。浏览器未授予剪贴板权限时，可以手动复制已选择的文本。学术插图与图上滑块为独立教学算例，不会回写台面。

## 章节、计算与延伸

| 课程 | 主题数 | 可操作的推导 | 继续验证 |
| --- | ---: | --- | --- |
| [材料的本质](https://styayur.github.io/pearlite727/#guide/atlas-1) | 7 | 角点与面心分摊、BCC/FCC 堆积、晶胞理论密度 | 晶胞模型、HCP 层次 |
| [晶体缺陷与扩散](https://styayur.github.io/pearlite727/#guide/atlas-2) | 8 | 菲克第一、第二定律，Arrhenius 关系，Hall–Petch 拟合 | 固溶、强化与塑变 |
| [材料热力学](https://styayur.github.io/pearlite727/#guide/atlas-3) | 8 | 定压相律、总量与组分守恒、杠杆定律 | 相图两相系线 |
| [凝固与相图](https://styayur.github.io/pearlite727/#guide/atlas-4) | 10 | 球形均匀形核临界半径 | 过冷与回温、三相反应 |
| [固态相变](https://styayur.github.io/pearlite727/#guide/atlas-5) | 8 | 等温 JMAK 模型与半转变时间 | MC-2-2 实测轨迹 |
| [金属热处理](https://styayur.github.io/pearlite727/#guide/atlas-6) | 9 | 一维随机游走与扩散距离 | 淬火与回火、齿轮表层 |
| [材料力学性能](https://styayur.github.io/pearlite727/#guide/atlas-7) | 9 | 工程应力、工程应变、胡克定律、真实应力、热膨胀与完全约束、维氏硬度 | 拉伸、压痕和伴随试样 |
| [工程材料](https://styayur.github.io/pearlite727/#guide/atlas-8) | 10 | 连续纤维纵向刚度 | 试样质量与材料对比 |
| [材料成形](https://styayur.github.io/pearlite727/#guide/atlas-9) | 9 | 平轧体积守恒 | 铸造、冷作和热处理 |
| [机械加工](https://styayur.github.io/pearlite727/#guide/atlas-10) | 10 | 外圆线速度与进给 | 精密制造与几何 |
| [精密制造与互换性](https://styayur.github.io/pearlite727/#guide/atlas-11) | 10 | 尺寸链、极限尺寸与配合、不确定度 | 同一工件的量具示值与判定 |
| [工程实践](https://styayur.github.io/pearlite727/#guide/atlas-12) | 10 | Miner 两级损伤 | 四种工程案例、失效与记录 |

本表统计可展开的教学单元。几个相关概念可合在同一单元，如三种恒温反应。软件没有为每种材料提供标定仿真。高分子、钛合金、陶瓷、增材制造等以理论和条件分析为主。课堂公式中给出的假定参数和滑块范围服务于复算，不能作为牌号规范、热处理制度、寿命承诺或安全凭据。

## 复算一例

在第三篇 L3，选择杠杆定律。压力固定，在 A₁ 刚上方的极限系线上取 Cα = 0.022 与 Cγ = 0.76 wt% C。总含碳量为 0.45 wt% C 时，γ 的质量分数约 0.579946。缓冷刚过共析反应后，理想组织可含约 58.0% 珠光体。若要算平衡渗碳体质量分数，必须改用 α 和 Fe₃C 的端点。不能把上面的比例当成渗碳体、面积或体积分数。将样点放在 727 °C 恒温线内部时，单凭温度与总碳量无法确定反应进度。详见[相图说明](PHASE-PRAXIS.md)与[数据规范](DATA-POLICY.md)。

## English

Choose a chapter in **Academic handbook**. Start with L1 observations, open one explanation or all L2 mechanisms, and use L3 to inspect assumptions, algebra, worked values and failure conditions. Select a point with the pointer or the range control. The output gives the same numbers in text. L4 opens the chapter references. Numbered citations jump to an entry and **Return to text** restores the originating control. Metadata preserve their original wording.

The 25 parameter studies are independent of the bench and carry no fitted material properties. Read measured MC-2-2 records in the kinetics chapter. Follow [engineering cases](ENGINEERING-CASES.md) for specimen workflows and [model scope](SCIENTIFIC-MODELS.md) for their limits.

## 维护与回归

词条标题索引与各篇的 term 顺序逐项测试，修改标题时同步更新。目录与搜索只预载 [索引](../dist/guide-atlas-index.json)。进入学术章节时再加载当篇主题（如[第一篇](../dist/guide-atlas-1.json)）、[推导](../dist/guide-atlas-derivations.json)、[公式与定义域](../dist/guide-atlas-models.js)及书目。一次只渲染当前篇。改变自变量时更新读数和指针，保持语言切换前的当前算例值。

- `node --test tests/atlas.test.mjs` 核对结构、语言、引用和独立参考值。
- `python tests/atlas_browser.py http://127.0.0.1:8000/ artifacts/browser-tests/atlas` 用 Playwright 驱动 Chrome、Firefox、WebKit，检查章节、MathML、窄屏、滑块、触控、引文返回及 BibTeX 下载。浏览器仿真不能替代真机或真人辅助技术体验。
