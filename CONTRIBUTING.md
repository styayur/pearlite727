# 贡献与验证

分支从已核验的远端 main 创建。运行 `node --test tests/*.test.mjs` 和 `python scripts/build.py`。用本地静态服务打开 dist，并用装有 Playwright 的 Python 运行 `tests/languages.py URL artifacts/languages` 和 `tests/phase_browser.py URL`。触屏仿真与实体设备分别记录。保留失败日志。

- 领域对象只存规范身份、数量、来源和历史。翻译仅在显示层进行。短语写入 dist/terms.js，手册以章节 ID 配对 dist/guide-en.js。相图使用显式双语参数。表单 value 和存档键独立于语言。
- 加入工艺时，从 Workshop.run 进入克隆事务。拒绝操作不能修改原件。先核对成分、质量、焓和材料场，再验证切分、复制、回收、保存恢复及旧版迁移。
- 新数据应记录作者、链接、版本、许可、条件、单位、处理脚本与误差。量化模型需要预先冻结验证条件、独立留出和失败记录。手册必须写清适用范围。不要将示意数值当作材料设计参数。
- 测量完整应用时使用相同浏览器、分辨率和测试路径，分开记录 CPU 时间、帧间隔和资源计数。避免同时运行其他浏览器负载。
- 发布前检查 PR 与主线检查结果。按 main 完整 SHA 调度 Pages。在干净的发行提交运行 `python scripts/package_release.py` 生成网页与源码 ZIP、RUN.txt 及 SHA256SUMS 并独立复建。核对历史版本时，校验与浏览器脚本接受如 `--version 0.14.0` 的参数。回下载后运行 `python scripts/verify_release.py DIRECTORY SHA`，再加 `--live` 比对 Pages。源码归档按同一 Git 版本与时区创建。

## 实验包与浏览器回归

修改项目格式时保留旧档解码和独立版本号。在[验证步骤](docs/VALIDATION.md)中复验试样归属、空实验、批量导入、恢复与撤回。浏览器回归只在干净配置上用合成文件或已授权记录，不上传私人数据。CI 使用 Node 24 与 Python 3.12。升级 Actions 先核对维护者发行记录与 action.yml，再固定完整提交。推送前核对权限、最小运行器版本和输出格式。测试用库不会进入发行包。
