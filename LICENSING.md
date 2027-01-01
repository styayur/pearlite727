# Application licensing · 应用授权

## Cohesion · 工程关联

工程索引和工件传输代码沿用站点应用许可。关联不会改变任何图纸、用户记录、照片或第三方资料的权利。工程演示使用合成数据。测试工具、独立浏览器及读屏器无需随 Web 包分发。

## Technē · 制造与数据摘要

工坊界面、数值模型及其打包代码采用 AGPL-3.0-only。文档、脚本和测试沿用 MIT。工程内的用户输入、照片、试样与可选研究包按原权属处理。没有增加生产运行时库。SciPy、Playwright、Jupyter 和 axe-core 用于开发核查，未打包。

[来源与处理](docs/DATA-POLICY.md)列出 K. Goebel 和 A. Agogino 的 [NASA Milling Wear](https://data.nasa.gov/dataset/milling-wear) 及 [NIST 304 不锈钢资料](https://trc.nist.gov/cryogenics/materials/304Stainless/304Stainless_rev.htm)。dist/tech-evidence.json 保存自行计算的分组统计、比较结果与出处。原始信号、文档、曲线图片及第三方显微照片未随应用分发。NASA 记录含高校合作，不能将政府作品条款直接推定为全部原始材料的授权。使用 NIST 数据请核对[数据许可说明](https://www.nist.gov/open/license#data)。

The simulation and editor form the application. Keep authored teaching text and scientific inputs separate. See docs/DATA-POLICY.md. Preserve Rapier 0.19.3 (Apache-2.0) and the historical Three.js MIT notice under dist/vendor.

材料沙盒采用 AGPL-3.0-only。原创教材与测试程序沿用 MIT。外部实验输入、文献、插图和数据按各自来源核验。

Praxis 原创学术手册沿用 dist/guide* 的 MIT 范围。工程引文索引的原创说明同样保留 MIT 许可。实验记录界面、模型、失效字典和其他应用代码采用 AGPL-3.0-only。引文元数据不改变所引用论文、标准、教材和数据各自的许可。MC-2-2 提供者与论文见 [数据规范](docs/DATA-POLICY.md)。报告中的个人输入归各自权利人。未将测试用浏览器、axe-core 或第三方字体打包。

## Episteme observations and original lessons

The numerical extracts in dist/evidence-data.json have separate terms. Keep the creators, linked records, [CC BY 4.0 terms](https://creativecommons.org/licenses/by/4.0/) and change notices with any copies. No endorsement is implied. See [machine-readable credits](licensing.json) for the dataset titles and source workbooks.

- Michal Kresta, Kateřina Konečná and Petra Váňová (2026), [additively manufactured 316L](https://doi.org/10.5281/zenodo.19813205). Selected peaks, sheet summaries, indentation diagonals and HV 1 values.
- Stanislav Seitl, Lucie Malikova, Mohammad Sami Al Khazali, Vit Krivy and Miroslav Vacek (2025), [corrosion and fatigue of S460NL](https://doi.org/10.5281/zenodo.15862656). Selected rows, condition labels and trial splits. Incomplete and possible runout rows omitted.
- Ed Pickering (2020), [continuous cooling transformation observations](https://doi.org/10.5281/zenodo.3628209). Subsampled three measured Grade 3 dilatometer traces by temperature crossing.
- Wilmer Souder and Peter Hidnert (1922), [Thermal Expansion of a Few Steels](https://nvlpubs.nist.gov/nistpubs/ScientificPapers/nbsscientificpaper433vol17p611_A2b.pdf#page=6), US Bureau of Standards, Scientific Paper 433. Selected heating averages transcribed from p. 616. Public domain in the United States. No CC license asserted over this material.

上述实验数值的取样、重组、换算与计算见 scripts/evidence_data.py、dist/evidence.js 和[数据规范](docs/DATA-POLICY.md)。保留原始来源、作者、许可和改动说明。已有 MC-2-2 实测输入继续按原 CC BY 4.0 署名。MIT 仅覆盖项目自编的教材、引文注释和适用文件中的原创部分。没有获得或再分发标准全文、论文插图、整本教材或热力学数据库。晶体坐标核对的是少量数值事实与对称操作。

[Scope by path](licensing.json) uses repository-relative globs. The unchanged dist/icon.svg and its inline copies in index.html and guide.html retain the original MIT grant. Explicit file and third-party terms take precedence, followed by exclusions and retained MIT paths. Review unlisted inputs individually. No grant over user content is implied.

The application as distributed from this change is licensed under **AGPL-3.0-only**. This uses the permission to sublicense in the [original MIT grant](LICENSES/MIT.txt). Preserve its copyright and permission notice in copies and substantial portions. Earlier versions and the rights already granted in [the baseline](https://github.com/styayur/pearlite727/tree/1d8e6708150a94c6604f15ff50667bbeb2095342) remain unchanged.

Distribute the license texts, notices, build scripts and corresponding source for the version you ship. If you modify the program and users interact with your version remotely over a network, prominently offer them its corresponding source at no charge under section 13. Update source links for your build.

旧版及已授予的 MIT 权利不变。再分发须保留原版权和许可声明。分发时提供适用的许可证、通知、构建脚本与同版本对应源码。修改版支持远程网络交互时，请按第 13 条向相关用户显著提供该版本的免费源码入口。

## Empiria laboratory data

**dist/charpy-data.json** — Lee, Isshu, W. Merickel, John, Kasala Sreenivasulu, Yugandhar, Xu, Fei, Tang, Yalei, E. Rittenhouse, Joshua, Vakanski, Aleksandar, Song, Rongjie (2024). [Dataset of Charpy V-notch impact test records of nuclear structural materials](https://doi.org/10.24435/materialscloud:gh-za). CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/. 2026-12-30 · selected curves 1 and 2 from reference 1, columns reordered, source row numbers added.

**dist/nist-tension.json** — Jake Benzing, Newell Moser, Orion Kafka, Jordan Weaver, Nicholas Derimow, Nik Hrabe (2022). [AM Bench 2022 challenge Macroscale Tensile Tests at Different Orientations (CHAL-AMB2022-04-MaTTO)](https://doi.org/10.18434/mds2-2588). NIST non-SRD · https://www.nist.gov/open/license#data. 2026-12-30 · selected 0-X.01-1, machine columns reordered, headers normalized.

This data/work was created by employees of the National Institute of Standards and Technology (NIST), an agency of the Federal Government. Pursuant to title 17 United States Code Section 105, works of NIST employees are not subject to copyright protection in the United States. This data/work may be subject to foreign copyright. The data/work is provided by NIST as a public service and is expressly provided “AS IS.” NIST MAKES NO WARRANTY OF ANY KIND, EXPRESS, IMPLIED OR STATUTORY, INCLUDING, WITHOUT LIMITATION, THE IMPLIED WARRANTY OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, NON-INFRINGEMENT AND DATA ACCURACY. NIST does not warrant or make any representations regarding the use of the data or the results thereof, including but not limited to the correctness, accuracy, reliability or usefulness of the data. NIST SHALL NOT BE LIABLE AND YOU HEREBY RELEASE NIST FROM LIABILITY FOR ANY INDIRECT, CONSEQUENTIAL, SPECIAL, OR INCIDENTAL DAMAGES (INCLUDING DAMAGES FOR LOSS OF BUSINESS PROFITS, BUSINESS INTERRUPTION, LOSS OF BUSINESS INFORMATION, AND THE LIKE), WHETHER ARISING IN TORT, CONTRACT, OR OTHERWISE, ARISING FROM OR RELATING TO THE DATA (OR THE USE OF OR INABILITY TO USE THIS DATA), EVEN IF NIST HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. To the extent that NIST may hold copyright in countries other than the United States, you are hereby granted the non-exclusive irrevocable and unconditional right to print, publish, prepare derivative works and distribute the NIST data, in any medium, or authorize others to do so on your behalf, on a royalty-free basis throughout the world. You may improve, modify, and create derivative works of the data or any portion of the data, and you may copy and distribute such modifications or works. Modified works should carry a notice stating that you changed the data and should note the date and nature of any such change. Please explicitly acknowledge the National Institute of Standards and Technology as the source of the data: Data citation recommendations are provided at https://www.nist.gov/open/license . Permission to use this data is contingent upon your acceptance of the terms of this agreement and upon your providing appropriate acknowledgments of NIST’s creation of the data/work.

The dataset registry is original metadata and attribution. No P92 observations, UHCSDB or MetalDAM photographs, third-party standards, or thermodynamic databases are redistributed. Local user records remain under their respective terms.

## Consolidation

The specimen manager and project format implementation fall under the application licence. Test fixtures, original documentation and test scripts retain the existing MIT scope. No browser binaries, hosted actions, fonts, private projects or external microscopy images are redistributed. The archive format does not change the rights attached to its contents.

Thalassa 的原创课程讲稿和书目索引沿用 MIT。图形交互、模型与编辑器按应用许可。章节中的公式推导、习题和示意图自行编写，不包含标准原文或受限制的标准表格。

Credit for the VP1304 open water observations goes to **Schiffbau-Versuchsanstalt Potsdam (SVA Potsdam)** and U. H. Barkmann, [Report 3752](https://www.sva-potsdam.de/wp-content/uploads/2016/04/SVA_report_3752.pdf), pp. 2.7 and 2.11 (2011). The [PPTC data notice](https://www.sva-potsdam.de/en/potsdam-propeller-test-case-pptc/) permits use with acknowledgement. We selected numerical observations from the two gap-force corrected runs. No report pages, drawings or images are included. Keep this credit with the data. Separate rights apply to user imports.

## Thalassa · Test data and code

The application continues under AGPL-3.0-only. For individual files, check the [path rules](licensing.json). The original lessons and bibliography entries listed under `retainedMIT` keep their MIT terms, even where a broader application pattern also matches. Standalone documentation, tests and verification scripts retain their existing terms. No external solver, full standard, proprietary drawing or third-party teaching figure is bundled.

Credit **SVA Potsdam**, U. H. Barkmann, Potsdam Propeller Test Case (PPTC), [Report 3752](https://www.sva-potsdam.de/wp-content/uploads/2016/04/SVA_report_3752.pdf), 2011, pp. 2.7 and 2.11. The [provider](https://www.sva-potsdam.de/en/potsdam-propeller-test-case-pptc/) permits use of test data with acknowledgement. We transcribed the numerical observations in dist/t-open-water.json and derived separate interpolation errors. Retain this attribution. No additional grant over the reports, drawings or charts is implied. See [data conditions](docs/DATA-POLICY.md).
