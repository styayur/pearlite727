# 复现实验与安全分享

## 一份可以重算的项目

在研究实验室中按 Ctrl / ⌘ + S 保存。在「项目」填写问题、假设、文献、许可和局限。点[试样](CONSOLIDATION.md)在一个项目中选择多个试样、实验记录与分析分支。每个试样的各类实验可独立切换。项目分支保留父项目 ID。复制得到独立副本。从工件进入时只传入工件副本。版本和现场隔离见[存档说明](SAVE-MIGRATION.md)。

1. 导出前写明原始单位、仪器、样本及排除理由。需要重做表格和金相时，选择原始数据、元数据、标注三项。按需附加当前首幅可见画布 PNG。另用各实验的报告出口保留表格、图形和排版。
2. 四个选项默认全关。精简包仍可能含实验参数、几何、缸径、场值、结果、摘要和身份编号。照片可能含 EXIF，画布、文件名、行标题、标注或备注也可透露身份。分享前请逐项检查并确认有权分享。把完整备份与可公开的副本分别保存。
3. 在全新浏览器配置打开同版 research.html，选「项目」导入 ZIP。进入对应实验重新计算，对照项目摘要、单位、模型版本、图表和逐项结果。缺原表或标注时，查看省略记录，必要时按摘要重新关联照片。保留结果不能代替重算。
4. 从数据目录导出数据集 BibTeX 或 RIS，从项目窗口另取软件引文。建议同时列作者、年份、题名、来源 DOI、试样或行号、版本、改动和许可。引用软件时标出 Pearlite727 v0.16.1 Consolidation、实验模型版本与发行链接。私有项目请用经授权的编号或归档地址。

## 文件约定

ZIP 为 empiria-zip/2，项目为 pearlite-project/2。兼容旧版 /1。specimens 中的实验由记录键指向 manifest.records。当前试样的活动实验保留 personal、metal 等原键，其余记录增加数字后缀。单试样导出不含项目级自由笔记和文献栏。manifest.json 记录软件与数据版本、项目与实验 ID、时间、来源、许可、分级、模型、文件关联及省略项。models/versions.json 可独立核对。processed/ 保存重放所需的设置与处理历史，含适用的物理单位、边界或随机种子。data/ 选择性保存解析后的原表与原图。results/ 存结果摘要，详细状态见 processed/。figures/view.png 为可选画布。references/sources.txt、report.md 和 README.md 给出引文、方法与重开说明。

导入器检查目录、容量、CRC、SHA256SUMS、记录结构及模型兼容性。对宣称来自目录的原表再逐行核对。SHA-256 检查一致性，不证明发送人身份、数据真实性或再分发许可。未知版本会被拒绝。请只用有来源的副本，保留损坏包供排查。导入过程不执行包中代码。

## 独立算术复核

使用发行源码 ZIP。建议在独立环境运行 Python 3.11 以上版本。参考脚本使用标准库，无浏览器导出时部分脚本调用 Node.js 22.12+ 提供被比较的结果。在源码根目录执行。将示例名称换为本次导出文件，只有受信任的包才应解压。

    python -I scripts/personal_reference.py --figure comparison.svg
    python -I scripts/personal_reference.py personal-report.json
    python -I scripts/calibration_reference.py calibration.json
    python -I scripts/calibration_reference.py --project experiment.zip replay.json
    python -I scripts/fields_reference.py fields.json --state processed/fields.json
    python -I scripts/metal_reference.py experiment.zip --out geometry.json

把网页标定结果按 validation-thermal.json 和 validation-fatigue.json 放在同一目录，也可用 --browser 传该目录。参考脚本默认使用当前试样的活动实验。请在导出前先打开需要复算的记录。两种对照都从同版观测重新分组和拟合。个人报告支持重复测量和有有效拟合的拉伸。金相几何需要标注，场实验需提供已解压的状态，具体计算量和容差见各实验说明。

Jupyter 环境安装 ipykernel 和 IPython，依次执行 scripts 下的 personal_reference.ipynb、calibration_reference.ipynb、fields_reference.ipynb、metal_reference.ipynb。默认示例提供输入、计算、对照图及偏差。相同数据的另一种实现只能核查算术、分组和单位。独立试样或独立实验室的实验验证另有要求，见[冻结计划](CALIBRATION.md)。
