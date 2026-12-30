import {element} from './guide-plot.js';
import {english} from './i18n.js';

// A term links back to an experiment and sideways to a related concept.
export const glossary=[
 ['alpha','ferrite','gamma',"铁素体","铁原子围出一个立方体，中心也有一颗铁原子。","α 是少量碳溶入体心立方铁形成的固溶体。","在 A₁ 附近，α 最多约溶入 0.022 wt% C。其余碳须转移到别的相中。"],
 ['gamma','austenite','carbide',"奥氏体","铁原子围出的立方体每个面中心也有原子。","γ 是面心立方铁中的间隙固溶体，能溶入较多碳。","越过 A₃ 或 Acm 后，贫碳铁素体或富碳渗碳体开始形成。"],
 ['carbide','cementite','structure',"渗碳体","每三个铁原子对应一个碳原子。","Fe₃C 是正交晶系的亚稳碳化物。","在本图右边界，传统教学值取 6.67 wt% C。"],
 ['quench','quenching','ttt',"淬火","让高温钢很快冷下来，碳来不及走远。","奥氏体快速冷却可抑制扩散型转变，并在足够低的温度形成马氏体。","硬度、残余应力和开裂风险取决于成分、尺寸和路径，平衡相图不能给出这些结果。"],
 ['clearance','fits','tol',"间隙与过盈","孔比轴大就有空隙，比轴小就要克服过盈。","孔径减轴径是带符号间隙，负值的绝对值是过盈量。","极限间隙跨过零时是过渡配合。单次装配只能看到其中一个结果。"],
 ['resolution','measurement','uncertainty',"分度值","相邻两条刻线差多少。","相邻刻线对应的量值之差，用被测量的单位表示。","刻线细不保证示值误差小。先调零，再检查重复性。"],
 ['phase','phase-diagram','structure',"相","一块材料里性质和结构一致的一类部分。","相具有相同的物理、化学状态，可由界面与其他相分开。","在两相区，系线两端给成分，杠杆定律给质量比例。"],
 ['structure','pearlite','phase',"组织组成物","显微镜下能分辨的一类图案。","按形貌和形成过程识别的组成单元，可含多相。","珠光体由铁素体和渗碳体交替排列。层片间距还受冷却条件影响。"],
 ['lever','phase-diagram','phase',"杠杆定律","总成分越靠近哪一端，那种相就越多。","等温系线上，每相质量分数等于对侧臂长除以全长。横轴用质量百分比。","在三相恒温反应线上，仅凭总成分不能算出反应进度。"],
 ['nucleus','undercooling','grain',"形核","液体里出现能继续长大的小晶体。","形成稳定新相核心要克服增加界面所需的能量。","过冷可增加凝固驱动力，实际形核还依赖可用界面与原子迁移。"],
 ['grain','grain-size','defect',"晶粒","同一块金属里，原子朝向相同的一小片。","晶界分隔取向不同的晶体区域。","晶界会阻碍位错滑移，也可成为形核位置。"],
 ['defect','strengthening','grain',"位错","晶格里沿一条线排列错开的地方。","位错是晶体线缺陷，滑移能产生塑性形变。","冷作增殖的位错彼此阻碍，使继续塑变更难。"],
 ['solution','solutions','phase',"固溶体","有些原子混进另一种晶格，仍保持一个相。","溶质以置换或间隙方式进入溶剂晶格。","超过固溶度后，平衡下可能出现第二相。"],
 ['ttt','kinetics','cct',"等温转变 TTT","在一个温度等多久才会变化？","按多个等温试验的指定转变量时间绘制温度与时间的关系。","用同钢种、同前处理的记录比较。相图没有时间轴。"],
 ['cct','kinetics','ttt',"连续冷却转变 CCT","边降温边看组织何时改变。","用多条连续冷却路径标出转变温度和时间。","实测点间的折线只作读图辅助，不能外推任意冷速。"],
 ['tol','fits','uncertainty',"公差","尺寸允许变动的总宽度。","上极限尺寸减下极限尺寸，宽度非负。","改变基本偏差能平移公差带。实际装配还受形状影响。"],
 ['uncertainty','measurement','datum',"测量不确定度","给读数配一个合理的分散程度。","表征赋予被测量的量值分散性的非负参数。","重复测量能减少均值的随机分量，不能消除共同的零偏。"],
 ['datum','geometry','tol',"基准","先定好从哪里、朝哪个方向量。","由实际基准要素建立的理想参考要素。","形状公差通常独立于基准，方向和跳动要用到参考。"]
].map(([id,chapter,related,name,plain,definition,deep])=>({id,chapter,related,name,plain,definition,deep}));

export function termMatches(term,words) {
  const values=[term.name,term.plain,term.definition,term.deep];
  const haystack=[term.id,...values,...values.map(english)].join(' ').normalize('NFKC').toLowerCase();
  return words.every(w=>haystack.includes(w));
}
export function discover(host) {
  const links=element(host,'div','','pg-links');
  for(const [id,title] of [['phase-diagram',"冷却一度"],['praxis',"做材料实验"],['measurement',"动手测量"],['fits',"装配孔与轴"],['geometry',"检查形状"],['precision',"试制一批"]]) {
    const link=element(links,'a',title);
    link.dataset.chapter=id;link.href='#guide/'+id;
  }
  const search=element(host,'input');
  search.type='search';search.placeholder="查概念，如晶粒、TTT、fit";
  search.setAttribute('aria-label',"双语词典");
  const section=element(host,'div','','lexicon');
  function draw() {
    section.replaceChildren();
    const words=search.value.trim().normalize('NFKC').toLowerCase().split(/\s+/);
    for(const t of (search.value.trim()?glossary.filter(t=>termMatches(t,words)):glossary)) {
      const row=element(section,'details');
      const summary=element(row,'summary',t.name);
      summary.append(' · ',t.plain);
      element(row,'p',t.definition);
      const more=element(row,'details');
      element(more,'summary',"再深一步");
      element(more,'p',t.deep);
      const related=glossary.find(v=>v.id===t.related);
      const jump=element(row,'button',related.name);
      jump.onclick=()=>{
        search.value='';draw();
        const next=section.children[glossary.indexOf(related)];
        next.open=true;next.firstChild.focus();
      };
      const link=element(row,'a',"去观察");
      link.dataset.chapter=t.chapter;link.href='#guide/'+t.chapter;
    }
    if(!section.children.length)element(section,'p',"换一个词，或搜索手册全文。");
  }
  search.oninput=draw;draw();
}
