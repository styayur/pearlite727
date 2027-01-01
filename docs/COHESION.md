# Cohesion · 从台面到试样再回到工件

选择台面上的固态毛坯，打开工件操作中的工坊交接。两边都先预览再复制。转入后对照原件的外形、单位、成分和材料账。出现外廓替代或局部平整提示时，可以取消。工件库也能读取现场文件，适合两个窗口不能通信的场合。详见[几何方法与精度](GEOMETRY-TRANSFER.md)。

## 做一次可追溯的对照

1. 在工坊建立毛坯，先在履历里记下初始版本。定义目标图纸并切削。在工件库从当前工件分支，换一条加工路线。比较余重、去除量、有效检验和已计时工序。装配记录同时绑定两个工件及其版本。
2. 打开「组织」，把轴向位置设为 0.21，选择相对深度。进入「研究」检查以毫米表示的实际位置。打开新研究窗口，保留工坊窗口。截面来自模拟，形貌为 L0 示意，硬化为 L1 趋势。实物照片必须单独标定。
3. 在研究窗口分割图像，导入对应力学表。填写两者对应的依据。静态报告不能自行建立试样与工件的关系。展开返回区域，选择是否保留包括原始数据在内的完整研究包，回到工坊确认。只发摘要时无法从摘要恢复原始照片或表格。
4. 换到 0.67 再取一份试样。工件库的「项目谱系与试样」按身份统计试样和实验。打开某件的索引，可以看到图纸、工序、检验和研究记录的关联。导出工程 ZIP，在另一浏览器中重新导入。打开「研究」，从第一份完整档案的副本续做，再发送新结果。原结果、原试样标识及新研究项目各自保留。
5. 改变原工件以后，旧研究仍对应原版本。若对话期间撤销并做了另一刀，即使版本号相同，系统也会比对实体快照。请重新取样。用户根据实验报告修改膨胀系数时，将生成新工件分支。须先核对物料、温区、单位及不确定度。

## 身份与证据

三个工作环境可以分别启动和保存。现场中的物品编号仅在该现场内有效。首次进入工坊的副本取得工程和工件标识。已有工坊身份的副本在返回台面时携带来源工程、工件及版本，再次进入工坊时从原件分支。复制不删除原材料，也不把两个副本的质量加到同一个守恒账上。

| 对象 | 保存及核查方式 |
| --- | --- |
| 工程与工件 | 工程分支取得新标识并记录祖先链。工件由标识和版本定位，选定履历可分支 |
| 材料与空间 | 材料标识和实际质量百分比共同限定配方。记录随机种子、模型、轴向位置、相对深度与对应毫米读数 |
| 图纸与工序 | 历史快照保存图纸和实物。路线按名称复用，重新执行前逐步检查 |
| 试样与实验 | `engineering-link/1` 连接模拟取样和试样。一个试样可以承载多项实验。摘要保留实验标识、模型、来源与读数 |
| 分析与报告 | `engineering-index/1` 提供关联、操作序号和有效性。`project.json` 保存事实记录，`report.json` 可重新生成。核对组件、取样指纹和已选择的子包 |

SHA-256 指纹用于发现内容变化，无法证明记录者身份、实验质量或作者权利。摘要里的用户结论仍是用户输入。工坊的模拟热处理、组织和硬化不提高实测可信度。作品与原图保留各自许可。完整工程包会包含明确附加的研究归档，分享前检查私密内容。单独导出研究 ZIP 时，关闭元数据选项会移除工程关联。仍须自行检查图像像素、原始表格和自由文本。

## 操作与复现

通过 727 菜单切换工作环境。选中对象后从 i 查看说明，用 Esc 关闭。若要继续工作，请保存原窗口或先下载副本。离线包用本机 HTTP 服务打开。同源窗口交接依赖 BroadcastChannel，同源指协议、主机和端口全都相同。

- [启动与持续运行的测量方法](COHESION-PERFORMANCE.md)
- [版本迁移](SAVE-MIGRATION.md) · [验证步骤](VALIDATION.md) · [实验复算](REPRODUCIBILITY.md)

**English walkthrough.** Preview a solid workpiece and copy it into the workshop. Design, cut and sample at two positions under Grains. Confirm study returns on both sides. Opt into the full archive for one specimen. Export a workshop ZIP and import it in a clean profile. Under Research choose **Continue from copy**, add an analysis and attach it to the same revision. Use **Library → Project lineage and specimens** to trace both studies. The simulated micrograph has no physical scale. Check use rights before sharing any records.
