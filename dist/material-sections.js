import { CONST, equilibrium, slowCooled } from './science.js';
import { isPureIron, preset } from './material-recipes.js';
import { quenchedProduct, temperReduction } from './material-temper.js';
import { isReference, fractionOf, referenceInfo } from './kinetics.js';

const catalog = {
  alpha: ['铁素体', '#bacbd0', 'phase', '体心立方的铁基固相，碳在晶格间隙中的溶解度很低。'],
  gamma: ['奥氏体', '#77aaa8', 'phase', '面心立方的铁基固相，可容纳较多间隙碳，是钢淬火转变的母相。'],
  delta: ['δ 铁素体', '#91bdb6', 'phase', '高温体心立方铁基固相。降温时可先转变为面心立方奥氏体。'],
  cementite: ['渗碳体', '#c49b6a', 'phase', '正交晶系的铁碳化合物 Fe₃C。铁、碳原子数比为三比一。'],
  'proeutectoid-ferrite': ['先共析铁素体', '#bacbd0', 'phase', '缓冷亚共析钢时，先从奥氏体中析出的体心立方铁素体；剩余奥氏体可转变为珠光体。'],
  'proeutectoid-cementite': ['先共析渗碳体', '#c49b6a', 'phase', '过共析钢缓冷时，先于共析反应从奥氏体中析出的 Fe₃C。'],
  pearlite: ['珠光体', '#927663', 'structure', '奥氏体发生共析转变后，铁素体和渗碳体协同长大。切面可用交替条纹示意两相层片。'],
  ledeburite: ['低温莱氏体', '#a78a70', 'structure', '亚稳共晶路径先生成奥氏体与渗碳体。继续缓冷，共晶中的奥氏体可形成珠光体。这里标出共晶来源的区域，初生组织及各区占比未定量。'],
  'primary-austenite-products': ['初生奥氏体的转变区', '#918881', 'structure', '亚共晶成分先析出初生奥氏体；缓冷后可见它的转变产物。剩余熔体发生共晶反应，形成另一类区域。'],
  'primary-cementite': ['初生渗碳体', '#b89a73', 'phase', '过共晶成分在亚稳白口铸铁路径中先析出渗碳体，剩余熔体凝固形成共晶组织。'],
  martensite: ['马氏体', '#728898', 'phase', '奥氏体快速冷却后，晶格通过切变重排，碳来不及充分扩散。板条纹理示意这种产物，保留奥氏体量未计算。'],
  bainite: ['贝氏体', '#7d958f', 'structure', '奥氏体在珠光体转变温度以下、马氏体转变之上的等温保持中转变的组织。三维几何与切面纹样为示意，数量分数来自实验参考钢的实测曲线。'],
  tempered: ['回火马氏体组织', '#88988e', 'structure', '淬火后再次在共析温度以下受热，过饱和碳重新分配，形成铁素体基体与弥散碳化物。析出物尺寸和体积分数未计算。'],
  quenching: ['快速冷却中的母相', '#89a2ac', 'unknown', '冷却已从奥氏体开始。转变进度、残余奥氏体和各产物的比例尚未定量。'],
  liquid: ['液相', '#ce876c', 'phase', '液体没有固定的晶格取向。熔清后再次凝固会形成新晶粒。'],
  copper: ['铜固相（FCC）', '#cb9774', 'phase', '面心立方的纯铜固相。相邻晶粒可有不同取向，切面颜色用来帮助辨认。'],
  aluminium: ['铝固相（FCC）', '#b9c8c9', 'phase', '面心立方的纯铝固相。晶粒之间可有取向差，纯铝冷却不产生钢的马氏体。'],
  unresolved: ['组织待定', '#a8a29c', 'unknown', '这条成分或处理路径缺少组织模型。剖面保留材料轮廓，具体相比例和形貌待定。'],
};

export function constituentName(id) {return catalog[id]?.[0]??catalog.unresolved[0]}

function section(id, extra = {}) {
  const [name, color, kind, description] = catalog[id];
  return { id, name, color, kind, description, evidence: 'illustrative', fraction: null, ...extra };
}

export function constituents(item) {
  const { recipe: r, thermal: s } = item;
  if (isReference(item)) {
    const k = item.kinetics, f = fractionOf(item);
    if (k.phase === 'austenitized') return [section('gamma', { referenceMassFraction: 1,
      referenceCondition: `${referenceInfo.austenitizationC} °C × ${referenceInfo.austenitizationSeconds} s 实验奥氏体化 · 晶粒 ${referenceInfo.priorAusteniteGrainSizeUm} µm` })];
    const held = `${k.holdT} °C 等温保持 · measured（第三方曲线）`;
    const rows = [section('bainite', { referenceMassFraction: f, referenceCondition: held })];
    if (f < 1) rows.push(section('gamma', { referenceMassFraction: 1 - f, referenceCondition: '未转变的剩余奥氏体（实测分数）' }));
    return rows;
  }
  if (s.solidFraction === 0) return [section('liquid')];
  if (isPureIron(r) && s.temperature === CONST.T_MELT && s.solidFraction === 1) return [section('delta')];
  if (s.solidFraction === null) {
    const eq = equilibrium(r.carbon, s.temperature);
    return eq.invariant ? eq.phases.map(p => section(p.id)) : [section('unresolved')];
  }
  if (r.carbon === null || isPureIron(r) && s.solidFraction !== null && s.solidFraction < 1) {
    const solid = r.carbon === null ? preset(r.id).id : s.temperature >= CONST.T_GAMMA_DELTA ? 'delta' : 'gamma';
    const result = [section(solid)];
    if (s.solidFraction < 1) result.push(section('liquid'));
    return result;
  }
  if (quenchedProduct(s.structure)) {
    const legacy = s.legacyTemperProgress != null;
    const q = s.temperProgress;
    const reduction = temperReduction(s);
    const id = reduction > 0 ? 'tempered' : s.structure;
    const row = section(id);
    const label = legacy ? `旧版进度 ${s.legacyTemperProgress.toFixed(3)}，新增处理量` : '示意处理量';
    row.name += `（${label} ${q.toFixed(3)}）`;
    // Discrete tint also keys the section atlas cache. Use the same visual
    // bin for lath contrast so a cached diagram never outlives its inputs.
    const band = reduction > 0 ? Math.max(1, Math.round(reduction * 16)) : 0;
    row.temperBand = band;
    const rgb = [114 + 2 * band, 136 + band, 152 - band];
    row.color = '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
    return [row];
  }
  if (['quenching', 'unresolved'].includes(s.structure)) return [section(s.structure)];
  if (!isPureIron(r) && s.structure === 'slow-cooled' && s.temperature < CONST.T_EUTECTOID) {
    const c = r.carbon;
    if (c === CONST.C_CEMENTITE) return [section('cementite')];
    const state = slowCooled(c);
    if (!state.supported) {
      const rows = [section('ledeburite')];
      if (c < CONST.C_EUTECTIC) rows.push(section('primary-austenite-products'));
      if (c > CONST.C_EUTECTIC) rows.push(section('primary-cementite'));
      return rows;
    }
    const rows = state.constituents.map(p => section(p.id === 'ferrite' ? 'alpha' : p.id,
      { referenceMassFraction: p.fraction, referenceCondition: '理想缓冷至 727°C 刚下方' }));
    // At low carbon the ferrite solubility limit falls further on cooling.
    if (c <= CONST.C_FERRITE_EUTECTOID && equilibrium(c, s.temperature).phases.some(p => p.id === 'cementite'))
      rows.push(section('cementite'));
    return rows;
  }
  const eq = equilibrium(r.carbon, s.temperature);
  return eq.supported ? eq.phases.map(p => section(p.id, { referenceMassFraction: p.fraction,
    referenceCondition: '当前温度的亚稳平衡示意' })) : [section('unresolved')];
}
