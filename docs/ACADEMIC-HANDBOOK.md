# 交互式工程教材 · Academic handbook

从[学习路线与自测](https://styayur.github.io/pearlite727/#guide/curriculum)选一条路线，或直接在「学术手册」中查找「晶界」「相律」「Burgers」「CCT」「uncertainty」。十二篇共 108 个主题，中文、英文和对照阅读使用同一组主题序号。每篇都可以从问题读到推导，再返回工件或实验。

## 从直觉走到证据

- **L1 直观**先描述现象。第一次进入只显示这一层。点「展开机理与边界」可以只读一个主题。
- **L2 机理**展开每个主题的定义、物理机制、具体例题或工程应用、适用边界和关联阅读。需要单独追问时，再展开「深入推演与验证」。
- **L3 推导与边界**展开所有深入推演并定位到公式区。25 组试算都给出问题、符号和单位、假设、数学或经验依据、数值例题、量纲、极限、适用范围及误区。分类文字标明定义、理论模型、经验关系或教学近似。沿图移动鼠标预览，点击、触屏点按或用滑块方向键改变输入。Home 与 End 访问端点。空心圆和虚线标记当前读数。离散的晶胞和相数没有连续插值。
- **L4 文献**先给一段具体证据和追查步骤，再列本篇文献的作者、定位、支持的结论、数据范围及许可。方括号中的序号可跳转，返回按钮回到原引文。可以复制单条引文，或下载本篇、全书 BibTeX 和完整 JSON。访问外部原文需要网络。

选择层次会保存本浏览器的默认阅读深度。手动只展开一项不会更改偏好。返回上一个位置时优先恢复当时的展开状态和试算值。在中英对照中，正文分行，对应同一个计算结果的公式只显示一次。打印前打开需要保留的内容。原生 MathML 可以复制为线性表达式，剪贴板不可用时可手动复制选中的文本。

## 七条学习路径

| 路径 | 主要观察 | 结束时完成 |
| --- | --- | --- |
| 零基础材料科学 | 导电、晶胞、滑移、拉拔 | 为铜线软化提出可观察的假设 |
| 工程材料本科课程 | 密度、扩散、分相、凝固、热处理 | 给出有证据边界的选材论证 |
| 金属工艺学 | 补缩、压下、焊接、切削与毛坯 | 标记工艺路线中的基准和复检点 |
| 互换性与测量技术 | 量具、尺寸极限、几何与不确定度 | 明确保护带和复测条件 |
| 铁碳相图专项复习 | 稳定参照、系线、珠光体与莱氏体 | 分开判断相和组织 |
| 材料力学性能专项 | 拉伸、颈缩、硬度和裂纹 | 找出均匀变形假设失效的数据 |
| 轮机工程应用 | 海水、配合、润滑和疲劳 | 提交有条件的维护评审意见 |

各步链接指向已有主题、试算、练习或独立实验。勾选表示学习者的自评。当前路径和各步勾选保存在本地，取消勾选即可重做。没有后台评分或教师端同步。

## 如何作答

每篇有概念判断、基础计算、图表分析、综合实验、开放工程问题。可直接访问[第五篇练习](https://styayur.github.io/pearlite727/#guide/atlas-5/practice)。先填写答案，再按需打开提示一、提示二、参考解答和易错处。实验与开放题按论证自评，要求写清对照、读数及反证条件。草稿在本次手册会话内按题目保留，离开会话或刷新后不保留。浏览器拒绝本地存储时，跨会话阅读偏好和路线勾选也可能丢失。

每篇有一组计算任务。前三个算例正算，后三个反求。十二组共 72 个可复算情形，另有 48 道独立定性、读图、实验和决策任务。计算题按题面明确的教学输入解算，不从已经改变的图表滑块取值。输入框旁标出单位，只填写数字。支持负号、小数点和科学计数法。答案以三位有效数字显示，数值核对容许第三位半个单位的绝对误差，允许保留额外精度，不按字符串末尾零的数量判分。值一致也要自行复查过程和单位。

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

## 怎样理解图上的输出可信度

阅读深度控制展开哪些文字，图下的可信度评价具体输出。二者独立。22 条 L2 试算可按所列定义、理论或约束复算。以 Arrhenius 关系为例，指数形式有理论依据，给定 D₀、Q 却没有针对特定扩散元素、基体和温区拟合。JMAK、Miner、Hall–Petch 三条按 L1 描述趋势。前两者使用假设参数，后一条引用已发表的低碳铁素体钢参数。本页的独立手算检查核对算法，未用独立实验验证这些曲线对具体工件的预测。

## 对照两类证据

**低碳铁素体钢。** 第二篇使用 [Takaki 等，2014，第 30 页式 (2)](https://www.jstage.jst.go.jp/article/matertrans/55/1/55_MA201314/_article) 的 Hall–Petch 关系。d 用 µm，屈服应力按 100 + 600/√d 计算，单位 MPa。取 d = 25、36 µm 分别得 220、200 MPa。原版本的 300 MPa·√µm 假设斜率已替换，试算范围仍为 4–100 µm。晶粒实验另取 1–100 µm 的教学窗口。两者均不代表拟合置信区间。溶质状态不同，经验斜率可明显变化。

**动力学。** 第五篇给出的 MC-2-2 数据与 JMAK 算例用途不同。相同保温时刻 600 s 下，450 °C 与 525 °C 的存档曲线分别插值得约 0.786 和 0.107。只有记录跨过 0.5 时才估算半转变时间。JMAK 示例假设最终完全转变，所用 k、n 不来自对该钢的回归。更多条件见[参考文献](REFERENCES.md)与[模型说明](SCIENTIFIC-MODELS.md)。

## English

Choose one of seven study paths or open an individual chapter. Read L1 for observations, L2 for mechanisms and applications, and L3 for derivations and independent checks. L4 presents evidence, proposed investigations and source records. Numbered citations jump to entries. Return controls restore the originating position. The default depth and path progress are stored locally when available.

Choose an exercise type, enter an answer and open each hint or solution separately. The twelve numerical families cover 36 forward and 36 inverse cases. Enter a signed decimal or scientific notation in the displayed unit. Reference values show three significant figures. The check uses half a unit of the third significant digit and accepts extra precision. The other 48 tasks use worked reasoning for self-assessment. Drafts last for the current handbook session.

The 25 studies do not modify the bench. The low-carbon ferritic-steel Hall–Petch example uses Takaki et al., Eq. (2), over a 4–100 µm teaching interval. Read measured MC-2-2 records separately from the illustrative isothermal law. See [engineering cases](ENGINEERING-CASES.md) for specimen workflows.

## 维护与回归

目录与搜索使用[索引](../dist/guide-atlas-index.json)中的标题和词汇。标题与各篇 term 的顺序逐项测试。进入学术章节再加载当篇主题和对应补充材料，例如[第一篇正文](../dist/guide-atlas-1.json)和[练习](../dist/textbook-1.json)。[计算任务](../dist/textbook-problems.js)、[推导](../dist/guide-atlas-derivations.json)、[公式定义域](../dist/guide-atlas-models.js)、[补充书目](../dist/textbook-sources.json)与[路线表](../dist/textbook-routes.json)分别维护。课程链接保留原章节、主题、公式和文献位置，并支持 `#guide/atlas-N/practice`。

- `node --test tests/atlas.test.mjs tests/legibility-science.test.mjs tests/textbook.test.mjs tests/language.test.mjs` 核对中英内容、编号、引用、路径和独立数值表。
- `python tests/atlas_browser.py http://127.0.0.1:8000/ artifacts/browser-tests/atlas` 检查章节、MathML、滑块、触控、引文返回和 BibTeX 下载。
- `python tests/legibility_reader.py http://127.0.0.1:8000/ artifacts/browser-tests/reader` 检查恢复位置、按需加载和重试。
- `python tests/textbook_browser.py http://127.0.0.1:8000/ artifacts/browser-tests/textbook /path/to/axe.min.js http://127.0.0.1:8001/` 检查七路径、独立作答、双语、打印、故障恢复、真实标签页 200% 缩放和同状态截图。后两项参数为可选的本地 axe-core 路径与基线站点。需要 Playwright 的 Chromium、Firefox、WebKit 及本地 Chrome、Edge。可通过 `PRAXIS_EDGE_PATH` 指定 Edge 可执行文件。触摸仿真和自动化检查不能替代真机或真人辅助技术体验。

## 从材料主题进入工程课程

在[九条路径](https://styayur.github.io/pearlite727/thalassa.html#courses)按课程读，或从工艺规程、装配强度、推进与失效四组任务反查。旧材料手册的 108 个主题保留原定位，每个主题可到公式试算和应用章节。教材披露层次描述阅读深度。科研 L0–L4 描述某个输出有多少证据，两者独立。

尝试 [基准](https://styayur.github.io/pearlite727/thalassa.html#read/mat-datum) 后，再到图纸检查尺寸链，并在实验中改变一个尺寸。计算题分别核查数值、单位和有效数字。0.0200 的后三位表达了精度，0.02 只保留一位。先自答，再开提示和解法。开放题按所列依据自评，列出边界和反例。不要把同一题重新输入或切换语言计作新题。

在源码目录依次运行 `node scripts/knowledge_audit.mjs artifacts` 和 `node scripts/thalassa_audit.mjs artifacts`。输出包含逐主题锚点、例题、题型、文献记录及逐项证据等级。计数只覆盖实际存在的条目，不能代替逐章专业审校。
