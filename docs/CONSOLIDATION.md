# Consolidation · 三个试样在同一个项目里

## 与 Technē 共用试样记录

v0.16.1 的独立研究工作流仍可直接使用。v0.17.0 从[工坊](TECHNE.md)送来的有标记模拟截面会进入新的研究窗口。实测照片和模拟截面在对照图例中分别标明来源。若要回传结果，请保持原工坊窗口打开，并在原试样编号下确认。整批表格导入后试样身份保留。导出当前研究项目与保存工坊工程是两个独立操作。

[打开研究实验室](https://styayur.github.io/pearlite727/research.html#personal)。如果这是唯一一份旧项目，请先在原版中勾选原始表格、元数据和标注并导出完整 ZIP。升级后的项目仍只保存在本机当前浏览器的同一来源。

## 比较热处理前后的两组读数

1. 点工作区上方「试样 · S01」，填写编号 A、处理状态、标签和进度，按「保存信息」。在实验台预览第一份表，确认列名、仪器、单位和有效范围。换表导入会保留上一份。每次导入用户表格都会有独立记录。
2. 选择「新建试样」，记录实际试样 B 的处理状态，再添加它自己的表或照片。比较不同实物应分别录入。若只想检验同一表的两种分析方法，请在「实验记录」展开原记录，选「分析分支」后再调整剔除、单位或拟合范围。分支的两份结果共享来源，不能当作独立重复。
3. 选择「对照」，从 A、B 选择器各取一条记录。先读试样、处理、模型、输入来源和单位，再看数值。不同观测量只并列展示。没有原表时请按摘要查找源文件。金相比例是蒙版像素比例，不能据此认定相种类或体积分数。
4. 继续添加第三个试样。在「试样」按编号、标签、状态或热处理筛选。录错归属时到「实验记录」展开目标实验，选择目标试样后移动。记录 ID 与处理步骤跟随原实验。需要重做一整套工艺对照时，试样分支保留父项，复制建立独立项。
5. 在「项目」填写问题、方法与结论。每个实验保留自己的分析，个人实验报告附在相应的表格中。按 Ctrl / ⌘ + S 保存，关页后从「项目」打开浏览器记录。选择整个项目或单个试样导出。换一个全新的浏览器配置导入完整包，依次重放，核对单位、图像摘要、读数与标注。

## 多表和多图

批量导入先选试样，再展开「批量导入表格」。批量仅用于同类简单表格的描述性初检，采用首工作表、UTF-8 和小数点。选择首两列含有效读数的列，或以行号配合单列。检查预期的物理量与 Y 轴一致。拉伸等专用模型应逐表复核，取样方式、标距、横截面和通道必须另行确认。遇到非法文件时整批撤回。取消在文件读取或检查点生效。

在「数字金相」选择多张有权使用的照片。每组实验最多 24 个视场，超过时可以另建实验。原图哈希用于核对文件身份。同一视场下用多个处理步骤，另做方案先分支。缺少原图但保留了标注与原图摘要时，可以按原文件重新关联。

## 容量、冲突和分享

单项目最多 120 个试样、总计 120 项实验，序列化后上限 64 MiB。浏览器空间估算会变动，保存还需要轮换上一份快照。图像编码、复制和分支都会占空间。并发修改、空间不足或损坏会显示错误。保持原窗口，另存实验包或恢复上一份为副本。导出精简包仍会保留模型输入、数值结果和标识符。勾选原表会包含表头和图片原始字节，照片可能带 EXIF。只分享自己有权分发且已核查内容的副本。

[迁移与回退](SAVE-MIGRATION.md) · [字段、复算与省略项](REPRODUCIBILITY.md) · [实验与科学限制](EMPIRIA.md) · [回归测试](VALIDATION.md)

## English quick start

Open **Specimen** above the lab. Set the ID, treatment and tags, then save details. Add a different specimen for each physical sample. For alternative analyses of the same data, open **Experiments**, expand a record and select **Branch analysis**. Branches are related observations. Do not count them as independent repeats. **Compare** places two records side by side with their units and origins. Confirm the mappings before interpreting results. **Project** saves locally and exports either all specimens or a single one. For full replay, include raw tables, processing steps and photos, names and metadata, and image annotations and layers. A single-specimen ZIP omits project notes and references. Review identifiers, headers, photo metadata and redistribution rights before sharing.
