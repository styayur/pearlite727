# v0.8.1 实证研发 · 2026-12-05

研发基于 v0.8.0 发行提交 `57a619e2228450a0807d7a0b89b6e32f2a5a7281` 及维护提交 `9878869eb32f703f0dec48f4fff356a5f9f3f0af`。calibrated-model 门槛未达成（维持 reference-only）；经用户批准，本轮以证据链修复与诚实失败记录为发行依据，作为正式补丁发行。v0.8.1 已于 2026-12-05 正式发布，发行提交为 `ab24a97e5062638e640f729ed264cef71c9c2b97`。[正式发行与附件](https://github.com/styayur/pearlite727/releases/tag/v0.8.1) · [在线试玩](https://styayur.github.io/pearlite727/)

- PR #18 已合并。PR 测试构建与 CodeQL 三类扫描通过，标签 CI 通过，main 的三类 CodeQL 分析结果为零、开放告警为零。Pages 使用同一 `expected_sha` 核验并完成 141 组测试、构建及部署。[PR #18](https://github.com/styayur/pearlite727/pull/18) · [标签 CI](https://github.com/styayur/pearlite727/actions/runs/47497980864) · [CodeQL](https://github.com/styayur/pearlite727/actions/runs/47497921005) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47497995451)
- 注解标签（对象 `69a4c96a`）、线上 `version.json`、网页 ZIP 与源码 ZIP 均对应上述发行提交。Release 为 `draft=false`、`prerelease=false`，线上元数据为 `version=0.8.1`、`modified=false`、`modelVersion=workshop-7`、`materialVersion=reforge-materials-2`。四个附件发布后再次回下载，与干净构建逐字节一致，SHA256SUMS 全部通过；网页 ZIP 内 54 个文件与线上逐字节一致，源码 ZIP 通过 141 组测试并重建相同网页 ZIP 与 RUN.txt。网页 ZIP 的 SHA-256 为 `3d418435811cfb457f93ced0bf82c47179ecaf4eaa7b8cdeaca737f6a2afed56`，源码 ZIP 为 `76b1ce6d94b6890541869949a366faab5fc4a0b315863e12167a77affa1759fd`。
- 本机 Playwright 驱动进程解析 `styayur.github.io` 失败（与 v0.8.0 相同的网络限制，仅影响直接驱动），线上 54 个文件已逐字节比对；回下载的正式网页 ZIP 本地服务上以 Chrome 158.0.8127.91 复验 ui081 完整闭环，页面错误为零。完整核验记录见 VALIDATION.md v0.8.1 正式发行核验小节。
- 本节通过发行后的文档维护 PR #19 进入 main。正式发行身份固定于上述提交，未跟踪路线图、`.test-output.txt` 和 artifacts 保留。本轮研发止于 v0.8.0 实证审查与交付，不提前实施 v0.9.0。

- P0-A 证据链核查与修复完成：Zenodo 15487157 v1.0 与作者仓库 tag v1.0 四个数据文件 SHA-256 逐字节一致，提取脚本每次读取先验哈希；逐点字段审计确认全部 TTT/CCT 曲线 f == fB、fM == 0；分数基准按数据集自述（相分数，膨胀法杠杆规则）记录；475 °C LOCO 0.054 更正为未通过；v0.8.0 全部拟合脚本、输入再生与结果 JSON 入版本控制（`tools/kinetics-research/v080/`），2026-12-05 重跑五个结果文件逐字节一致；Materialia 论文全文与 Bloder 学位论文获取被拦截的过程已记录，同组 2026 MMTA（CC BY 4.0）仅作方法参考。
- P0-B 有界动力学研究按冻结协议 v081-rc1 一次性执行完毕：F1（一阶弛豫）/F2（自催化弛豫）两族可沿任意实测温度路径积分的 ODE，用 450 °C 和 475 °C 的内部交叉验证选择模型族，两条从未参与拟合的 CCT 曲线作一次性终验。判定 `gate failed: reference-only`——475 °C 留出 MAE 0.0575/0.0580 超 0.05 门槛；CCT 全路径 MAE 0.1179/0.0938、平台高估至 1.000（实测 0.889/0.950），符合 F(T) 平滑参数化无法表达 T₀′ 式不完成转变的预期；540 °C 检查预测 0.034–0.036 而实测 0。无任何温点、门槛或模型族在观察结果后删改。完整数字与失败分析见 `tools/kinetics-research/README.md`。CCT 曲线已被观察一次，未来模型评估须自带独立留出数据。
- P0-C 参考轨道完善：540 °C 升级为可观察对照（等温温度选择、实测零分数重放、表述为「在记录条件与实验时长内未观察到转变」）；CCT 视图与手册按真实字段说明总转变/贝氏体/马氏体分量；等温、暂停、存档恢复契约不变。运行时 `modelStatus` 摘要更正并指向版本控制的研究包。
- P1 工艺接口按「操作 → 输入 → 物理钩子 → 证据等级」整理于 ROADMAP.md，仅整理不实施；参考钢与自由材料的硬双轨边界保持不变。
- 保留既有 139 组测试，新增 2 组，分别检查 540 °C 对照路径和 CCT 字段，共 141 组通过。手册判定的更正由已有测试中的新增断言核查。Chrome、Firefox、Playwright WebKit 完成 ui081 双参考件并行（475 转变 + 540 零分数对照、内部连续观察、暂停重载恢复、Chrome 堆增长 < 50 MB）与 ui080 回归；guide、inventory、ui061 回归通过。性能基准未重跑（动力学路径未改动）。
- 交接：维持 reference-only；MC-2-5 与 Cambridge MAP F 候选须先核许可、单位与分数定义；重启模型评估需 Bs 附近更密测量或论文模型自带独立验证数据。真实 Safari、手机真机、新玩家体验与数小时运行仍未验证。本轮结束于实证审查与对应交付，不提前实施 v0.9.0。

---

# v0.8.0 动力学交接 · 2026-12-05

研发基于 v0.7.0 发行提交 `4e812d01ad04d304f6e09cf937fde1171618c398` 及维护提交 `7d8a657e14213881eb8bd09f897a348622239c33`。v0.8.0 已于 2026-12-05 正式发布，发行提交为 `57a619e2228450a0807d7a0b89b6e32f2a5a7281`。[正式发行与附件](https://github.com/styayur/pearlite727/releases/tag/v0.8.0) · [在线试玩](https://styayur.github.io/pearlite727/)

- PR #16 已合并。PR 测试构建与 CodeQL 三类扫描通过，标签 CI 通过，main 的三类 CodeQL 分析结果为零。Pages 使用同一 `expected_sha` 核验并完成 139 组测试、构建及部署。[PR #16](https://github.com/styayur/pearlite727/pull/16) · [CI](https://github.com/styayur/pearlite727/actions/runs/47485683345) · [CodeQL](https://github.com/styayur/pearlite727/actions/runs/47485682135) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47485905833)
- 注解标签、线上 `version.json`、网页 ZIP 与源码 ZIP 均对应上述发行提交。Release 为 `draft=false`、`prerelease=false`，线上元数据为 `version=0.8.0`、`modified=false`、`modelVersion=workshop-7`、`materialVersion=reforge-materials-2`。四个附件发布后再次回下载，与干净构建逐字节一致，SHA256SUMS 全部通过；网页 ZIP 内 54 个文件与 Pages 逐字节一致，源码 ZIP 通过 139 组测试并重建相同网页 ZIP。网页 ZIP 的 SHA-256 为 `03e4e33468129d9b8e2d4750020f54502ecc1c0baf080d9f59313653dcc732d3`，源码 ZIP 为 `6cbc62383f3f17a50cd379a858eb0d4c03134ef50e0cef76818e6ae16d4015f6`。
- 线上 Chrome 158.0.8127.91 复验 UI080 完整闭环（475 °C 保温、暂停继续、保存刷新恢复），页面错误为零。完整核验记录见 VALIDATION.md v0.8.0 正式发行核验小节。

- P0-A 数据核查完成：MC-2-2 成分、奥氏体化、单位与许可逐项对照 Zenodo v1.0 与论文 DOI，运行时只携带曲线数值与身份（时间 2 位、分数 5 位小数），原始信号、模型输出与拟合工具不入运行时。
- P0-B/C 模型验证结论为 calibrated-model 门槛未达成。Model A/S 的 LOCO 留出在 500–530 °C 劣于最近邻基线，结构性原因是 500→525 °C 的贝氏体上限陡坎与采样空洞，与模型族无关；论文模型不可得。按约定降级为 measured（第三方）参考曲线重放，LOCO 数据与工具保留于 artifacts/v080/，正式报告移植于 VALIDATION.md。
- P0-D 交付等温处理可执行路径：kinetics-1 独立契约（v8 / workshop-7）、六个实测温点、真实实验秒独立于沙盒时间、暂停/继续/终止、存档往返；一个动力学状态驱动分数、TTT 位置、三维组织重建（量化分数步进）、查看、手册与搜索。
- P0-E 交付取材入口（B 取材表单）、等温贝氏体处理菜单、温点与回放倍率选择、inspect 参考钢信息对、手册 kinetics 章节（TTT/CCT 图与留出结果）。
- P1 连续冷却决定为参考重放：不做 Scheil 加和性合成（模型底座未过门槛、两条 CCT 曲线不构成独立验证集），仅提供 1.0 与 0.5 °C/s 实测对照视图。
- 保留既有 125 组测试，新增 14 组动力学回归，共 139 组通过。Chrome、Firefox、Playwright WebKit 完成 ui080 取材至保存恢复闭环，ui070/guide/inventory/ui061/ui040/050/060/bench_render_browser 回归全部通过。bench_performance 3/16/63 件均为 120 FPS、零超过 25 ms 帧；长时资源循环未重跑（路径未改动）。
- 交接 v0.9.0：候选数据 MC-2-5 与 Cambridge MAP F（须先核许可与单位）；若寻找更密的 Bs 附近测量或论文模型可得，可重启模型评估，否则维持参考重放。真实 Safari、手机真机、新玩家体验、数小时运行与浏览器总内存仍未验证。本轮完成后停止，不提前实施 v0.9.0。

---

# v0.7.0 合金化交接 · 2026-12-04

研发基于 v0.6.1 正式提交 `63d6b7fb53814067789054df8acb1eea227143d2` 及交接提交 `952a47d94680af0d5b1a7e670258ce01da141b2d`。v0.7.0 已于 2026-12-04 正式发布，发行提交为 `4e812d01ad04d304f6e09cf937fde1171618c398`。[正式发行与附件](https://github.com/styayur/pearlite727/releases/tag/v0.7.0) · [在线试玩](https://styayur.github.io/pearlite727/)

- PR #14 已合并。最终候选测试构建与 CodeQL 的 actions、javascript-typescript、python 扫描通过，发行提交的三类 CodeQL 分析结果均为零，开放扫描告警为零。Pages 使用同一 `expected_sha` 核验并完成 125 组测试、构建及部署。[PR #14](https://github.com/styayur/pearlite727/pull/14) · [CI](https://github.com/styayur/pearlite727/actions/runs/47238286275) · [main CodeQL](https://github.com/styayur/pearlite727/actions/runs/47238671668) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47238745792)
- 注解标签、线上 `version.json`、网页 ZIP 与源码 ZIP 均对应上述发行提交。Release 为 `draft=false`、`prerelease=false`，线上元数据为 `version=0.7.0`、`modified=false`、`modelVersion=workshop-6`、`materialVersion=reforge-materials-2`。四个附件发布后再次回下载，与干净构建逐字节一致。网页 ZIP 内 52 个文件与 Pages 一致，源码 ZIP 通过 125 组测试并重建相同网页 ZIP。
- 网页 ZIP 的 SHA-256 为 `c51c99157788d91f891f65048d59ba4c4dc92e1d3446283dedc3fbc6b7445e1f`，源码 ZIP 为 `fd62d105f9d7a8e7ea329e6c6065025521e9ba0c9d64b3daafc1ad97b9635339`。
- 最后修复同一来源经不同分支重新汇合时热阶段未合并的问题。按 field 合并阶段，原料热快照继续保留，测试通过来源身份核对而非依赖阶段顺序。最终候选的 Chrome、Firefox、Playwright WebKit 配料闭环全部复验通过，线上 Chrome 再次通过，页面错误与失败请求均为零。
- 最终代码另做三轮交替性能复测，共 27 组计时、236.388 秒及 64 次资源循环。浇注为 85.24 → 83.31 FPS，64 满载容器为 116.51 → 115.97 FPS，连续加工为 113.89 → 108.84 FPS，合金混合为 84.05 FPS。追踪热阶段使浇注 flow 步骤均值由 0.114–0.120 ms 增至 0.199–0.209 ms，合金混合为 0.248–0.268 ms。浇注绘制仍为 11.97–13.76 ms；连续加工未调用混料逻辑，其波动保留在记录中。候选浇注及满载容器各有一个超过 50 ms 的帧，资源计数稳定，微观资源归零。完整分布与早期样本并列见 VALIDATION.md。
- 本节通过发行后的文档维护 PR #15 进入 main。正式发行身份固定于上述提交，未跟踪路线图、`.test-output.txt` 和 artifacts 保留。v0.8.0 候选资料整理已交接，本轮研发止于 v0.7.0。[交接 PR](https://github.com/styayur/pearlite727/pull/15)

- B 配方支持按克取材，E 浇注支持全部余量或指定质量并自动停止。150 g、0.18 wt%C 与 90 g、0.90 wt%C 分别熔清后连续混合，得到 240 g、0.45 wt%C。查看按需显示成分、铁碳质量和各来源贡献。
- `material-flow-1` 增加可选 `alloying-1`，以完全液态均匀混合和归一化焓为教学约定。质量为账本权威值，最终配方参考密度决定填充体积。纯铁零碳属于 Fe-C，铜铝的碳字段不适用。容量、温度、相区、源端余额及来源预算通过后才提交双方状态。
- 连续注入保持接收域，配方变化清除旧冷作、回火量和凝固指标。分流建立独立域，脱模延续该域，切分按质量缩放来源，复制取得独立 owner，重熔结束旧固态状态并保留来源。来源热快照与最多 16 个域阶段独立保存，旧档缺失信息保持未知。现场 v2–v7 继续迁移。
- 原有 114 组测试保留，新增 11 组必要回归，共 125 组通过。解析数据集包含核心配料、零碳铁、非等温焓、自配成分与高碳边界，另验证原子拒绝、来源、身份、连续注入、切分、复制、回收恢复、重载、再熔炼及原料热历史。
- Chrome 158.0.8127.91、Firefox 155.0、Playwright WebKit 26.6 完成真实页面输入的配料闭环。指定 100 g 浇注、中断、保存刷新、继续浇注、分件凝固脱模、850°C 奥氏体化、淬火、500°C 回火、接触加工、剖视和恢复均通过。Playwright WebKit 与真实 Safari 分别记录。
- 热阶段汇合修复前，同机对照 v0.6.1 正式网页包的三轮交替基准共 27 组计时、235.128 秒，另有 64 次资源循环。浇注综合 83.44 → 84.55 FPS，64 满载容器 117.44 → 116.21 FPS，连续加工 112.97 → 112.54 FPS，新合金混合 85.67 FPS。候选满载容器出现 1 个超过 50 ms 的帧，动态浇注绘制仍约 12 ms，持续稳定帧率尚未证明。
- 资源循环后保持 3 刚体、4 碰撞句柄、3 网格，微观字段、站点、视图、体素与面数归零。此次没有数小时运行或浏览器总进程内存结果。
- WebGL2 实验复用生产三角形，三引擎可重放基本颜色、深度、液面及剖面几何。纹理、曲面光照、拿持穿透拾取及透明混合仍不完整，记录 `productionEligible=false`。正式软件渲染路径继续使用，微基准结果不作为完整应用加速承诺。
- 知识矩阵、解析验证集及后续动力学候选资料见 DATA-POLICY.md。候选公开数据的许可、实验条件、多元钢范围与留出验证要求已记录，v0.8.0 尚未实施。真实 Safari、手机真机、新玩家独立体验及数小时运行未验证。

---

# v0.6.1 整合交接 · 2026-12-04

研发基于 v0.6.0 正式提交 `58b2fc31f34c8b6f9c3cd8593e17270900275a40` 及后续交接提交 `4453beffcfd7c354b0d97001788d3d51524dd408`。本轮围绕第二阶段的真实操作、知识边界、跨模块数据与压力场景开展收官审查。

- PR #12 已合入，发行提交为 `63d6b7fb53814067789054df8acb1eea227143d2`。PR 与 main 的测试构建、CodeQL 三类扫描、标签 CI 和 Pages 均通过，main 三类分析均为零条结果。Pages 以完整 `expected_sha` 核对 dispatch、checkout 和当时 main。[PR #12](https://github.com/styayur/pearlite727/pull/12) · [PR CI](https://github.com/styayur/pearlite727/actions/runs/47154351697) · [main CodeQL](https://github.com/styayur/pearlite727/actions/runs/47154671938) · [标签 CI](https://github.com/styayur/pearlite727/actions/runs/47155152436) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47154811082)
- 干净发行工作树生成的网页包、源码包、RUN.txt 和 SHA256SUMS 已回下载，四个附件与本地文件逐字节一致，清单内三项 SHA-256 全部通过。网页包全部 52 个文件与 Pages 一致，线上 `version.json` 为 `0.6.1`、上述提交及 `modified=false`。源码包解压后通过 114 组测试，重建出逐字节相同的网页 ZIP。
- 正式 Pages 经本机已有 HTTPS 代理完成九组跨浏览器、跨视口复验，Chrome、Firefox、Playwright WebKit 均通过，最终页面错误及失败请求为零。Chrome 同时通过纯铁完整铸造闭环、六种材料核心路径及触屏仿真。Firefox 首轮刷新取消了未完成的 guide.css 请求，测试等待样式加载后复验通过。
- 网页 ZIP 的 SHA-256 为 `6e681d93b81687f282c06794cfe0f567d44af1270bcfb9ad8bcfdca1fd13248e`，源码 ZIP 为 `355cd0cfd59cac692c0103222b3456cf157d528aa8b79d8f2c6a4b152a082e3c`。发布后交接通过独立文档维护提交追踪，正式发行身份固定于上述发行提交。
- 物品栏五类容器的缩略图读取同一目录中的 outer 与 cavity，直接显示开口和内腔，收藏原件复用图形。容量保留在卡片，教学材质和温度约定合并说明。
- 软件光栅器缓存静止实体的颜色、深度、三角形归属和拾取边界。动态实体继续完整绘制，缓存按相机、悬停、姿态、温度、材质、种子、网格和剖面变化失效，每次复用重新绑定当前实体。dispose 释放缓存，热处理复用上一版独立重着色路径，并补齐种子改变时的纹理失效。
- 保留 112 组测试，新增静止缓存逐像素与拾取回归，以及两种来源在连续切分、独立复制、回收恢复、重载、重熔和再次分流后的守恒回归，共 114 组通过。
- Chrome、Firefox、Playwright WebKit 各通过三种视口的真实输入路径。Chrome 另外通过 v0.4.0 塑变回归和 v0.6.0 六种材料铸造路径。小视口、触屏仿真、Playwright WebKit 与真实手机、Safari 分别记录，后两者尚未取得。
- 知识覆盖矩阵已加入 DATA-POLICY.md。资料参考和教学示意分别保留适用范围，项目没有自有实验实测及标定模型。此次修正文档中过时的场景版本与热回复范围。
- 现场 v7 / `workshop-6`、`plasticity-1`、`metallogenesis-1`、`material-flow-1` 及 `foundry-container-1` 继续使用。切分共享祖先材料空间，复制建立独立 owner，重熔结束旧固态状态并保留来源，新接收批次取得独立凝固域，同一全液态接收批次持续注入保持身份。
- 对照正式 v0.6.0 网页包的三轮交替基准共 84 组、883.382 秒。63 件复杂塑变综合 101.44 → 117.56 FPS，64 个满载容器 95.30 → 115.18 FPS，后者绘制均值 13.55–18.50 → 3.98–4.49 ms。连续加工 52.23 → 76.01 FPS，液面更新 42.52 → 80.77 FPS。高分辨率及完整分位数见 VALIDATION.md。
- 并行热处理和多容器浇注综合 FPS 分别为 117.01 → 88.58、67.77 → 63.17，候选三轮有明显波动。热处理实际绘制没有同比增加，动态浇注仍有 19.58–20.78 ms 的绘制均值。保留长帧与调度不确定性，持续稳定 60 FPS 尚未证明。
- 两项重点场景随后另做三轮交替复测，共 18 组、174.788 秒。热处理为 108.29 → 111.23 FPS，浇注为 65.88 → 68.92 FPS；两版第二轮都出现较慢计算和长帧，候选浇注绘制均值范围扩至 19.51–42.41 ms。两组结果并列保留，动态浇注的软件绘制仍是后续性能工作重点。
- 资源循环对照运行 631.333 秒、12 轮，候选运行 611.506 秒、15 轮，每轮各 64 次容器和塑变循环。回收后刚体、句柄、网格及撤销快照计数稳定，微观资源归零。第 6 轮起候选 GC 后 JavaScript 堆为 5.367–5.419 MB，backing storage 固定 22.077 MB，比对照增加 9.639 MB。浏览器进程总内存及数小时运行尚未验证。
- 第三阶段建议优先开展新玩家观察、真实 Safari 与手机验收、浏览器总内存测试，再依据实际绘制成本评估最小 GPU 路径。科学扩展应先选择可追溯资料和实验范围，建立独立验证集。详细建议见 ROADMAP.md，后续范围由新的任务确定。

---

# v0.6.0 铸造交接 · 2026-12-03

研发基于 v0.5.0 正式提交 `b9fe758e40f098b8c966b9f62182773dc8ded45c` 和交接提交 `74496f61cd00c370a9e9f298bc25bfbc16acfe91`。v0.6.0 已于 2026-12-03 正式发布，注解标签、Release、Pages 和两个发行 ZIP 均对应 `58b2fc31f34c8b6f9c3cd8593e17270900275a40`。[正式发行及四个附件](https://github.com/styayur/pearlite727/releases/tag/v0.6.0) · [在线试玩](https://styayur.github.io/pearlite727/)

- 实现经 PR #10 合入，PR 测试构建、PR 与 main 的 CodeQL 三类扫描、标签 CI 和 Pages 构建部署均成功。main 的 CodeQL 分析结果为零，开放扫描告警为零。Pages 使用上述 `expected_sha` 核对 dispatch、checkout 与当时 main，并执行 112 组测试。[PR #10](https://github.com/styayur/pearlite727/pull/10) · [PR CI](https://github.com/styayur/pearlite727/actions/runs/47070982293) · [CodeQL](https://github.com/styayur/pearlite727/actions/runs/47071028048) · [标签 CI](https://github.com/styayur/pearlite727/actions/runs/47072081271) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47071283608)
- 正式 Release 为 `draft=false`、`prerelease=false`。线上 `version.json` 为 `version=0.6.0`、上述提交、`modified=false`、`modelVersion=workshop-6`、`materialVersion=reforge-materials-2`，标签解析至同一提交。
- 线上 Chrome 158.0.8127.91 再次完成铸造闭环、六种材料核心路径、铸造手册深链接刷新和 390 × 844 触屏仿真，脚本错误、失败请求及 HTTP 错误为零。同一份 374.612 g 纯铁在转移 92.2339324411 g 后取消并保存刷新，继续分流后形成 151.8706073444 g 与 222.7413926556 g 两件铸件。两件接收域为 `p9@0` 与 `p10@0`，来源同为 `p7@0`，加工、剖视、切分、重熔及来源恢复通过。
- 网页包全部 52 个文件与 Pages 逐字节一致。源码 ZIP 解压后通过 112 组测试，并重建出相同网页 ZIP。网页 ZIP、源码 ZIP、RUN.txt 和 SHA256SUMS 四个正式附件均已回下载，全部与本地发行文件逐字节一致，清单内三项 SHA-256 通过。网页 ZIP 的 SHA-256 为 `a1f0e34c6f56cc13d843a08cb3ecdeade862ebe6eda39f71f7403374af381584`，源码 ZIP 为 `efe0dba393179b2afc24681d8ba9478d5c42fa10f9a757db1a7c8a11e07e97f3`。
- 本节通过发布后的独立文档维护提交进入 main。正式发行身份固定为 `58b2fc31f34c8b6f9c3cd8593e17270900275a40`，交接提交单独追踪。本地未跟踪路线图、`.test-output.txt` 和 artifacts 已保留，现有维护工作流继续使用。

- B 提供坩埚、方锭模、长条模、平板模和接收托盘。`foundry-container-1` 用版本化目录定义外形、实际空腔、开口、容量和自重，五个有限凸盒组成底板与壁面。内容物按均匀填充棱柱近似更新附加质量、重心和惯量，质量变化复用碰撞句柄。教学耐火陶瓷的密度 3 g/cm³ 与 1600°C 上限属于 illustrative 约定。
- 现场 v7 / `workshop-6` 读取 v2–v7。`material-flow-1` 将容器、内部批次与脱模实体身份分离。批次保存质量、配方、温度、固相比例、热过程、版本、来源原件及来源 `owner@generation`，最多 256 份来源贡献。`flow.enthalpy = mass × [temperature + 100 × (1 − solidFraction)]` 是归一化焓账本。相同成分且完全液态时可守恒合并，归一化焓没有 J/g 标定。
- 每个新接收批次取得独立 micro owner 和 seed。继续注入同一全液态批次保持场身份，质量与模腔决定参考域尺寸。完全熔清结束旧固态组织、塑变映射、压痕、局部 work 和当前冷作，物料来源及有界操作经历继续保存。脱模铸件继承接收域，以 `provenance.batch` 关联批次，切分按分件质量缩放所有来源贡献。复制品建立独立微观身份。
- E 浇注使用现有拿持扫掠完成抬升、对准和倾转，每个 60 Hz 物理步提交有界转移。满容器、取消、暂停、碰撞脱手、后台和读档保留已提交质量，运行时流束与自动动作不入档。每个容器最多一个批次，只转移完全液态且已结束热过程的物料，倾倒到开放环境时物料仍保留。完全凝固且温度不超过 100°C、料层至少 0.1 cm 时可脱模。原固定模腔路径继续可用。
- Chrome 158.0.8127.91 完成同一份 374.612 g 纯铁的装料、熔清、倾转、两模分流、中止、保存刷新、继续浇注、凝固、脱模、加工、剖视、切分及重熔。两个接收域分别为 `p9@0`、`p10@0`，来源均为 `p7@0`，来源总质量与原料一致。铜、铝、低碳钢、中碳钢、高碳钢分别通过装料至脱模的核心路径，页面脚本与资源错误为零。
- Chrome 390 × 844、DPR 2 触屏仿真通过铸造物品栏长按手册、返回现场和取用坩埚。既有 UI040 在本版通过压扁、多方向接触、两次弯折、拿持碰障落稳、材料对照、剖视、切分恢复与触屏回归。
- 原有 97 组有效测试保留，新增 14 组铸造回归与 1 组热场缓存回归，共 112 组通过。37 个 JavaScript 模块通过语法检查，网页构建含 52 个文件。新回归覆盖空腔落体、质量与归一化焓守恒、来源继承、容量、非法混合、连续小额转移、凝固域、复制收藏、取消脱手和存档篡改拒绝。
- 三轮交替完整应用基准实际计时 505.583 秒，v0.5.0 对照的 45 个 dist 文件与正式提交一致。并行热处理绘制均值由 16.80–17.07 ms 降至 5.81–6.98 ms，综合 FPS 由 101.60 提高至 119.56。塑变堆叠为 115.72 → 117.69 FPS，连续加工为 108.98 → 111.88 FPS。普通 3 / 16 / 63 件为 116.89 / 120.00 / 120.00 FPS，三轮没有超过 25 ms 的帧。
- 多容器连续浇注、液面更新、容器凝固观察综合为 83.29 / 90.73 / 119.74 FPS，三轮分别有 11 / 2 / 1 帧超过 25 ms。本版全部采样没有超过 50 ms 的帧。动态容器的软件逐像素绘制仍是主要耗时，浇注绘制均值 12.96–13.80 ms、P95 为 14.90–16.60 ms，转移步约 0.11 ms。这些短时样本不能保证长期稳定帧率。温度重着色、液面和微观几何独立失效，保留软件渲染器及必要碰撞。具体分位数和复跑命令见 VALIDATION.md。
- 两类资源循环各完成三轮、每轮 64 次。容器装料、分流、读档、观察和回收后计数稳定，微观 fields、sites、views、voxels、faces 回到零。长期浏览器总内存、Firefox、Safari、手机真机、64 个满载动态容器和 63 件复杂塑变体最坏压力尚未验证。
- P1 交付接收批次冷却条件及纯铁形核、孕育入口。不同成分 Fe-C 混料、组合模腔、部分凝固转移、完整 CFD、自由溢料和真实铸造缺陷预测递延。热膨胀、凝固收缩、容器导热与液体晃荡未求解。自配 Fe-C 仍受原相区与淬火窗口约束。v0.6.0 的正式发行与交接已完成，第二阶段路线图在本轮收官。

---

# v0.5.0 金相生成交接 · 2026-12-03

研发基于 v0.4.0 正式提交 `44947eab9204c62520c4cc6386dba7998d21cabc` 和交接提交 `a3fc389e4c6051d5730c588fee19d3563122ef18`。v0.5.0 已于 2026-12-03 正式发布，标签、Release、Pages 和网页包均指向 `b9fe758e40f098b8c966b9f62182773dc8ded45c`。[正式发行及四个附件](https://github.com/styayur/pearlite727/releases/tag/v0.5.0) · [在线试玩](https://styayur.github.io/pearlite727/)

- 实现经 PR #7 合入，PR #8 将验收串联为同一钢件的热处理、加工、切分和恢复路径。两个 PR 的测试构建及 CodeQL 均通过，标签 CI 和最终 Pages 构建部署成功。Pages 用上述 `expected_sha` 核对 dispatch、checkout 和 main，并运行全部 97 组测试。[PR #7](https://github.com/styayur/pearlite727/pull/7) · [PR #8](https://github.com/styayur/pearlite727/pull/8) · [最终 PR CI](https://github.com/styayur/pearlite727/actions/runs/47039764034) · [标签 CI](https://github.com/styayur/pearlite727/actions/runs/47040735748) · [Pages](https://github.com/styayur/pearlite727/actions/runs/47040049001)
- GitHub 最新发行确认 `draft=false`、`prerelease=false`。线上 `version.json` 为 `version=0.5.0`、上述提交、`modified=false`、`modelVersion=workshop-5`、`materialVersion=reforge-materials-2`。注解标签解析至同一提交。
- 网页包全部 49 个文件与 Pages 逐字节一致。源码 ZIP 解压后重建得到相同网页 ZIP。网页 ZIP、源码 ZIP、RUN.txt 和 SHA256SUMS 四个正式附件均已回下载并核对，清单内三项 SHA-256 全部通过。网页 ZIP 的 SHA-256 为 `1e1e9a352cd17be90b2580fa7af0ab3af1bc5092a053d3125e3459ea143e6dd2`，源码 ZIP 为 `08aeebd3a5f8aae330f17d2b3e03dd5ae6cf739fd41c3069b0a00cb3b84ddbd3`。
- 本节通过发布后的独立文档维护提交进入 main。v0.5.0 的正式发行身份固定为 `b9fe758e40f098b8c966b9f62182773dc8ded45c`，交接文档后续提交单独追踪。

- P0 已实现统一三维材料场、可追踪晶粒、相拾取、多尺度观察、纯铁凝固过程和四种强化机制。珠光体两相可分别选择，BCC、FCC、HCP、固溶体及 Fe₃C 化学计量示意可旋转。加工硬化读取实际物品状态。P1 选择并完成回火碳化物形貌。
- 现场 v6 / `workshop-5` 保存 `micro.version=metallogenesis-1`、`evidence=illustrative`、`owner`、`generation`、`seed`、`initialization`、`copiedFrom` 和 `previous`。场身份为 `owner@generation`，晶粒为 `owner@generation/gN`。最多 512 个确定性晶核与有界 KD tree 支持按需重建，缓存上限 8 份。`plasticity-1` 的正逆变形映射、祖先材料坐标、`materialOrigin` 和 `domain` 共同定位同一材料点。
- 连续切分共享祖先场，收藏、回收恢复和重载延续空间身份。复制品取得新 owner 并记录来源。完全熔清时换 seed、递增 generation，结束旧塑变映射、压痕、节点加工和当前冷作状态，物品来源及操作事件继续保存。旧档缺失 micro 时按原 seed 初始化 `legacy-unknown`，可从历史确认的复制分支恢复独立身份。
- `nodes.work` 表示局部累计加工示意量，`thermal.coldWork` 表示当前实体冷作状态。支持的热回复降低当前冷作并保留节点历史。取向轴、晶粒尺寸、层片、板条和颗粒为示意，真实塑性应变、位错密度、强度及未知相比例保持未知。淬火窗口为 0.40–0.50 wt%C。具体状态更新、凝固映射和分类口径见 DATA-POLICY.md。
- 原有 87 组和新增 10 组测试全部通过。最终线上 Chrome 158.0.8127.91 完成纯铁取材、熔清、形核生长观察、多方向剖切、珠光体两相、晶胞和强化机制操作。另一钢件完成淬火、回火碳化物观察、缓冷至 20°C、实际压扁、加工硬化观察、切分和保存刷新恢复。两个分件保留回火组织、冷作状态及共同材料场。教程深链接刷新与 390 × 844 触屏仿真通过，脚本和资源错误为零。
- 线上 UI040 再次通过连续压扁、多方向加工、两次弯折、再拿持、碰障脱手落稳、剖视、切分恢复和材料对照。本地 UI031 / UI030 通过无限物品栏、组合锤回收恢复、触摸、旧 v0.3.0 双满载现场导入、敲击和热过程回归。关闭微观观察后 views、voxels、faces、fields、sites 均为零。
- 三轮交替完整应用基准实际计时 984.960 秒，保留空页面 RAF、计算耗时、帧分位数和长帧记录。同机重测 v0.4.0 与 v0.5.0，17 刚体的碰撞句柄由 258 减至 66，堆叠物理均值由 1.44–1.85 ms 降至 0.52–0.54 ms，连续加工由 2.78–3.27 ms 降至 0.78–0.81 ms。按总帧数和总时间计算，堆叠为 104.53 → 110.28 FPS，连续加工为 85.07 → 101.68 FPS。静态微观在预热后重建次数均为零，64 次资源循环的物理和显示资源计数稳定。
- 普通 16 / 63 件三轮没有超过 25 ms 的帧，3 件场景仍有绘制波动，综合 FPS 较对照低约 3.8%。并行热处理的软件绘制均值为 17.62–28.43 ms，三轮共 12 个超过 50 ms 的帧，持续稳定 60 FPS 尚未保证。Firefox、Safari、手机真机、长期浏览器总内存、63 件复杂塑变体最坏压力和极端压痕的全域误差尚未验证。各轮数据及可复现命令见 VALIDATION.md。
- Foundry 应以每个接收批次建立新凝固域，记录来源物品、来源凝固代次、输入质量份额和成分。完全熔清后的旧固态组织状态结束，接收域按自己的 seed、温度路径和形核条件生成新组织。后续分批加入和合并需要明确域更新时点、质量与能量账本，并保留各份物料来源。部分液态转移与混合规则留待 v0.6.0 定义。本轮完成 v0.5.0 交付。

---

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
