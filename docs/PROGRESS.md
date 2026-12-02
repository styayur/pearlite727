# v0.4.0 塑变交接 · 2026-12-02

研发基于 v0.3.1 正式提交 `e48060fed6ef339f2f543698c0ad1dfd585ddfe6` 及交接提交 `530fcea9d51f985ac07aa8d7e8937ed2933ac866`，保留既有维护工作流。v0.4.0 已于 2026-12-02 正式发布，标签、Release、Pages 和网页包均指向 `44947eab9204c62520c4cc6386dba7998d21cabc`。[正式发行及四个附件](https://github.com/styayur/pearlite727/releases/tag/v0.4.0) · [在线试玩](https://styayur.github.io/pearlite727/)

- 实现通过 [PR #4](https://github.com/styayur/pearlite727/pull/4) 合入，线上验收修正通过 [PR #5](https://github.com/styayur/pearlite727/pull/5) 合入。[PR CI](https://github.com/styayur/pearlite727/actions/runs/46916189817)、[标签 CI](https://github.com/styayur/pearlite727/actions/runs/46917306917) 与 [Pages 构建部署](https://github.com/styayur/pearlite727/actions/runs/46916443781) 均成功。Pages 核验同一 `expected_sha`，运行 87 组测试和正式构建。Release 为正式发行，`draft=false`、`prerelease=false`。
- 最终线上 `version.json` 为 `version=0.4.0`、上述提交和 `modified=false`。Chrome 完整路径再次通过连续压扁、多方向加工、两次弯折、再拿持、碰障落稳、剖视、切分、保存刷新、材料及淬火对照、教程深链接刷新和 390 × 844 触屏操作，页面脚本错误与失败资源均为零。验收脚本补齐先移开工具及真正拿持成功的断言，首次线上复跑发现的脚本问题和处理记录见 VALIDATION.md。
- 网页包全部 46 个文件与 Pages 逐字节一致。源码 ZIP 解压重建得到相同网页 ZIP。网页 ZIP、源码 ZIP、RUN.txt 和 SHA256SUMS 四个正式附件均已回下载并与本地发布文件逐字节核对，清单中三项 SHA-256 全部一致。网页 ZIP 的 SHA-256 为 `1129c07325ee29bac95ca12a6a75d7e5d769bbb26665ed0098483815384046f3`，源码 ZIP 为 `c5d11f7f0ddcb4b9362474fcf6aa76635f1d975c7e9a2b77f841e14de39a5f9d`。
- 本节发行结果随发布后的独立文档维护提交进入 main。v0.4.0 的发行身份固定为 `44947eab9204c62520c4cc6386dba7998d21cabc`，后续 main 文档提交与这一已部署版本分别追踪。

- P0 已实现多方向主动接触、连续压扁、受约束弯折，工具与工件双方持久变形及各自材料历史。平面压具与弯折支承可从 B 直接取得，变形体可再次拿持、碰障、剖视、切分和恢复存档。
- 现场 v5 / `workshop-4` 保存 `plasticity-1` 和 `illustrative` 身份。`size` 保持参考尺寸，`scale` 与分段节点定义永久映射，`deformPoint` / `referencePoint` 提供正逆变换。`materialCoordinate` 返回祖先材料坐标，连续切分保留 `materialOrigin`、`domain` 和 `cutOffset`。碰撞代理读取同一几何，按参考质量占比分配凸体质量并更新重心、惯量。
- 原有 76 组与新增 11 组测试全部通过。浏览器已验证压扁、侧面加工、两次弯折、碰障脱手落稳、切分、恢复，以及不同工具材料和工件热处理状态的对照。无限供应、回收恢复、接触取消和旧存档回归保持通过。
- 同机完整应用的两轮性能、塑变堆叠、连续加工和 64 次资源释放记录见 VALIDATION.md。复测普通 3 / 16 / 63 件平均 62.34 / 85.51 / 81.45 FPS，普通场景较前版低约 7%–15%，混合回收则更快。两轮浏览器调度和长帧波动明显，尚不保证持续稳定 60 FPS。塑变压力平均 45.40 / 42.12 FPS，资源计数稳定。
- P1 交付有界局部加工量与实体冷作响应、材料及热处理对照。拉伸、回弹、断裂和切削递延。Firefox、Safari、真机手机、长期总内存及 63 件复杂塑变体压力尚未验证。碰撞代理 0.08 cm 容差仅覆盖现有样本。
- Metallogenesis 可读取祖先材料域和节点 `work`。该字段是累计加工示意量，热软化目前使用实体级 `thermal.coldWork`，局部回复和新的组织生成仍需后续明确模型。详见 ROADMAP.md 和 DATA-POLICY.md。

---

# v0.3.1 精修交接 · 2026-12-02

发行标签 `v0.3.1` 与线上 `version.json` 均指向 `e48060fed6ef339f2f543698c0ad1dfd585ddfe6`。实现通过 PR #2 合并，同时保留远端新增的维护工作流。[正式发行及四个附件](https://github.com/styayur/pearlite727/releases/tag/v0.3.1) · [标签 CI](https://github.com/styayur/pearlite727/actions/runs/46895894796) · [Pages 构建和部署](https://github.com/styayur/pearlite727/actions/runs/46895328704)

- 线上 Chrome 桌面与 390 × 844 触屏仿真完成取用、旋转、碰障落稳、敲击与取消、收藏取回、回收恢复、保存刷新、手册搜索与焦点返回。v0.3.0 双满载现场回收 p1，再取出 p193。线上流程未报告脚本错误或失败资源。
- 76 组自动测试通过。网页包全部 44 个文件与 Pages 逐字节一致。源码包解压重建得到相同网页 ZIP。网页包、源码包、RUN.txt 和 SHA256SUMS 均已从正式发行回下载验证。网页包 SHA-256 为 `b59c8d9f7c338b31d2fd32e854f5a075945e1c10290fe5516b856c8c9125babd`。
- 完整应用常规 3 / 16 / 63 件平均 120.0 / 119.3 / 120.0 FPS；持续回收、运动、剖视和加热的混合场景平均 98.6 FPS，180 帧中 1 帧超过 50 ms。64 次组合锤取用回收的四个抽样点资源计数相同。[设备、分位数与复跑命令](VALIDATION.md)
- P1 交付点击抓取点跟随、拿持提示、物品栏长按解释和手册焦点循环。沿用已验证的阻尼、音量去抖和装拆过渡。Firefox、Safari 和手机真机仍待验证。Pages 现有 Actions 运行时发出 Node 20 弃用提示，本次构建和部署成功。
- 回收缓存在本次现场内保留最近一棵物品树，刷新或载入后清空；存档 v4 只记录在场与已收藏实体。下一阶段可继承局部压痕、材料域和复合碰撞代理，相关接口及限制见[架构记录](ROADMAP.md)。

---

# v0.2.1 交接记录

起点为 v0.2.0（d232bc2）。工作分为菜单与动作时序、材料过程与存档兼容、构建与发布三部分。项目 Pages 已启用 GitHub Actions 发布源，使用项目子路径。

- 发行候选先在 main 运行 Pages 手动工作流。输入 expected_sha，工作流核对 main 并测试同一提交。
- 部署目录由正式网页 ZIP 解压而成。上线后核验 version.json、教程深链接和浏览器操作，再建立发行标签。
- 测试覆盖记录在 VALIDATION.md，材料范围与规则记录在 DATA-POLICY.md。最终运行与附件校验记录随 GitHub Release 发布。
