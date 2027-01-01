import {column,micrographRows,structureSampler} from './tech-structure.js';
import {el,button,tr,fmt,dl} from './tech-process-labels.js';

const clamp=v=>Math.min(1,Math.max(0,v));
function sectionMap(canvas,part,sample){
  const g=part.actual,w=canvas.width,h=canvas.height,nx=140,ny=24;
  const c=canvas.getContext('2d');
  const cols=Array.from({length:nx},(_,i)=>column(g,(i+.5)/nx));
  const bounds=cols.filter(Boolean);
  const top=Math.max(...bounds.map(s=>s.top),.001);
  const bottom=Math.min(0,...bounds.map(s=>s.bottom));
  const project=z=>12+(h-24)*(top-z)/(top-bottom);
  const image=document.createElement('canvas');image.width=w;image.height=h;
  const bg=image.getContext('2d');
  bg.fillStyle='#eef1ea';bg.fillRect(0,0,w,h);
  for(let i=0;i<nx;i++){
    const s=cols[i];if(!s)continue;
    for(let j=0;j<ny;j++){
      const value=sample((i+.5)/nx,(j+.5)/ny),k=clamp((value.hardness-1)*.66+value.cold*5);
      const py=project(s.top-j*s.thickness/ny),dy=project(s.top-(j+1)*s.thickness/ny)-py;
      bg.fillStyle=value.haz?'#c4835b':'rgb('+Math.round(170-131*k)+','+Math.round(199-110*k)+','+Math.round(180-97*k)+')';
      bg.fillRect(i*w/nx,Math.floor(py),w/nx+1,Math.ceil(dy)+1);
      if(value.porosity>0&&((i*71+j*39+part.seed)%199)/199<value.porosity){
        bg.fillStyle='#243632';bg.fillRect(i*w/nx,py,3,3);
      }
    }
  }
  return {
    draw(location,depth){
      c.drawImage(image,0,0);
      const s=column(g,location);if(!s)return;
      const x=location*w,y=project(s.top-depth*s.thickness);
      c.lineWidth=2;c.strokeStyle='#fff';c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
      c.fillStyle='#8e301b';c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fill();c.stroke();
    },
    select(e){
      const rect=canvas.getBoundingClientRect();
      const x=clamp((e.clientX-rect.left)/rect.width),z=(e.clientY-rect.top)*h/rect.height;
      const s=column(g,x);
      return [x,s?clamp((z-project(s.top))/(project(s.bottom)-project(s.top))):0];
    },
    release(){image.width=0}
  };
}
function history(parent,part,t){
  if(!part.thermal.length)return;
  const details=el(parent,'details');
  el(details,'summary',t('温度履历与组织判据','Thermal history and model'));
  for(const row of part.thermal){
    const text=tr(t,row.type)+' · '+fmt(row.temperature)+' °C · '+tr(t,row.cooling);
    el(details,'h3',text);
    const recent=row.trace.at(-1);
    if(recent)dl(details,[
      [t('峰温平衡区','Peak equilibrium'),row.equilibrium??'—'],
      [t('冷却初段','Early cooling'),fmt(recent[0])+' s'],
      [t('表层','Surface'),fmt(recent[1],1)+' °C'],
      [t('次表层','Subsurface'),fmt(recent[2],1)+' °C'],
      [t('心部','Core'),fmt(recent[3],1)+' °C']]);
  }
  el(details,'p',t('16 × 16 代表性方截面采用 Empiria 导热模型，截面宽取中心直径、壁厚或板厚。材料参数取教学值。采样终点只表示冷却初段，工序提交时按已回到室温处理。','A 16 × 16 Empiria square uses midspan diameter, wall or plate thickness and teaching constants. Recorded temperatures cover initial cooling only. The committed part has returned to ambient.'),'tech-note');
}
export function mountStructure(root,ctx){
  const {part,t}=ctx,body=el(root,'div',null,'tp-root');
  const sample=structureSampler(part);
  const mapCanvas=el(body,'canvas',null,'tp-section');
  mapCanvas.dataset.structure='section';mapCanvas.width=560;mapCanvas.height=178;
  mapCanvas.setAttribute('aria-label',t('点选截面，或用下方两个滑块定位','Pick a section point or use both sliders below'));
  const map=sectionMap(mapCanvas,part,sample);
  el(body,'small',t('上缘为表面。深绿表示较强硬化，赭色为热影响区，黑点为孔隙示意。','Top edge is the surface. Dark green marks stronger hardening, ochre marks the HAZ and dots represent pores.'));
  const grid=el(body,'div',null,'tech-pair');
  function slider(key,label,value){
    const l=el(grid,'label',label+' '),reading=el(l,'output');
    const v=el(l,'input');v.type='range';v.min=0;v.max=1;v.step=.001;v.value=clamp(value);
    v.dataset.structure=key;
    return {v,reading};
  }
  const location=slider('location',t('轴向 x/L','Axial x/L'),ctx.location??.5);
  const depth=slider('depth',t('相对深度','Relative depth'),ctx.depth??.1);
  const data=el(body,'div');
  const compare=el(body,'label',t('对照上道工序前的同相对位置','Compare before the last step at the same relative position'),'tp-check');
  const check=el(compare,'input');check.type='checkbox';check.dataset.structure='compare';
  const last=part.history?.findLastIndex(e=>e.action==='process')??-1;
  const before=last>0?part.history.slice(0,last).findLast(e=>e.state)?.state:null;
  compare.hidden=!before;
  const images=el(body,'div',null,'tp-images');
  function field(key,title){
    const frame=el(images,'figure');
    el(frame,'figcaption',title);
    const image=el(frame,'canvas');image.dataset.structure=key;
    image.width=392;image.height=252;image.setAttribute('aria-label',title);
    return {frame,image};
  }
  const prior=field('before',t('上道工序前 · 模拟','Before · simulated'));
  const current=field('field',t('当前组织 · 模拟','Current · simulated'));
  body.append(data);
  const actions=el(body,'div',null,'tech-actions');
  const progress=el(actions,'progress');progress.max=1;
  progress.setAttribute('aria-label',t('生成模拟截面','Generating a simulated field'));
  const stop=button(actions,t('取消','Cancel'),()=>cancel(true));
  const retry=button(actions,t('重新生成','Generate again'),refresh);
  const save=button(actions,t('保存模拟图','Save simulation'),()=>{
    current.image.toBlob(blob=>{if(blob)ctx.download('SIMULATION-'+part.id+'-'+part.revision+'.png',blob,'image/png')});
  });
  const research=button(actions,t('转入研究室','Open in Research'),()=>ctx.go('research'));
  el(body,'p',t('晶界、层片和孔隙为教学绘制，没有物理标尺。珠光体比例按 Fe–Fe₃C 缓冷参考质量分数，图像面积不作定量换算。硬度为相对指数。','Illustrative grains, lamellae and voids have no physical scale. Pearlite uses a slow-cooled Fe–Fe₃C mass reference. Do not infer mass from area. Hardness is a relative index.'),'tech-note');
  history(body,part,t);
  let rows=null,job=0;
  function cancel(user=false){
    cancelAnimationFrame(job);rows?.return();rows=null;
    progress.hidden=stop.hidden=true;
    retry.hidden=!user;
    if(user){save.disabled=research.disabled=true;current.frame.hidden=prior.frame.hidden=true}
  }
  function refresh(){
    cancel();
    const x=location.v.valueAsNumber,d=depth.v.valueAsNumber;
    location.reading.textContent=fmt(x);depth.reading.textContent=fmt(d);
    map.draw(x,d);data.replaceChildren();
    current.frame.hidden=prior.frame.hidden=save.disabled=research.disabled=true;
    const section=column(part.actual,x);
    if(!section){
      el(data,'p',t('此处材料已去除。请沿轴向移动。','No material at this section. Move along the axis.'),'tech-risk');
      return;
    }
    ctx.sample?.(x,d);
    const s=sample(x,d);
    const readings=[[t('轴向位置','Position'),fmt(s.x)+' mm'],
      [section.through?t('距外表面','From the outer face'):t('距外圆','From the OD'),fmt(s.distance)+' mm'],
      [t('组织','Structure'),tr(t,s.phase)],[tr(t,'hardness'),fmt(s.hardness)+' ×'],
      [t('累计真应变','Total strain'),fmt(part.strain)],
      [t('局部冷作增量','Local work index'),fmt(s.cold,5)]];
    if(s.caseDepth)readings.push([tr(t,'caseDepth'),fmt(s.caseDepth)+' mm']);
    if(s.localPeak!=null){
      readings.push([t('焊接局部峰温示意','HAZ peak estimate'),fmt(s.localPeak,1)+' °C']);
      if(s.localTrace)readings.push([t('冷却时刻与温度','Cooling samples'),
        s.localTrace.filter((_,i)=>i%6===0).map(([sec,T])=>fmt(sec,2)+' s / '+fmt(T,1)+' °C').join(' · ')]);
    }
    if(s.sampledTemperature!=null)readings.push([t('冷却初段','Early cooling'),fmt(s.sampledTemperature,1)+' °C']);
    if(s.phase==='ferritePearlite')readings.push([t('珠光体参考值','Pearlite reference'),fmt(s.pearlite*100,1)+' %']);
    if(s.defects.length)readings.push([t('缺陷与风险','Defects and risks'),s.defects.map(k=>tr(t,k)).join(' · ')]);
    dl(data,readings);
    const targets=[[current,part]];
    if(check.checked&&before){
      if(column(before.actual,x))targets.push([prior,before]);
      else el(data,'p',t('上一步此处为空。','No material at this position before the last step.'),'tech-note');
    }
    let index=0;progress.hidden=stop.hidden=false;progress.value=0;
    function advance(){
      const end=performance.now()+7;
      do{
        const [target,point]=targets[index];
        rows??=micrographRows(target.image,point,x,d);
        const next=rows.next();
        if(next.done){
          target.frame.hidden=false;rows=null;
          if(++index===targets.length){
            stop.hidden=progress.hidden=true;
            save.disabled=research.disabled=false;return;
          }
        }else progress.value=(index+next.value)/targets.length;
      }while(performance.now()<end);
      job=requestAnimationFrame(advance);
    }
    job=requestAnimationFrame(advance);
  }
  location.v.oninput=depth.v.oninput=check.onchange=refresh;
  mapCanvas.onclick=e=>{
    const [x,d]=map.select(e);location.v.value=x;depth.v.value=d;refresh();
  };
  refresh();
  return ()=>{
    cancel();map.release();
    for(const canvas of [mapCanvas,prior.image,current.image])canvas.width=0;
    body.remove();
  };
}
