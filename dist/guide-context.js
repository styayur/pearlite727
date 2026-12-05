import { anchorFor } from './guide-content.js';
import { constituents, presets } from './materials.js';
import { batchOf } from './material-flow.js';
import { containerSpec } from './containers.js';
import { isReference, fractionOf, displaySeconds } from './kinetics.js';

// Resolve only the entry from the workshop. Following a chapter link always
// opens the chapter the reader selected, even when a specimen is attached.
export function entryChapter(key, item) {
  if (item?.container && ['inspect','inventory','materials'].includes(key)) return 'foundry';
  if (item?.container) item=batchOf(item)??item;
  const chapter = anchorFor(key);
  if (chapter === 'heating' || chapter === 'slow-cooling') {
    const r = item?.recipe;
    if (r?.id === 'copper') return 'copper-thermal';
    if (r?.id === 'aluminium') return 'aluminium-thermal';
    if (r?.carbon === 0) return 'iron-thermal';
  }
  if (key === 'liquid' && item?.recipe && item.recipe.carbon !== 0)
    return 'melting';
  if (key === 'inspect' && item?.kind === 'hammer') return 'assembly';
  return chapter;
}

const shapeNames = {block:'块', rod:'棒', sheet:'片'};
const processNames = {heat:'加热', slow:'缓冷', temper:'回火', quench:'淬火'};

export function specimenIntro(chapter, item, scene) {
  if (!item) return '';
  if (item.container) {
    const spec=containerSpec(item.container.kind),batch=batchOf(item);
    if (chapter==='foundry') return item.name+'的空腔为 '+spec.capacity+' cm³。'+
      (batch?'当前批次 '+batch.id+' 含 '+batch.flow.mass.toFixed(2)+' g '+batch.recipe.name+'。':'目前为空，可以装入材料。');
    item=batch??item;
  }
  if (chapter === 'kinetics' && isReference(item)) {
    const k = item.kinetics, seconds = displaySeconds(item);
    if (k.phase === 'austenitized') return '这件 MC-2-2 参考钢处于数据集给定的奥氏体化状态（960 °C × 1800 s，晶粒约 50.5 µm），可以选择实测温点开始等温保温。';
    return `这件参考钢正在 ${k.holdT} °C 等温，实验时间 ${+seconds.toFixed(1)} s，实测贝氏体分数 ${+(fractionOf(item) * 100).toFixed(1)}%。` +
      (k.phase === 'holding' ? '分数读取实验曲线，回放倍率只影响演示速度。' : k.phase === 'paused' ? '保温已暂停，实验时间保留。' :
        k.phase === 'ended' ? '已到达该温点实测曲线的终点。' : '保温已终止，实验时间与分数保留。');
  }
  const { recipe, thermal } = item;
  const parent = item.parent && scene?.items.find(p => p.id === item.parent);
  const motion = (parent || item).motion;
  const role = parent ? (parent.parts[0] === item.id ? '锤头' : '柄') : '';
  const subject = role ? '这把锤的' + role : item.name || recipe?.name || '这件物品';
  if (['copper-thermal','aluminium-thermal','iron-thermal','heating','slow-cooling','melting','quenching','tempering'].includes(chapter) && recipe && thermal) {
    const fraction = thermal.solidFraction;
    const state = fraction === 1 ? '完全固态' : fraction === 0 ? '完全液态' :
      fraction == null ? '固相比例未定' : '固液共存，固相约占 ' + +(fraction * 100).toFixed(1) + '%';
    const name = role ? subject + '使用' + recipe.name : recipe.name + (shapeNames[item.shape] || '');
    const process = processNames[thermal.process?.mode];
    let description = name + '当前为 ' + +thermal.temperature.toFixed(2) + ' °C，' + state + '。';
    if (process) description += '当前热过程为' + process + '，目标温度 ' + thermal.process.target + ' °C。';
    if (chapter === recipe.id + '-thermal' && ['copper','aluminium'].includes(recipe.id)) {
      const melting = presets.find(p => p.id === recipe.id).meltingPoint;
      description += '可在热历史中查看 ' + melting + ' °C 附近的温度与固相比例。';
    } else if (fraction === 1) description += '此刻剖面可辨认' + constituents(item).map(c => c.name).join('、') + '。';
    return description;
  }
  if (chapter === 'assembly' && item.kind === 'hammer' && item.parts?.length === 2) {
    const parts = item.parts.map(id => scene?.items.find(p => p.id === id)?.name ?? id);
    return '这把锤的锤头是' + parts[0] + '，柄是' + parts[1] + '。可以单独查看其中一件，再比较两者的热历史。';
  }
  if (chapter === 'section') {
    const view = item.id && scene?.section === item.id ? '剖面已经打开' : '可以沿观察面查看内部';
    return subject + '，' + view + '。剖视时，拿持和碰撞仍按整件外形计算。';
  }
  if (chapter === 'handling' || chapter === 'collision') {
    if (scene?.held && (scene.held === item.id || scene.held === item.parent))
      return subject + '正拿在手中。试着缓慢转动它，观察最先靠近障碍物的是哪一端。';
    if (item.stored) return subject + '已收进收藏，取回后可以继续拿持和移动。';
    if (motion?.sleeping) return subject + '已经落稳。再次拿起或受到碰撞时会恢复运动。';
    if (motion?.linear) return subject + '当前的移动速率约为 ' + +Math.hypot(...motion.linear).toFixed(1) + ' cm/s。';
  }
  if (chapter === 'contact') {
    if (item.kind === 'punch') return '这个压头的端面决定接触区域。拿起它，在完全凝固的试样表面选定落点，再观察新增的压痕。';
    if (item.kind === 'hammer') return '这把锤的锤头负责压入，柄也会碰到障碍物。敲击前可在部件菜单中查看锤头的材质和热处理记录。';
    if (thermal?.solidFraction !== 1 && thermal) return subject + '尚未确认完全凝固，当前无法留下新的加工压痕。可以先在热历史中查看固相比例。';
    if (Array.isArray(item.marks)) {
      const tool = scene?.items.find(p => p.id === scene.held);
      const drive = tool?.kind === 'hammer' ? '手中的锤' : tool?.kind === 'punch' ? '手中的压头' : '';
      return subject + '表面已记录 ' + item.marks.length + ' 处加工痕迹。' +
        (drive ? drive + '主动接触它时才会记录新痕。' : '用相同的工具和力度，可以比较不同落点留下的凹深。');
    }
  }
  if (chapter === 'storage' && item.stored) return subject + '已收进个人收藏。取回后仍可沿原编号查看加工经历。';
  if (chapter === 'inventory' || chapter === 'materials') {
    if (recipe) return '取用' + recipe.name + '时，每一件都有自己的编号和热历史。' +
      (Number.isFinite(recipe.carbon) ? '这份配方含碳 ' + recipe.carbon + ' wt%C。' : '可用两件同配方材料比较加热前后的变化。');
    if (item.kind === 'hammer') return '可以直接从物品栏取用组合锤。取出后打开部件菜单，分别查看它的锤头和柄。';
    if (item.kind === 'punch') return '可以直接取用压头，再选定试样上的落点，比较相同力度在不同材料上留下的压痕。';
  }
  if (role && chapter === 'assembly') return subject + '使用' + item.recipe.name + '。拆下、换件或再装配时，可以沿它自己的编号追踪加工经历。';
  return '';
}
