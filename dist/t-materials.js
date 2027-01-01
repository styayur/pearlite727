import {el,btn,fold,table,link,choose,row,params,bounded,need,plot,scene,line,path,rect,circle,arrow,text,point,colors,route,fmt,tr} from './t-field.js';
import {study} from './calibration.js';
import {entryURL} from './revision.js';

export const alloys=[
 ['hull','船体结构钢','Hull steel','焊趾与涂层破口。关注低温韧性、热影响区和板厚。','Weld toes and coating holidays. Check low-temperature toughness, heat affected zones and thickness.','#99a6ac'],
 ['shaft','轴系钢','Shaft steel','轴肩弯扭交变，查套端渗水、点蚀和跳动。','Alternating bending and torsion. Inspect sleeve-end leakage, pits and runout.','#8c9c9b'],
 ['crank','曲轴钢','Crankshaft steel','圆角和油孔是局部高应力区。记录锻造流线、表面处理和残余应力。','Fillets and oil holes concentrate stress. Record forging flow, surface finish and residual stress.','#8f999d'],
 ['grey','灰铸铁','Grey iron','片状石墨利于阻尼和储油，也构成缺口。缸套查磨粒与石墨化腐蚀。','Graphite flakes aid damping and oil retention but act as notches. Inspect liners for abrasion and graphitic corrosion.','#707a77'],
 ['ductile','球墨铸铁','Ductile iron','球状石墨降低缺口敏感性。泵体还要查球化率、缩松、壁厚突变。','Nodular graphite lowers notch severity. Check nodularity, shrinkage and abrupt section changes in pump bodies.','#838b88'],
 ['white','巴氏合金','Babbitt','软基体有顺应和嵌藏能力。查轴瓦黏结、疲劳剥落和熔抹。','A soft matrix accommodates misalignment and debris. Inspect bonds, spalling and wiping.','#b7bebd'],
 ['tin','锡青铜','Tin bronze','轴套依赖配副硬度和润滑。检查磨粒、沟槽、铜合金与钢的电偶。','Bushing performance depends on counterface hardness and lubrication. Check grooves, particles and steel couples.','#ac8860'],
 ['nab','镍铝青铜','Nickel aluminium bronze','桨叶要同时考察相组织、保护膜、局部冲击与选择性腐蚀。','Inspect phase balance, surface film, local impacts and selective attack on blades.','#bd995b'],
 ['austenite','奥氏体不锈钢','Austenitic stainless','钝化膜减少均匀腐蚀。含氯、热、拉应力并存时排查点蚀和应力腐蚀。','Passivity limits general loss. Check pitting and stress corrosion under warm chloride exposure and tension.','#acb8b8'],
 ['duplex','双相不锈钢','Duplex stainless','铁素体与奥氏体比例随热循环改变。焊缝、缝隙和有害相仍需检查。','Welding changes ferrite and austenite balance. Inspect welds, crevices and detrimental phases.','#a5b3ac'],
 ['hot','高温合金','High-temperature alloy','排气阀查蠕变、氧化膜剥落与熔盐沉积。耐热并不保证耐热腐蚀。','Check exhaust valves for creep, scale spallation and molten salts. Hot strength cannot ensure hot corrosion resistance.','#928884'],
 ['frp','纤维复合材料','Fibre composite','沿纤维与横向刚度差异显著。查吸水、分层与接头。碳纤维导电时隔离金属。','Check directional stiffness, water uptake, delamination and joints. Electrically isolate conductive carbon fibres from metals.','#606f63']
];
export const mechanisms=[
 ['wet','电化学腐蚀','Electrochemical','溶解与阴极反应配对，清洗后测失重。','Coupled half reactions. Weigh after cleaning.'],
 ['couple','电偶腐蚀','Galvanic','金属导通且共用电解液，测偶合电流和面积比，做断路对照。','Common electrolyte plus contact. Check current, area ratio and an isolated control.'],
 ['pit','点蚀','Pitting','局部破膜，坑内化学条件恶化，需量最大深度。','Local film breakdown and aggressive pit solution. Measure maximum depth.'],
 ['gap','缝隙腐蚀','Crevice attack','滞液区贫氧，检查垫片下的腐蚀轮廓。','Oxygen depletion in occluded liquid. Inspect beneath gaskets.'],
 ['scc','应力腐蚀','Stress corrosion','敏感材料、特定介质与拉应力的交集，查分叉和残余拉应力。','Check susceptible material, environment and tension together. Look for branching and residual tension.'],
 ['cyclic','腐蚀疲劳','Corrosion fatigue','交变载荷使表面反复破膜，保留载荷谱、起裂位置及频率。','Cycles rupture the film repeatedly. Preserve load spectrum, origins and frequency.'],
 ['sand','冲蚀','Erosion','流体夹带颗粒造成定向损伤，核查颗粒与弯头流向。','Entrained particles cause directional damage. Check grit and flow at elbows.'],
 ['bubble','空蚀','Cavitation erosion','低压成泡，压力恢复后近壁溃灭。查压力裕量、噪声和蜂窝状坑。','Vapour bubbles form at low pressure and collapse near a wall on recovery. Check margin, noise and clustered pits.'],
 ['oxide','高温氧化','Hot oxidation','氧扩散和氧化膜长大竞争，记录增重和剥落。','Oxidant transport and oxide growth compete. Track mass gain and spallation.'],
 ['salt','热腐蚀','Hot corrosion','熔盐破坏保护膜，核查沉积物、温度和成分。','Molten salt can destroy protective scale. Analyse deposits, temperature and chemistry.'],
 ['protect','涂层与阴极保护','Coating and cathodic protection','涂层隔离，牺牲阳极或外加电流改变电位。检查破口、电连续性与参比电极。','Barrier coatings isolate. Anodes or impressed current shift potential. Check defects, continuity and reference electrodes.']
];
const species={Fe:[55.845,2,7.87],Zn:[65.38,2,7.14],Al:[26.98154,3,2.70]};
export function loss(p){
  need(Object.hasOwn(species,p.metal));const [M,z,rho]=species[p.metal];
  const q=bounded(p.current,0,1e4)*.001*bounded(p.days,0,3650)*86400;
  const area=bounded(p.area,.1,1e6)*bounded(p.exposed,.1,100)/100;
  const m=q*M/(z*96485.33212);
  return {charge:q,mass:m,area,depth:10*m/(rho*area),density:p.current*1000/area};
}
export function screen(id,medium,load){
  need(alloys.some(r=>r[0]===id));
  need(['sea','flow','exhaust','oil'].includes(medium)&&['tension','cycling','contact','quiet'].includes(load));
  if(medium==='exhaust')return id==='frp'?[]:['oxide','salt'];
  if(medium==='oil')return [];
  const kinds=new Set(id==='frp'?['couple']:['wet','protect','couple','gap']);
  if(['austenite','duplex','nab','hull','shaft','crank','hot'].includes(id))kinds.add('pit');
  if(load==='tension'&&id!=='frp')kinds.add('scc');
  if(load==='cycling'&&id!=='frp')kinds.add('cyclic');
  if(medium==='flow'){kinds.add('sand');kinds.add('bubble')}
  return [...kinds];
}
function illustration(box,ctx,p,r,base,mate){
  const {t}=ctx;
  const figure=el(box,'figure');
  const s=scene(figure,620,262,t('对照试片与独立阳极，尺寸示意','Coupons and independent anode, schematic'));
  s.setAttribute('role','group');
  const out=el(figure,'figcaption');
  const fixed=t('L0 · 两块试样供比较。右侧纯金属阳极另作电量计算。','L0 · Compare two coupons. Charge is evaluated for a separate pure anode.');
  let saved=fixed;out.textContent=saved;
  const annotate=(mark,v)=>point(mark,v,()=>{out.textContent=v},()=>{out.textContent=saved=v},()=>{out.textContent=saved});
  const hot=p.medium==='exhaust',wet=p.medium!=='oil'&&!hot;
  rect(s,9,79,602,165,hot?'#efe0d3':wet?'#e1eeee':'#ede8cc','none');
  for(let i=0;i<4;i++)path(s,'M20 '+(90+32*i)+' q30 -7 70 0t70 0t70 0t70 0t70 0t70 0t70 0t70 0','#c8d5cd',1);
  for(const [i,a] of [base,mate].entries()){
    const x=39+202*i;
    text(s,x+80,28,t('试片','Coupon')+' '+(i?'B':'A'));
    path(s,'M'+(x+80)+' 39v51',colors[0],1.5);
    const mark=rect(s,x,83,160,124,a[5]);
    annotate(mark,ctx.t(a[3],a[4]));
    for(let j=0;j<7;j++)line(s,x+6+20*j,198,x+24+20*j,183,'#f7f5eb',.8);
    const ids=screen(a[0],p.medium,p.load);
    if(ids.includes('pit'))path(s,'M'+(x+22)+' 82l7 14 6 -13h15l3 6 3 -7',colors[1],2,'#e1eeee');
    if(ids.includes('bubble'))for(let j=0;j<6;j++)circle(s,x+118+11*Math.cos(j),101+j*8,2+j%4,'#f8faf6',colors[0]);
    if(hot)line(s,x-2,82,x+162,82,colors[1],5);
    text(s,x+80,158,a[0].toUpperCase(),'middle','#14251e',16).setAttribute('style','paint-order:stroke;stroke:#faf9f3;stroke-width:4px');
    if(p.load==='tension'||p.load==='cycling'){
      arrow(s,x+15,134,x-18,134);arrow(s,x+145,134,x+178,134);
    }
  }
  line(s,436,16,436,236,'#8b998f',1,'3 4');
  text(s,523,28,p.metal+' · '+fmt(r.charge)+' C');
  rect(s,480,78,90,130,'#b5bcb5');
  const w=90*p.exposed/100;
  rect(s,480,72,90-w,8,colors[0]);line(s,570-w,78,570,78,colors[1],3);
  arrow(s,570-w/2,44,570-w/2,78);
  annotate(rect(s,480,82,90,125,'transparent','none'),fmt(r.area)+' cm² · '+fmt(r.density)+' μA/cm²');
  text(s,525,158,fmt(r.depth)+' mm');text(s,525,230,fmt(r.mass)+' g');
}
export function mount(host,ctx){
  host.classList.add('tf');
  const {state,t,part}=ctx;
  const p=state.model??={a:'shaft',b:'nab',medium:'flow',load:'cycling',current:1,area:50,days:30,exposed:20,metal:'Fe'};
  const area=el(host,'div',null,'tf-split'),left=el(area,'section'),side=el(area,'section',null,'tf-aside');
  el(left,'h2',t('材料与环境对照','Material and environment'));
  const figure=el(left,'div'),info=el(left,'div'),kinetics=el(left,'div');
  const selector=(key,title,choices)=>{
    need(choices.some(r=>r[0]===p[key]));
    return choose(side,title,key,choices.map(([id,z,e])=>[id,z===e?z:t(z,e)]),p[key],v=>{p[key]=v;update()});
  };
  el(side,'h3',t('相同工况，两种材料','Two materials, one condition'));
  const a=selector('a',t('试片 A','Coupon A'),alloys);
  selector('b',t('试片 B','Coupon B'),alloys);
  selector('medium',t('环境','Exposure'),[['sea','静止海水','Still seawater'],['flow','流动海水','Flowing seawater'],['exhaust','高温排气','Hot exhaust'],['oil','滑油','Lubricating oil']]);
  selector('load',t('载荷','Loading'),[['quiet','静置','Unloaded'],['cycling','交变','Cyclic'],['tension','受拉','Tensile'],['contact','滑动','Sliding']]);
  const suggested=({low:'hull',medium:'shaft',high:'crank',castIron:'grey',bronze:'tin'})[part.material.id];
  if(suggested)btn(row(side),'family',part.name+' → '+t('按材料类别选择 A','Match family for A'),()=>{
    p.a=a.value=suggested;update();
  });
  el(side,'small',t('按材料族近似对照，不能认定合金牌号。','Family comparison only. Grade unconfirmed.'));
  el(side,'h3',t('独立阳极 · 电量法','Separate anode · Faraday law'));
  selector('metal',t('纯金属','Pure metal'),Object.keys(species).map(k=>[k,k,k]));
  params(side,[['current',t('总电流','Current'),0,1e4,'mA'],['area',t('表面积','Area'),.1,1e6,'cm²'],
    ['days',t('暴露天数','Days'),0,3650],['exposed',t('裸露比例','Exposed'),.1,100,'%']],p,update);
  el(side,'p',t('给定恒定总溶解电流，假定全部用于 Fe²⁺、Zn²⁺ 或 Al³⁺。改变环境不会替你假定电流。','Specify a constant dissolution current, all producing Fe²⁺, Zn²⁺ or Al³⁺. Changing exposure does not assign a new current.'));
  route(side,'read/mat-cell',t('推导与例题','Derivation and example'));
  const output=el(side,'output');
  function update(){
    const r=loss(p);figure.replaceChildren();info.replaceChildren();
    const [one,two]=[p.a,p.b].map(key=>alloys.find(a=>a[0]===key));
    illustration(figure,ctx,p,r,one,two);
    const compare=el(info,'div',null,'tf-grid');
    const ids=new Set();
    for(const a of [one,two]){
      const box=el(compare,'section');
      el(box,'h3',t(a[1],a[2]));el(box,'p',t(a[3],a[4]));
      const types=screen(a[0],p.medium,p.load);types.forEach(id=>ids.add(id));
      if(!types.length||p.load==='contact')el(box,'p',p.medium==='exhaust'?t('先核实基体耐温和热分解。','Check matrix stability and decomposition first.'):t('检查表面损伤、污染与油膜。','Check contact damage, contamination and film.'),'tf-warn');
      el(box,'p',types.map(id=>mechanisms.find(m=>m[0]===id)).map(m=>t(m[1],m[2])).join(' / '),'tech-note');
    }
    const key=fold(info,t('L1 · 核查机理与区分证据','L1 · Mechanisms and discriminating checks'),true);
    for(const [id,z,e,a,b] of mechanisms)if(ids.has(id)){
      const desc=el(key,'p');el(desc,'strong',t(z,e)+' · ');desc.append(t(a,b));
    }
    el(key,'p',t('这是观察清单，不能据此排序寿命。','Use these as prompts for inspection. No service life ranking.'),'tech-note');
    const nav=row(info);
    route(nav,'flow/propeller',t('空蚀与推进','Cavitation and propulsion'));
    route(nav,'bearing',t('油膜','Oil film'));route(nav,'failure/F5',t('高温失效','Hot failure'));
    const [M,z,rho]=species[p.metal];
    output.textContent='L2 · '+fmt(r.mass)+' g / '+fmt(r.area)+' cm²\n'+fmt(r.depth)+' mm · '+fmt(r.density)+' μA/cm²\nM '+M+' g/mol · z '+z+' · ρ '+rho+' g/cm³';
    ctx.record({title:t('阳极减薄与材料对照','Anode loss and material comparison'),method:'anode',inputs:{...p,M,z,rho},outputs:r,
      units:{density:'μA/cm²',depth:'mm',area:'cm²',mass:'g',charge:'C',current:'mA',days:'d',exposed:'%'},level:'L2',scope:t('纯阳极等效均匀减薄，材料对照仅 L1','Uniform pure anode only. Material comparison L1.')});
  }
  update();
  const test=study('fatigue');
  el(kinetics,'h3',t('同一条寿命线，换一组腐蚀试件','Test the same life curve on corroded steel'));
  el(kinetics,'p',t('S460NL · 7 个原态试件用于拟合，4 个留出。7 个预腐蚀六天的试件用于检验迁移。线为原态预测，点为腐蚀后的实测值。','S460NL · Fit on 7 uncorroded coupons and reserve 4. Check transfer on 7 specimens after six days of corrosion. Line shows predictions from uncorroded material. Dots are measured after corrosion.'));
  plot(kinetics,ctx,test.points.filter(r=>r.role==='shift').map(r=>({...r,x:r.amplitude,ref:r.predicted})),'σa / MPa','log₁₀ N',
    r=>r.id+' · '+r.x+' MPa · '+r.cycles+' '+t('次','cycles')+' · Δlog₁₀ N '+fmt(r.residual)+(r.outside?' · '+t('域外','outside'):''));
  const add=table(kinetics,[t('组','Group'),'n',t('域外','Outside'),'RMSE',t('均值基线','Mean baseline')],true);
  for(const [k,v] of Object.entries(test.groups))add(k,v.n,v.outside,fmt(v.rmse),fmt(v.baseline.rmse));
  el(kinetics,'p',t('迁移失败。预测误差超过仅用训练均值的基线，不能用于腐蚀后寿命放行。','Transfer fails. Predictions are worse than the training mean. Do not use for life approval.'),'tf-warn');
  const nav=row(kinetics);
  route(nav,'read/mat-transfer',t('解释残差','Interpret errors'));
  link(nav,t('重做分组与拟合','Refit and check groups'),entryURL('./research.html',ctx.lang,'calibration'));
  link(nav,'Seitl et al. 2025 · CC BY 4.0','https://doi.org/10.5281/zenodo.15862656');
}
