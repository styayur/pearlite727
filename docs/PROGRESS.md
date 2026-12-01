# v0.2.1 交接记录

起点为 v0.2.0（d232bc2）。工作分为菜单与动作时序、材料过程与存档兼容、构建与发布三部分。项目 Pages 已启用 GitHub Actions 发布源，使用项目子路径。

- 发行候选先在 main 运行 Pages 手动工作流。输入 expected_sha，工作流核对 main 并测试同一提交。
- 部署目录由正式网页 ZIP 解压而成。上线后核验 version.json、教程深链接和浏览器操作，再建立发行标签。
- 测试覆盖记录在 VALIDATION.md，材料范围与规则记录在 DATA-POLICY.md。最终运行与附件校验记录随 GitHub Release 发布。
