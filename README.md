# 珠熹727 · Pearlite727

**v0.18.0 · Thalassa**　[打开台面](https://styayur.github.io/pearlite727/) · [English](https://styayur.github.io/pearlite727/?lang=en) · [下载离线包](https://github.com/styayur/pearlite727/releases/tag/v0.18.0)

从一块钢开始。观察一次冷却，改变加工顺序，测量零件，再用两份实验记录解释装配结果。中文、英文或双语对照，无需账户。示意组织和教学工况不能用于工程认证。

[选一条学习路线](https://styayur.github.io/pearlite727/#guide/curriculum) · [六种研究实验](docs/EMPIRIA.md) · [从相界返回试算](docs/LEGIBILITY.md)

| 想做什么 | 从这里开始 |
| --- | --- |
| 用两根传动轴调查热态失配 | [综合任务](https://styayur.github.io/pearlite727/thalassa.html#voyage) · [取料、制造、计算和复验](docs/THALASSA.md) |
| 从读图进入力学与轮机实验 | [九条课程](https://styayur.github.io/pearlite727/thalassa.html#courses) · [剖切](docs/DRAWING-LAB.md) · [有限元](docs/FINITE-ELEMENTS.md) · [调查](docs/FAILURE-LAB.md) |
| 在三个环境继续同一件实验 | [双向复制、试样与分支](docs/COHESION.md) · [几何误差与边界](docs/GEOMETRY-TRANSFER.md) |
| 从图纸和毛坯制造第一件零件 | [打开工坊](https://styayur.github.io/pearlite727/techne.html) · [设计与加工](docs/TECHNE.md) · [六个制造任务](docs/ENGINEERING-MISSIONS.md) · [检验与装配](docs/ASSEMBLY.md) |
| 研究加工后的截面 | [模拟取样与实测对照](docs/FORMING.md) · [NASA 铣削与 NIST 外推失败](docs/DATA-POLICY.md) · [复算工程包](docs/REPRODUCIBILITY.md) |
| 同时管理试样和报告 | [试样分支、多表和结果对照](docs/CONSOLIDATION.md) · [导入旧实验包](docs/SAVE-MIGRATION.md) |
| 重算实测拉伸、比较失效预测 | [实验数据](https://styayur.github.io/pearlite727/research.html#datasets) · [个人实验台](docs/LABORATORY.md) · [标定与失败案例](docs/CALIBRATION.md) |
| 标定照片、量取层片或修改蒙版 | [数字金相](https://styayur.github.io/pearlite727/research.html#metal) · [操作与限制](docs/METALLOGRAPHY.md) |
| 探索相平衡、扩散、传热或相场 | [数值实验](https://styayur.github.io/pearlite727/research.html#fields) · [方法与收敛](docs/COMPUTATIONAL-MATERIALS.md) |
| 从工件研究服役工况 | [轮机研究](https://styayur.github.io/pearlite727/research.html#reliability) · [保存项目与 Python 复算](docs/REPRODUCIBILITY.md) |
| 看一度温差改变了什么 | [探索与词典](https://styayur.github.io/pearlite727/#guide/discover) · [铁碳相图](https://styayur.github.io/pearlite727/#guide/phase-diagram) |
| 阅读机理、推导和参考资料 | [学术手册第一篇](https://styayur.github.io/pearlite727/#guide/atlas-1) · [十二篇索引](docs/ACADEMIC-HANDBOOK.md) |
| 比较处理路线，学习计量 | [材料实验](https://styayur.github.io/pearlite727/#guide/praxis) · [量具](https://styayur.github.io/pearlite727/#guide/measurement) · [配合](https://styayur.github.io/pearlite727/#guide/fits) · [几何](https://styayur.github.io/pearlite727/#guide/geometry) |
| 制造、检验、追查失效 | [传动轴、齿轮、滑动轴承和机座](https://styayur.github.io/pearlite727/#guide/engineering) · [工件履历与报告](https://styayur.github.io/pearlite727/#guide/dossier) |
| 从自由能画出两相区 | [自由能与相平衡](https://styayur.github.io/pearlite727/#guide/thermodynamics) · [用实测数据核查模型](https://styayur.github.io/pearlite727/#guide/validation) |
| 看原子怎样排列和移动 | [晶胞和缺陷](https://styayur.github.io/pearlite727/#guide/crystal) · [扩散](https://styayur.github.io/pearlite727/#guide/diffusion) · [晶粒与强化](https://styayur.github.io/pearlite727/#guide/grains) |
| 修正一根超差的轴 | [从毛坯到装配](https://styayur.github.io/pearlite727/#guide/continuity) · [轮机材料与服役](https://styayur.github.io/pearlite727/#guide/marine) |
| 自由加工和装配 | 选「沙盒」，按 B 取材，指向物品按 E 操作，按 i 阅读说明。触屏可长按。见[操作手册](docs/PRAXIS.md)。 |

实验室在本地处理表格和照片。项目与台面分别保存。交换 ZIP 前请核对原图、元数据、读数和许可。数据来源、可重放范围和限制见[实验目录](docs/EXPERIMENTAL-DATA.md)。

**English.** [Study a marine shaft from drawing to retest](https://styayur.github.io/pearlite727/thalassa.html?lang=en#voyage). [Open the research lab](https://styayur.github.io/pearlite727/research.html?lang=en#datasets) to inspect a measured tensile trace, calibrate a micrograph, test a model or share a local project. Back up projects and scenes separately. Explore phases, test materials and design a manufacturing route. Copy a specimen into the [engineering lab](https://styayur.github.io/pearlite727/?lang=en#guide/engineering) or use an independent blank. Compare results, examine competing failure hypotheses and export a report. Save the bench separately to keep your work.

## 本地运行

在 [v0.18.0 发行页](https://github.com/styayur/pearlite727/releases/tag/v0.18.0)下载 `pearlite727-v0.18.0-web.zip`，完整解压。在含 `index.html` 的目录用 Python 3 运行以下命令，再打开[本地台面](http://127.0.0.1:8000/)。阅读期间保持终端开启，结束后按 Ctrl+C。交互资源随包提供，外部文献需要联网。从源码根目录启动时，在命令末尾加 `--directory dist`。

    python -m http.server 8000 --bind 127.0.0.1

开发使用 Python 3 与 Node.js 22.12 或更新版本。运行 `node --test tests/*.test.mjs` 和 `python scripts/build.py`。输出位于 `release/v0.18.0/`。发布与验证见[贡献说明](CONTRIBUTING.md)。

[版本记录](CHANGELOG.md) · [数据与来源](docs/DATA-POLICY.md) · [存档兼容](docs/SAVE-MIGRATION.md) · [验证](docs/VALIDATION.md) · [应用 AGPL-3.0-only](LICENSE) · [教材、数据与依赖许可](LICENSING.md)
