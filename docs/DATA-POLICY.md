# 数据与模型规范

本文规定 PearLite727 中每个数值、曲线和三维模型应怎样被理解、引用、修改和扩展。它是项目内容正确性的一部分。

## 1. 数据身份

| 身份 | 含义 | 对界面的要求 |
| --- | --- | --- |
| `illustrative` / 教学示意 | 为说明机制而选定的参数、几何和时间 | 显示示意身份；公开假设、参数和非实际尺度；不能称实测 |
| `reference` / 资料参考 | 出版物、生产商等给出的事实、典型值、范围或下限 | 显示来源、材料状态、条件与数值类型；不能称本项目测量 |
| `measured` / 实验实测 | 可追溯的实际试验记录 | 保存试样、方法、条件、批次与不确定度；本版没有自有实测数据 |
| `calibrated-model` / 标定模型 | 在限定范围内用实验确定参数并验证过的模型 | 公开数据、拟合/验证范围、误差与版本；本版凝固模型不属于此类 |

源码中的 `approximate: true`、`calculationBasis: 'mass'`、`supported` 与 `fractionsIndeterminate` 也是科学含义，不应由界面丢弃。后续可统一命名，但不能在迁移中改变原意。

## 2. 当前数据包

### 2.1 Fe–Fe₃C 教学相图

位置：`dist/science.js`；ID：`fe-fe3c-teaching-v1`。

适用范围为常压、二元 Fe–Fe₃C 亚稳体系、碳质量百分比 0–6.67 wt%C、20–1600°C 中**已明确支持的区域**。相界曲线替换为分段直线，因此返回值不是高精度热力学评估。

| 参数 | 本版口径 |
| --- | --- |
| 共析 | 727°C；γ 0.76 wt%C → α 0.022 wt%C + Fe₃C 6.67 wt%C |
| 共晶 | 1147°C；液相4.30 wt%C → γ 2.14 wt%C + Fe₃C 6.67 wt%C |
| 包晶 | 1493°C；液相0.53 wt%C + δ 0.09 wt%C → γ 0.16 wt%C |
| 纯铁参考转变温度 | 熔化1538°C，γ/δ 1394°C，α/γ 912°C；约770°C为居里磁转变 |
| α 在室温的溶碳量 | 教学近似0.008 wt%C；到727°C之间线性插值不代表精确溶解度规律 |

Fe₃C 的 6.67 wt%C 是传统舍入口径，不是按最新原子量计算的高精度结果。其他教材出现的 0.77/0.80、2.11、6.70 等需作为**另一个完整数据集**处理。

相图主要参考：

- Speer & Gaster，*Austenitizing in Steels*，ASM Handbook 4A，作者公开章节：[PDF](https://wpfiles.mines.edu/wp-content/uploads/aspprc/ResearchMaterials/Publications/566-Speer.pdf)。
- Cambridge，*Engineering Materials* 教学材料：[PDF](https://www.phase-trans.msm.cam.ac.uk/2022/EMS523U_book.pdf)。
- Iowa State，*Phase Equilibria 5*：[PDF](https://faculty.sites.iastate.edu/tec/files/inline-files/L19%20-%20Phase%20Equilibria%205.pdf)。
- Cambridge，Rees 博士论文第一部分、纯铁同素异构讨论：[PDF](https://www.phase-trans.msm.cam.ac.uk/2007/Rees/Pt1.pdf)。
- 渗碳体结构参考：[Cambridge cementite](https://www.phase-trans.msm.cam.ac.uk/2003/Lattices/cementite.html)。

`slowCooled()` 仅定量给出钢理想缓冷到727°C刚下方的组织比例。铸铁低温组织及高碳侧部分液相边界未定量覆盖。恰在不变反应温度时，相比例取决于焓或转变进度；用 `null` 表示未定，不能替换成0、平均分或猜测值。

### 2.2 晶胞和组织图形

位置：`dist/data.js` 的 `LATTICES` 与三维渲染代码。

原子球、颜色、位移和晶格尺寸按教学可读性选择。BCC/FCC 使用常规立方单元，HCP 使用常规六棱柱单元，因此等效原子数分别为2、4、6；不能把常规HCP单元与最小原胞混淆。当前 Fe₃C 图只说明3:1原子数比，未恢复正交晶体结构。多相组织显示体积不能直接解释为质量分数或真实三维金相。

晶体结构教学参考：[Iowa State Crystal Structures](https://faculty.sites.iastate.edu/tec/files/inline-files/L5%20-%20Crystal%20Structures%203.pdf)。三维图形由项目原创代码生成，不分发来源中的插图。

### 2.3 凝固实验

位置：`dist/thermal.js`；ID：`pearlite727-thermal-illustrative-1`。

只借用约1538°C作为纯铁熔点参考，来源为 [Royal Society of Chemistry：Iron](https://periodic-table.rsc.org/element/26/iron)。潜热当量、生长率、形核阈值分布、激活速率、换热参数及环境温度均为**教学设定**。引用 NIST 和 MOOSE 是用于数据方法和进一步学习，不表示使用了其数据进行标定，也不表示运行了 MOOSE。

| 输出/输入 | 单位与限制 |
| --- | --- |
| 温度 `T` | °C；温标有意义，过程数值未标定 |
| 时间 `t` | τ，归一化模型时间，不是秒 |
| `cooling` | 0.25–4，无量纲散热强度，不是K/s或设备功率 |
| 过冷度 | K，熔点参考与开始形核温度的差 |
| `solidFraction` | 0–1，均匀温度/理想化模型中的固相比例 |
| `characteristicGrainSize` | 相对长度 N^(-1/3)，不是微米或实际粒径测量 |
| 能量账本 | 归一化热容×K，不是已标定焦耳 |

热量账本为 `H = T - L*fs`；模型各步满足初始焓 = 当前焓 + 累计散热。孕育仅示意增加有效异质形核位置和降低激活阈值。机械振动、超声、电磁搅拌不产生量化增益；接口提供未实现说明。

参数扫描给出模型实验结果。即使曲线外观平滑，也不能据此声明通用于所有金属。重复运行应保留随机种子；需要统计性结论时使用多种子并记录分布。

### 2.4 C45 参考材料

位置：`dist/data.js` 的 `MATERIALS`。

来源：[Ovako C45](https://steelnavigator.ovako.com/steel-grades/c45/)；资料修订日期2025-01-30，项目读取日期2026-11-30。选用 **047A**，碳含量资料范围0.46–0.50%；统一演示名义直径20 mm圆棒。

| 状态 | 资料尺寸区间 | 屈服下限 | 抗拉 | 伸长率 | 硬度 |
| --- | --- | --- | --- | --- | --- |
| +N 正火 | 10 < d < 50 mm | 300 MPa | 630 MPa，典型值 | 16% | 190 HB，典型值 |
| +QT 淬火回火 | 10 < d < 40 mm | 370 MPa | 690–770 MPa，资料范围 | 14% | 210–240 HB，资料范围 |

这两行处于包含20 mm的不同资料区间，**不是同一炉次控制变量实验**。弹性模量210 GPa、密度7800 kg/m³也属于参考值，不表示所有C45状态与温度均精确相同。当前 +QT 资料行没有给出完整回火温度与保温时间；不能补写成确定配方。

模型的线弹性响应只能说明指定模量下的应力—应变关系。显示变形可以为可读性放大，但必须说明；超出弹性范围不继续外推为真实塑性曲线或断裂。资料中的抗拉强度、伸长率不够恢复完整应力—应变曲线。

## 3. 单位与层级

1. 成分中的 `wt%` 为质量百分比，`at%` 为原子百分比，二者不能混用。增加成分输入时保存基准并显式转换。
2. 杠杆定律（用成分守恒求两相比例）在质量百分比轴上给出质量分数。体积分数需要各相密度，不能直接把数值搬到三维体积。
3. 温差K与°C的数值间隔相同；绝对温度的辐射或指数公式必须转换为K。
4. MPa、GPa和Pa明确转换；HB/HV/HRC是不同硬度标尺，不能直接共用轴或相加。
5. 相、组织、晶粒、枝晶臂间距和片层间距分别建字段。一个量缺失时，不得拿另一个量顶替。
6. 未知、未覆盖、不适用、正在转变导致未定、输入无效必须能够区分。

## 4. 新增资料记录

建议每个数据条目至少保存如下字段；这是扩展约定，尚不是已实现的通用导入器：

```json
{
  "id": "provider-grade-condition-property-version",
  "property": "yieldStrength",
  "value": null,
  "range": null,
  "unit": "MPa",
  "valueKind": "minimum|typical|range|measured",
  "evidenceLevel": "reference",
  "compositionId": "explicit-grade-variant",
  "condition": "heat-treatment-and-processing-state",
  "temperatureK": null,
  "specimen": { "geometry": null, "dimensionRangeMm": null, "direction": null },
  "testMethod": null,
  "uncertainty": null,
  "source": {
    "title": null,
    "institution": null,
    "url": null,
    "doi": null,
    "revisionDate": null,
    "accessedDate": null,
    "location": null,
    "license": null
  },
  "validity": null
}
```

不要为了填满字段编造未知信息。对数值模型额外保存 `modelVersion`、参数、假设、标定数据、适用范围和验证误差。导入时校验数据结构、单位、上下限与成分总量；不能执行数据中携带的脚本。

## 5. 开源与再分发

原创代码采用根目录 MIT 许可。Three.js 和 OrbitControls 保留 `dist/vendor/THREE-LICENSE.txt`。本版没有复制第三方照片、显微图或教材插图；资料页使用原创摘要、选定事实值和出处链接。

外部论文、图片、CIF、实验数据库、热力学TDB（热力学数据库文件）及模型代码分别核查权利。一个求解器采用MIT/GPL，不代表其读取的数据库也采用同一许可。引用或能公开下载，不等于可把整库/整文打包再分发。

新增资产时记录原始出处、作者、许可、修改说明及许可文件。只保存链接的来源也保留检索日期；不要在项目MIT声明下重新声明第三方所有权。

## 6. 修改与发布前检查

- 改常量或公式：更新数据集/模型版本，并重跑相关守恒与边界测试。
- 改材料行：核对原始状态、尺寸、单位和典型值/下限身份；修改依赖它的任务判定。
- 改三维表现：检查是否错误暗示真实体积分数、真实尺度或不存在的物理过程。
- 改曲线：检查横纵轴单位、时间/状态联动、插值规则和实测/模拟身份。
- 导出：包含输入、版本、来源、单位、随机种子及限制，避免脱离页面后丢失解释。
- 发布说明：分别报告数值测试、浏览器/设备验收、资料审校和未实现项，不把任一项替代其他项。
