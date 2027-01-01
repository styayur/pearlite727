# Thalassa · 从一张轴图到两次复验

到[工程课程与轮机实验](https://styayur.github.io/pearlite727/thalassa.html#courses)选课程，也可以在制造工坊把当前工程送入 Thalassa。这里操作的是一份独立副本。在页首切换工件，第二个选择框用于轴套等配对件。换站保留当前参数。离开页面前，在「工程」中保存需要的结果并导出 ZIP。外部参考链接需要联网。

## 为什么冷装通过，运行时仍有问题

打开[传动轴综合任务](https://styayur.github.io/pearlite727/thalassa.html#voyage)。第一次保留中碳钢、轴径 50 mm、转速 800 r/min、轴向拉力 12 kN 和轴温 85 °C。记录初配直径间隙 0.018 mm。逐步取料、粗车、油冷、精车磨削、加工轴套和检验。查看每步的身份、修订号、剩余质量和切屑。量具读数是模拟值。

1. 冷装后，先预测两段轴的伸长。把每段的长度除以弹性模量和截面积的乘积，相加再乘轴力。与有限元结果、左端反力和应变能核对。
2. 冷态几何下先按 1 200 N、55 °C 供油条件计算。再将轴套置于 30 °C，改用轴系反力。直径间隙为热态孔径减热态轴径。若非正，油膜模型失去前提。支座反力为负时还要复查支承是否脱空。
3. 勾选已核查的观察，写下解释。试把改制直径间隙定为 0.075 mm，中座抬高 0.020 mm。加工第二组独立的轴和轴套，重新测量、计算和评价。这两个改变同时发生。若要辨认各自影响，请保留工件重新立项，每次只改一项。
4. 用「工程 → 记录本次计算」加入快照，再导出工程 ZIP。另存工坊副本可在 Technē 复查每道加工。复算方法见[科研复现](REPRODUCIBILITY.md)。通过教学验算仍需材料证明、实测载荷、油品数据和适用规范才能讨论实机安全。

## 从问题选择实验

|问题|可操作的例子|依据与范围|
|---|---|---|
|图上的两道尺寸能保证装配吗|[配合与尺寸链](https://styayur.github.io/pearlite727/thalassa.html#fits)，改孔偏差，比较最坏组合、选件与温升|[互换性与计量](INTERCHANGEABILITY.md)|
|漏掉的视图能唯一恢复吗|[移动剖切面、查错与重建](https://styayur.github.io/pearlite727/thalassa.html#drawing)|[制图教材](ENGINEERING-DRAWING.md)及[实验](DRAWING-LAB.md)|
|测得的应变怎样对应载荷|[应变花](https://styayur.github.io/pearlite727/thalassa.html#stress/rosette)，旋转取向|[连续介质](CONTINUUM-MECHANICS.md)|
|孔边峰值受网格影响多大|[平板](https://styayur.github.io/pearlite727/thalassa.html#fem/plate)，改网格看收敛|[有限元](FINITE-ELEMENTS.md)|
|热态间隙是否足够|[短轴承](https://styayur.github.io/pearlite727/thalassa.html#bearing)与[轴系](https://styayur.github.io/pearlite727/thalassa.html#shaft)|[摩擦与润滑](TRIBOLOGY.md)、[推进轴系](SHAFTING.md)|
|曲柄角确定后，活塞往哪边走|[锁定曲柄角](https://styayur.github.io/pearlite727/thalassa.html#diesel)，对照精确和近似解|[柴油机](MARINE-DIESEL.md)|
|阀杆开度与远传读数不符怎么办|[泵与管网](https://styayur.github.io/pearlite727/thalassa.html#flow)，改变局部损失|[流体与辅机](HYDRODYNAMICS.md)|
|相同的点状损伤可能有哪些原因|[材料与介质](https://styayur.github.io/pearlite727/thalassa.html#materials)、[调查](https://styayur.github.io/pearlite727/thalassa.html#failure/F6)|[海洋环境](MARINE-MATERIALS.md)、[八个案例](FAILURE-LAB.md)|
|同一桨改变转速后，测得的系数还能用吗|[敞水试验和实测导入](https://styayur.github.io/pearlite727/thalassa.html#evidence)|[数据条件及许可](DATA-POLICY.md)|

## English

Open [Courses](https://styayur.github.io/pearlite727/thalassa.html?lang=en#courses) or send a copy from Technē. The [Voyage](https://styayur.github.io/pearlite727/thalassa.html?lang=en#voyage) records two builds. Compare diametral clearance at assembly and under load. Read the reaction signs before interpreting the film result. Record a separate observation for each build. Use Project → Keep this result → Backup ZIP before leaving. Reopen a copy in another browser and verify the part IDs. These teaching examples do not establish compliance or authorize service.
