# 实验数据的来源与用法

[目录](../dist/dataset-registry.json)有十个视图。按中英文名称、材料、工况、温度或来源缩小范围。对照时先检查坐标、试样和单位是否可比。原表按行查看，图上选点会回到表内。送入实验台时一次取一个试样、温区、方位或冷速。表内的空缺表示未知，未报告的成分、设备或不确定度不能按零处理。

| 视图与材料 | 观测、处理及证据边界 |
| --- | --- |
| [拉伸 · IN625](https://doi.org/10.18434/mds2-2588) | NIST AM Bench v1.1.1，X 扫描，0°，0.001 s⁻¹。MTS 858 的 0-X.01-1 全部 12 848 行四列。按原次序保存机器读数，换算见[拉伸实验](LABORATORY.md)。 |
| [冲击 · SA533B-1](https://doi.org/10.24435/materialscloud:gh-za) | 未辐照 V 缺口试样，取 Lee 等汇编所引 [Server 等](https://doi.org/10.2172/6609271) 的 L、T 两条曲线。Charpy Data 第 3–31 行共 29 个点。上平台能量和转变温度为曲线级汇总，不能按行重复统计。 |
| [疲劳与腐蚀 · S460NL](https://doi.org/10.5281/zenodo.15862656) | 同一个来源分为 Pure、暴露六天两个视图。保留失效循环数、最大应力与应力幅。[冻结计划](CALIBRATION.md)说明截止条件和留出。不能估计腐蚀的独立因果效应。 |
| [高温 · P92](https://doi.org/10.5281/zenodo.7198219) | 已核对条目，未取得原表。只供查找和自行导入。应变控制的蠕变疲劳与恒载断裂试验需分开。核对温度、保载、单位及中止条件后再作图。 |
| [连续冷却 · Grade 3](https://doi.org/10.5281/zenodo.3628209) | 分冷速读取第一次向下穿越指定温度的长度记录。含热收缩及转变贡献，不能直接画出完整 CCT 相界。 |
| [等温 · MC-2-2](https://doi.org/10.5281/zenodo.15487157) | 425–530 °C 分温度重放原始动力学，不拼接为单条曲线，不插值生成 TTT 相界。 |
| [热膨胀 · NBS 表 3](https://nvlpubs.nist.gov/nistpubs/ScientificPapers/nbsscientificpaper433vol17p611_A2b.pdf#page=6) | 1922 年原刊第 616 页。逐温区加热系数配温区中点。S551 在 500–600 °C 的图像读数为 16.5，使用原版图像核对文字层。 |
| [硬度 · 316L](https://doi.org/10.5281/zenodo.19813205) | HV 1，按组核查平均压痕对角线与表列硬度。不能据一个平均值推断两条对角线的重复性。 |
| [金相 · UHCS](https://doi.org/10.1007/s40192-017-0097-0) | 在[金相实验室](METALLOGRAPHY.md)自行导入获准使用的原图。镜像再分发授权未确认，仅列引文、标尺核查和获取说明。 |

## 从原件重建

使用目录中的 download 或原始库记录取得相应文件。在源码根目录运行以下命令。Python 3.11+，工作簿另需 openpyxl。提取器核对输入及选行，重建后可逐字节比较 dist 中同名文件。源文件名、SHA-256、嵌套成员、筛选和署名见目录及[数据规范](DATA-POLICY.md)。

    python scripts/empiria_data.py nist.zip nist-tension.json
    python scripts/charpy_data.py Charpy_Impact_Test_Dataset.xlsx charpy-data.json

独立下载的 CSV 带来源，导入其他软件时先核对表头。目录的 redistribute 标识只覆盖本应用列出的摘录和转换，不授予使用第三方原始档案、照片或论文插图的权利。查阅[许可原文和改动记录](../LICENSING.md)。
