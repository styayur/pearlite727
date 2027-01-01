import {el,row,grid,note,fmt,fold} from './tech-ui.js';
import {menu,input,button,mark,reason} from './tech-geometry-ui.js';
import {entities,relations,binary,dimensional,solveSketch,shaftSketch,mirror} from './tech-sketch.js';
import {check} from './tech-geometry.js';

const names={
  point:['点','Point'],line:['线段','Line'],circle:['圆','Circle'],arc:['圆弧','Arc'],rectangle:['矩形','Rectangle'],
  contour:['轮廓','Contour'],center:['中心线','Centreline'],construction:['构造线','Guide'],
  x:['横坐标','X'],y:['纵坐标','Y'],length:['长度 / 半径','Size'],angle:['角度','Angle'],
  horizontal:['水平','Horizontal'],vertical:['竖直','Vertical'],parallel:['平行','Parallel'],
  perpendicular:['垂直','Normal'],coincident:['重合','Coincident'],concentric:['同心','Concentric'],tangent:['相切','Tangent']
};
function parse(text){
  return text.split(/[;；\n]/).filter(s=>s.trim()).map(s=>{
    const xy=s.trim().split(/[,，\s]+/).map(Number);
    check(xy.length===2&&xy.every(Number.isFinite),'point');
    return xy;
  });
}
function draw(canvas,sketch,active,draft,pitch){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const d=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  const c=canvas.getContext('2d');
  c.scale(d,d);c.fillStyle='#f7faf6';c.fillRect(0,0,w,h);
  const xy=sketch.entities.flatMap(e=>e.r?[-1,1].map(sign=>e.points[0].map(a=>a+sign*e.r)):e.points);
  const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);
  const left=Math.min(-4,...xs),right=Math.max(80,...xs),bottom=Math.min(-8,...ys),top=Math.max(28,...ys);
  const s=Math.min((w-32)/(right-left),(h-42)/(top-bottom));
  const x0=16-left*s,y0=h/2+(top+bottom)*s/2;
  const screen=([x,y])=>[x0+s*x,y0-s*y];
  const line=(a,b,color,weight=1)=>{
    c.strokeStyle=color;c.lineWidth=weight;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
  };
  const gap=s*pitch*Math.max(1,Math.ceil(11/(s*pitch)));
  for(let x=x0%gap;x<w;x+=gap)line([x,0],[x,h],'#e0e9e2');
  for(let y=y0%gap;y<h;y+=gap)line([0,y],[w,y],'#e0e9e2');
  line([0,y0],[w,y0],'#8e5940');line([x0,0],[x0,h],'#8e5940');
  c.font='12px system-ui';c.fillStyle='#6f4a33';
  c.fillText('X',w-12,y0-4);c.fillText('Y',x0+4,13);
  c.fillText(fmt(gap/s)+' mm',w-63,h-6);
  function paint(e,i){
    const points=e.points.map(screen),a=points[0];
    if(!a)return;
    const color=i===-1?'#ae4d27':i===active?'#145a48':'#536979';
    c.lineWidth=i===active?2.2:1.4;c.strokeStyle=color;c.fillStyle=color;
    c.setLineDash(e.type==='center'?[10,4,2,4]:e.type==='construction'?[4,4]:[]);
    c.beginPath();
    if(e.r)c.arc(...a,e.r*s,-(e.start??0)*Math.PI/180,-(e.end??360)*Math.PI/180,(e.end??360)>(e.start??0));
    else if(e.type==='rectangle')c.rect(...a,points[1][0]-a[0],points[1][1]-a[1]);
    else{c.moveTo(...a);for(const p of points.slice(1))c.lineTo(...p)}
    c.stroke();c.setLineDash([]);
    for(const [j,p] of points.entries()){
      c.beginPath();c.arc(...p,3,0,2*Math.PI);c.fill();
      if(i===active)c.fillText(String(j),p[0]+4,p[1]+(j%2?14:-6));
    }
  }
  sketch.entities.forEach(paint);
  if(draft.length)paint({points:draft},-1);
  return (x,y,snap)=>{
    if(snap)for(const p of xy){
      const [u,v]=screen(p);
      if(Math.hypot(u-x,v-y)<6)return p;
    }
    const step=snap?pitch:.01;
    return [(x-x0)/s,(y0-y)/s].map(n=>+((Math.round(n/step))*step).toFixed(5));
  };
}
export function mountSketch(root,ctx,initial,onEdit){
  const {t}=ctx,name=key=>t(...names[key]);
  const options=list=>list.map(k=>[k,name(k)]);
  let result=solveSketch(initial),active=0,selected=0,draft=[],mapping;
  const back=[],forward=[];
  const screen=mark(el(root,'canvas',null,'geo-sketch'),'sketch');
  screen.setAttribute('aria-label',t('草图，坐标可在下方输入。','Sketch. Enter coordinates below.'));
  const status=mark(el(root,'p',null,'tech-note tech-data'),'dof');
  const alert=mark(el(root,'p',null,'tech-risk'),'sketch-error');
  alert.setAttribute('role','alert');alert.hidden=true;
  const history=row(root);
  function install(next){
    result=next;alert.hidden=true;draft=[];
    active=Math.max(0,Math.min(active,result.sketch.entities.length-1));
    selected=Math.max(0,Math.min(selected,result.sketch.constraints.length-1));
    sync();
    onEdit();
  }
  function attempt(change,select){
    const next=structuredClone(result.sketch);
    try{
      change(next);
      const valid=solveSketch(next);
      if(back.length>=50)back.shift();
      back.push(result);forward.length=0;select?.(valid.sketch);install(valid);
    }catch(e){alert.textContent=reason(t,e);alert.hidden=false;alert.scrollIntoView({block:'nearest'})}
  }
  const undo=button(history,'undo',t('撤销','Undo'),()=>{forward.push(result);install(back.pop())});
  const redo=button(history,'redo',t('重做','Redo'),()=>{back.push(result);install(forward.pop())});
  button(history,'seed',t('阶梯轴示例','Shaft sketch'),()=>attempt(s=>Object.assign(s,shaftSketch()),()=>{active=0;selected=3}));
  const constraints=fold(root,t('尺寸与约束','Dimensions & constraints'),true);
  const current=menu(constraints,t('已有约束','Constraints'),'constraint',[],0,k=>{selected=+k;readConstraint()});
  const kind=menu(constraints,t('关系','Relation'),'relation',options(relations),'length',relation);
  const ids=grid(constraints);
  const ref=input(ids,t('对象 A','Object A'),'a',0),edge=input(ids,t('顶点','Vertex'),'edge',0);
  const other=input(ids,t('对象 B','Object B'),'b',1),second=input(ids,t('顶点 B','Vertex B'),'other',0);
  const value=input(ids,t('值 mm 或 °','mm or °'),'value',30);
  const operations=row(constraints);
  function apply(replace){
    attempt(s=>{
      const c={kind:kind.value,a:ref.valueAsNumber,edge:edge.valueAsNumber};
      if(binary.includes(c.kind))Object.assign(c,{b:other.valueAsNumber,other:second.valueAsNumber});
      if(dimensional.includes(c.kind))c.value=value.valueAsNumber;
      if(replace)s.constraints[selected]=c;
      else s.constraints.push(c);
    },s=>{if(!replace)selected=s.constraints.length-1});
  }
  const edit=button(operations,'modify',t('改约束','Update'),()=>apply(true),true);
  button(operations,'constrain',t('添加约束','Add'),()=>apply(false));
  const remove=button(operations,'remove-constraint',t('移除','Remove'),()=>attempt(s=>s.constraints.splice(selected,1)));
  note(constraints,t('编号从 0 开始。边从所选顶点连到下一点。角度从正 X 轴量起。',
    'Indices start at 0. An edge starts at the selected vertex. Angles are measured from +X.'));
  const tools=fold(root,t('绘制与镜像','Draw & mirror'));
  const objects=menu(tools,t('当前对象','Active object'),'object',[],0,k=>{active=+k;sync()});
  const type=menu(tools,t('图元','Shape'),'entity',options(entities),'contour',()=>{draft=[];coords.value='';entityFields();paint()});
  const prefs=grid(tools);
  const pitch=input(prefs,t('栅格 mm','Grid mm'),'grid',5);
  const snap=input(prefs,t('捕捉','Snap'),'snap','','checkbox');snap.checked=true;
  const coords=mark(el(el(tools,'label',t('坐标 x,y；分号分点','Coordinates x,y separated by ;')),'textarea'),'coords');
  coords.rows=3;
  const curve=grid(tools),radius=input(curve,t('半径','Radius'),'radius',8);
  const from=input(curve,t('起角 °','Start °'),'start',0),to=input(curve,t('终角 °','End °'),'end',90);
  function entityFields(){
    curve.hidden=!['circle','arc'].includes(type.value);
    from.parentElement.hidden=to.parentElement.hidden=type.value!=='arc';
  }
  const actions=row(tools);
  function write(replace){
    attempt(s=>{
      const e={type:type.value,points:parse(coords.value)};
      if(['arc','circle'].includes(e.type))e.r=radius.valueAsNumber;
      if(e.type==='arc'){e.start=from.valueAsNumber;e.end=to.valueAsNumber}
      if(replace)s.entities[active]=e;else s.entities.push(e);
    },s=>{if(!replace)active=s.entities.length-1});
  }
  button(actions,'append',t('添加','Add'),()=>write(false),true);
  const replace=button(actions,'replace',t('修改','Edit'),()=>write(true));
  const erase=button(actions,'erase',t('删除','Delete'),()=>attempt(s=>{
    s.entities.splice(active,1);
    s.constraints=s.constraints.filter(c=>c.a!==active&&c.b!==active);
    for(const c of s.constraints){if(c.a>active)c.a--;if(c.b>active)c.b--}
  }));
  const mirrors=['x','y'].map(axis=>button(actions,'mirror-'+axis,t('镜像 ','Mirror ')+axis.toUpperCase(),()=>
    attempt(s=>s.entities.push(mirror(s.entities[active],axis)),s=>active=s.entities.length-1)));
  note(tools,t('点画布捕捉顶点，或直接输入坐标。圆和圆弧输入圆心，矩形输入对角点。删除对象时同步移除其约束。',
    'Tap to snap or type coordinates. Use a centre for circles and arcs and opposite corners for rectangles. Delete removes attached constraints.'));
  function relation(){
    const k=kind.value;
    value.parentElement.hidden=!dimensional.includes(k);
    other.parentElement.hidden=second.parentElement.hidden=!binary.includes(k);
  }
  function readConstraint(){
    const c=result.sketch.constraints[selected];
    edit.disabled=remove.disabled=!c;
    if(c){
      kind.value=c.kind;ref.value=c.a;edge.value=c.edge??0;
      other.value=c.b??1;second.value=c.other??0;value.value=c.value??0;
    }
    relation();
  }
  function paint(){
    const p=pitch.valueAsNumber;
    mapping=draw(screen,result.sketch,active,draft,p>=.001&&p<=10000?p:5);
  }
  pitch.oninput=paint;
  screen.onclick=e=>{
    if(!mapping)return;
    const p=mapping(e.offsetX,e.offsetY,snap.checked);
    const limit=type.value==='contour'?64:['point','arc','circle'].includes(type.value)?1:2;
    if(draft.length>=limit)draft=[];
    draft.push(p);coords.value=draft.map(p=>p.join(',')).join('; ');tools.open=true;paint();
  };
  function sync(){
    const {entities:es,constraints:cs}=result.sketch;
    undo.disabled=!back.length;redo.disabled=!forward.length;
    status.textContent=(result.dof?t('欠约束','Under-constrained'):t('完全约束','Fully constrained'))+
      ' · DOF '+result.dof+' · '+t('独立方程','Rank')+' '+result.rank;
    current.replaceChildren();
    cs.forEach((c,i)=>current.add(new Option(i+' · '+name(c.kind)+' '+c.a+'.'+(c.edge??0)+
      (binary.includes(c.kind)?' / '+c.b+'.'+(c.other??0):'')+(c.value==null?'':' = '+fmt(c.value)),i)));
    current.value=selected;current.disabled=!cs.length;readConstraint();
    objects.replaceChildren();
    es.forEach((e,i)=>objects.add(new Option(i+' · '+name(e.type),i)));
    objects.value=active;
    objects.disabled=erase.disabled=replace.disabled=!es.length;
    for(const b of mirrors)b.disabled=!es.length;
    const obj=es[active];
    type.value=obj?.type??'contour';
    coords.value=obj?.points.map(p=>p.join(',')).join('; ')??'';
    radius.value=obj?.r??8;from.value=obj?.start??0;to.value=obj?.end??90;
    entityFields();paint();
  }
  const observer=new ResizeObserver(paint);observer.observe(screen);
  sync();
  return {read:()=>structuredClone(result.sketch),cleanup:()=>observer.disconnect()};
}
