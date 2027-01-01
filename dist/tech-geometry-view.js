import {el,fmt} from './tech-ui.js';
import {diameter,heights} from './tech-geometry.js';
import {geometryMesh} from './tech-geometry-mesh.js';
import {renderSolid} from './tech-geometry-render.js';
import {button,mark,menu,reason} from './tech-geometry-ui.js';

const camera={view:'iso',angle:.49,elevation:.36,zoom:1,panX:0,panY:0,station:.5};
const last=new WeakMap();
// Rebuilding a station often clones the exact same solid. Retain at most two
// modest topologies per viewport. Frame buffers, projects and material state
// never enter this cache. The serialized key covers every optional feature.
const topologies=new WeakMap();
function cachedMesh(root,shape,n){
  const key=n+'/'+JSON.stringify(shape);
  let entries=topologies.get(root);
  if(!entries)topologies.set(root,entries=new Map());
  const prior=entries.get(key);
  if(prior){
    entries.delete(key);entries.set(key,prior);
    return {...prior};
  }
  const mesh=geometryMesh(shape,n);
  if(mesh.vertices.length<=16000&&mesh.faces.length<=32000&&key.length<=65536){
    if(entries.size===2)entries.delete(entries.keys().next().value);
    entries.set(key,{vertices:mesh.vertices,faces:mesh.faces});
  }
  return mesh;
}
export function mountViewport(root,ctx){
  const {part,t}=ctx;
  const state={...camera,...last.get(root)};
  const wrap=el(root,'div',null,'geo-view');
  const tools=el(wrap,'div',null,'geo-camera');
  const canvas=mark(el(wrap,'canvas'),'canvas');
  canvas.tabIndex=0;
  canvas.title=t('拖动或方向键旋转，Shift 平移，+ / − 缩放，Home 复位。',
    'Drag or use arrows to rotate. Shift pans, + / − zoom, Home resets.');
  canvas.setAttribute('aria-label',canvas.title);
  const probe=el(wrap,'div',null,'geo-probe tech-data');
  const slider=mark(el(probe,'input'),'station');
  Object.assign(slider,{type:'range',min:0,max:1000,value:state.station*1000});
  slider.setAttribute('aria-label',t('轴向位置','Axial position'));
  const caption=el(probe,'output');
  const source=menu(tools,'','source',[['actual',t('实物','Actual')],['design',t('设计','Design')],
    ['preview',t('预览','Draft')]],'actual',()=>{select()});
  source.setAttribute('aria-label',t('几何来源','Geometry source'));
  source.options[2].disabled=true;
  const view=menu(tools,'','views',[['iso',t('轴测','3D')],['front',t('正视','Front')],['top',t('俯视','Top')],
    ['side',t('侧视','Side')],['section',t('剖切','Cut')]],state.view,k=>{
      Object.assign(state,{view:k,zoom:1,panX:0,panY:0});schedule();
    });
  view.setAttribute('aria-label',t('投影','Projection'));
  const zooms=el(tools,'div',null,'geo-zoom');
  const changeZoom=k=>{state.zoom=Math.min(7,Math.max(.4,state.zoom*k));schedule()};
  button(zooms,'minus','−',()=>changeZoom(.8)).setAttribute('aria-label',t('缩小','Zoom out'));
  const reset=button(zooms,'reset','1∶1',home);
  button(zooms,'plus','+',()=>changeZoom(1.25)).setAttribute('aria-label',t('放大','Zoom in'));
  const wait=el(wrap,'div',null,'geo-busy');
  const task=el(wait,'span');
  const interrupt=button(wait,'cancel-build',t('停止并看剖面','Stop & section'),()=>{
    stop();state.view='section';view.value='section';schedule();
  });
  wait.hidden=true;
  let preview=null,g=part.actual,mesh,drag=null,request=0,dead=false,worker=null;
  function stop(){
    worker?.terminate();worker=null;wait.hidden=true;
  }
  function build(n){
    if(worker)return;
    const url=new URL('./tech-geometry-worker.js',import.meta.url);
    url.search=new URL(import.meta.url).search;
    const running=worker=new Worker(url,{type:'module'});
    delete canvas.dataset.view;
    canvas.width=canvas.width;
    task.textContent=t('正在构建显示网格…','Building display mesh…');
    wait.hidden=false;
    worker.onmessage=({data})=>{
      if(dead||running!==worker)return;
      if(data.error){
        interrupt.click();ctx.notice(reason(t,new Error(data.error)));return;
      }
      stop();mesh=data.mesh;schedule();
    };
    worker.onerror=()=>{
      if(dead||running!==worker)return;
      interrupt.click();ctx.notice(t('显示网格加载失败，已保留剖面。','Display mesh failed. Section retained.'));
    };
    worker.postMessage({kind:'build-mesh',g,n});
  }
  function home(){
    Object.assign(state,camera);view.value='iso';slider.value=500;schedule();
  }
  function select(){
    const next=source.value==='preview'?preview:part[source.value];
    if(next!==g){stop();mesh=null;g=next}
    wrap.dataset.source=source.value;
    schedule();
  }
  function stationShape(s,x){
    if(x>s.length+1e-8)return '—';
    if(s.block){
      const h=heights(s,x,0);
      return 'H '+fmt(h?h[1]-h[0]:0);
    }
    const b=diameter(s,x,true);
    return 'Ø '+fmt(diameter(s,x))+(b?' / '+fmt(b):'');
  }
  function describe(){
    const x=g.length*state.station;
    const target=source.value==='preview'?preview:part.design;
    caption.textContent='x '+fmt(x,2)+' · '+t('实','As built')+' '+stationShape(part.actual,x)+' · '+
      (source.value==='preview'?t('拟','Draft'):t('图','Plan'))+' '+stationShape(target,x)+' mm';
    slider.setAttribute('aria-valuetext',caption.textContent);
    reset.textContent=fmt(state.zoom*100,0)+'%';
    reset.setAttribute('aria-label',reset.textContent+' · '+t('视角复位','Reset camera'));
  }
  let repaint=false;
  function draw(){
    request=0;if(dead)return;
    describe();
    // Station position only changes the caption in the isometric and end
    // views. Do not rasterize an identical surface on every slider event.
    if(!repaint&&['iso','side'].includes(state.view)&&canvas.dataset.view===state.view)return;
    repaint=false;
    try{
      if(state.view==='section')stop();
      else if(!mesh){
        const n=source.value==='preview'?64:144;
        if(g.sections.length>30||g.relief?.depths.length>3000||g.gear?.z>100){build(n);return}
        mesh=cachedMesh(root,g,n);
      }
      renderSolid(canvas,mesh,g,state,part.material.id,
        state.view==='section'&&source.value==='actual'?part.design:null,!!drag);
      canvas.dataset.view=state.view;
    }catch(e){ctx.notice(reason(t,e))}
  }
  function schedule(changed=true){
    if(changed)repaint=true;
    if(!request&&!dead)request=requestAnimationFrame(draw);
  }
  slider.oninput=()=>{state.station=slider.valueAsNumber/1000;schedule(false)};
  function move(dx,dy,pan){
    if(pan||state.view!=='iso'){
      state.panX+=dx;state.panY+=dy;
    }else{
      state.angle+=dx/130;
      state.elevation=Math.max(-1.55,Math.min(1.55,state.elevation+dy/130));
    }
    schedule();
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    move(e.clientX-drag.x,e.clientY-drag.y,e.shiftKey);
    drag={x:e.clientX,y:e.clientY};
  };
  canvas.onlostpointercapture=()=>{drag=null;schedule()};
  canvas.onwheel=e=>{
    if(!e.ctrlKey){e.preventDefault();changeZoom(e.deltaY>0?.9:1/.9)}
  };
  canvas.onkeydown=e=>{
    const steps={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
    if(Object.hasOwn(steps,e.key))move(...steps[e.key],e.shiftKey);
    else if(e.key==='Home')home();
    else if(e.key==='='||e.key==='+')changeZoom(1.25);
    else if(e.key==='-')changeZoom(.8);
    else return;
    e.preventDefault();
  };
  const observer=new ResizeObserver(schedule);
  observer.observe(canvas);select();
  function cleanup(){
    dead=true;stop();cancelAnimationFrame(request);observer.disconnect();last.set(root,{...state});
    mesh=null;canvas.width=canvas.height=1;wrap.remove();
  }
  cleanup.preview=next=>{
    if(dead)return;
    preview=next;source.options[2].disabled=!next;
    source.value=next?'preview':'actual';select();
  };
  return cleanup;
}
