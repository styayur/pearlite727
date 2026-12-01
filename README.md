# PearLite727 · 珠熹727

以三维模型为中心的开源冶金学习沙盒，探索**成分—工艺—组织—性能**之间的联系。主界面保持简洁；选择对象后，按 **I** 或点击 **i** 查看术语解释、计算假设和来源。

**当前版本：v0.1.0 教学原型。** 已有可计算、可观察的实验模块；它还不是完整的钢热处理求解器。已完成核心数值测试及桌面、390 px窄屏的代表性交互检查；具体覆盖与限制见 docs/VALIDATION.md。

> **English:** PearLite727 is a model-centered, open-source metallurgy learning sandbox. It combines approximate Fe–Fe₃C equilibrium calculations, illustrative 3D structures, a reproducible solidification experiment, and condition-specific reference data. It is an educational prototype, not a validated materials-property or heat-treatment predictor.

## 本版可以做什么

| 观察模式 | 已实现的内容 | 如何理解结果 |
| --- | --- | --- |
| 组织 | 点选铁—渗碳体相图；计算已覆盖区域的相组成和质量分数；比较钢缓冷后的珠光体与先共析组织；旋转和剖切三维形貌 | 常压二元 Fe–Fe₃C **亚稳平衡**（暂不考虑石墨稳定体系）的分段线性教学近似。三维形貌、显示体积不等于实测金相或精确体积分数 |
| 晶胞 | BCC 体心立方、FCC 面心立方、HCP 密排六方；置换/间隙固溶与多相混合示意 | 区分晶胞（晶体排布的重复单元）、晶核（开始长大的晶体）和晶粒（取向大致相同的晶体区域）；Fe₃C 小球图只说明原子数比，不重建真实渗碳体晶体结构 |
| 凝固 | 均质/异质形核、过冷、潜热释放和再辉；散热强度对照；孕育示意；曲线与组织回看 | 计算热量平衡的**非标定教学模型**。时间为归一化 τ，晶粒尺寸为相对长度，不预测秒、微米或设备效果 |
| 试样 | 对比同一 Ovako C45 047A、名义直径 20 mm 圆棒的 +N 正火与 +QT 淬火回火资料；线弹性加载示意 | 厂家在指定状态和尺寸区间给出的参考数据，不是成分输入后的程序预测，也不是同一炉次的配对实验；不计算塑性、断裂或真实失效 |

另有六个交互挑战：找到珠光体、一半珠光体、进入奥氏体、碳的位置、捕捉第一粒晶体、给试样选择材料状态。上下文信息入口集中说明知识点与证据，实验记录可以导出、按版本检查后读取并重放；对照曲线由保存参数重新计算。

**关键术语：**相是结构与成分性质均一的部分；组织是相的形态、数量与空间配置。过冷指低于平衡凝固温度仍保持液态；潜热是相变释放或吸收的热量；再辉是凝固放热造成的短暂回温。线弹性表示应力与应变成正比且卸载后可恢复；屈服表示开始明显的永久变形。

## 本地运行

需要 Python 3 和现代浏览器。优先使用 WebGL 2；不支持时自动使用 Canvas 软件投影，保留旋转与观察。进入项目目录后运行：

```bash
python3 -m http.server --directory dist
```

打开 <http://localhost:8000>。请通过本地 HTTP 服务访问，不要直接双击 HTML：浏览器对本地文件的 JavaScript 模块有访问限制。

Three.js 固定为 **0.180.0**，本版使用的模块和 OrbitControls 已放入 `dist/vendor/`；运行页面不需要 CDN、账户或在线 API。断网时应继续可运行本地实验，信息入口中的外部文献链接需要联网。`package.json` 与锁文件记录依赖版本；运行已有 `dist/` 不需要重新执行安装或构建。

## 计算与测试

安装支持 ECMAScript 模块及内置测试运行器的 Node.js 后，在项目根目录执行：

```bash
node --test tests/*.test.mjs
```

核心接口：

```js
import { equilibrium, slowCooled, pureIronState, reactions } from './dist/science.js';
import { simulateCooling, coolingSweep } from './dist/thermal.js';

const phases = equilibrium(0.76, 900); // wt%C、°C；返回相及质量分数
const product = slowCooled(0.39);      // 理想缓冷到727°C刚下方的组织组成
const run = simulateCooling({
  cooling: 1,                         // 0.25–4，无量纲散热强度
  nucleation: 'heterogeneous',
  treatment: 'none',                 // none / inoculation
  seed: 727,
});
const comparison = coolingSweep({ seed: 727 });
```

纯计算层与三维渲染层独立。测试重点包括成分守恒、相/组织比例边界、转变温度的未定比例、无效输入、热量账本、固相分数边界和同种子重播。单元测试通过不等于浏览器、手机或科学模型已全面验收。

## 需要先知道的边界

- `slowCooled()` 的钢组织比例对应 **727°C 刚下方**，不是室温精确组织比例。室温平衡相组成由 `equilibrium()` 单独计算。
- 数据集固定使用 0.76、0.022、2.14、4.30、6.67 wt%C 等教学口径；不能把其他教材的 0.77、0.80、2.11、6.70 静默拼入同一组计算。
- 在恰好发生共析、共晶、包晶或纯铁相变的温度，成分和温度不足以唯一确定转变进度；结果用 `null` 表示未定比例，不能当作 0%。
- 高碳侧部分液相边界和铸铁缓冷组织比例暂未定量覆盖，接口会显式返回不支持；石墨化、灰铸铁等不在当前亚稳模型内。
- 平衡相图不能预测实际淬火组织、硬度或强度。TTT（等温转变图）、CCT（连续冷却转变图）、真实相变动力学和完整退火/正火/淬火/回火求解尚未实现。
- 晶粒细化、固溶、加工硬化、第二相强化的完整机制实验，以及多元成分、自定义材料数据导入、实测振动/超声/电磁处理效果、试样失效均在后续路线图中。
- 选择尚未建模的处理机制，不能产生杜撰的设备增益。热模型目前只计算无处理与孕育示意。

## 项目结构

```text
dist/                  可直接运行的静态网页
  science.js           平衡相与缓冷组织教学模型
  thermal.js           形核—凝固—潜热模型
  data.js              学习挑战、材料参考行、来源及解释
  vendor/              固定版本 Three.js 与原始许可
tests/                 独立计算层测试
docs/ROADMAP.md         完整需求、优先级、验收与下一阶段任务
docs/DATA-POLICY.md     数据身份、单位、来源和新增数据流程
```

路线图见 [docs/ROADMAP.md](docs/ROADMAP.md)，数据规范见 [docs/DATA-POLICY.md](docs/DATA-POLICY.md)。

## 来源与许可

相图与原理参考 Cambridge、Iowa State、ASM 作者公开材料；C45 参考值来自 [Ovako C45](https://steelnavigator.ovako.com/steel-grades/c45/)，具体状态和尺寸见 `dist/data.js`。形核和潜热模块在返回值中附有自己的模型说明与来源。完整对应关系见数据规范和页面 **i** 入口。

项目原创代码采用 [MIT](LICENSE)。Three.js 与 OrbitControls 保留上游 MIT 许可，见 `dist/vendor/THREE-LICENSE.txt`。本版三维几何与图形由项目代码生成，没有拷贝第三方照片、显微图或教材插图。引用资料、数据库及未来导入资产的权利分别归其提供方；项目 MIT 许可不会重新许可这些第三方内容。
