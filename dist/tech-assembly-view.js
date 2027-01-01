import {assemble,joints,systems,poseAt} from './tech-assembly.js';
import {cylinder,diameter,gear} from './tech-geometry.js';
import {renderAssembly} from './tech-assembly-drawing.js';
import {add,controls,line,number as n,section,painter} from './tech-measure-ui.js';

const labels={
  shaft:['轴与套筒','Shaft and sleeve'],bearing:['滑动轴承','Plain bearing'],gear:['齿轮副','Gear pair'],
  reducer:['减速机构','Reducer'],key:['轴键轮毂','Keyed hub'],coupling:['联轴器','Coupling'],
  joint:['装配约束','Mates'],bolt:['螺栓连接','Bolted joint'],
  coaxial:['同轴','Coaxial'],coincident:['重合','Coincident'],parallel:['平行','Parallel'],perpendicular:['垂直','Perpendicular'],
  distance:['距离','Distance'],fixed:['固定','Fixed'],revolute:['转动副','Revolute'],prismatic:['移动副','Prismatic'],
  none:['无','None'],thread:['螺纹','Thread'],mesh:['啮合','Mesh'],frame:['基架','Ground'],input:['主动轮','Driver'],
  output:['从动轮','Follower'],inputShaft:['输入轴','Input shaft'],outputShaft:['输出轴','Output shaft'],
  inputLeft:['输入左支承','Left input support'],inputRight:['输入右支承','Right input support'],
  outputLeft:['输出左支承','Left output support'],outputRight:['输出右支承','Right output support'],
  hub:['轮毂或套筒','Hub or sleeve'],driven:['从动轴','Driven shaft'],support:['支座','Support'],
  first:['零件一','First part'],second:['零件二','Second part'],washer:['垫片','Washer'],nut:['螺母','Nut']
};
const messages={
  mate:['还需另一工件，请创建配对件或从项目选择。','Create or select a second part.'],
  range:['检查数值及其单位，范围见输入项。','Check values, units and input ranges.'],
  system:['请选择装配系统。','Choose an assembly system.'],
  joint:['请选择有效约束。','Select a valid mate.'],
  gears:['两件都需要实际齿形，请先制齿。','Both parts need actual teeth. Cut the gears first.'],
  pitch:['模数或压力角不匹配，请换轮。','Module or pressure angle mismatch. Choose another gear.'],
  interference:['配合发生干涉，请核对几何、间距或温度。','Interference. Check geometry, distance or temperature.'],
  backlash:['齿侧间隙达到一个工作节距。','Backlash reaches one working pitch.'],
  mesh:['接触比小于 1，不能保证连续啮合。','Contact ratio below 1. Mesh may be lost.'],
  profile:['啮合线越过基圆切点。请增加小轮齿数或重新校核中心距。','Contact extends past the base tangent. Increase pinion teeth or check center distance.'],
  undercut:['低齿数有根切风险。','Low tooth count risks undercut.'],
  integral:['无孔齿轮按整体齿轮轴示意。','Unbored gears use an integral shaft illustration.'],
  round:['选用回转轴和有孔配对件。','Choose a round shaft and a bored mate.'],
  overlap:['轴与配对件无轴向重叠，请减小偏移。','No axial overlap. Reduce the offset.'],
  shoulder:['所选位置没有止挡台阶。','No locating shoulder at this position.'],
  bore:['配合长度内有实心截面，请加工通孔。','Solid section within the seat. Make a through bore.'],
  overhang:['配合件超出轴端，请减小偏移或长度。','Mate overhangs the shaft. Reduce offset or length.'],
  loose:['间隙超出设定值或未全长过盈。','Excess clearance or incomplete press fit.'],
  pressLimit:['过盈量超过限制，请重新选择尺寸。','Interference exceeds the set limit. Revise sizes.'],
  elasticity:['只检查过盈尺寸，尚未求接触应力。','Dimensional press fit only. Contact stress is unknown.'],
  keyway:['请加工键槽，或明确选用教学槽。','Cut a keyway or enable the simulated seat.'],
  virtual:['采用教学轴槽，原工件保持不变。','Virtual shaft seat. Original part is unchanged.'],
  keySize:['键与槽宽、槽深、位置或轮毂壁厚不匹配。','Check key width, depth, position and hub wall.'],
  boltBore:['两件都须有足够大的通孔。','Both parts need a large enough through hole.'],
  washer:['头部或垫片支承不足。','Insufficient head or washer support.'],
  engagement:['螺栓长度不足以旋满螺母。','Bolt too short for full nut engagement.'],
  pitchMismatch:['螺距不一致。','Thread pitch mismatch.'],sizeMismatch:['公称直径不一致。','Thread diameter mismatch.'],
  conflict:['约束矛盾，请移除附加约束。','Conflicting mates. Remove the extra constraint.'],
  redundant:['包含重复的约束分量。','Some constraint components repeat.'],
  locked:['自由度不足，请释放驱动方向。','Drive axis locked. Release a constraint.'],
  free:['仍有未受约束的运动方向。','Additional degrees of freedom remain.']
};
export function assemblyError(code,t){
  return t(...(messages[code]??['组合无效，请检查配对件和尺寸。','Check the part pair and dimensions.']));
}
const isDrive=type=>type==='gear'||type==='reducer';
const mm=x=>x==null?'—':n(x)+' mm';
const rpm=x=>n(x,3)+' rpm';
const direction=(v,t)=>v>0?t('顺时针','Clockwise'):v<0?t('逆时针','Counterclockwise'):t('静止','At rest');
function values(host,r,t,label){
  if(!r.members.length)return;
  const fixed=r.type==='bolt'||(r.type==='joint'&&r.free.length===0);
  const slide=r.type==='joint'&&r.free.includes('x')&&!r.free.includes('rx');
  line(host,t('自由度','DOF'),r.dof+(r.free?' · '+r.free.join(' '):''));
  if(!fixed&&!slide){
    line(host,t('输入','Input'),rpm(r.movable?r.rpm:0)+' · '+direction(r.omega,t));
    line(host,t('输出','Output'),rpm(r.outputRpm)+' · '+direction(r.outputOmega,t));
    line(host,'ω₁ / ω₂',n(r.omega,3)+' / '+n(r.outputOmega,3)+' rad/s');
    if(r.ratio!=null)line(host,t('速比','Speed ratio')+' |i|',n(r.ratio));
  }
  if(isDrive(r.type)){
    line(host,t('中心距','Centre distance'),mm(r.center));
    line(host,t('齿侧间隙','Backlash'),mm(r.backlash),r.backlash<0);
    line(host,t('齿顶间隙','Tip clearance'),mm(r.tipGap),r.tipGap<0);
    line(host,t('接触比','Contact ratio')+' εα',n(r.contactRatio),r.contactRatio<1);
    line(host,t('工作压力角','Operating angle'),n(r.working)+'°');
    line(host,t('基节','Base pitch'),mm(r.basePitch));
    line(host,t('无根切估计下限','Undercut estimate')+' z',r.minTeeth);
    for(const [key,name] of [['pitch',t('分度圆','Pitch')],['base',t('基圆','Base')],['tip',t('齿顶圆','Tip')],['root',t('齿根圆','Root')]]){
      line(host,name+' Ø₁ / Ø₂',n(2*r.first[key],3)+' / '+mm(2*r.second[key]));
    }
  }else if(r.type==='bolt'){
    line(host,t('夹紧长度','Grip'),mm(r.grip));line(host,t('旋合长度','Engagement'),mm(r.engagement));
    line(host,t('圈数','Turns'),n(r.turns,3));
    line(host,t('预紧力估算','Estimated preload'),r.preload===null?'—':n(r.preload,1)+' N');
  }else if(r.type==='joint'){
    line(host,t('独立约束数','Rank'),r.rank);
    for(const rule of r.constraints){
      line(host,label(rule.kind),rule.added.join(' · ')||'—');
      if(rule.repeated.length)line(host,t('重复','Repeated'),rule.repeated.join(' · '));
      if(rule.conflict.length)line(host,t('矛盾','Conflict'),rule.conflict.join(' · '),true);
    }
  }else{
    line(host,t('图样直径间隙','Design clearance'),mm(r.designGap));
    line(host,t('实际间隙','Actual at')+' 20 °C',mm(r.coldGap));
    line(host,t('工作直径间隙','Operating clearance'),mm(r.gap),r.gap<=0&&!r.press);
    line(host,t('径向间隙','Radial clearance'),mm(r.radialGap));
    line(host,t('轴端余量','End allowance'),mm(r.axialGap),r.axialGap<0);
    line(host,t('至右侧台阶的轴向间隙','Right shoulder clearance'),mm(r.shoulderGap));
    line(host,t('止挡台阶','Shoulder'),r.shoulder?t('定位','Seated'):t('无','None'));
    line(host,t('临界位置','Critical position'),mm(r.station));
    line(host,t('检查端点数','Endpoints checked'),r.points);
    if(r.power!=null){
      line(host,t('投影面压','Projected pressure'),n(r.pressure)+' MPa');
      line(host,t('滑动速度','Sliding speed'),n(r.velocity)+' m/s');
      line(host,t('摩擦功率','Friction loss'),n(r.power)+' W');
    }
  }
}
let transfer=null;
export function mountAssembly(root,ctx){
  const {project,part,t}=ctx,lab=add(root,'section','','tx-lab ta-lab');
  const label=id=>Object.hasOwn(labels,id)?t(...labels[id]):id;
  const choices=keys=>keys.map(k=>[k,label(k)]);
  const others=project.parts.filter(p=>p.id!==part.id);
  const records=project.assemblies.filter(q=>q.partId===part.id);
  const saved=records.findLast(q=>!q.stale);
  const incoming=transfer?.partId===part.id&&transfer.projectId===project.id?transfer:null;
  transfer=null;
  const bestMate=others.findLast(q=>part.actual.gear?q.actual.gear:q.actual.sections[0].b0>0)??others.at(-1);
  const recent=ctx.view?.fit;
  const useDraft=recent?.id===part.id&&recent.revision===part.revision&&recent.count===records.length&&
    others.some(item=>item.id===recent.values.mateId&&recent.mateRevision===item.revision);
  const v={type:part.actual.gear?'gear':'shaft',mateId:bestMate?.id??'',...(incoming?.op??(useDraft?recent.values:saved?.op))};
  const ui=controls('ta',v,t,onChange);
  const {field,button,fields,group,actions,note}=ui;
  let elements={},current=null,mate=null,op=null,frame=0,angle=0,exploded=!!incoming?.detached;
  let playing=false,previous=0,disposed=false;
  function stop(){
    playing=false;cancelAnimationFrame(frame);
    if(elements.start)elements.start.setAttribute('aria-pressed','false');
  }
  function draw(){
    const pose=current?poseAt(current,angle):null;
    renderAssembly(elements.drawing,part.actual,mate?.actual,current,pose,exploded);
    elements.angle.textContent=current?.movable&&!exploded?
      (current.type==='joint'&&current.free.includes('x')?'s / A = '+n(pose.slide,3):
      'θ₁ '+n((pose.input*180/Math.PI)%360,1)+'°   ·   θ₂ '+n((pose.output*180/Math.PI)%360,1)+'°'):'';
  }
  function animate(now){
    if(!playing||disposed)return;
    angle+=Math.min(.1,Math.max(0,(now-previous)/1000))*current.omega*speedFactor();
    previous=now;draw();frame=requestAnimationFrame(animate);
  }
  function speedFactor(){
    return Math.min(1,30/Math.max(1,Math.abs(current?.rpm??0),Math.abs(current?.outputRpm??0)));
  }
  function onChange(key){
    if(['mateId','type'].includes(key)){
      if(key==='type')delete v.extra;
      for(const k of ['center','offset','keyLength','length','nutPitch','nutDiameter','temperature','mateTemperature'])delete v[k];
      exploded=false;build(key);return;
    }
    if(['extra','joint','press'].includes(key)){build(key);return}
    const resume=playing&&key==='rpm';
    stop();if(key!=='rpm')angle=0;
    refresh();if(resume)start();
  }
  function start(){
    if(playing||disposed||!current?.movable||exploded||!current.rpm)return;
    playing=true;previous=performance.now();elements.start.setAttribute('aria-pressed','true');
    frame=requestAnimationFrame(animate);
  }
  function createMate(){
    try{
      const g=part.actual;
      const z=g.gear?.z;
      const d=diameter(g,0);
      const geo=g.gear?gear(g.gear.module,Math.min(240,2*z),g.gear.angle,g.length):
        cylinder(d+12,Math.min(20,g.sections[0].x1),d+.032);
      const name=(g.gear?'Z'+geo.gear.z:'B')+' · '+(project.parts.length+1);
      if(ctx.run('create',{name,design:geo,actual:geo,material:part.material})){
        transfer={projectId:project.id,partId:part.id,op:{type:g.gear?'gear':'shaft'}};
        ctx.run('select',{id:part.id});
      }
    }catch(e){ctx.notice(assemblyError(e.message,t))}
  }
  function refresh(){
    const {status,stats,members,assemble:submit,start:play,pause,step,explode,save,slow}=elements;
    op={};
    for(const [key,input] of fields)if(input.matches('input,select'))op[key]=v[key];
    mate=others.find(p=>p.id===op.mateId);
    if(ctx.view)ctx.view.fit={id:part.id,revision:part.revision,count:records.length,values:v,mateRevision:mate?.revision};
    status.replaceChildren();stats.replaceChildren();members.replaceChildren();
    try{current=assemble(part,mate,op)}
    catch(e){current=null;add(status,'p',assemblyError(e.message,t),'tech-risk')}
    if(current){
      const r=current;
      const statusText=exploded?t('已分离，合拢后检查运动。','Exploded view. Close to check motion.'):
        r.pass?t('约束成立','Mates satisfied'):t('装配受阻','Assembly blocked');
      add(status,'div',statusText,'tx-verdict'+(!r.pass?' tech-risk':''));
      for(const key of r.problems)add(status,'p',assemblyError(key,t),'tech-risk');
      for(const key of r.warnings)note(status,assemblyError(key,t));
      values(stats,r,t,label);
      if(r.constraints.length)line(members,t('关系','Relations'),r.constraints.map(k=>label(k.kind)).join(' · '));
      for(const body of r.members){
        const id=body.id==='shaft'?t('轴','Shaft'):body.id==='key'?t('键','Key'):label(body.id);
        line(members,id+' ← '+label(body.parent),rpm(r.movable?r.rpm*body.ratio:0));
      }
    }
    const enabled=current?.movable&&!exploded&&!!current.rpm;
    play.disabled=step.disabled=pause.disabled=!enabled;
    explode.disabled=!current?.members.length;
    submit.disabled=!current||exploded;
    save.disabled=!current;
    slow.textContent=enabled&&speedFactor()<1?t('显示慢放','Display speed')+' × '+n(speedFactor(),4):'';
    explode.textContent=exploded?t('合拢','Close view'):t('分解视图','Explode');
    explode.setAttribute('aria-pressed',String(exploded));
    draw();
  }
  function build(focus){
    stop();angle=0;fields.clear();lab.replaceChildren();
    const top=add(lab,'div','','ta-head');
    field(top,'type',t('系统','System'),'shaft',choices(systems));
    if(others.length)field(top,'mateId',t('配对工件','Mate'),bestMate.id,others.map(p=>[p.id,p.name+' · r'+p.revision]));
    if(!part.actual.block)button(top,'create',part.actual.gear?t('新建配对齿轮','Create matching gear'):t('新建配对套筒','Create matching sleeve'),createMate);
    const grid=add(lab,'div','','ta-grid'),view=add(grid,'div','','ta-view'),setup=add(grid,'div','','ta-setup');
    const canvas=add(view,'canvas');canvas.setAttribute('role','img');canvas.dataset.ta='drawing';
    canvas.setAttribute('aria-label',label(v.type)+' · '+t('装配示意','Assembly diagram'));
    const drawing=painter(canvas,672,390);
    const toolbar=actions(view);
    const play=button(toolbar,'start',t('启动','Start'),start,true);
    play.setAttribute('aria-pressed','false');
    const pause=button(toolbar,'pause',t('暂停','Pause'),stop);
    const step=button(toolbar,'step',t('单步','Step'),()=>{stop();angle+=Math.sign(current.rpm)*Math.PI/12;draw()});
    const explode=button(toolbar,'explode',t('分解视图','Explode'),()=>{stop();exploded=!exploded;refresh()});
    const phase=add(view,'div','','ta-phase');
    const angleLabel=add(phase,'span');angleLabel.dataset.ta='angle';
    const slow=add(phase,'small');
    const status=add(view,'div');status.dataset.ta='status';status.setAttribute('role','status');view.prepend(status);
    const stats=add(view,'div','','ta-values');stats.dataset.ta='stats';
    const buttons=actions(setup);
    const submit=button(buttons,'assemble',t('记录装配','Record assembly'),()=>ctx.run('assemble',op),true);
    const save=button(buttons,'save',t('导出检查','Export check'),()=>{
      const data={source:'simulation',op,current,part:{id:part.id,revision:part.revision,actual:part.actual},
        mate:{id:mate.id,revision:mate.revision,actual:mate.actual}};
      ctx.download('assembly-'+part.id+'.json',JSON.stringify(data,null,2),'application/json');
    });
    const params=group(setup);
    const num=(key,title,initial,unit,min=0,max=1e5)=>field(params,key,title+(unit?' · '+unit:''),initial,{min,max});
    const m=others.find(p=>p.id===v.mateId),g=part.actual,h=m?.actual;
    if(v.type!=='bolt')num('rpm',t('输入转速','Input speed'),600,'rpm',-1e5);
    if(isDrive(v.type)){
      const a=g.gear,b=h?.gear,center=a&&b?(a.module*a.z+b.module*b.z)/2:60;
      num('center',t('中心距','Centre distance'),center,'mm',.00001,1e6);
      num('backlash',t('参考齿隙','Reference lash'),0,'mm');
      if(a&&b){
        for(const k of [a,b])line(setup,'m '+n(k.module)+' · z '+k.z,k.angle+'°');
        button(actions(setup),'reset-center',t('恢复标准中心距','Standard centres'),()=>{
          fields.get('center').value=v.center=center;onChange('center');
        });
      }
      note(setup,t('分度圆用虚线标出。运动学按齿数约束。未计算真实齿面力、疲劳或回程冲击。','Dashed pitch circles. Tooth counts constrain motion. No tooth loads, fatigue or reversal impacts.'));
    }else if(v.type==='bolt'){
      num('nominal',t('螺栓直径','Bolt diameter'),10,'mm',.1,1000);num('pitch',t('螺距','Pitch'),1.5,'mm',.05);
      num('nutDiameter',t('螺母直径','Nut thread Ø'),v.nominal,'mm',.1,1000);
      num('nutPitch',t('螺母螺距','Nut pitch'),v.pitch,'mm',.01);
      num('washer',t('垫片厚','Washer thickness'),2,'mm',.05,100);num('nut',t('螺母高','Nut height'),8,'mm',.1);
      num('length',t('螺栓长度','Bolt length'),g.length+(h?.length??0)+v.washer+v.nut+2*v.pitch,'mm',.1,5e5);
      num('torque',t('扭矩','Torque'),20,'N·m',0,1e6);num('k',t('扭矩系数','Nut factor')+' K',.2,'',.03,1);
      note(setup,t('螺纹线仅作示意。按 T = KFd 估计轴向力，K 受摩擦影响，不能据此确定安全扭矩。','Thread marks are symbolic. T = KFd gives an estimate. Friction changes K. Do not use to set safe torque.'));
    }else if(v.type==='joint'){
      field(params,'joint',t('主约束','Primary mate'),'revolute',choices(joints));
      if(v.joint==='distance')num('distance',t('端面距离','Face distance'),10,'mm',-1e5);
      note(setup,t('局部端面坐标系。移动副显示往复行程，转动副绕 x 轴。','Local end frames. Prismatic motion reciprocates. Revolute motion turns about x.'));
    }else{
      num('offset',t('轴向定位','Axial position'),v.type==='key'?g.keyway?.x0??0:0,'mm',0,g.length);
      num('temperature',t('轴温','Shaft temperature'),part.temperature,'°C',-80,450);
      num('mateTemperature',t('孔温','Bore temperature'),m?.temperature??20,'°C',-80,450);
      if(['shaft','bearing'].includes(v.type)){
        num('load',t('载荷','Load'),500,'N',0,1e7);num('mu',t('摩擦系数','Friction')+' μ',.01,'',0,2);
      }
      if(v.type==='key'){
        num('keyWidth',t('键宽','Key width'),g.keyway?.width??6,'mm',.01);
        num('keyHeight',t('键高','Key height'),6,'mm',.01);
        num('keyLength',t('键长','Key length'),Math.min(h?.length??12,12),'mm',.01);
        if(!g.keyway)field(setup,'virtualSeat',t('允许模拟轴槽','Allow virtual shaft seat'),false,{check:true});
        note(setup,t('轮毂槽按键尺寸示意，不改变零件。','Hub seat modelled from key dimensions. Parts remain unchanged.'));
      }
      if(v.type==='bearing'){
        const row=actions(setup);
        for(const [mu,title] of [[.12,t('干态示例','Dry example')],[.01,t('润滑示例','Lubricated example')]]){
          button(row,mu>.1?'dry':'oil',title,()=>{fields.get('mu').value=v.mu=mu;onChange('mu')});
        }
      }
      field(setup,'shoulder',t('要求台阶定位','Require shoulder'),false,{check:true});
      field(setup,'press',t('按过盈固接','Press fit'),false,{check:true});
      if(v.press)num('maxPress',t('允许过盈','Press limit'),.08,'mm',0,5);
      else num('maxGap',t('间隙提示线','Clearance warning'),.25,'mm',0,10000);
      note(setup,t('沿全长分段检查最小直径间隙。剖视按参考尺寸绘制，端视标记显示运动。','Minimum diametral clearance over the seat. Reference section and moving end markers.'));
    }
    if(v.type!=='bolt'){
      field(setup,'extra',t('附加约束','Extra mate'),'none',choices(['none',...joints]));
      if(v.extra==='distance')field(setup,'extraDistance',t('附加距离','Extra distance')+' · mm',10);
      if(v.extra!=='none')button(actions(setup),'release',t('解除附加约束','Release extra mate'),()=>{v.extra='none';build('extra')});
    }
    const tree=section(setup,t('构件与约束','Members and mates')),members=add(tree,'div');
    const log=section(setup,t('已记录','Recorded')+' · '+records.length,records.length>0);
    for(const [i,row] of records.slice().reverse().entries()){
      const host=add(log,'div','','ta-log');
      const paired=project.parts.find(p=>p.id===row.mateId);
      const text=label(row.type)+' · '+(paired?.name??'—')+' · '+(row.stale?t('失效','Stale'):row.pass?t('成立','Fitted'):t('受阻','Blocked'));
      const load=button(host,'load-'+i,text,()=>{Object.assign(v,row.op);exploded=false;build('type')});
      load.disabled=row.stale;
      button(host,i?'detach-'+i:'detach',t('拆卸','Detach'),()=>{
        transfer={projectId:project.id,partId:part.id,op:row.op,detached:true};
        if(!ctx.run('detach',{id:row.id}))transfer=null;
      });
    }
    elements={drawing,start:play,pause,step,explode,angle:angleLabel,slow,status,stats,members,assemble:submit,save};
    refresh();if(focus)fields.get(focus)?.focus({preventScroll:true});
  }
  build();
  function suspend(){if(document.hidden)stop()}
  document.addEventListener('visibilitychange',suspend);
  return ()=>{disposed=true;stop();document.removeEventListener('visibilitychange',suspend);lab.remove()};
}
