# Pearlite727 · Thalassa 工程示例

本目录来自 [v0.18.0](https://github.com/styayur/pearlite727/releases/tag/v0.18.0) 正式 Web 包离线操作与线上有限元导出。使用前核验 SHA256SUMS 并备份已有工程。启动方法见发行附件 RUN.txt。以下以 thalassa.html 表示在线或本机工程入口。

1. 打开 [综合任务](https://styayur.github.io/pearlite727/thalassa.html#voyage)，在工程菜单选择导入，预览后接收 `Thalassa.zip`。工程含 22 条实验记录。把 `workshop.zip` 交给制造工坊可继续加工副本。`voyage.json` 逐步记录两根轴和两件轴套的身份、质量与结果，`evidence.json` 保留两条各十步的历史。先检查热态间隙，再看中间支座反力。热态间隙为负时，不应把独立冷态油膜结果当成热态承载能力。
2. 打开 [互换性](https://styayur.github.io/pearlite727/thalassa.html#fits) 和 [制图](https://styayur.github.io/pearlite727/thalassa.html#drawing)，用 `drawing` 内的两件工程、A3/A4 图样和 19 题练习。SVG 是矢量图，DXF 用于交换图线，PDF 用于核对纸面。将 two-parts.zip 从制图页导入。要继续车削，可把其中的 workshop.zip 交给 Technē，再送出副本。计量值和尺寸段只用于本例。
3. 在 [有限元](https://styayur.github.io/pearlite727/thalassa.html#fem/bar) 导入 `mechanics/FEM.zip`。六条结果按杆、梁、平板、厚壁筒、导热和模态排列。改变约束和网格，另存比较结果。`FEM.json` 记录触屏视口重开检查。
4. 在 [船机实验](https://styayur.github.io/pearlite727/thalassa.html#shaft) 查看 `marine/experiment.zip`。`marine/result.json` 保存轴承、支座、柴油机运动、阀门节流和推进的 S15–S21 观测值。用 [调查入口](https://styayur.github.io/pearlite727/thalassa.html#failure/F1) 对照 `failure` 的八份合成案卷。JSON 为报告，不能代替可恢复的 ZIP。
5. 在 [证据](https://styayur.github.io/pearlite727/thalassa.html#evidence) 导入 `observations.csv`，选扭矩系数 KQ，无量纲单位 1。`pairs.json` 保留观测与预测。J 为进速系数，报告原列 10KQ 已除以 10。数据感谢 SVA Potsdam，U. H. Barkmann，[Report 3752](https://www.sva-potsdam.de/wp-content/uploads/2016/04/SVA_report_3752.pdf)，2011，第 2.7、2.11 页。[使用说明](https://www.sva-potsdam.de/en/potsdam-propeller-test-case-pptc/)。同一试验设施跨转速插值只验证本例的关系。未打包外部文献或标准全文。其余生成工程均是教学现场。
6. 核读脚本后在本目录运行 `python -I replay.py`，或在 Jupyter 中运行 `replay.ipynb`。工程与记录必须保持在同一目录。对照 `reference.log` 和已执行的 `executed.ipynb`。独立复算 34 项，18 条仅保留快照。数值验证与完整传感器试验的证据等级不同。仅运行来源可信并已检查的脚本。

软件与示例中的程序按仓库 [许可说明](https://github.com/styayur/pearlite727/blob/v0.18.0/LICENSING.md) 使用。归档摘要只校验传输完整性。案例均不构成工程放行意见。
