import {measure,forms,dimensions,instruments,stackLimits,toleranceFit} from './tech-measure.js';
import {diameter} from './tech-geometry.js';
import {add,controls,line,number as n,section,painter,guide,stroke,disk,outline} from './tech-measure-ui.js';

const terms={
  ruler:['直尺','Rule'],caliper:['游标卡尺','Vernier'],micrometer:['外径千分尺','Micrometer'],bore:['内径量仪','Bore gauge'],
  dial:['百分表','Dial indicator'],height:['高度','Height'],cmm:['三坐标','CMM'],roughness:['粗糙度','Roughness'],
  outer:['外径','Outside Ø'],inner:['内径','Bore Ø'],length:['长度','Length'],depth:['孔深','Bore depth'],step:['台阶高度','Step height'],width:['宽度','Width'],
  straightness:['直线度','Straightness'],flatness:['平面度','Flatness'],roundness:['圆度','Roundness'],cylindricity:['圆柱度','Cylindricity'],
  parallelism:['平行度','Parallelism'],perpendicularity:['垂直度','Perpendicularity'],position:['位置度','Position'],runout:['圆跳动','Runout'],totalRunout:['全跳动','Total runout'],
  left:['左端 · 设计轴','Left · design axis'],right:['右端 · 设计轴','Right · design axis'],centres:['两端中心连线','End centres'],
  plane:['去平面斜率后取峰谷差','Span after plane removal'],datumPlane:['基准法向的端面全宽','End-face span normal to datum'],
  axisZone:['两倍最大轴心偏移','Twice the maximum axis offset'],centredRing:['圆心对正后的径向全宽','Radial span about the section centre'],
  datumRing:['相对基准轴的单圈全宽','One revolution about datum'],centredStack:['共用两端中心轴的半径全宽','Radial span about the line through end centres'],
  datumStack:['基准轴下全部截面的全宽','Span across all sections about datum'],
  leastSquaresLine:['最小二乘去直线后取峰谷差','Span after a least-squares line fit'],datumLine:['保留相对基准轴的斜率','Span with slope relative to datum retained'],
  review:['复核','Review'],accept:['可接受','Accept'],reject:['拒收','Reject'],
  turn:['车削','Turning'],finish:['精车','Finishing'],boreCut:['镗削','Boring'],grind:['磨削','Grinding'],hone:['珩磨','Honing'],unknown:['无工序记录','No local record']
};
export function measurementError(code,t){
  const labels={range:['请检查范围、分度和采样数。','Check the range, division and sample count.'],
    instrument:['量具不适合这个测项。','Choose a compatible instrument.'],round:['请选回转件。','Choose a round part.'],
    block:['请选择矩形件。','Choose a rectangular part.'],bore:['该位置无孔，请移动测头或先钻孔。','No bore here. Move the probe or drill the part.'],
    interval:['测点应在有效区间内，终点须大于起点。','Keep the probe within an increasing interval.'],
    sampling:['需 f < 2R 且 λc ≤ 25f，避免欠采样。','Use f < 2R and λc ≤ 25f to avoid undersampling.'],
    contact:['测头没有有效接触，请调整位置或偏心量。','No contact. Adjust position or eccentricity.'],
    target:['图样中无此测点，请指定公称值。','Point absent from drawing. Specify a nominal value.']};
  return t(...(labels[code]??['当前参数无效，保留上次记录。','Invalid input. The last record is unchanged.']));
}
const numeric=(v,u=' mm')=>n(v)+u;
const endFace=type=>type==='flatness'||type==='perpendicularity';
function faceChart(g,geo,op,sy,color,accent){
  const right=op.datum==='right',end=right?222:24,side=right?1:-1;
  const outside=diameter(geo,op.x),inside=diameter(geo,op.x,true);
  outline(g,geo,24,74,198/geo.length,sy,'#9ab7a8','#32584e');
  g.setLineDash([6,4]);stroke(g,[[7,74],[238,74]],'#55675c',1);g.setLineDash([]);
  for(const sign of [-1,1]){
    const h=74+sign*sy*(outside+inside)/4;
    stroke(g,[[end,h],[end+side*12,h-5],[end+side*12,h+5]],accent,1,accent);
    stroke(g,[[end,74+sign*sy*inside/2],[end,74+sign*sy*outside/2]],accent,3);
  }
  // End view. The axial section marks the chosen face, the inset shows each sampled row.
  const cx=305,cy=74;
  for(let i=0;i<=8;i++){
    const lineColor=i===4?accent:color;
    if(geo.block){
      const scale=104/Math.max(geo.block.width,geo.block.height);
      const w=geo.block.width*scale/2,y=cy+(i/8-.5)*geo.block.height*scale;
      stroke(g,[[cx-w,y],[cx+w,y]],lineColor,i===4?2:1);
    }else{
      const radius=52*(inside+(outside-inside)*i/8)/outside;
      g.beginPath();g.arc(cx,cy,radius,0,2*Math.PI);
      g.lineWidth=i===4?2:1;g.strokeStyle=lineColor;g.stroke();
    }
  }
  g.font='600 14px system-ui';g.fillStyle=color;g.textAlign='center';
  g.fillText('x = '+n(op.x,3)+' mm',123,149);
  g.fillText('9 × 49',cx,149);
}
function chart(canvas,part,op,r){
  const g=painter(canvas,372,160),geo=part.actual,color='#205b4f',accent='#973f26';
  guide(g,0,0,372,160);
  const span=Math.max(...geo.sections.flatMap(s=>[s.d0,s.d1]));
  const x=24+op.x/geo.length*324,sy=84/span;
  if(endFace(op.type))return faceChart(g,geo,op,sy,color,accent);
  outline(g,geo,24,77,324/geo.length,sy,'#9ab7a8','#32584e');
  g.setLineDash([6,4]);stroke(g,[[7,77],[365,77]],'#55675c',1);g.setLineDash([]);
  const inner=op.type==='inner'||op.inner;
  for(const row of r.stations){
    const p=24+row.x/geo.length*324;
    stroke(g,[[p,16],[p,130]],'#5c6058',1);
    const distance=diameter(geo,row.x,inner)*sy/2;
    for(const side of [-1,1])disk(g,p,77+distance*side,3.1,row.pass?'#e2f2e3':'#f4c0a1',row.pass?color:accent);
  }
  const radius=diameter(geo,op.x,inner)*sy/2;
  for(const side of [-1,1]){
    const top=77+side*radius;
    stroke(g,[[x,top],[x-6,top+side*10],[x+6,top+side*10]],accent,1,accent);
  }
  g.font='600 14px system-ui';g.fillStyle=color;
  g.textAlign='center';g.fillText('x = '+n(op.x,3)+' mm',Math.min(298,Math.max(74,x)),150);
}
function trace(host,arrays,caption){
  const canvas=add(host,'canvas');canvas.setAttribute('aria-label',caption);canvas.setAttribute('role','img');
  const g=painter(canvas,372,106);guide(g,0,0,372,106);
  const lo=Math.min(...arrays.flat()),hi=Math.max(...arrays.flat());
  arrays.forEach((a,j)=>stroke(g,a.map((v,i)=>[8+356*i/(a.length-1),hi===lo?53:96-(v-lo)*86/(hi-lo)]),j?'#8f422d':'#235744',1.6));
  add(host,'p',caption+' · '+n(lo,6)+' … '+n(hi,6),'tech-note');
}
function instrumentScale(host,r,t){
  const canvas=add(host,'canvas');
  canvas.setAttribute('role','img');
  const reading=r.readings[0],steps=Math.round(reading/r.step);
  const caption=t('第一个示值','First indication')+' · '+numeric(reading);
  canvas.setAttribute('aria-label',caption);
  const g=painter(canvas,372,140);guide(g,0,0,372,140);
  g.fillStyle='#214e41';g.textAlign='center';g.font='600 15px system-ui';
  if(r.instrument==='dial'||r.instrument==='micrometer'){
    const dial=r.instrument==='dial',cycle=dial?100:500;
    const ticks=dial?100:50,centre=80;
    disk(g,centre,70,63,'#fffdf8');
    for(let i=0;i<ticks;i++){
      const major=i%5===0,a=i*2*Math.PI/ticks;
      const pt=d=>[centre+d*Math.sin(a),70-d*Math.cos(a)];
      stroke(g,[pt(major?49:54),pt(58)],'#3c594e',major?1.7:1);
    }
    const a=steps*2*Math.PI/cycle;
    stroke(g,[[centre,70],[centre+49*Math.sin(a),70-49*Math.cos(a)]],'#953e28',2.8);
    disk(g,centre,70,4,'#953e28');
    g.fillStyle='#214e41';
    g.fillText(numeric(reading),255,56);
    g.fillText(n(cycle*r.step)+' mm/rev',255,88);
    g.fillText('0',centre,36);
  }else{
    const caliper=r.instrument==='caliper',main=caliper?Math.floor(reading):reading;
    const pitch=caliper?1:10*r.step;
    const x0=caliper?30:186;
    const k=caliper?6:64;
    const skip=caliper?10:1;
    for(let i=caliper?-3:-2;i<=(caliper?55:2);i++){
      const x=x0+i*k;
      stroke(g,[[x,61],[x,i%skip===0?34:47]],'#33564b',1.2);
      if(i%skip===0)g.fillText(n(main+i*pitch,3),x,26);
      if(!caliper)for(let j=1;j<10;j++){
        const xx=x+j*k/10;stroke(g,[[xx,61],[xx,j===5?44:52]],'#33564b',1);
      }
    }
    const x=x0+(reading-main)*k/pitch;
    if(caliper)for(let i=0;i<=50;i++){
      const xx=x+i*k*49/50;
      stroke(g,[[xx,66],[xx,i%10===0?91:79]],'#963d26',1.2);
      if(i%10===0)g.fillText(i,xx,105);
    }
    stroke(g,[[x-4,70],[x,62],[x+4,70]],'#963d26',1,'#963d26');
    g.fillText(numeric(reading),186,128);
  }
  add(host,'p',caption+' · '+t('示意图，屏幕不可直接量取长度。','Schematic. The screen is not a physical scale.'),'tech-note');
}
function stackPanel(root,t){
  const box=section(root,t('公差配合与尺寸链','Fits and stacks'));
  const v={},ui=controls('tm',v,t,()=>show()),{field,group,note}=ui;
  note(box,t('教学宽度仅限 18 < D ≤ 30 mm。另一件的偏差自行指定。','Example widths for 18 < D ≤ 30 mm. Specify the mating deviation.'));
  const fitRow=group(box);
  field(fitRow,'basic',t('基本尺寸','Basic size')+' · mm',20,{min:18.001,max:30});
  field(fitRow,'basis',t('基准制','Basis'),'H',[['H',t('基孔 H','Hole H')],['h',t('基轴 h','Shaft h')]]);
  const grades=['6','7','8'].map(k=>[k,'IT'+k]);
  const gradeRow=group(box);
  field(gradeRow,'holeGrade',t('孔公差','Bore grade'),'7',grades);
  field(gradeRow,'shaftGrade',t('轴公差','Shaft grade'),'6',grades);
  field(gradeRow,'offset',t('配偶偏差','Mate deviation')+' · µm',0);
  const fitOut=add(box,'div');
  add(box,'strong','X = A − B − C');
  for(const [key,value,width] of [['A',30,.02],['B',20,.01],['C',9.9,.01]]){
    const row=group(box);
    field(row,key,key+' · mm',value);field(row,key+'Width','± mm',width,{min:0});
  }
  field(box,'independent',t('各项独立、正态且居中，半宽取 3σ','Independent centred normals, half width = 3σ'),false,{check:true});
  const chainOut=add(box,'div');
  let result=null;
  function show(){
    const range=w=>n(w.min)+' … '+n(w.max)+' mm';
    fitOut.replaceChildren();chainOut.replaceChildren();result=null;
    let fit=null;
    try{
      fit=toleranceFit(v.basic,v.basis,v.holeGrade,v.shaftGrade,v.offset);
      line(fitOut,t('孔限值','Bore limits'),range(fit.hole));
      line(fitOut,t('轴限值','Shaft limits'),range(fit.shaft));
      line(fitOut,'EI / ES',fit.hole.lo+' / '+fit.hole.hi+' µm');
      line(fitOut,'ei / es',fit.shaft.lo+' / '+fit.shaft.hi+' µm');
      line(fitOut,t(...{clearance:['间隙','Clearance'],interference:['过盈','Interference'],transition:['过渡','Transition']}[fit.type]),fit.min+' … '+fit.max+' µm');
    }catch{add(fitOut,'p',t('请检查尺寸段与偏差范围 ±100 µm。','Check size and the ±100 µm deviation range.'),'tech-risk')}
    try{
      const stack=stackLimits(['A','B','C'].map(k=>({min:v[k]-v[k+'Width'],max:v[k]+v[k+'Width'],sign:k==='A'?1:-1})),v.independent);
      line(chainOut,t('最坏情况','Worst case'),range(stack.worst));
      if(stack.statistical)line(chainOut,t('统计范围','Statistical band')+' ±3σ',range(stack.statistical));
      result={settings:{...v},fit,stack};
    }catch{add(chainOut,'p',t('请确认尺寸与非负半宽。','Check dimensions and nonnegative half widths.'),'tech-risk')}
  }
  show();return ()=>box.open?result:null;
}

export function mountMeasure(root,ctx){
  const {part,t}=ctx,g=part.actual;
  const lab=add(root,'section','','tx-lab tm-lab');
  const title=k=>k==='heightTool'?t('高度尺','Height gauge'):Object.hasOwn(terms,k)?t(...terms[k]):String(k);
  const list=ids=>ids.map(k=>[k,title(k)]);
  const history=part.measurements??[];
  const initial=g.block?'height':diameter(g,g.length/2,true)>0?'inner':'outer';
  const saved=ctx.view?.gauge;
  const useDraft=saved?.id===part.id&&saved.revision===part.revision&&saved.count===history.length;
  const last=!history.at(-1)?.stale?history.at(-1)?.op:{};
  const draft={type:initial,...(useDraft?saved.values:last)};
  if(ctx.view)ctx.view.gauge={id:part.id,revision:part.revision,count:history.length,values:draft};
  const {group,actions,note,field,button,fields}=controls('tm',draft,t,key=>{
    if(key==='type'){
      delete draft.instrument;delete draft.tolerance;delete draft.nominal;delete draft.manual;
      build();fields.get('type').focus({preventScroll:true});
    }else if(key==='manual'||key==='asymmetric'){build();fields.get(key).focus({preventScroll:true})}else update();
  });
  let nodes={},op=null,current=null,stack=null;
  const defaults=()=>({inner:'bore',outer:'micrometer',roughness:'roughness',height:'height'}[draft.type]??(forms.includes(draft.type)?'cmm':'caliper'));
  function build(){
    fields.clear();lab.replaceChildren();
    const type=draft.type,form=forms.includes(type),rough=type==='roughness',face=endFace(type);
    const types=g.block?['length','width','height','flatness','perpendicularity','roughness']:[...dimensions.slice(0,5),...forms,'roughness'];
    const top=group(lab);field(top,'type',t('测项','Feature'),initial,list(types));
    const tools=rough?['roughness']:form?['cmm','dial']:['ruler','caliper','micrometer','bore','dial','height','cmm'].filter(k=>k!=='micrometer'&&k!=='bore'||k==='micrometer'&&type==='outer'||k==='bore'&&type==='inner');
    field(top,'instrument',t('量具','Instrument'),defaults(),tools.map(k=>[k,title(k==='height'?'heightTool':k)]));
    const plot=add(lab,'canvas','','tm-plot');plot.tabIndex=0;plot.dataset.tm='probe';
    plot.setAttribute('role','slider');plot.setAttribute('aria-label',face?t('选择端面','Select end face'):t('测头位置','Probe station'));
    plot.setAttribute('aria-valuemin','0');plot.setAttribute('aria-valuemax',g.length);
    const move=x=>{
      if(face){
        const datum=fields.get('datum');
        datum.value=x<g.length/2?'left':'right';
        datum.dispatchEvent(new Event('change'));return;
      }
      draft.x=Number(Math.max(0,Math.min(g.length,x)).toFixed(6));
      fields.get('x').value=draft.x;update();
    };
    plot.addEventListener('click',e=>move((e.offsetX*372/plot.clientWidth-24)*g.length/(face?198:324)));
    plot.addEventListener('keydown',e=>{
      if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
        e.preventDefault();move(e.key==='Home'||face&&e.key==='ArrowLeft'?0:e.key==='End'||face&&e.key==='ArrowRight'?g.length:draft.x+(e.key==='ArrowLeft'?-1:1)*g.length/100);
      }
    });
    const result=add(lab,'div');result.dataset.tm='result';result.setAttribute('role','status');
    const commands=actions(lab);
    const save=button(commands,'record',t('记录读数','Record reading'),()=>ctx.run('measure',op),true);
    const report=button(commands,'report',t('导出报告','Export report'),()=>{
      const data={model:'tech-measure-report-1',source:'simulation',partId:part.id,revision:part.revision,
        instrumentUnits:'mm',profileUnits:'µm',name:part.name,material:part.material,actual:g,design:part.design,
        defects:part.defects,surface:part.surface,op,current,history,example:stack()};
      ctx.download('measurement-'+part.id+'.json',JSON.stringify(data,null,2),'application/json');
    });
    const row=group(lab);
    if(!face)field(row,'x',t('轴向位置','Station')+' · mm',g.length/2,{min:0,max:g.length});
    if(type==='height')field(row,'y',t('横向位置','Transverse')+' · mm',0);
    if(type==='step')field(row,'x2',t('对照位置','Reference')+' · mm',0,{min:0,max:g.length});
    if(!['length','depth','height','width','roughness'].includes(type))field(row,'angle',t('方向','Angle')+' · °',0,{min:-360,max:360});
    if(['outer','inner'].includes(type))field(row,'sections',t('截面数','Sections'),1,{min:1,max:15,step:1});
    field(row,'samples',t('每点读数','Repeats'),5,{min:1,max:32,step:1});
    if(!rough)field(row,'tolerance',(form?t('允许值','Limit'):t('公差 ±','Tolerance ±'))+' mm',.02,{min:0});
    if(!form&&!rough){
      field(lab,'manual',t('指定公称值','Set a nominal size'),Number.isFinite(draft.nominal),{check:true});
      if(draft.manual)field(lab,'nominal',t('公称值','Nominal')+' · mm',20);
      field(lab,'asymmetric',t('指定上下极限','Set separate limits'),false,{check:true});
      if(draft.asymmetric){
        const bounds=group(lab);field(bounds,'lower',t('下限','Lower')+' · mm',19.99);field(bounds,'upper',t('上限','Upper')+' · mm',20.01);
      }
    }
    if(form||type==='depth')field(lab,'datum',t('基准','Datum'),'left',list(type==='depth'||face?['left','right']:['left','right','centres']));
    if(form||rough){
      const region=section(lab,form?t('采样与模拟形貌','Sampling and virtual form'):t('刀纹与滤波','Feed marks and filtering'),rough);
      if(!g.block&&!face)field(region,'inner',t('内表面','Bore surface'),false,{check:true});
      const params=group(region);
      if(form){
        if(!face){
          field(params,'start',t('起点','Start')+' · mm',0);
          field(params,'end',t('终点','End')+' · mm',g.length);
        }
        for(const [k,label] of [['lobe',t('三叶幅','Three-lobe amplitude')],['bow',t('弓高','Bow')],['eccentricity',t('偏心','Eccentricity')],['tilt',t('端差','Tilt span')]]){
          if(face&&k!=='bow'&&(k!=='tilt'||type==='flatness'))continue;
          field(params,k,label+' · µm',0);
        }
        note(region,t('输入值只叠加在测头采样上，保留原工件。','Offsets affect probe samples only. The part is unchanged.'));
      }else{
        field(params,'feed',t('进给','Feed')+' · mm/rev',.2);
        field(params,'radius',t('刀尖半径','Nose radius')+' · mm',.8);
        field(params,'cutoff','λc · mm',.8);field(params,'tolerance','Ra ≤ mm',.0032);
      }
    }
    const env=section(lab,t('仪器与环境','Instrument and environment'));
    const settings=group(env);
    field(settings,'temperature',t('工件温度','Part temperature')+' · °C',part.temperature??20);
    field(settings,'zero',t('已知零偏','Known zero bias')+' · µm',0);
    field(settings,'contact',t('接触误差界','Contact bound')+' ± µm',0);
    field(settings,'seed',t('重复种子','Seed'),part.seed??727);
    const detail=add(lab,'div');detail.dataset.tm='detail';
    const log=section(lab,t('历史读数','Recorded readings')+' · '+history.length);
    for(const h of history.slice().reverse())line(log,title(h.type)+' · r'+h.revision,numeric(h.value)+(h.stale?' · '+t('已失效','Stale'):''),h.stale||!h.pass);
    stack=stackPanel(lab,t);
    nodes={plot,result,detail,save,report};update();
  }
  function update(){
    const {plot,result,detail,save,report}=nodes;
    result.replaceChildren();detail.replaceChildren();
    const keys=[...fields.keys()].filter(k=>!['manual','asymmetric','record','report'].includes(k));
    op=Object.fromEntries(keys.map(k=>[k,draft[k]]));
    if(!draft.manual)delete op.nominal;
    if(endFace(op.type))op.x=op.datum==='right'?g.length:0;
    plot.setAttribute('aria-valuenow',Number.isFinite(op.x)?op.x:0);
    try{
      current=measure(part,op);save.disabled=report.disabled=false;
    }catch(e){
      current=null;save.disabled=report.disabled=true;
      painter(plot,372,160);add(result,'p',measurementError(e.message,t),'tech-risk');return;
    }
    const r=current;chart(plot,part,op,r);
    const verdict=add(result,'div',(r.pass?t('范围内','In limits'):t('超差','Out of limits'))+' · '+t('计入不确定度','With uncertainty')+' · '+title(r.decision),'tx-verdict');
    verdict.classList.toggle('tech-risk',!r.pass||r.decision!=='accept');
    line(result,t('修正值','Corrected')+' · 20 °C',numeric(r.value));
    line(result,t('允许范围','Limits'),n(r.lower)+' … '+numeric(r.upper));
    if(r.stations.length>1){
      note(result,t('等距取 5% 至 95% 长度，汇总优先显示首个超差点。','Even spacing from 5% to 95% of length. First failing section shown above.'));
      for(const s of r.stations)line(result,'x = '+numeric(s.x),numeric(s.value)+' · '+title(s.decision),!s.pass);
    }
    if(g.gear&&r.type==='outer')note(detail,t('外径取齿顶圆包络，未模拟跨齿接触。','Outside diameter uses the tip circle, without over-tooth contacts.'));
    if(r.stats){
      const a=r.stats;
      trace(detail,[a.trace],title(a.method)+' · mm');
      note(detail,t('行数 × 每行点数','Rows × points')+' '+a.rows+' × '+a.points+' · '+t('有限采样，绘制中间行。无工业认证。','Finite sampling. Middle row shown. No industrial certification.'));
      if(a.virtual)note(detail,t('叠加了教学偏差。','Includes simulated offsets.'));
    }
    if(r.profile){
      const p=r.profile;
      line(detail,t('原工序','Operation'),title(p.method==='bore'?'boreCut':p.method));
      line(detail,t('工序估算 Ra','Process Ra'),numeric(p.indicatedRa,' µm'));
      line(detail,t('刀纹近似 Ra','Tool-mark Ra'),numeric(p.theoreticalRa,' µm'));
      line(detail,'Ra / Rq / Rt',[p.Ra,p.Rq,p.Rt].map(v=>n(v,4)).join(' / ')+' µm');
      trace(detail,[p.sampled,p.filtered],t('绿色为模拟轮廓，褐色为滤波残差','Green simulated profile, brown filtered residual')+' · µm');
      note(detail,t('高斯低通在截止波长处保留一半幅值。原轮廓减去低通分量后评价粗糙度。深沟可能损伤油膜。','A Gaussian filter passes half the amplitude at cutoff. Subtract the low-pass component for roughness. Grooves may disrupt an oil film.'));
      if(part.defects?.length)line(detail,t('工艺缺陷','Process defects'),part.defects.join(' · '),true);
    }
    line(detail,t('几何真值','Geometry')+' · 20 °C',numeric(r.truth));
    line(detail,t('测量温度下','At temperature'),numeric(r.actual));
    line(detail,t('示值均值','Mean indication'),numeric(r.mean));
    line(detail,t('分度','Division'),numeric(r.step));
    line(detail,t('示值','Readings'),r.readings.map(x=>n(x)).join(' · ')+' mm');
    line(detail,t('温度引起的变化','Thermal shift'),numeric(r.temperatureShift*1000,' µm'));
    line(detail,t('仪器零偏','Instrument bias'),numeric(r.zero*1000,' µm'));
    line(detail,t('操作接触扰动','Contact errors'),r.errors.map(v=>n(v*1000,3)).join(' · ')+' µm');
    if(r.contacts){
      const list=section(detail,t('三坐标采样点','CMM contacts')+' · mm');
      for(const [x,y,z] of r.contacts)line(list,'x / y / z',[x,y,z].map(v=>n(v,5)).join(' / '));
      note(list,t('每截面三点定圆，假定已补偿测头半径。','Three-point circle per section, probe radius compensated.'));
    }
    if(!r.contacts&&!r.profile){
      const scale=section(detail,t('读数示意','Scale reading'));
      scale.addEventListener('toggle',()=>{
        if(scale.open&&!scale.querySelector('canvas'))instrumentScale(scale,r,t);
      });
    }
    if(r.instrument==='dial')line(detail,t('比较基准','Reference'),numeric(r.reference));
    line(detail,'U (k = 2)',r.expanded===null?'—':numeric(r.expanded*1000,' µm'));
    line(detail,'uA / uB / uT',[r.uA,r.uB,r.uT].map(x=>x===null?'—':n(x*1000,4)).join(' / ')+' µm');
    note(detail,t('已扣除已知零偏。温度标准不确定度取 0.5 K。单次读数或扩展区间跨界时需复核。','Known zero bias removed. Assume 0.5 K standard uncertainty. Review single readings and intervals crossing a limit.'));
    if(g.gear||g.keyway||g.holes||g.relief)note(detail,t('形位评价采用名义包络，不含齿面、键槽、孔阵列或浮雕。','Form uses the envelope. Flanks, slots, hole arrays and relief are excluded.'));
  }
  build();
  return ()=>lab.remove();
}
