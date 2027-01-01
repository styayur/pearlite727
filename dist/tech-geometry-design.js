import {areaMoments} from './tech-section.js';
import {el,row,grid,fold,fmt,note,table} from './tech-ui.js';
import {base,cylinder,properties,sectionArea} from './tech-geometry.js';
import {templates,operations,recipe,rebuild} from './tech-geometry-features.js';
import {collisionProxy} from './tech-geometry-mesh.js';
import {mountSketch} from './tech-sketch-view.js';
import {shaftSketch} from './tech-sketch.js';
import {envelope,svgDrawing,dxfDrawing} from './tech-geometry-drawing.js';
import {input,menu,mark,button,reason} from './tech-geometry-ui.js';

const names={
  shaft:['实心轴','Shaft'],stepped:['阶梯轴','Stepped shaft'],sleeve:['套筒','Sleeve'],blind:['盲孔','Blind bore'],
  flange:['法兰','Flange'],gear:['齿轮','Spur gear'],bearing:['滑动轴承','Plain bearing'],base:['基座','Base'],
  revolve:['旋转草图','Revolve'],extrude:['拉伸草图','Extrude'],d:['外径','Diameter'],length:['长度','Length'],
  bore:['孔径','Bore'],shoulder:['肩径','Shoulder Ø'],land:['首段长','First land'],depth:['深度','Depth'],
  module:['模数','Module'],z:['齿数','Teeth'],angle:['压力角 °','Pressure °'],width:['宽','Width'],height:['高','Height'],
  entity:['草图对象','Object index'],x0:['起点','Start'],x1:['终点','End'],r:['半径','Radius'],count:['孔数','Count'],
  circle:['分布圆 Ø','Pitch Ø'],groove:['沟槽','Groove'],cut:['切除','Cut'],chamfer:['倒角','Chamfer'],
  fillet:['圆角','Fillet'],keyway:['键槽','Keyway'],array:['孔阵列','Bore pattern']
};
function infer(g){
  const s=g.sections[0],length=g.length;
  if(g.gear)return {kind:'gear',params:{...g.gear,length,bore:s.b0},features:[]};
  if(g.block)return {kind:'base',params:{...g.block,length},features:[]};
  if(g.sections.length===2&&s.d1<g.sections[1].d0&&!s.b0){
    return {kind:'stepped',params:{length,d:s.d0,land:s.x1,shoulder:g.sections[1].d0},features:[]};
  }
  return {kind:s.b0?'sleeve':'shaft',params:{length,d:s.d0,...s.b0?{bore:s.b0}:{}},features:[]};
}
export function mountDesign(root,ctx){
  const {part,t}=ctx,label=k=>t(...names[k]);
  const options=obj=>Object.keys(obj).map(k=>[k,label(k)]);
  let plan=structuredClone(part.sketch?.recipe??infer(part.design)),shown=part.design,worker;
  const box=el(root,'div',null,'geo-design');
  el(box,'h2',t('设计目标','Design target')+' · mm');
  const top=row(box);
  const choice=menu(top,'','template',options(templates),plan.kind,kind=>{
    plan=recipe(kind);fields();history();sketchFold.open=['extrude','revolve'].includes(kind);
    preview();
  });
  choice.setAttribute('aria-label',t('零件种类','Part type'));
  const dimensions=el(box,'div',null,'tech-pair geo-grid');
  const hint=note(box,'');
  const error=mark(el(box,'p',null,'tech-risk'),'error');error.hidden=true;error.setAttribute('role','alert');
  const commands=row(box);
  button(commands,'preview',t('重建预览','Rebuild'),preview);
  button(commands,'design',t('应用设计','Set target'),()=>send(false),true);
  const compare=mark(el(box,'output',null,'geo-result tech-data'),'result');
  note(box,t('应用仅改图纸。用加工改变实际件。','Setting a target leaves the stock unchanged. Machine it to change actual dimensions.'));
  const sketchFold=mark(fold(box,t('二维草图与约束','Sketch & constraints')),'sketch-panel');
  const sketch=mountSketch(sketchFold,ctx,part.sketch?{entities:part.sketch.entities,constraints:part.sketch.constraints}:shaftSketch(),
    ()=>{if(['revolve','extrude'].includes(plan.kind))preview()});
  function fill(parent,params,prefix=''){
    parent.replaceChildren();
    for(const [key,n] of Object.entries(params)){
      const item=input(parent,label(key),prefix+(key==='entity'?'index':key),n);
      item.oninput=()=>params[key]=item.valueAsNumber;
    }
  }
  function fields(){
    fill(dimensions,plan.params);
    hint.textContent=({
      gear:t('标准直齿轮，齿根以短直段近似。小齿数需另核根切。','Standard spur. Approximate root transitions. Check undercut at low tooth counts.'),
      bearing:t('内壁中央设环形油槽。','Internal annular oil groove at mid-width.'),
      revolve:t('沿正 X 绘制外轮廓，Y 为半径。','Use a profile along +X, with Y as radius.'),
      extrude:t('圆与矩形沿 X 拉伸。向右的正半径轮廓沿 X 轴闭合。轮廓按 96 × 96 网格沿 Z 拉伸。','Circles and rectangles extrude along X. Positive axial profiles close along X. Contours use 96 × 96 cells along Z.')
    })[plan.kind]??'';
    hint.hidden=!hint.textContent;
  }
  const sequence=mark(fold(box,t('有序特征','Feature sequence')),'features');
  const list=el(sequence,'div');
  const operation=menu(sequence,t('添加特征','Add feature'),'operation',
    options(operations).map(([k,v])=>[k,k==='bore'?t('轴向孔','Axial bore'):v]),'groove',addition);
  const params=grid(sequence);
  let pending;
  function addition(){pending={...operations[operation.value]};fill(params,pending,'new-')}
  function update(fn){
    const next=structuredClone(plan);
    fn(next.features);
    if(!preview(next))return;
    plan.features=next.features;history();
  }
  button(sequence,'add-feature',t('加入并重建','Add & regenerate'),()=>update(items=>items.push({kind:operation.value,params:pending})));
  note(sequence,t('圆角和倒角位于右端，键槽两端留肩。先修改参数，再点重建。','Fillets and chamfers use the right end. Keep both keyway ends inside a land. Rebuild after editing.'));
  function history(){
    list.replaceChildren();
    plan.features.forEach((o,i)=>{
      const host=fold(list,(i+1)+' · '+label(o.kind),true);
      fill(grid(host),o.params,'op-'+i+'-');
      const r=row(host);
      for(const [shift,word] of [[-1,t('上移','Up')],[1,t('下移','Down')]]){
        button(r,'shift-'+i+'-'+shift,word,()=>update(items=>{
          const j=i+shift;[items[j],items[i]]=[items[i],items[j]];
        })).disabled=i+shift<0||i+shift>=plan.features.length;
      }
      button(r,'drop-'+i,t('移除','Remove'),()=>update(items=>items.splice(i,1)));
    });
  }
  const create=mark(fold(box,t('新建工件','New workpiece')),'new');
  const name=input(create,t('名称','Name'),'name','P'+String(ctx.project.parts.length+1).padStart(2,'0'),'text');
  const stock=menu(create,t('实际初始几何','Initial actual shape'),'stock',[
    ['blank',t('留加工余量','Oversize stock')],['exact',t('按设计成形','As designed')]],'blank',
    k=>allowance.parentElement.hidden=k==='exact');
  const allowance=input(create,t('单边余量 mm','Stock per side, mm'),'allowance',1);
  const c=row(create);
  button(c,'create',t('新建','Create'),()=>send(true),true);
  note(create,t('沿用当前材料。圆坯保留全长，不预钻孔。','Uses the current material. Round stock is full length and undrilled.'));
  const data=fold(box,t('截面、质心与惯量','Section & inertia'));
  const details=el(data,'div');
  const exports=mark(fold(box,t('工程图与网格','Drawing & mesh')),'export');
  const from=menu(exports,t('输出对象','Export geometry'),'export-source',[
    ['actual',t('实际工件','Actual')],['design',t('设计目标','Design')],['draft',t('上次预览','Last preview')]],'actual');
  note(exports,t('SVG 为纵剖与端视，DXF 仅含纵剖线。STL 为三角片，按 mm 读取。三者均不含材料及特征历史。',
    'SVG includes the centre section and end view. DXF contains section lines. Read STL triangles in mm. These formats omit materials and feature history.'));
  const outputs=row(exports),progress=el(exports,'p',null,'tech-note');
  function finished(){
    worker?.terminate();worker=null;stop.hidden=true;
    for(const b of outputs.children)b.disabled=false;
  }
  function save(ext){
    const source=from.value,g=source==='draft'?shown:part[source];
    const file='727-'+source+'.'+ext;
    progress.textContent='';
    try{
      if(ext==='svg')ctx.download(file,svgDrawing(g),'image/svg+xml');
      if(ext==='dxf')ctx.download(file,dxfDrawing(g),'image/vnd.dxf');
      if(ext==='stl'){
        const url=new URL('./tech-geometry-worker.js',import.meta.url);
        url.search=new URL(import.meta.url).search;
        worker=new Worker(url,{type:'module'});
        for(const b of outputs.children)b.disabled=true;
        stop.hidden=false;progress.textContent=t('生成网格并校验闭合…','Generating and checking mesh…');
        worker.onmessage=({data})=>{
          finished();
          if(data.error){progress.textContent=reason(t,new Error(data.error));return}
          ctx.download(file,new Blob([data.bytes],{type:'model/stl'}),'model/stl');
          progress.textContent=t('已校验边与法向','Edges and normals checked')+' · '+fmt(data.bytes.byteLength/1024,1)+' KiB';
        };
        worker.onerror=()=>{finished();progress.textContent=t('生成失败，请重试。','Generation failed. Retry.')};
        worker.postMessage(g);
      }
    }catch(e){finished();progress.textContent=reason(t,e)}
  }
  for(const ext of ['svg','dxf','stl'])button(outputs,ext,ext.toUpperCase(),()=>save(ext));
  const stop=button(exports,'cancel',t('取消','Cancel'),()=>{finished();progress.textContent=t('已取消','Cancelled')});
  stop.hidden=true;
  function report(g){
    const p=properties(g,part.material.density*1000);
    compare.textContent='V '+fmt(p.volume,2)+' mm³ · m '+fmt(p.mass*1000,3)+' g';
    details.replaceChildren();
    const put=table(details,[t('设计量','Design'),t('值','Value')]);
    put('S',fmt(p.area)+' mm²');put('A (x = L/2)',fmt(sectionArea(g,g.length/2))+' mm²');
    const section=areaMoments(g);
    if(section)for(const key of ['Iy','Iz','Jp'])put(key+' (x = L/2)',fmt(section[key])+' mm⁴');
    put('C (x, y, z)',[p.cx,p.cy,p.cz].map(v=>fmt(v)).join(', ')+' mm');
    for(const key of ['Ix','Iy','Iz'])put(key,p[key].toExponential(5)+' kg·m²');
    const proxy=collisionProxy(g);
    put(t('碰撞包络','Collision proxy'),proxy.type==='box'?t('外包方盒','Outer box'):
      proxy.segments.length+' × '+t('外包圆柱','Outer cylinder'));
    note(details,t('取均匀密度，惯量相对质心轴。实际质量见工件记录。','Uniform density and centroidal axes. See the workpiece ledger for actual mass.'));
  }
  function failed(e){error.textContent=reason(t,e);error.hidden=false;error.scrollIntoView({block:'nearest'})}
  function preview(custom){
    try{
      const g=rebuild(custom?.features?custom:plan,sketch.read());
      report(g);ctx.preview(g);shown=g;error.hidden=true;return true;
    }catch(e){failed(e);return false}
  }
  function send(make){
    try{
      const target=sketch.read();
      target.recipe=structuredClone(plan);
      const design=rebuild(plan,target);
      if(!make){ctx.run('design',{geometry:design,sketch:target});return}
      const extra=2*allowance.valueAsNumber,{width,height,length}=envelope(design);
      const actual=stock.value==='exact'?design:design.block?base(length+extra,width+extra,height+extra):
        cylinder(width+extra,length);
      if(stock.value!=='exact'&&extra<0)throw RangeError('geometry/stock');
      ctx.run('create',{name:name.value.trim(),design,actual,material:part.material,sketch:target});
    }catch(e){failed(e)}
  }
  fields();history();addition();report(shown);
  return ()=>{sketch.cleanup();worker?.terminate()};
}
