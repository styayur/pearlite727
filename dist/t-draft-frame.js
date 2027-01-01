import {inspectFrame,frameDefault,seq} from './t-draft-engine.js';
import {fmt} from './t-draft-paper.js';
import {el,row,note,fold,button,select,input,link,svg,draw,path,line,text,local,tag,table,defaults,points,clamp} from './t-draft-ui.js';

// Each entry describes one concrete indication. A symbol alone does not fix
// the feature, datum system, associated operator or the complete zone.
export const characteristics=[
 ['line','⏤',['直线度','Straightness'],['一条表面素线。无基准。两平行直线之间。','One surface generator, no datum, between parallel lines.'],['沿指定方向扫描，求包容最窄条带。不要拿轴线的圆柱带代替。','Scan along the specified direction. Find the narrowest strip. An axis may require a different, cylindrical zone.']],
 ['flat','⏥',['平面度','Flatness'],['端面。无基准。两平行平面之间。','End face, no datum, between parallel planes.'],['网格布点覆盖边角，改变包容平面方向寻优。单根直尺漏掉扭曲。','Sample a grid including corners and optimise plane direction. A single straightedge can miss twist.']],
 ['round','○',['圆度','Roundness'],['单一横截面轮廓。无基准。两个同心圆之间。','One transverse profile, no datum, between concentric circles.'],['圆度仪多角度采样并按指定方法关联中心。两点直径相同仍可能有三棱。','Sample around a roundness spindle and associate the centre as specified. Equal two-point diameters can hide trilobing.']],
 ['cylinder','⌭',['圆柱度','Cylindricity'],['整段圆柱面。无基准。两同轴圆柱面之间。','Entire cylindrical surface, no datum, between coaxial cylinders.'],['合并多截面与轴向扫描，共用关联轴。逐圈合格仍可能呈锥形。','Combine circumferential and axial scans about a common associated axis. Circular sections can still form a cone.']],
 ['profile','⌒',['线轮廓度','Profile of a line'],['指定截线。对称带由理论轮廓两侧等距包络线限定。按功能可引用基准。','A specified trace. A symmetric zone has equidistant envelopes around the nominal line. Datums depend on function.'],['按规定截面量法向距离。沿固定坐标轴比较会错估斜面。','Compare normal distances in the specified plane. Cartesian offsets misrepresent inclined segments.']],
 ['skin','⌓',['面轮廓度','Profile of a surface'],['自由曲面。理论曲面两侧的包络面。按标注约束基准和方向。','A free surface between offset envelopes. Respect the indicated datums and orientation.'],['按规定配准三维点云，复核法向残差。随意最佳拟合可能抹掉位置误差。','Register the cloud as specified, then inspect normal residuals. Free best-fit can erase a location error.']],
 ['parallel','∥',['平行度','Parallelism'],['被测平面相对基准平面。两平行于基准的平面之间。','A surface between two planes parallel to a datum plane.'],['先建立基准再扫面。不能重新旋转测面消除斜率。','Establish the datum before mapping heights. Do not rotate away the slope of the measured face.']],
 ['perp','⊥',['垂直度','Perpendicularity'],['孔轴线相对基准平面。加直径符号后用垂直于基准的圆柱带。','A bore axis normal to a datum plane, in a cylindrical zone when the diameter sign is specified.'],['检测多截面轴心，固定方向，容许带平移。不要误作固定位置度。','Evaluate section centres with fixed direction and free translation. This does not fix the axis location.']],
 ['angle','∠',['倾斜度','Angularity'],['被测面相对基准按理论正确角度定向。两平行平面之间。','A face between parallel planes oriented at the theoretically exact angle to the datum.'],['按理论角度建立坐标后评估高度差。带宽用长度表示。','Transform to the nominal angle and compare heights. The zone width is a length.']],
 ['position','⌖',['位置度','Position'],['指定轴线相对理论位置。带直径符号时在圆柱带内。本例与基准轴同轴。','An axis about a true position. The diameter sign specifies a cylindrical zone, coaxial with the datum axis here.'],['按规定建立基准，测两端中心。对固定直轴模型取两倍最大径向偏离。半径不能当直径。','Set up the datums and inspect both ends. For a fixed straight reference, double the largest radial departure.']],
 ['coaxial','◎',['同轴要求','Coaxiality'],['ISO 或 GB/T 对特定轴线可规定同轴圆柱带。参照基准轴。','For a specified axis, ISO or GB/T may prescribe a cylindrical zone about a datum axis.'],['关联各截面轴心并检查轴线。ASME Y14.5-2018 已移除旧同心度符号，按功能另选位置或跳动。','Associate section centres and inspect the axis. ASME Y14.5-2018 removed the old concentricity control. Re-evaluate position or runout by function.']],
 ['symmetry','⌯',['对称要求','Symmetry'],['ISO 或 GB/T 指定的中心要素，相对基准中心平面的一对对称平面。','A specified median feature between planes symmetric about a datum median plane under ISO or GB/T.'],['测成对表面并按规定提取中心。ASME Y14.5-2018 未保留旧对称度要求，不能直接转抄。','Map opposite surfaces and derive the median feature as specified. ASME Y14.5-2018 did not retain this legacy control.']],
 ['runout','↗',['圆跳动','Circular runout'],['基准轴旋转一周时的一个截面。本例为同心圆间的径向带。','One section in a revolution about a datum axis. A radial annulus is used here.'],['固定轴向位置读取峰谷差。偏心与形状误差都可能出现。','Keep the axial station fixed and take the indicator range. This can include eccentricity as well as form error.']],
 ['total','⌰',['全跳动','Total runout'],['基准轴旋转并轴向扫描整段表面。本例为两同轴圆柱之间。','Entire surface swept in rotation and axial translation, here between coaxial cylinders about a datum axis.'],['全域取共同极差。逐圈最大圆跳动不能捕捉全部轴向漂移。','Take a common range across the entire sweep. The largest local range alone can miss axial drift.']]
];
export const systems={iso:'ISO 1101:2017',gb:'GB/T 1182-2018',asme:'ASME Y14.5-2018'};
export const modes=['position','perp','parallel','round','cylinder','flat','line','runout','total'];
export const frameFor=saved=>defaults(saved,frameDefault());
const independent=kind=>['line','flat','round','cylinder'].includes(kind);
export function frameText(f,compact=false){
  const i=characteristics.findIndex(s=>s[0]===f.kind);
  const mark=compact?'G'+(i+1):characteristics[i][1];
  return [mark,(['perp','position'].includes(f.kind)?'Ø ':'')+fmt(f.value,4)+
    (f.modifier==='M'?' Ⓜ':f.modifier==='L'?' Ⓛ':''),
    ...(independent(f.kind)?[]:[f.datum])].join(' | ');
}
export function vocabulary(p,t){
  const a=fold(p,t('十四类几何要求和检测方法','Fourteen geometric controls and inspection methods'));
  note(a,t('以下列举一种具体带形。符号是文字助记，印制前按所选体系核对字形、引线、修饰符、方向与基准。','Each entry gives one possible zone. Symbols are mnemonics. Check glyphs, leaders, modifiers, direction and datums in the governing edition before release.'));
  for(const [kind,sign,name,zone,method] of characteristics){
    const d=fold(a,sign+' · '+t(...name));
    el(d,'p',t(...zone));el(d,'p',t(...method));
    const datum=independent(kind)?'':' | A';
    note(d,t('识读例','Read')+'   '+sign+' | '+(['perp','position','coaxial'].includes(kind)?'Ø ':'')+'0.04'+datum+'   mm');
  }
}
export function frameInputs(parent,t,f,refresh){
  let modifier,datum;
  const regulate=()=>{
    if(f.kind!=='position'||f.system==='asme'){f.modifier='none';modifier.value='none';modifier.disabled=true}
    else modifier.disabled=false;
    datum.disabled=independent(f.kind);
    refresh();
  };
  const fields=el(parent,'div','','dr-fields');
  select(fields,'standard',t('图样体系','Convention'),Object.entries(systems),f.system,v=>{f.system=v;regulate()});
  select(fields,'kind',t('几何要求','Control'),modes.map(key=>[key,t(...characteristics.find(s=>s[0]===key)[2])]),
    f.kind,v=>{f.kind=v;regulate()});
  input(fields,'tolerance',t('公差值 / mm','Tolerance / mm'),f.value,.001,50,v=>{f.value=v;refresh()});
  datum=select(fields,'datum',t('理想基准','Ideal datum'),['A','B','C'].map(k=>[k,k]),f.datum,v=>{f.datum=v;refresh()});
  modifier=select(fields,'modifier',t('实体要求','Material condition'),[
    ['none',t('无','None')],['M',t('最大实体','Maximum')],['L',t('最小实体','Least')]],f.modifier,v=>{f.modifier=v;refresh()});
  select(fields,'feature',t('位置度对象','Position feature'),[['shaft',t('轴','Shaft')],['bore',t('孔','Bore')]],f.feature,v=>{f.feature=v;refresh()});
  modifier.disabled=f.kind!=='position'||f.system==='asme';datum.disabled=independent(f.kind);
  return fields;
}
export function zoneView(p,t,f,r){
  const canvas=tag(svg(p,520,274,t('几何公差带与合成测点','Geometric tolerance zone and simulated points')),'zone');
  const accent='#23654e',rust='#953f29',pale='#d4e5db';
  const sample=r.pass?accent:rust;
  const limit=r.allowed;
  if(['position','perp'].includes(f.kind)){
    const scale=82/Math.max(1,limit/2,r.error/2);
    const radius=scale*limit/2;
    const coords=(u,x,y)=>[144+185*u+.47*y*scale,127-58*u-.16*y*scale-x*scale];
    const ring=u=>seq(81,i=>coords(u,limit/2*Math.cos(i*Math.PI/40),limit/2*Math.sin(i*Math.PI/40)));
    const axis=r.slices.map(q=>f.kind==='position'?q:{...q,x:q.u*f.tilt,y:0});
    path(canvas,points(ring(.5),true),{fill:pale,stroke:accent});
    path(canvas,points([coords(-.5,limit/2,0),coords(.5,limit/2,0),coords(.5,-limit/2,0),coords(-.5,-limit/2,0)],true),
      {fill:pale,'fill-opacity':.6,stroke:accent});
    path(canvas,points(ring(-.5),true),{stroke:accent});
    path(canvas,points([coords(-.7,0,0),coords(.7,0,0)]),{'stroke-dasharray':'7 3 2 3'});
    for(const [i,q] of axis.entries()){
      const [cx,cy]=coords(q.u,q.x,q.y);
      if(i===0)path(canvas,points(axis.map(a=>coords(a.u,a.x,a.y))),{stroke:sample,'stroke-width':2.5});
      draw(canvas,'circle',{cx,cy,r:3,fill:sample});
    }
    draw(canvas,'circle',{cx:409,cy:127,r:radius,stroke:accent,fill:pale});
    line(canvas,318,127,500,127,{'stroke-dasharray':'5 2'});
    line(canvas,409,36,409,218,{'stroke-dasharray':'5 2'});
    for(const q of axis)draw(canvas,'circle',{cx:409+q.y*scale,cy:127-q.x*scale,r:3.7,fill:sample});
    text(canvas,147,253,'Ø '+fmt(limit,2)+' µm');
    text(canvas,409,253,'2r = '+fmt(r.error,2)+' µm');
  }else if(['round','runout','cylinder','total'].includes(f.kind)){
    const form=f.kind==='round'||f.kind==='cylinder',total=f.kind==='total'||f.kind==='cylinder';
    const traces=(total?r.slices:[r.slices[4]]).map(s=>seq(72,i=>{
      const a=2*Math.PI*i/72;
      return f.lobe*Math.cos(3*a)+(form?0:s.x*Math.cos(a)+s.y*Math.sin(a))+(total?f.tilt*s.u:0);
    }));
    const z=traces.flat(),mid=(Math.max(...z)+Math.min(...z))/2;
    const k=34/Math.max(1,limit/2,r.error/2);
    draw(canvas,'circle',{cx:261,cy:123,r:74,fill:'none',stroke:pale,'stroke-width':limit*k});
    for(const tr of traces)path(canvas,points(tr.map((value,i)=>{
      const a=2*Math.PI*i/tr.length,r=74+k*(value-mid);
      return [261+r*Math.cos(a),123+r*Math.sin(a)];
    }),true),{stroke:sample,'stroke-width':1.6});
    text(canvas,260,257,'Δr = '+fmt(r.error,2)+' µm');
  }else{
    const h=68/Math.max(1,limit/2,r.error/2);
    draw(canvas,'rect',{x:32,y:125-h*limit/2,width:458,height:h*limit,fill:pale,stroke:accent});
    const data=r.profile.map((z,i)=>f.kind==='parallel'?(i/48-.5)*f.tilt:z-f.lobe/2);
    path(canvas,points(data.map((v,i)=>[32+458*i/48,125-h*v])),{stroke:sample,'stroke-width':2.2});
    if(f.kind==='flat'){
      for(const a of [.25,.5,.75])path(canvas,points(data.map((v,i)=>[32+458*i/48,125-h*v+9*a])),{stroke:sample,'stroke-dasharray':'4 3'});
    }
    text(canvas,260,248,'Δ = '+fmt(r.error,2)+' µm');
  }
  return canvas;
}
export function showFrame(parent,ctx,f,report=true,source=null){
  const {t}=ctx;
  const r=inspectFrame(f),entry=characteristics.find(a=>a[0]===f.kind);
  parent.replaceChildren();
  const frame=tag(el(parent,'div','','dr-frame'),'callout');
  frame.setAttribute('role','group');
  frame.setAttribute('aria-label',t(...entry[2]));
  for(const s of frameText(f).split(' | '))el(frame,'span',s);
  el(frame,'strong',t(...entry[2]));
  zoneView(parent,t,f,r);
  const verdict=t('模拟检验','Simulation')+' · '+fmt(r.error,3)+' / '+fmt(r.allowed,3)+' µm · '+
    (r.pass?t('满足','Within'):t('超出','Outside'));
  const out=tag(el(parent,'output',verdict,r.pass?'dr-pass':'dr-danger'),'frame-result');
  out.setAttribute('aria-live','polite');
  if(f.kind==='position'){
    note(parent,t('最大实体尺寸','MMC')+' '+fmt(r.mmc,5)+' mm · '+t('最小实体尺寸','LMC')+' '+fmt(r.lmc,5)+' mm · '+
      t('补偿','Bonus')+' '+fmt(r.bonus,2)+' µm'+(r.boundary===null?'':' · '+t('实体边界','Boundary')+' '+fmt(r.boundary,5)+' mm'));
    if(!r.sizePass)el(parent,'p',t('尺寸已超限，不能用几何公差补偿。','Size is outside its limits. Geometric tolerance cannot rescue it.'),'dr-danger');
  }
  note(parent,t(...entry[3])+' '+t(...entry[4]));
  note(parent,systems[f.system]+' · '+t('独立教学模型。理想基准字母只标识参考系，未拟合实测基准。误差局部放大。','Separate teaching model. Datum letters identify ideal references only. No measured datum fitting. Deviations enlarged locally.'));
  if(f.kind==='position'&&f.modifier!=='none')note(parent,t('按理想圆柱实际尺寸离开指定实体极限的量增加直径公差。忽略形状及基准位移。','The diameter tolerance grows by the departure from the specified material limit of an ideal cylinder. Form and datum shift are omitted.'));
  if(report)ctx.record({title:t(...entry[2]),level:'L2',inputs:{...f,source},outputs:r,
    units:{value:'mm',lo:'mm',hi:'mm',size:'mm',error:'µm',allowed:'µm',bonus:'µm',dx:'µm',dy:'µm',tilt:'µm',lobe:'µm'},
    scope:t('理想基准和合成形状的教学检验，不作标准符合性认证。','Teaching inspection with ideal references and synthetic deviations. No certified conformity.')});
  return r;
}
