import {binding,check,current,number,rotational,same,validateFrame,fit,frameDefault} from './t-draft-engine.js';
import {profiles,fmt,ratio,layout,layers,rebuild,inspectDrawing,repairCases,repairCheck,reconstructions,
  schedule,sheet,drawSheet,dxf} from './t-draft-paper.js';
import {solid} from './t-draft-solid.js';
import {frameFor,frameText,frameInputs,systems,characteristics} from './t-draft-frame.js';
import {el,tag,row,fold,note,link,button,select,checkbox,input,tabs,table,defaults,guarded,alertArea,drill,
  clamp,draw,local,status,validateRef} from './t-draft-ui.js';
import {download} from './tech-ui.js';

const pages=[
  ['','联动视图','Linked views'],['section','剖切','Section'],['views','读图建模','Reconstruct'],
  ['repair','查错补画','Repair'],['frame','技术要求','Callouts'],['print','出图','Plot']
];
const labels={
  stepped:['阶梯轴','Stepped shaft'],sleeve:['轴套','Sleeve'],flange:['凸缘盘','Flanged disc'],
  spindle:['锥轴','Tapered shaft'],straight:['圆柱','Cylinder']
};
const legend={visible:['可见','Visible'],hidden:['隐藏','Hidden'],center:['中心','Centre'],
  dimension:['尺寸','Dimensions'],cut:['剖切','Cut']};
const partTitle=ref=>ref.name+' · r'+ref.revision;
const copy=rows=>rows.map(s=>s.slice());
const faceName=(t,id)=>(id[0]==='f'?t('外表面','Outside'):t('内孔','Bore'))+' '+(1+Number(id.slice(1)));
const plainState=()=>({format:'A4',angle:1,scale:0,fraction:.5,selected:'f1',template:'sleeve',overall:52,
  showFrame:false,beyond:false,mode:'full',bore:8});
export function draftState(raw){
  const s=defaults(raw,plainState());
  check(Object.hasOwn(profiles,s.template)&&['A4','A3'].includes(s.format)&&[1,3].includes(s.angle),'paper');
  number(s.fraction,0,1);number(s.overall,0,1e5);number(s.bore,.001,1e5);number(s.scale,0,10);
  check(['full','outline'].includes(s.mode),'mode');
  s.rows=raw?.rows?schedule(rebuild(raw.rows)):copy(profiles[s.template]);
  if(!/^[fi]\d{1,2}$/.test(s.selected)||+s.selected.slice(1)>=s.rows.length)s.selected='f0';
  s.source=validateRef(raw?.source);s.frame=validateFrame(frameFor(raw?.frame));
  s.show=Array.isArray(raw?.show)?layers.filter(k=>raw.show.includes(k)):layers.slice();
  if(raw?.fit){
    const {D,lo,hi}=raw.fit;
    number(D,.1,5000);number(lo,-10000,10000);number(hi,-10000,10000);
    check(hi>lo&&D+lo/1000>0,'band');
    s.fit={D,lo,hi,hole:!!raw.fit.hole};
  }
  return s;
}
export function importToDrawing(ctx,g,part,extra={}){
  const dst=ctx.labs.drawing??={};
  const rows=schedule(g);
  const next=draftState({...plainState(),...extra,overall:g.length,rows,
    source:part?binding(ctx.project,part):null});
  dst.draft=next;
}
function pageLabels(t,lang){
  const bi=lang==='bi';
  return {front:t('主视','Front'),plan:t('俯视','Top'),left:t('左视','Left'),
    first:bi?t('一角','1st'):t('第一角投影','First angle'),
    third:bi?t('三角','3rd'):t('第三角投影','Third angle'),
    limit:t('未注公差待定','Unspecified limits pending'),
    study:t('教学图','Study'),note:t('核对比例','Check scale')};
}
function repairPanel(host,ctx,change){
  const {t}=ctx,area=el(host,'section','','dr-exercise');
  const title=el(area,'h3',t('修复三个视图','Repair the three views'));
  const state={line:'none',dimension:0,radius:0,closure:'closed'};
  const noteNode=note(area,'');
  const choices=el(area,'div','','dr-fields'),feedback=tag(el(area,'output'),'repair-result');
  const actions=row(area);
  let attempts=0;
  let latest=null;
  const hint=el(area,'p','','dr-note');
  const messages=[
    ['俯视图的下轮廓在外表面，沿视线没有遮挡。','The lower silhouette of the top view is an unobstructed outside edge.'],
    ['从主视图读第一段直径，在左视图画半径为一半的圆。','Read the first diameter in front. Its left-view radius is half that diameter.'],
    ['各段在轴向不重合，逐段相加才是总长。','Add the non-overlapping axial lengths to obtain the total.'],
    ['各段均作控制尺寸时，总长仅作参考，避免重复约束。','When each segment is controlled, mark the overall dimension as reference to avoid a redundant constraint.']
  ];
  function assess(g){
    const result=repairCheck(g,state),count=Object.values(result).filter(Boolean).length;
    const fail=Object.values(result).indexOf(false);
    status(feedback,count===4,count+' / 4 · '+(fail<0?t('投影与尺寸相容。','Views and dimensions agree.'):t(...messages[fail])));
    latest={...result,score:count,attempts};
    return latest;
  }
  function initialise(g){
    const {length,radius,alternatives}=repairCases(g);
    Object.assign(state,{line:'none',dimension:+(length+1).toFixed(5),radius:alternatives[1],closure:'closed'});
    attempts=0;latest=null;feedback.textContent='';hint.textContent='';
    noteNode.textContent=t('补俯视轮廓，改左视圆和总长，再处理封闭标注。逐段长度为控制尺寸。','Complete the top contour, repair the left circle and overall length, then resolve the closed chain. The segment lengths are controlling.');
    choices.replaceChildren();
    const edited=()=>{latest=null;feedback.textContent='';change()};
    select(choices,'missing',t('俯视缺线','Missing top edge'),[
      ['none',t('留空','Absent')],['hidden',t('虚线','Dashed')],['visible',t('粗实线','Continuous')]],state.line,v=>{state.line=v;edited()});
    input(choices,'repair-radius',t('左视首段半径 / mm','First radius / mm'),state.radius,.00001,1e5,v=>{state.radius=v;edited()});
    input(choices,'repair-length',t('总长 / mm','Total / mm'),state.dimension,.0001,2e5,v=>{state.dimension=v;edited()});
    select(choices,'closure',t('总长属性','Overall length'),[['closed',t('控制','Control')],['reference',t('参考','Reference')]],state.closure,v=>{state.closure=v;edited()});
    actions.replaceChildren();
    button(actions,'assess',t('核对','Check'),()=>{
      if(choices.querySelector(':invalid,[aria-invalid=true]')){status(feedback,false,t('请完成尺寸输入。','Complete the dimensions.'));return}
      attempts++;assess(g);change();
    },true);
    button(actions,'hint',t('分步提示','Hint'),()=>{const failed=Object.values(repairCheck(g,state)).indexOf(false);
      hint.textContent=failed<0?t('已全部完成。','All complete.'):t(...messages[failed])});
    button(actions,'solution',t('查看解法','Worked answer'),()=>{
      hint.textContent=t('先补粗实线。左视首段取','Restore a visible line. Use the first left-view radius')+' '+fmt(radius,6)+' mm = Ø'+fmt(2*radius,6)+' / 2. '+
        g.sections.map(s=>fmt(s.x1-s.x0,6)).join(' + ')+' = '+fmt(length,6)+' mm · '+t('总长用括号作参考。','Enclose the reference length in parentheses.');
    });
    button(actions,'try-again',t('重新作答','Try again'),()=>{initialise(g);change()});
  }
  return {initialise,state,result:()=>latest};
}
export function mount(host,ctx){
  const {t}=ctx;
  const root=el(host,'div','','dr-page');
  const page=tabs(root,ctx,pages);
  const area=alertArea(root);
  let s;
  try{s=draftState(ctx.state.draft)}
  catch(e){s=draftState();ctx.notice(t('旧练习的尺寸不可用，重载了轴套示例。','The saved dimensions were invalid. The sleeve example has been reloaded.'))}
  let g=rebuild(s.rows),scene,active=s.selected,invalid=false,body,repair,detail='fit';
  const controls=row(root);controls.classList.add('dr-choices');
  const template=select(controls,'template',t('示例','Example'),Object.entries(labels).map(([k,pair])=>[k,t(...pair)]),
    s.template,key=>useTemplate(key));
  button(controls,'use-part',t('取当前实物','Use workpiece'),()=>applyPart(ctx.part));
  button(controls,'use-sleeve',t('取配件','Use mate'),()=>applyPart(ctx.sleeve)).disabled=!ctx.sleeve;
  const style=el(document.head,'style');
  ctx.signal.addEventListener('abort',()=>style.remove(),{once:true});
  const identity=tag(el(controls,'span','','dr-identity'),'identity');
  const about=el(root,'div','','dr-explainer');
  const stage=el(root,'div','','dr-stage');
  const left=el(stage,'div','','dr-main');
  const aside=el(stage,'div','','dr-aside');
  const settings=row(left);
  const angle=select(settings,'projection',t('投影','Projection'),[[1,t('第一角','First angle')],[3,t('第三角','Third angle')]],s.angle,v=>{s.angle=+v;render()});
  const station=tag(el(settings,'label',t('剖切位置','Cut origin'),'dr-slide'),'position');
  const slider=tag(el(station,'input'),'station');slider.type='range';slider.min='0';slider.max='1000';slider.step='1';
  const cutText=tag(el(settings,'output'),'cut-value');
  const viewport=tag(el(left,'div','','dr-sheet'),'sheet');
  viewport.tabIndex=0;
  viewport.setAttribute('role','region');
  viewport.setAttribute('aria-label',t('工程图，可放大和横移','Engineering drawing, magnify and pan'));
  button(settings,'magnify',t('放大','Enlarge'),e=>{
    const full=viewport.classList.toggle('dr-full');
    e.currentTarget.textContent=full?t('适合窗口','Fit'):t('放大','Enlarge');
  });
  const layersRow=el(left,'div','','dr-layers');
  const visibleFields=[];
  for(const key of layers)visibleFields.push(checkbox(layersRow,'show-'+key,t(...legend[key]),s.show.includes(key),on=>{
    s.show=layers.filter(k=>k===key?on:s.show.includes(k));render();
  }));
  if(page!=='repair')checkbox(layersRow,'beyond',t('剖视含后方轮廓','Show edges behind the cut'),s.beyond,v=>{s.beyond=v;render()});
  const response=tag(el(left,'output','','dr-result'),'check');
  const title=el(aside,'h3',t('实物与剖面','Solid and section'));
  body=solid(aside,ctx,face=>highlight(face,true));
  const selection=row(aside);
  const faces=select(selection,'face',t('要素','Feature'),[],'',v=>highlight(v,true));
  button(selection,'reset-view',t('复位','Reset view'),body.reset);
  const readout=tag(el(aside,'output','','dr-readout'),'face-reading');
  note(aside,t('拖动旋转，点选表面。图线可悬停或轻触。方向键转动，回车换面。橙色为剖切位置。','Drag to rotate. Pick a surface or hover a line. Arrows turn, Enter cycles faces. Orange marks the cut.'));
  const info=tag(el(aside,'div','','dr-callout'),'detail');
  const more=el(root,'div','','dr-more');
  const data=el(more,'section');
  const heading=el(data,'h3',t('轴向标注表','Axial dimension schedule'));
  const fields=el(data,'div','','dr-dims');
  const tools=row(data);
  const dimensions=tag(el(data,'output'),'dimensions');
  if(page==='views')root.insertBefore(data,stage);
  const viewHelper=page==='views'?el(about,'div'):null;
  const drawingHelp=note(data,t('每行从左至右定义一段，单位 mm。两端直径不同即为锥段。改表实时生成同轴实体；内孔为零时表示实心。','Each row specifies a section from left to right in mm. Unequal end diameters make a taper. A zero bore denotes solid stock.'));
  const framePanel=el(more,'section');
  const settingsOut=el(root,'div','','dr-plot');
  if(page==='print')root.insertBefore(settingsOut,stage);
  const outputBar=row(settingsOut);
  const format=select(outputBar,'format',t('图幅','Sheet'),[['A4','A4'],['A3','A3']],s.format,v=>{s.format=v;s.scale=0;render()});
  const scale=select(outputBar,'scale',t('比例','Scale'),[],'',v=>{s.scale=+v;render()});
  const output=el(settingsOut,'p','','dr-note');
  const stale=()=>s.source&&!ctx.parts.some(p=>{
    if(!same(s.source,ctx.project,p))return false;
    try{
      const rows=schedule(p.actual);
      return rows.length===s.rows.length&&rows.every((q,i)=>q.every((v,j)=>Math.abs(v-s.rows[i][j])<1e-8));
    }catch{return false}
  });
  const attempt=guarded(area,ctx,fn=>fn());
  function save(){ctx.state.draft=structuredClone(s)}
  function ask(id){
    detail=id;info.replaceChildren();
    const control=characteristics.find(c=>c[0]===s.frame.kind);
    const description={
      fit:[t('尺寸与配合','Size and fit'),'ISO 286-1:2010 · '+t('配合由孔、轴两组极限共同确定。精车后磨削，用外径千分尺或内径比较仪在多个截面复测。','Both mating limits determine the fit. Turn, finish-grind and verify at multiple stations with a micrometer or bore comparator.'),'f3','fits'],
      frame:[t(...control[2]),systems[s.frame.system]+' · '+t(...control[3])+' '+t(...control[4])+' '+t('轴类件优先在一次装夹中精车同轴面，端面可另作精磨。核对实际基准和引线位置。','For shafts, finish coaxial surfaces together. Faces may need grinding. Check physical datums and leader placement.'),'f4','drawing/frame'],
      size:[t('分段与总长','Segments and overall length'),'ISO 129-1:2018 · '+t('车端面后从同一基准测各肩位置，复核总长。完整控制各段时总长只作参考。','Face the part. Measure each shoulder from a common datum and verify total length. A fully dimensioned chain needs only a reference total.'),'d6','drawing/repair']
    }[id];
    el(info,'strong',description[0]);note(info,description[1]);drill(info,t,description[2],description[3]);
  }
  for(const [id,title] of [['fit',t('配合','Fit')],['size',t('标注','Size')],['frame',t('框格','Frame')]]){
    button(selection,'read-'+id,title,()=>ask(id));
  }
  ask(detail);
  function highlight(face,pin=false){
    const i=Number(face?.slice(1)),q=g.sections[i];
    if(!q)return;
    if(pin){s.selected=face;save()}
    active=face;
    for(const n of viewport.querySelectorAll('[data-face]'))n.classList.toggle('dr-selected',n.dataset.face===active);
    if(faces.querySelectorAll('option').length)faces.value=face;
    const dim=face[0]==='i'?'b':'d';
    readout.textContent=faceName(t,face)+' · x '+fmt(q.x0,6)+' – '+fmt(q.x1,6)+' mm · Ø '+fmt(q[dim+'0'],6)+' → '+fmt(q[dim+'1'],6)+' mm';
    body.update(g,face,s.fraction*g.length);
  }
  viewport.onpointerover=e=>{
    const id=e.target.dataset?.face;if(id&&e.pointerType!=='touch')highlight(id);
  };
  viewport.onpointerleave=()=>{if(!dragging)highlight(s.selected)};
  viewport.onclick=e=>{
    const n=e.target;
    if(n.dataset.face)highlight(n.dataset.face,true);
    if(n.dataset.detail)ask(n.dataset.detail);
  };
  function move(fraction){s.fraction=clamp(fraction,0,1);render()}
  slider.oninput=()=>move(+slider.value/1000);
  let dragging=false;
  viewport.onpointerdown=e=>{
    if(!e.target.hasAttribute('data-station'))return;
    e.preventDefault();viewport.setPointerCapture(e.pointerId);dragging=true;
  };
  viewport.onpointermove=e=>{
    if(!dragging||!scene)return;
    const {front,l}=scene.box;
    move((local(viewport.firstChild,e).x-front[0])/l);
  };
  viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=()=>{dragging=false};
  function updateSelectors(){
    const names=g.sections.flatMap((q,i)=>q.b0+q.b1?['f'+i,'i'+i]:['f'+i]);
    faces.replaceChildren(...names.map(id=>new Option(faceName(t,id),id)));
    if(!names.includes(s.selected))s.selected='f0';
    active=s.selected;
  }
  function resetBody(next,ref=null){
    g=next;s.rows=schedule(next);s.overall=g.length;s.scale=0;s.source=ref;
    s.selected='f0';s.mode='full';delete s.fit;
    updateSelectors();edit();repair?.initialise(g);render();
  }
  function useTemplate(key){s.template=key;template.value=key;resetBody(rebuild(profiles[key]))}
  function applyPart(part){attempt(()=>{
    check(part,'mate');
    const model=rotational(part.actual);
    resetBody(model,binding(ctx.project,part));
  })}
  function modified(){
    s.source=null;delete s.fit;
    const next=attempt(()=>rebuild(s.rows));
    if(!next){fail();return}
    g=next;s.scale=0;
    if(page!=='views')s.overall=g.length;
    updateSelectors();repair?.initialise(g);render();
  }
  function edit(){
    fields.replaceChildren();tools.replaceChildren();
    for(const [i,q] of s.rows.entries()){
      const rec=el(fields,'div','','dr-section-row');
      el(rec,'b',String(i+1).padStart(2,'0'));
      for(const [j,label] of ['L','ØD₁','ØD₂','Ød₁','Ød₂'].entries()){
        const inp=input(rec,'d-'+i+'-'+j,label,q[j],j>=3?0:.0001,1e5,v=>{q[j]=v;modified()});
        inp.setAttribute('aria-label',t('第','No.')+' '+(i+1)+' · '+label+' / mm');
      }
      const remove=button(rec,'delete-'+i,'−',()=>{
        s.rows.splice(i,1);edit();modified();
      });remove.disabled=s.rows.length===1;remove.setAttribute('aria-label',t('删除段','Remove section')+' '+(i+1));
    }
    button(tools,'add-row',t('加一段','Add segment'),()=>{
      const [,,d,,b]=s.rows.at(-1);s.rows.push([10,d,d,b,b]);edit();modified();
    }).disabled=s.rows.length>=20;
    button(tools,'reload',t('重载示例','Reload example'),()=>useTemplate(s.template));
    if(page==='views'){
      input(tools,'overall',t('给定总长 / mm','Stated overall / mm'),s.overall,.0001,1e5,v=>{s.overall=v;render()});
      button(tools,'derive',t('用分段和校正','Use segment sum'),()=>{s.overall=g.length;edit();render()});
    }
    if(viewHelper){
      viewHelper.replaceChildren();
      note(viewHelper,t('由标注表重建同轴回转体。只有外轮廓时，先给出两种可行解释，再用内孔尺寸或剖视图排除。','Rebuild a turned part from a dimension schedule. If only the outline is known, compare two candidates and disambiguate using bore dimensions or sections.'));
      const choose=row(viewHelper);
      select(choose,'information',t('已知信息','Given'),[['full',t('完整直径','All diameters')],['outline',t('仅外轮廓','Exterior only')]],s.mode,v=>{s.mode=v;edit();render()});
      if(s.mode==='outline'){
        input(choose,'assumed-bore',t('候选孔径 / mm','Assumed bore / mm'),s.bore,.001,1e5,v=>{s.bore=v});
        note(viewHelper,t('忽略表内孔径，以下两解均非唯一。选择一种后才写入标注表。','The bore column is ignored for these non-unique candidates. Choose one to update the table.'));
        for(const [i,label] of [[0,t('解一 · 实心','Solid')],[1,t('解二 · 通孔','Through bore')]])
          button(choose,'candidate-'+i,label,()=>attempt(()=>resetBody(reconstructions(s.rows,'outline',s.bore)[i])));
      }
      button(choose,'generate',t('重建并生成三视图','Rebuild three views'),()=>attempt(()=>{
        check(s.mode==='full','ambiguous');
        const [next]=reconstructions(s.rows);
        check(inspectDrawing(s.rows,s.overall).pass,'closure');
        resetBody(next);viewport.scrollIntoView({block:'nearest'});
      }),true);
      checkViewInputs();
    }
  }
  function checkViewInputs(){
    for(const f of fields.querySelectorAll('input'))if(/-[34]$/.test(f.dataset.draft))f.disabled=s.mode==='outline';
  }
  const fo=page==='frame'?framePanel:fold(framePanel,t('公差框格与技术要求','Feature control frame and notes'));
  const showFrameField=checkbox(fo,'add-frame',t('在图上表达所选框格','Add the selected frame to the drawing'),s.showFrame,v=>{s.showFrame=v;render()});
  const frameRead=el(fo,'div');
  let frameControl;
  function configureFrame(){
    frameControl?.remove();
    frameControl=frameInputs(fo,t,s.frame,render);
    fo.insertBefore(frameControl,frameRead);
  }
  configureFrame();
  const fromFrame=button(fo,'from-frame',t('载入互换性实验的框格','Load frame from Fits'),()=>attempt(()=>{
    s.frame=validateFrame(frameFor(ctx.labs.fits?.frame));s.showFrame=true;showFrameField.checked=true;
    configureFrame();render();
  }));
  fromFrame.disabled=!ctx.labs.fits?.frame;
  drill(fo,t,'f4','fits/frame');
  if(page==='frame'){root.insertBefore(framePanel,stage);s.showFrame=true;showFrameField.checked=true}
  if(page==='section'){
    note(about,t('拖动橙色线沿 +x 观察。断面只画切到的材料，勾选剖视可看到后方露出的轮廓。台阶取右侧，末端取左极限。','Drag the orange line to look along +x. The section shows only cut material. Enable the edges behind it for a sectional view. Use the right side at shoulders and the left limit at the end.'));
  }
  if(page==='repair'){
    repair=repairPanel(about,ctx,render);repair.initialise(g);
    s.show=layers.slice();visibleFields.forEach(f=>{f.checked=true;f.disabled=true});
  }
  const exports=[];
  function exportSheet(type){
    if(!scene||invalid||!validInputs())return;
    const clean=drawSheet(document,scene);
    if(type==='svg')download('727-'+s.format+'.svg',new XMLSerializer().serializeToString(clean));
    if(type==='dxf')download('727-'+s.format+'.dxf',dxf(scene));
    if(type==='print')window.print();
  }
  for(const [key,title] of [['svg','SVG'],['dxf','DXF'],['print',t('打印 / PDF','Print / PDF')]]){
    exports.push(button(outputBar,key,title,()=>exportSheet(key),key==='print'));
  }
  note(settingsOut,t('横向、边距无、100% 实际大小、关闭页眉页脚。打印后按标注核对长度。DXF 为图纸毫米坐标的图线，文字和框格请查看 SVG 或 PDF。','Use landscape, no margins, actual size at 100% and no browser headings. Verify a printed dimension. DXF contains line work in paper millimetres. See SVG or PDF for text and callouts.'));
  function validInputs(){return !root.querySelector('input[aria-invalid=true],input:invalid')}
  function fail(){
    invalid=true;scene=null;viewport.replaceChildren();dimensions.textContent='';
    status(response,false,t('请修正尺寸再出图。','Resolve the dimensions before plotting.'));
    exports.forEach(b=>{b.disabled=true});
    ctx.record({title:t('图纸检验','Drawing check'),inputs:{},outputs:{valid:false},units:{},level:'L0',scope:response.textContent});
  }
  root.addEventListener('input',e=>{
    if(e.target.matches('input[type=number]')&&!validInputs()){
      area.textContent=t('请完成标红的尺寸后继续。','Complete the highlighted dimension to continue.');fail();
    }
  },{signal:ctx.signal});
  const renderSafe=guarded(area,ctx,()=>{
    check(validInputs(),'invalid');
    const test=inspectDrawing(s.rows,s.overall);
    validateFrame(s.frame);
    const auto=layout(g,s.format,0,s.angle);
    if(!auto.available.includes(s.scale))s.scale=0;
    const options=[[0,t('自动','Auto')+' '+ratio(auto.scale)],...auto.available.map(v=>[v,ratio(v)])];
    if(scale.dataset.list!==JSON.stringify(options)){
      scale.replaceChildren(...options.map(([v,name])=>new Option(name,String(v))));
      scale.dataset.list=JSON.stringify(options);
    }
    scale.value=String(s.scale);
    const label=pageLabels(t,ctx.lang);
    const bound=s.source?partTitle(s.source):t('标注表','Schedule');
    const header=bound+'  ·  727';
    const fitSpec=s.fit;
    const tolerance=fitSpec?(fitSpec.hole?'D':'d')+' Ø'+fmt(fitSpec.D,5)+' ('+fmt(fitSpec.hi/1000,6)+' / '+fmt(fitSpec.lo/1000,6)+') mm':'';
    const frameTextValue=s.showFrame?frameText(s.frame):'';
    scene=sheet(g,{x:g.length*s.fraction,format:s.format,scale:s.scale,angle:s.angle,labels:label,
      heading:header,tolerance,frameText:frameTextValue,convention:systems[s.frame.system],beyond:s.beyond&&!repair,show:s.show,repair:repair?.state});
    const chart=drawSheet(document,scene);
    chart.setAttribute('aria-label',t('三视图和 A–A 横截面','Three views and transverse section A–A'));
    for(const n of chart.querySelectorAll('[data-face],[data-station],[data-detail]')){
      if(!['line','circle'].includes(n.localName))continue;
      const hit=n.cloneNode();hit.setAttribute('stroke','transparent');hit.setAttribute('stroke-width',n.hasAttribute('data-station')?4:2.8);
      hit.setAttribute('stroke-dasharray','none');hit.classList.add('dr-hit');n.after(hit);
    }
    viewport.replaceChildren(chart);
    style.textContent='@page {size: '+s.format+' landscape; margin:0}';
    const {cut,box}=scene;
    const at=fmt(cut.x,5);
    slider.value=String(Math.round(s.fraction*1000));
    slider.setAttribute('aria-valuetext',at+' mm');
    cutText.textContent='x = '+at+' mm';
    const obsolete=stale();
    identity.textContent=bound+(obsolete?' · '+t('历史副本','Earlier copy'):'');
    identity.classList.toggle('dr-danger',!!obsolete);
    const ok=test.pass&&s.mode==='full'&&!obsolete;
    const advisory=!test.pass?t('总长矛盾','Conflicting total'):s.mode!=='full'?t('待选候选解','Choose a candidate'):obsolete?t('版本已变，请重取','Refresh the workpiece'):
      t('标注和闭合','Length closure verified');
    status(response,ok,advisory+' · A–A  Ø '+fmt(cut.d,5)+' / '+fmt(cut.b,5)+' mm · '+fmt(cut.area,3)+' mm²');
    dimensions.textContent='ΣL = '+fmt(test.length,5)+' mm · ΔL = '+fmt(test.closure,5)+' mm · '+t('最薄壁','Minimum wall')+' '+fmt(test.wall,5)+' mm · V = '+fmt(test.volume,3)+' mm³';
    if(detail==='frame')ask('frame');
    frameRead.textContent=systems[s.frame.system]+' · '+frameText(s.frame)+' · '+t('标题栏示例，未指定引线和基准要素。需在实物上另行建立基准。','Title-block example. The leader and datum feature are unspecified. Establish datums on the workpiece.');
    output.textContent=s.format+' · '+box.W+' × '+box.H+' mm · '+ratio(box.scale)+' · '+label[s.angle===1?'first':'third'];
    const repaired=repair?.result()??null;
    invalid=!ok||!!repair&&repaired?.score!==4;
    exports.forEach(b=>{b.disabled=invalid});
    highlight(active);save();
    ctx.record({title:t('正投影与剖视','Orthographic views and section'),level:'L2',
      inputs:{rows:s.rows,overall:s.overall,source:s.source,format:s.format,angle:s.angle,scale:box.scale,
        frame:s.showFrame?s.frame:null,fit:s.fit??null,cut:cut.x,visible:s.show,beyond:s.beyond&&!repair},
      outputs:{...test,cut,valid:!invalid,repair:repaired},units:{rows:'mm',area:'mm²',volume:'mm³',cut:'mm',fit:'µm'},
      scope:t('同轴直线母线回转件，剖切与标注表闭合校验。未核验制造放行。','Coaxial ruled surfaces of revolution. Section and dimension closure only. No manufacturing release.')});
  },fail);
  function render(){return renderSafe()}
  updateSelectors();edit();render();
  drill(root,t,page==='section'?'d5':page==='repair'?'d6':page==='views'?'d3':'d2','fits');
  return ()=>{style.remove();body.close()};
}
