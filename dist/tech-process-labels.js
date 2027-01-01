const labels={
  turn:['外圆粗车','Rough turn'],finish:['精车','Finish turn'],step:['车台阶','Shoulder turn'],groove:['切槽','Groove'],
  face:['车端面','Face'],part:['切断','Part off'],chamfer:['倒角','Chamfer'],grind:['外圆磨削','Cylindrical grind'],
  drill:['钻孔','Drill'],expand:['扩孔','Enlarge hole'],ream:['铰孔','Ream'],bore:['镗孔','Bore'],hone:['珩磨','Hone'],
  gear:['切齿','Cut gear'],profile:['按图车轮廓','Turn profile'],plane:['平面铣削','Face mill'],ledge:['铣台阶','Mill ledge'],
  pocket:['铣型腔','Mill pocket'],slot:['槽铣','Mill slot'],spot:['孔位钻削','Plunge drill'],flatGrind:['平面磨削','Surface grind'],
  forge:['自由锻','Open die'],die:['模锻','Closed die'],upset:['镦粗','Upset'],elongate:['拔长','Draw out'],
  roll:['轧制','Roll'],extrude:['挤压','Extrude'],draw:['拉拔','Draw'],cast:['铸造','Cast'],weld:['焊接','Weld'],
  additive:['增材制造','Deposit'],heat:['整体热处理','Heat treat'],harden:['表面淬火','Surface harden'],
  water:['水冷','Water'],oil:['油冷','Oil'],air:['空冷','Air'],furnace:['炉冷','Furnace'],
  butt:['对接','Butt'],lap:['搭接','Lap'],corner:['角接','Corner'],joint:['接头','Joint'],cooling:['冷却','Cooling'],
  temperature:['峰温','Peak'],allowance:['单边余量','Radial stock'],depth:['深度','Depth'],width:['宽度','Width'],
  x0:['起点 X','Start X'],x1:['终点 X','End X'],y0:['起点 Y','Start Y'],y1:['终点 Y','End Y'],x:['位置 X','Position X'],
  diameter:['目标直径','Target Ø'],feed:['每转进给','Feed / rev'],radius:['刀尖半径','Tip radius'],rpm:['主轴转速','Spindle'],
  cuttingSpeed:['切削速度','Cutting speed'],rake:['前角','Rake'],clearance:['后角','Relief'],lead:['主偏角','Entry angle'],
  tool:['刀具直径','Tool Ø'],teeth:['刃数','Flutes'],stepDown:['每层切深','Step down'],z:['齿数','Teeth'],angle:['压力角','Pressure angle'],
  module:['模数','Module'],reduction:['压下率','Reduction'],bead:['焊道宽','Bead width'],length:['配板尺寸','Partner length'],
  fill:['充型率','Fill'],shrink:['线收缩率','Linear shrinkage'],compensation:['型腔补偿','Pattern correction'],
  porosity:['空隙率','Void fraction'],riser:['设置冒口','Riser'],layer:['层厚','Layer height'],infill:['填充率','Infill'],
  speed:['沉积速度','Speed'],offset:['相对层位','Layer fraction'],clamped:['夹紧工件','Clamp stock'],
  kc:['自给比切削力','Specific force input'],tolerance:['直径公差 ±','Ø tolerance ±'],
  gas:['气孔','Gas pores'],microporosity:['缩松','Microporosity'],misrun:['欠铸','Misrun'],
  shrinkageRisk:['缩孔风险','Shrinkage risk'],segregationRisk:['偏析风险','Segregation risk'],
  voids:['孔隙','Voids'],layerRisk:['层间薄弱','Weak interfaces'],residualRisk:['残余拉应力风险','Residual tension risk'],
  fusionRisk:['未熔合风险','Fusion risk'],distortionRisk:['角变形风险','Angular distortion risk'],
  chip:['切屑损耗','Chip loss'],fold:['折叠风险','Folds'],iron:['铁','Iron'],ferritePearlite:['缓冷钢','Slow-cooled steel'],
  graphite:['石墨与基体','Graphite in matrix'],tempered:['回火组织','Tempered'],quenched:['淬硬组织','Quenched'],
  copper:['铜基','Cu base'],aluminium:['铝基','Al base'],ra:['理想 Ra','Ideal Ra'],seconds:['净进给时间','Feed time'],
  force:['切削力','Cutting force'],power:['切削功率','Cutting power'],travel:['行程','Travel'],removedVolume:['去除体积','Removed'],
  cutDistance:['切削路程','Cutting distance'],chipMass:['切屑质量','Chip mass'],offcutMass:['余段质量','Offcut'],swarfVolume:['切屑实体积','Solid chips'],mass:['剩余质量','Final mass'],
  strain:['真应变幅值','True strain'],addedVolume:['新添体积','Added volume'],mouldVolume:['型腔体积','Mould volume'],
  pourVolume:['充入体积','Fill volume'],charge:['补料或返料','Net charge'],modulus:['体积 / 表面积','Volume / area'],
  layers:['层数','Layers'],levels:['下刀层数','Depth levels'],hardness:['相对硬度','Hardness index'],caseDepth:['硬化层','Case depth'],
  haz:['热影响半宽','HAZ half-width'],freeExpansion:['自由热伸长','Free expansion'],chipThickness:['未变形切屑厚','Uncut thickness'],
  bite:['最大径向切深','Max radial cut'],cellWidth:['网格 ΔX','Grid ΔX'],cellHeight:['网格 ΔY','Grid ΔY'],
  'process-round':['请选择无附加特征的回转毛坯。','Select a plain turned blank.'],
  'process-block':['请在设计页建立矩形毛坯。','Create rectangular stock in Design.'],
  'process-plate':['先选择未经铣削的矩形板。','Start with an unmilled plate.'],
  'process-simple':['需要简单毛坯，请先切削再添加特殊特征。','Use plain stock before adding special features.'],
  'process-empty':['刀具未切入材料。核对目标尺寸与刀位。','No material engaged. Check dimensions and tool position.'],
  'process-small':['毛坯包不住目标轮廓。换大坯或减小设计。','Use larger stock or a smaller drawing.'],
  'process-length':['先将毛坯长度车至设计长度。','Face the stock to the drawing length first.'],
  'process-wall':['将切穿壁厚。减小孔径或留足外径。','Wall breached. Reduce bore or increase outside diameter.'],
  'process-pilot':['请先钻出覆盖加工深度的底孔。','Drill a pilot hole to the required depth first.'],
  'process-range':['数值超出工件范围。检查尺寸、切深和刀位。','Check dimensions, depths and positions against stock limits.'],
  'process-tool':['刀具与路径不匹配。核对直径、宽度或步距。','Check tool diameter, width and spacing.'],
  'process-clamp':['夹紧工件后再试。','Clamp the stock first.'],
  'process-quench':['选钢坯，加热至奥氏体区后水冷或油冷。','Use steel, austenitize, then quench in oil or water.'],
  'process-case':['冷模锻无法追踪已有硬化层。请在表面淬火前模锻。','Closed-die cold forming cannot track a hardened skin. Shape the blank before surface hardening.'],
  'process-brittle':['不覆盖铸铁塑性成形或此高温。','This model excludes cast iron forming or this temperature.'],
  'process-temperature':['请降低温度。','Lower the temperature.'],
  'process-balance':['质量账异常，请恢复上个工序。','Mass mismatch. Restore the previous step.']
};
export const tr=(t,key)=>Object.hasOwn(labels,key)?t(...labels[key]):String(key);
export const fmt=(n,d=3)=>Number.isFinite(n)?String(Number(n.toFixed(d))):'—';
export function el(host,tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  host.append(node);return node;
}
export function button(host,label,click,cls){
  const node=el(host,'button',label,cls);node.type='button';node.onclick=click;return node;
}
export function dl(host,items){
  const list=el(host,'dl',null,'tp-pairs tech-data');
  for(const [label,reading] of items){
    el(list,'dt',label);el(list,'dd',reading);
  }
  return list;
}
