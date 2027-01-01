# 文献、证据与授权 · References

## 全部实验的引用关系

[核查页](https://styayur.github.io/pearlite727/#guide/validation)底部展开知识索引。搜索 GS、Hall、sea-pump 或 DOI，选择条目后可沿相关对象回到原章节。下载 JSON 保留稳定标识、关系和资料字段。完整图仅按需构建。[索引实现](../dist/knowledge-map.js)验证重复、孤立、断链、单位、章节、双语与定量依据。

- [教材补充](../dist/textbook-sources.json)与下方书目共同解释原文、实验和公式。[热力学和实测资料](../dist/episteme-research.json)区分原始观测、二次计算和参数来源。
- [晶体与组织](../dist/microstructure-research.json)、[连续制造](../dist/continuity-research.json)和[轮机](../dist/marine-research.json)逐项声明输出和局限。没有个人署名时用出版机构或空作者列表。未知年、版本或页码保留空值。访问日期不当作出版日期。
- DOI 对照 Crossref 或 DataCite，并用 OpenAlex 交叉检查。数据库元数据不证明论文结论。保留卷年与网络年份差异，例如 ASM 铸铁卷为 1990、章节注册为 2014，气缸套论文 2017 年在线、2018 年卷刊。AFLOW 的 DOI 指向原型库论文，晶胞核查使用条目 PDF。ASTM E92-26 取标准机构所列版本，未复刻标准表格或完整检验程序。
- [授权和取样边界](DATA-POLICY.md)明确能再发布的数值。其他来源默认仅引文、定位及自主总结。原题名和人名保留著录语言。

## 教材引用

学术章节、相图和工程案例共享稳定的文献标识。学术阅读器合并[通用资料库](../dist/guide-atlas-references.json)、[工程试验资料](../dist/engineering-references.js)和教材补充。在任意学术篇点击 **L4 文献** 导出机器可读 JSON、全书或本篇 BibTeX，也可从正文编号跳转、复制单条引文。外部文献保留原语种著录。访问时间按 UTC 记录。

`id` 用于声明支持关系。`title`、`authors`、`publisher`、`year`、`edition`、`chapter`、`page` 和 `doi` 用于定位版本，`url` 与 `accessed` 记录可核验入口。`supportedClaims`、`dataScope`、`limitations` 和 `license` 分别约束支持的结论、适用资料、局限和授权。未见可靠年份、页码或 DOI 的位置保留空值。网页地址中的年份不能代替发表日期。出版权威引文未列个人作者时保留空作者列表。课程年份表示授课学期，课程讲师与单份讲义贡献者应分别看待。

## 如何查证

| 要查证的内容 | 主要证据 | 可用范围 |
| --- | --- | --- |
| 键合、晶胞、位错 | [OpenStax Chemistry 2e](https://openstax.org/books/chemistry-2e/pages/10-6-lattice-structures-in-crystalline-solids) · [MIT 3.40J](https://ocw.mit.edu/courses/3-40j-physical-metallurgy-fall-2009/pages/lecture-notes/) · [Cambridge DoITPoMS](https://www.doitpoms.ac.uk/tlplib/work_harden/printall.php) | 球堆积、格点分摊和位错机制。符号不提供真实原子尺度。 |
| 热力学与动力学 | [MIT 3.012](https://ocw.mit.edu/courses/3-012-fundamentals-of-materials-science-fall-2005/pages/lecture-notes/) · [MIT 3.205](https://ocw.mit.edu/courses/3-205-thermodynamics-and-kinetics-of-materials-fall-2006/pages/lecture-notes/) · [Li 等](https://doi.org/10.1098/rspa.2015.0890) | 平衡条件、扩散、形核。Hall–Petch 是有适用区间的经验关系，拟合不能证明唯一指数。 |
| 铁碳系与组织 | [Okamoto 1992](https://doi.org/10.1007/BF02665767) · [Speer 与 Gaster](https://doi.org/10.31399/asm.hb.v04a.a0005786) · [Bhadeshia](https://www.phase-trans.msm.cam.ac.uk/2008/Steel_Microstructure/SM.html) · [Rees §1.2.1](https://www.phase-trans.msm.cam.ac.uk/2007/Rees/Pt1.pdf#page=19) | 区分稳定与亚稳、平衡与升温实测、相与组织、磁有序和晶格变化。 |
| 多元钢实测曲线 | [Zenodo 15487157](https://zenodo.org/records/15487157) · [Materialia 45, 102637](https://doi.org/10.1016/j.mtla.2025.102637) | 存档 creator 为 BerndSchuscha，v1.0 发布于 2025-05-22。Bloder、Schuscha、Brandl、Antretter、Raninger 是相关论文的作者。卷期为 2026 年 3 月，DOI 字符串中的 2025 不能直接视为卷期年份。 |
| 工程材料与制造 | [Engineering LibreTexts](https://eng.libretexts.org/Workbench/Materials_Science_for_Electrical_Engineering/11%3A_Advanced_Mechanical_Properties/11.01%3A_Examination_of_a_Manufactured_Article/11.1.03%3A_Classes_of_Materials) · [OpenLearn](https://www.open.edu/openlearn/science-maths-technology/design-innovation/manufacturing/content-section-0) · [ASM Handbook 20](https://doi.org/10.31399/asm.hb.v20.9781627081948) | 分类、工艺族和选材约束。部分手册只从出版方公开摘要核验，不引用付费表格和参数。 |
| 力学与海水暴露 | [Roylance](https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/pages/modules/) · [Dexter](https://doi.org/10.31399/asm.hb.v13c.a0004105) | 应力度量、疲劳与腐蚀的影响因素，不推算实际船用设备安全寿命。 |
| 计量与标准 | [NIST TN 1297](https://doi.org/10.6028/NIST.tn.1297) · [ISO 286-1](https://www.iso.org/standard/45975.html) · [ISO 286-2](https://www.iso.org/standard/54915.html) · [ISO 1101](https://www.iso.org/standard/66777.html) · [GB/T 1800.1](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=B2EA3A6454B903DCF466A0CE16F2ED26) · [ASTM E92](https://store.astm.org/standards/e92) | 公开范围与版本、测量不确定度及方法边界。生产验收应查图纸指定版本及其完整要求。 |

## 关键算例的核对位置

| 现场问题 | 原始资料 | 应用时的限制 |
| --- | --- | --- |
| 为什么公切线确定共存成分 | [MIT 3.012 第 17 讲，第 3–5、9 页](https://ocw.mit.edu/courses/3-012-fundamentals-of-materials-science-fall-2005/e4abb04acc7a7b31d1c0964d8caa225f_lec17t.pdf#page=3) | 同温、同压且使用一致的摩尔基准。铁碳图的质量百分数需另按质量守恒解释 |
| 扩散方向与临界半径如何推导 | [MIT 3.205 第 2 讲，第 2 页](https://ocw.mit.edu/courses/3-205-thermodynamics-and-kinetics-of-materials-fall-2006/lecture02_slides.pdf#page=2) · [第 7 讲，第 9 页](https://ocw.mit.edu/courses/3-205-thermodynamics-and-kinetics-of-materials-fall-2006/lecture07_slides.pdf#page=9) | 常量扩散系数与球形晶核分别是两项算例的假设 |
| 钢件能否淬透 | [剑桥 DoITPoMS 端淬试验](https://www.doitpoms.ac.uk/tlplib/jominy/printall.php) · [TWI 热处理术语](https://www.twi-global.com/technical-knowledge/job-knowledge/heat-treatment-of-welded-joints-part-1-114) | 比较成分、截面和冷却条件。焊接资料用于区分工序，未提取热处理制度 |
| 摆锤势能损失是否全被试样吸收 | [NIST TN 2158，第 3 节，PDF 第 10 页](https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.2158.pdf#page=10) | 实测吸收能需校正摩擦和空气阻力。报告仅给出忽略损失的势能差 |
| 怎样复算圆轴剪应力与线性疲劳损伤 | [Roylance，扭转，第 7–9 页](https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/0e0845a9e3abe430080eaffb0c5015ba_MIT3_11F99_torsion.pdf#page=8) · [疲劳，第 4–6 页](https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/f678e01017186c53d45845ad93c07938_MIT3_11F99_fatigue.pdf#page=5) | 局部应力系数与单级寿命均为指定输入，线性叠加忽略加载顺序 |
| 为什么分辨力分量不能替代整份测量预算 | [NIST TN 1297，第 5 节](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-5-combined-standard-uncertainty) | 标准不确定度合成需考虑灵敏系数与协方差。手册假设两输入不相关且灵敏系数均为一 |

2026-12-30 复核时，旧 `heatlab` 讲义地址返回 HTTP 404。热处理和冲击试验改用独立资料 `jominy`、`heat-cycle`、`impact`。[铸铁章节](https://doi.org/10.31399/asm.hb.v01.a0009206)的 ASM 推荐引文使用卷年 1990，章节页和 Crossref 标注 2014-01-01。书目分别保留卷年和章节日期。

## 数据层级

1. 教材中的推导和图解由项目自行编写。课堂系数仅用于改变变量、核对量纲与复算手算值。原始图片、课件、标准条文及整表未打包。
2. `fe-fe3c-teaching-v2` 沿用项目同一套质量百分比坐标，取共析 0.76 wt% C、727 °C，渗碳体端点 6.67 wt% C。[Iowa State 讲义第 29 页](https://faculty.sites.iastate.edu/tec/files/inline-files/L19%20-%20Phase%20Equilibria%205.pdf#page=29)标注的渗碳体端点为 6.70 wt% C，读图时应留意两套坐标的差别。高碳端采用 1252 °C 的亚稳估值，另有 1227 °C 的评估。Okamoto 表 1 含原子百分比，若需比较应先统一成分基准。详见[原始定义](../dist/science.js)与[相图说明](PHASE-PRAXIS.md)。
3. `data` 指已有的第三方实验数据集，`paper` 指研究论文。仅在已收录的单条实验曲线内部插值。保留 CC BY 4.0 归属、重采样说明和未通过的留出验证。任何算例的可调参数均不能填补记录之外的实验点。见[数据规范](DATA-POLICY.md)。
4. 一个资料可在线阅读，不意味着图文可随软件再分发。书目中的 CC BY-NC-SA、CC BY-NC 等条目只链接来源。不得把这些资源的文字或图像视为项目 MIT 或 AGPL 授权的一部分。各路径和依赖见[许可说明](../LICENSING.md)。

## English

The merged bibliography contains factual metadata, supported claims and explicit scope limits. It records chapters and pages where verified. Missing values remain null. An open link does not confer redistribution rights. The Zenodo deposit records a dataset creator separately from the paper authors. Existing MC-2-2 observations retain their CC BY 4.0 attribution and sampling history. The adjustable plots in the academic chapters contain worked examples, independent of measured records. Only public descriptions and catalogue metadata are used for restricted standards and handbook chapters. See [the academic handbook](ACADEMIC-HANDBOOK.md) for export and review instructions.

## 工程教材引文

[工程课程](THALASSA.md)各节将来源与适用结论相连。出处包括署名、年份、版次、链接、可用的 DOI、范围和权利说明。官方目录只能核实标准身份和状态。合同采用的版本应单独确认，不把 ISO GPS、GB/T 与 ASME 的标注约定相互套用。见[计量](INTERCHANGEABILITY.md)和[制图](ENGINEERING-DRAWING.md)。实测数据引文和保留项见[数据规范](DATA-POLICY.md)。算法资料与对应验证见[有限元](FINITE-ELEMENTS.md)和[流体](HYDRODYNAMICS.md)。
