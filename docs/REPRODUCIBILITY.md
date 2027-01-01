# 复现实验与安全分享

## 复算制造工程

在[工坊](TECHNE.md)的工件库导出工程。ZIP 中 `manifest.json` 记录软件、模型、工程 ID 和序号。`project.json` 包含图纸、草图、实物、材料、工况、种子、操作快照、测量、装配、任务和经允许附带的研究记录。`report.json` 提供易读摘录和单位。SHA256SUMS 可查传输损坏，不能证明发布者身份。检查来源和附件权限之后再共享，工程包保存完整工作状态。

仅对自行生成或审阅过的副本，在独立目录展开后执行 `python reference.py` 或运行 `reference.ipynb`。两者用辛普森法重算简单回转截面质量，跳过超出该假设的特征并单独核对质量账。浏览器导入只读取数据。对不明来源工程首选仓库自带的验证程序。

从新工程开始，按顺序对 M1 至 M6 各执行一次故障和默认重制，再导出 `complete.zip`。从源码根目录执行以下命令，输出写到自行指定的位置。

    python -I scripts/tech_validation.py complete.zip checks.json
    python -I scripts/tech_measure_validate.py metrology.json --project complete.zip
    python scripts/tech_process_check.py
    python scripts/tech_geometry_validation.py
    python scripts/tech_external.py mill.zip external.json

第一项用高斯积分和解析特例复算工程量，并以绝热边界余弦模态的单元积分检查扩散。Node 只输出被测差分场。外部证据需本机提供与脚本 SHA 匹配的原始数据及 SciPy。对任意工况可先检查附带的示例和计量复算，默认任务断言只适用于上述固定次序。Jupyter 在脚本所在目录执行 `scripts/*_reference.ipynb`，保留源码树和本地测试向量。

工坊发出模拟截面、工艺与工件副本。回传默认含试样与实验标识、读数摘要、备注和来源。选择完整研究 ZIP 后也会包含原表、图片、元数据和标注。关闭链接前请保存两边的工程。用户照片仅标记用户导入，实测性质需自行核对。模拟截面有不可当作真实标尺的标记。

## 一份可以重算的项目

在研究实验室中按 Ctrl / ⌘ + S 保存。在「项目」填写问题、假设、文献、许可和局限。点[试样](CONSOLIDATION.md)在一个项目中选择多个试样、实验记录与分析分支。每个试样的各类实验可独立切换。项目分支保留父项目 ID。复制得到独立副本。从工件进入时只传入工件副本。版本和现场隔离见[存档说明](SAVE-MIGRATION.md)。

1. 导出前写明原始单位、仪器、样本及排除理由。需要重做表格和金相时，选择原始数据、元数据、标注三项。按需附加当前首幅可见画布 PNG。另用各实验的报告出口保留表格、图形和排版。
2. 四个选项默认全关。精简包仍可能含实验参数、几何、缸径、场值、结果、摘要和身份编号。照片可能含 EXIF，画布、文件名、行标题、标注或备注也可透露身份。分享前请逐项检查并确认有权分享。把完整备份与可公开的副本分别保存。
3. 在全新浏览器配置打开同版 research.html，选「项目」导入 ZIP。进入对应实验重新计算，对照项目摘要、单位、模型版本、图表和逐项结果。缺原表或标注时，查看省略记录，必要时按摘要重新关联照片。保留结果不能代替重算。
4. 从数据目录导出数据集 BibTeX 或 RIS，从项目窗口另取软件引文。建议同时列作者、年份、题名、来源 DOI、试样或行号、版本、改动和许可。引用软件时列出实际使用的 Pearlite727 版本、实验模型版本和对应的发行链接。复查旧项目时，请先核对 manifest.json 中记录的版本。私有项目请用经授权的编号或归档地址。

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

## 独立复算课程工程

[综合任务](THALASSA.md)完成后选择「工程 → 记录本次计算」，再导出 ZIP。解压到空目录，核查 SHA256SUMS。只运行来自可信源码、已检查的程序。在同一目录用 `python -I replay.py`，或用 Python 3 内核执行 replay.ipynb。保留 records.json 和 workshop.zip 的相对位置。脚本不用网络或 JavaScript，独立检查质量账、分段柔度、反力、热膨胀、短轴承平衡，以及已保存的电荷和实测误差。其他站只列快照。整套有限元与船机对照程序和各自的 Notebook 在源码包 scripts 目录中。

从零生成示例见[验证脚本](VALIDATION.md)。其中 drawing 目录含图纸及工件，voyage 目录有 F1 到 F8、CSV、两版传动轴、工坊包和课程工程。浏览器生成的身份与时间应当不同，请比较工况、残差、几何和关联关系。
