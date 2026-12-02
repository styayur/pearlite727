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
