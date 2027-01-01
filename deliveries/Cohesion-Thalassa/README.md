# Pearlite727 · 双版发行与复验

[进入工程课程](https://styayur.github.io/pearlite727/thalassa.html#courses) · [完整中文报告](dual-release-summary.zh-CN.md) · [离线交互报告](dual-release-summary.zh-CN.html) · [工程示例包](engineering-examples.zip) · [独立复算方法](reproduce.zh-CN.md)

这里记录了 2027 年 1 月 1 日 UTC 两次正式发布后的核验结果。v0.18.0 接任 Latest。两次均完成发布、按提交部署、回下载、源码复建和匿名生产站核对。完整报告第 33 节说明设备、数据和工程适用范围。

| 版本 | 合并 | 代码 | 正式附件 | 验收报告 | 公开证据选集 |
|---|---|---|---|---|---|
| Cohesion | [#50](https://github.com/styayur/pearlite727/pull/50) | [471616c](https://github.com/styayur/pearlite727/commit/471616c3b9e4d80eed8f6dfc814d60e25763cd8f) | [v0.17.1](https://github.com/styayur/pearlite727/releases/tag/v0.17.1) | [Markdown](Cohesion-v0.17.1.zh-CN.md) · [HTML](Cohesion-v0.17.1.zh-CN.html) | [下载 ZIP](Cohesion-v0.17.1-public.zip) |
| Thalassa | [#51](https://github.com/styayur/pearlite727/pull/51) | [df7358a](https://github.com/styayur/pearlite727/commit/df7358ae36dcae67dd27c303acb5c3de8b15088e) | [v0.18.0](https://github.com/styayur/pearlite727/releases/tag/v0.18.0) | [Markdown](Thalassa-v0.18.0.zh-CN.md) · [HTML 总卷](dual-release-summary.zh-CN.html) | [下载 ZIP](Thalassa-v0.18.0-public.zip) |

## 从一次冷装合格的轴开始

[打开两次制造](https://styayur.github.io/pearlite727/thalassa.html#voyage)。第一轮直径间隙 0.018 mm，升温后转为过盈。第二轮重新加工，间隙改为 0.075 mm，中座抬高 0.020 mm。热态间隙 0.0450135 mm，三支反力均为正。读图时请区分单独给定载荷的冷态油膜和按轴系反力计算的热态油膜。两轮均保留工程复核要求。

![正式离线包中的第二根传动轴，右侧列出取料、热处理、测量、分析和改制的十个节点](voyage.png)

[示例使用说明](engineering-examples.zh-CN.md)包括 A3/A4 图纸、互换性练习、六类有限元演算、两套工件、船机、泵管、故障调查、真实观测对照与 Jupyter 笔记本。螺旋桨观测感谢 SVA Potsdam，U. H. Barkmann，[Report 3752](https://www.sva-potsdam.de/wp-content/uploads/2016/04/SVA_report_3752.pdf)，2011，第 2.7、2.11 页。同一设施的跨转速数据只支持有限范围内的比较。故障调查为合成教学案例，无实船放行结论。

## 怎样核验

选择 HTML 或 ZIP 文件后使用 GitHub 的 **Download raw file**。HTML 保存后用浏览器打开，图和数据已内嵌。公开选集含发布收据、逐路径散列、模型矩阵、验证读数和部分复核脚本。解压后在每个目录运行 `sha256sum -c SHA256SUMS`。使用公开数据包内的脚本前请先核读内容。

[本目录校验清单](SHA256SUMS)适用于此处公开的文件。完整原始证据另交付给项目所有者，含各轮日志、截图、修复前后记录和回下载文件。历史报告中的相对路径以相应完整证据包为根目录。

| 完整归档 | SHA-256 |
|---|---|
| Cohesion-v0.17.1/evidence.zip | `4d1e08346ae9d6566a4a31026d6a2affe237d4c896da6dfc24d304da6becfee3` |
| Thalassa-v0.18.0/evidence.zip | `b975d9eb8d536070b0b1abeac10c963f9f580bdaa49cd06594de24b868a6bb76` |

本目录独立于正式发行附件。要复建某个版本，请从该版本正式源码包或上表中的对应提交开始。

## 发布后读者附注

在两次正式部署后核对了 [文档 PR #52](https://github.com/styayur/pearlite727/pull/52) 涉及的三处表述。以下说明依据 v0.18.0 代码和工程输出。归档中的历史说明保持原样。

- [F3 曲轴疲劳](https://github.com/styayur/pearlite727/blob/v0.18.0/dist/t-cases.js#L38-L48) 使用峰值应力。基准输入 180 MPa、裂纹尺度 1.6 mm、几何系数 1.35，所得张开型应力强度因子为 17.2283 MPa√m。求循环范围 ΔK 还需最小应力。不能仅由该值推算剩余寿命。
- 复现实验应列出实际使用的版本、模型和发行链接。旧工程以归档清单为准，本报告所附工程示例使用 v0.18.0。
- 应用整体按 AGPL-3.0-only 许可。单文件使用须核对 [licensing.json](https://github.com/styayur/pearlite727/blob/v0.18.0/licensing.json) 的路径规则。`retainedMIT` 明列的教材和书目文件保留 MIT 条款。原始观测另遵守数据提供方的条件。该说明不改变任何授权。
