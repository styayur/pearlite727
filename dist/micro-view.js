import { createSampler, fieldIdentity, fieldSignature, microFeatures, strengtheningState, clearMicroCache } from './metallogenesis.js';
import { isIronCarbon } from './material-recipes.js';
import { deformPoint } from './plasticity.js';
import { surfaceOffset } from './contact.js';
import { crystalGeometry } from './guide-structures.js';
import { isReference, referenceInfo, fractionOf, displaySeconds } from './kinetics.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const state={views:0,voxels:0,faces:0,builds:0,draws:0,buildMs:0,drawMs:0};
export const microViewResources=()=>({...state});
const cellNames={bcc:'BCC',fcc:'FCC',hcp:'HCP',substitution:'置换固溶体',interstitial:'间隙固溶体',compound:'Fe₃C 化学计量'};
const mechanisms={
  boundary:['晶界强化','位错在一个晶粒内移动，到取向不同的晶界时受到阻碍。调整示意晶界间距可比较路径。'],
  solution:['固溶强化','溶质造成局部晶格畸变，位错经过时发生弯曲和钉扎。示意障碍数量与真实浓度之间尚未建立换算。'],
  work:['加工硬化','这里读取当前物品的冷作状态。交织线表示位错相互阻碍。节点历史加工量与当前冷作状态分别保留。'],
  particle:['第二相强化','位错被第二相颗粒阻碍，可以弯曲并绕过颗粒。形貌与数量为机制演示。']
};

import {frontsOf,replayRows,snapshot} from './solid-state.js';
import {historyTrack} from './history-track.js';
import {constituentName} from './material-sections.js';
import {label,languageControl} from './i18n.js';
export function openMicro(host,{getItem,onClose,onGuide,onInventory,onPause,isPaused}) {
  const doc=host.ownerDocument;
  function node(tag,text,attributes={}) {
    const element=doc.createElement(tag);
    if(text)element.textContent=text;
    Object.assign(element,attributes);
    return element;
  }
  function button(text,action,parent) {
    const b=node('button',text,{type:'button'});b.onclick=action;parent.append(b);return b;
  }
  function select(label,options,value,parent,change) {
    const wrapper=node('label',label),input=node('select');
    input.setAttribute('aria-label',label);
    for(const [id,text] of options)input.append(node('option',text,{value:id}));
    input.value=value;input.onchange=()=>change(input.value);
    wrapper.append(input);parent.append(wrapper);return input;
  }
  function slider(label,value,parent,change) {
    const wrapper=node('label',label),input=node('input','',{type:'range',min:0,max:100,step:1,value});
    input.setAttribute('aria-label',label);
    input.oninput=()=>change(Number(input.value)/100);
    wrapper.append(input);parent.append(wrapper);return input;
  }
  const panel=node('section','',{className:'micro-panel'});
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','材料内部');
  const header=node('header'),back=button('返回原剖面',onClose,header),title=node('strong');
  header.append(title,languageControl());
  button('物品栏 · B',onInventory,header);
  button('解释 · i',()=>onGuide(isReference(item)?'kinetics':'metallogenesis'),header);
  button('热过程曲线',()=>onGuide(isReference(item)?'kinetics':'cooling-curves'),header);
  const pause=button(isPaused()?'继续热过程':'暂停热过程',()=>{onPause();update(true)},header);
  const toolbar=node('nav','',{className:'micro-toolbar'}),canvas=node('canvas','',{tabIndex:0});
  canvas.setAttribute('aria-label','三维材料空间。拖动旋转，滚轮缩放，点击选取材料点。');
  const details=node('aside','',{className:'micro-details'}),summary=node('p','',{className:'micro-status'});
  const selectedText=node('p','',{className:'micro-selection'}),controls=node('div','',{className:'micro-controls'});
  const legend=node('div','',{className:'micro-legend'}),explanation=node('p','',{className:'micro-explanation'});
  details.append(summary,selectedText,controls,legend,explanation);
  panel.append(header,toolbar,canvas,details);host.replaceChildren(panel);host.hidden=false;
  let item=getItem(),yaw=.55,pitch=.48,zoom=1,level='material',axis=2,cut=.65,filter='all';
  let focus=[((item.domain??[0,1])[0]+(item.domain??[0,1])[1])/2,.5,.5],selected=null;
  if (!isReference(item) && item.recipe && isIronCarbon(item.recipe))
    button('铁碳相图',()=>onGuide('phase',selected?.coordinate??focus),header);
  let faces=[],projected=[],signature='',lastUpdate=0,thermalTick=-1,dead=false,drag=null,pinch=0,featureKey='';
  let mode='space',cell='bcc',mechanism='boundary',drive=.4,obstacles=.45;
  let isolated=null,edges='none';
  const historyHost=node('div');
  selectedText.after(historyHost);
  const track=isReference(item)?null:historyTrack(historyHost,getItem,(frame,historical)=>{
    if(historical&&!isPaused()&&getItem().thermal.process)onPause();
    thermalTick=getItem().thermal.tick;item=frame;signature='';configure();draw();
  });
  const pointers=new Map();
  const ctx=canvas.getContext('2d'),abort=new AbortController(),options={signal:abort.signal};
  state.views++; 
  const levelSelect=select('观察尺度',[['material','材料与晶粒'],['grain','局部组织'],['phase','相'],['cell','晶胞']],level,toolbar,value=>{
    level=value;mode='space';
    if(selected)focus=[...selected.coordinate];
    if(level==='cell')cell=selected?.cell??'bcc';
    signature='';configure();draw();
  });
  if(!isReference(item)) button('强化机制',()=>{mode=mode==='mechanism'?'space':'mechanism';configure();draw()},toolbar);
  function configure() {
    featureKey=microFeatures(item).map(f=>f.id).join();
    controls.replaceChildren();legend.replaceChildren();
    levelSelect.value=level;
    if(mode==='mechanism') {
      select('强化机制',Object.entries(mechanisms).map(([id,value])=>[id,value[0]]),mechanism,controls,value=>{
        mechanism=value;configure();draw();
      });
      slider('推进位错（示意）',drive*100,controls,value=>{drive=value;draw()});
      if(mechanism!=='work')slider(mechanism==='boundary'?'晶界密集程度（示意）':'障碍密集程度（示意）',obstacles*100,controls,value=>{obstacles=value;draw()});
      explanation.textContent=mechanisms[mechanism][1]+' 各机制用于交互说明，尚未提供定量强度。';
    } else if(level==='cell') {
      select('晶胞模型',Object.entries(cellNames),cell,controls,value=>{cell=value;draw()});
      explanation.textContent=(selected?.cell ? '由所选相进入。' : '当前相的晶格尚未建模，以下为独立晶胞对照。')+
        'BCC、FCC、HCP 与固溶体采用几何示意。Fe₃C 保留三比一原子数比，真实正交晶胞坐标未知。拖动可绕两个轴旋转。';
    } else {
      select('剖面方向',[['0','沿长度'],['1','沿高度'],['2','沿宽度']],String(axis),controls,value=>{axis=Number(value);signature='';draw()});
      slider('保留深度',cut*100,controls,value=>{cut=Math.max(.06,value);signature='';draw()});
      const phases=[...new Map(microFeatures(item).filter(f=>f.kind==='phase').map(f=>[
        f.id.includes('ferrite')?'alpha':f.id.includes('cementite')?'cementite':f.id,f.name])).entries()];
      if(!phases.some(([id])=>id===filter))filter='all';
      select('观察相',[['all','全部相'],...phases],filter,controls,value=>{filter=value;signature='';draw()});
      select('晶粒与相界',[['none','无'],['grain','晶界'],['phase','相界']],edges,controls,value=>{
        edges=value;signature='';draw();
      });
      if(track) {
        const sequence=node('p');
        button('局部形成历史',()=>{
          if(!selected){sequence.textContent='先点选材料位置';return}
          const events=[];
          let previous;
          for(const row of replayRows(item)) {
            const v=createSampler(snapshot(item,row))(selected.coordinate);
            const key=v.structure+'/'+v.phase;
            if(key===previous)continue;
            previous=key;
            const text=[...new Set([constituentName(v.structure),v.name])].join(' / ');
            events.push(row.t+' · '+Number(row.T.toFixed(1))+' °C · '+text);
          }
          sequence.textContent=events.join('\n');
        },controls);
        controls.append(sequence);
        sequence.className='micro-events';
      }
      const isolate=button('仅看选中晶粒',()=>{
        if(!selected?.grain&&!isolated){selectedText.textContent='选择晶粒后筛选';return}
        isolated=isolated?null:selected.grain;
        isolate.setAttribute('aria-pressed',String(!!isolated));signature='';draw();
      },controls);
      isolate.setAttribute('aria-pressed',String(!!isolated));
      for(const [id,name] of phases) {
        const b=button(name,()=>{filter=filter===id?'all':id;level='phase';signature='';configure();draw()},legend);
        b.setAttribute('aria-pressed',String(filter===id));
      }
      explanation.textContent='确定性三维形貌示意。热状态驱动有界生长与 Voronoi 分区。显示面积、体素占比和晶粒尺度均为示意，质量分数请在热过程曲线中按依据读取。';
    }
  }
  function readout() {
    if(isReference(item)) {
      const k=item.kinetics,f=fractionOf(item),seconds=displaySeconds(item);
      title.textContent=item.name+' · '+item.id;
      const phaseText={austenitized:'奥氏体化 · 待等温处理',holding:'等温保温中',paused:'保温已暂停',ended:'到达实测终点',stopped:'保温已终止'}[k.phase];
      summary.textContent=phaseText+
        (k.holdT===null?'':` · ${k.holdT} °C 等温`)+
        (seconds===null?'':` · 实验时间 ${seconds.toFixed(1)} s`)+
        (k.phase==='austenitized'?'':` · 贝氏体 ${(f*100).toFixed(1)}%（measured）`)+
        ` · 回放 ${k.playback}× · ${referenceInfo.datasetDoi}`;
      if(selected) {
        // Re-read the point when the transformation advances. Its spatial
        // identity is stable while its constituent ownership changes.
        selected=createSampler(item)(selected.coordinate);
        selectedText.textContent=`${selected.grain??'未定'} · ${selected.name} · 材料坐标 `+
          selected.coordinate.map(x=>x.toFixed(4)).join(', ')+
          (selected.orientation?' · 取向轴 '+selected.orientation.map(x=>x.toFixed(2)).join(', '):'');
        selectedText.dataset.grain=selected.grain??'';
        selectedText.dataset.phase=selected.phase;
        selectedText.dataset.coordinate=JSON.stringify(selected.coordinate);
      } else selectedText.textContent='点击材料内部，选取同一空间中的晶粒与相。';
      panel.dataset.field=fieldIdentity(item);
      return;
    }
    const t=item.thermal,f=t.solidFraction;
    title.textContent=item.name+' · '+item.id+' · '+fieldIdentity(item);
    summary.textContent=`${t.temperature.toFixed(1)} °C · ${f===null?'固相比例未定':`固相 ${(f*100).toFixed(1)}%`}`+
      ` · ${t.grains?(t.grains.route==='anneal'?'再结晶示意':'正火细化示意'):t.nuclei===null?'取材晶粒示意':`${t.nuclei} 个有效晶核`}`+
      (t.front?' · 生长中':t.lastSolidification?' · 凝固完成':'')+
      (item.micro?.initialization==='legacy-unknown'?' · 旧档既往组织未知':'');
    pause.textContent=isPaused()?'继续热过程':'暂停热过程';
    if(selected) {
      // Re-read the point when the material transforms. Its spatial identity
      // is stable even while its phase or grain ownership changes.
      selected=createSampler(item)(selected.coordinate);
      selectedText.textContent=`${selected.grain??'液体 / 组织待定'} · ${[...new Set([selected.name,constituentName(selected.structure)])].join(' / ')} · 材料坐标 `+
        selected.coordinate.map(x=>x.toFixed(4)).join(', ')+
        (selected.orientation?' · 取向轴 '+selected.orientation.map(x=>x.toFixed(2)).join(', '):'');
      selectedText.dataset.grain=selected.grain??'';
      selectedText.dataset.phase=selected.phase;
      selectedText.dataset.coordinate=JSON.stringify(selected.coordinate);
    } else selectedText.textContent='点击材料内部，选取同一空间中的晶粒与相。';
    panel.dataset.field=fieldIdentity(item);
    if(selected&&frontsOf(item))selectedText.append(' · '+'前沿起始步'+' '+frontsOf(item).start);
    if(mode==='mechanism' && mechanism==='work') {
      const work=strengtheningState(item,selected?.coordinate??focus);
      explanation.textContent=`局部累计加工 ${work.historyWork.toFixed(3)} · 当前冷作 ${work.coldWork.toFixed(3)}。`+
        '历史节点记录已提交加工。热回复可降低当前冷作而保留历史。线条为缺陷示意，实际应变、位错密度及强化数值未知。';
    }
  }
  function extent() {
    const domain=item.domain??[0,1],span=domain[1]-domain[0];
    if(level==='material')return [[domain[0],0,0],[domain[1],1,1]];
    const half=level==='phase'?.10:.18;
    const lo=focus.map((v,i)=>clamp(v-half*(i===0?span:1),i===0?domain[0]:0,(i===0?domain[1]:1)-2*half*(i===0?span:1)));
    return [lo,lo.map((v,i)=>v+2*half*(i===0?span:1))];
  }
  function build() {
    const key=[fieldSignature(item),JSON.stringify(item.domain),JSON.stringify(item.size),item.plastic?.revision,item.marks.length,level,focus.join(),axis,cut,filter].join('/');
    if(signature===key)return;
    signature=key;const begin=performance.now(),[lo,hi]=extent(),n=level==='material'?20:26;
    const sample=createSampler(item),voxels=new Array(n*n*n),domain=item.domain??[0,1];
    const reference=coordinate=>[(coordinate[0]-domain[0])/(domain[1]-domain[0])*item.size[0]-item.size[0]/2,
      (coordinate[1]-.5)*item.size[1],(coordinate[2]-.5)*item.size[2]];
    const index=(x,y,z)=>(z*n+y)*n+x;
    const at=(x,y,z)=>x<0||x>=n||y<0||y>=n||z<0||z>=n?null:voxels[index(x,y,z)];
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const grid=[x,y,z];
      if((grid[axis]+.5)/n>cut)continue;
      const coordinate=grid.map((v,i)=>lo[i]+(v+.5)/n*(hi[i]-lo[i]));
      const p=reference(coordinate),u=p[0]/item.size[0]+.5,v=p[2]/item.size[2]+.5;
      if(p[1]>item.size[1]/2+surfaceOffset(item,u,v))continue;
      const value=sample(coordinate);
      if((filter!=='all' && value.phase!==filter)||(isolated && value.grain!==isolated))continue;
      voxels[index(x,y,z)]=value;
    }
    const corner=grid=>deformPoint(item,reference(grid.map((v,i)=>lo[i]+v/n*(hi[i]-lo[i]))));
    faces=[];
    const offsets=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    const vertices=[
      [[1,0,0],[1,1,0],[1,1,1],[1,0,1]],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]],
      [[0,1,0],[0,1,1],[1,1,1],[1,1,0]],[[0,0,1],[0,0,0],[1,0,0],[1,0,1]],
      [[1,0,1],[1,1,1],[0,1,1],[0,0,1]],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]
    ];
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const value=at(x,y,z);if(!value)continue;
      for(let side=0;side<6;side++) {
        const [dx,dy,dz]=offsets[side];
        if(at(x+dx,y+dy,z+dz))continue;
        const verts=vertices[side],borders=[];
        if(edges!=='none')for(let i=0;i<4;i++) {
          const a=verts[i],b=verts[(i+1)%4];
          const dir=a.map((v,j)=>offsets[side][j]||v!==b[j]?0:v*2-1);
          const neighbour=at(x+dir[0],y+dir[1],z+dir[2]);
          if(neighbour && neighbour[edges]!==value[edges])borders.push(i);
        }
        faces.push({points:verts.map(v=>corner([x+v[0],y+v[1],z+v[2]])),value,side,borders});
      }
    }
    state.voxels=voxels.filter(Boolean).length;state.faces=faces.length;state.builds++;state.buildMs=performance.now()-begin;
  }
  function projection(points) {
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const point of points)for(let axis=0;axis<3;axis++) {
      lo[axis]=Math.min(lo[axis],point[axis]);hi[axis]=Math.max(hi[axis],point[axis]);
    }
    const center=lo.map((v,a)=>(v+hi[a])/2),size=Math.max(...hi.map((v,a)=>v-lo[a]),.01);
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const scale=Math.min(canvas.width,canvas.height)*.64/size*zoom;
    return p=>{
      const [x,y,z]=p.map((v,a)=>v-center[a]),side=x*cy-z*sy,depth=x*sy+z*cy;
      return [canvas.width/2+side*scale,canvas.height/2-(y*cp-depth*sp)*scale,depth*cp+y*sp];
    };
  }
  function drawSpace() {
    build();projected=[];
    if(!faces.length) {ctx.fillStyle='#556760';ctx.textAlign='center';ctx.fillText(label('当前剖面未见所选相',true),canvas.width/2,canvas.height/2,canvas.width*.96);return}
    const project=projection(faces.flatMap(f=>f.points));
    for(const face of faces) {
      const points=face.points.map(project);
      const [a,b,c]=points;
      if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0)continue;
      projected.push({...face,points,depth:points.reduce((sum,p)=>sum+p[2],0)/4});
    }
    projected.sort((a,b)=>a.depth-b.depth);
    for(const face of projected) {
      const color=face.value.color,shade=face.value.tone*([.88,.75,1,.65,.9,.8][face.side]);
      ctx.fillStyle='#'+[1,3,5].map(i=>Math.round(clamp(parseInt(color.slice(i,i+2),16)*shade,0,255)).toString(16).padStart(2,'0')).join('');
      ctx.beginPath();face.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
      ctx.strokeStyle=selected?.grain===face.value.grain && selected?.phase===face.value.phase?'#ffffff70':ctx.fillStyle;
      ctx.lineWidth=.5;ctx.stroke();
      for(const i of face.borders) {
        const a=face.points[i],b=face.points[(i+1)%4];
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
        ctx.strokeStyle=edges==='grain'?'#203d38':'#9b4928';ctx.lineWidth=1.6;ctx.stroke();
      }
    }
  }
  function drawCell() {
    const {sites,edges}=crystalGeometry(cell),project=projection(sites.map(s=>s.xyz));
    ctx.strokeStyle='#8d9b95';ctx.lineWidth=1;
    for(const [a,b] of edges) {
      const p=project(a),q=project(b);ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();
    }
    const radius=Math.min(canvas.width,canvas.height)*.027*zoom;
    for(const s of sites.map(s=>({...s,p:project(s.xyz)})).sort((a,b)=>a.p[2]-b.p[2])) {
      ctx.beginPath();ctx.arc(s.p[0],s.p[1],radius*s.r/8,0,Math.PI*2);
      ctx.fillStyle=s.color;ctx.fill();ctx.strokeStyle='#f7faf1';ctx.stroke();
    }
  }
  function drawMechanism() {
    const width=canvas.width,height=canvas.height,work=strengtheningState(item,selected?.coordinate??focus);
    const density=mechanism==='work'?work.coldWork:obstacles,count=2+Math.round(density*8);
    const left=width*.15,right=width*.85,top=height*.2,bottom=height*.8;
    ctx.fillStyle='#e4ece6';ctx.fillRect(left,top,right-left,bottom-top);
    const stops=[];
    for(let i=1;i<=count;i++) {
      const x=left+(right-left)*i/(count+1);stops.push(x);
      ctx.strokeStyle='#9aa9a0';ctx.fillStyle='#a87b53';ctx.lineWidth=2;
      ctx.beginPath();
      if(mechanism==='boundary'){ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke()}
      else if(mechanism==='work') {ctx.moveTo(x,top);ctx.bezierCurveTo(x+20,height*.4,x-20,height*.6,x,bottom);ctx.stroke()}
      else {ctx.arc(x,height*.5+(i%2?1:-1)*height*.10,mechanism==='particle'?9:5,0,Math.PI*2);ctx.fill()}
    }
    ctx.beginPath();ctx.strokeStyle='#315b50';ctx.lineWidth=3;
    const advance=left+(right-left)*drive,barrier=stops.find(x=>x>=advance-25)??right;
    for(let i=0;i<=60;i++) {
      const y=top+(bottom-top)*i/60;
      const bend=mechanism==='boundary'?Math.max(0,advance-barrier+25)*Math.sin(Math.PI*i/60):
        density*18*Math.sin(i*.32+drive*5);
      const x=Math.min(advance,barrier)+bend;
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.stroke();
    ctx.fillStyle='#315b50';ctx.textAlign='left';ctx.font='14px sans-serif';
    ctx.fillText(label('位错线 · 机制示意',true),left,top-18,canvas.width-left);
    readout();
  }
  function draw() {
    if(dead)return;
    const begin=performance.now();
    const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.max(1,Math.round(rect.width*dpr));canvas.height=Math.max(1,Math.round(rect.height*dpr));
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.font='15px sans-serif';state.draws++;
    if(mode==='mechanism')drawMechanism();else if(level==='cell')drawCell();else drawSpace();
    readout();
    state.drawMs=performance.now()-begin;
  }
  function update(force=false) {
    if(dead)return;
    const now=performance.now();if(!force&&now-lastUpdate<100)return;lastUpdate=now;
    const next=getItem();if(!next){onClose();return}
    if(track && !force && thermalTick===next.thermal.tick)return;
    item=track?track.update():next;
    const progress=isReference(item)?Math.floor(item.kinetics.seconds):next.thermal.tick;
    if(thermalTick!==progress || force) {
      thermalTick=progress;
      if(isReference(item)) {
        // Temperature alone never repaints this field; only the quantized
        // measured fraction in the field signature triggers a rebuild.
        const nextField=fieldSignature(item);
        if(force || panel.dataset.signature!==nextField) {
          panel.dataset.signature=nextField;
          draw();
        } else readout();
        return;
      }
      // Temperature alone does not change a material field. Readouts can
      // advance without rebuilding or repainting a static microstructure.
      const nextField=fieldSignature(item);
      if(force || panel.dataset.signature!==nextField) {
        panel.dataset.signature=nextField;
        if(featureKey!==microFeatures(item).map(f=>f.id).join())configure();
        draw();
      } else readout();
    }
  }
  function pointerDistance() {const [a,b]=[...pointers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
  canvas.addEventListener('pointerdown',e=>{
    canvas.focus();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
    drag={x:e.clientX,y:e.clientY,moved:false};
    if(pointers.size===2){pinch=pointerDistance();drag.moved=true}
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
    if(pointers.size===2){const distance=pointerDistance();zoom=clamp(zoom*distance/pinch,.5,4);pinch=distance;draw();return}
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;
    yaw+=dx*.009;pitch=clamp(pitch+dy*.009,-1.45,1.45);
    drag.x=e.clientX;drag.y=e.clientY;draw();
  },options);
  canvas.addEventListener('pointerup',e=>{
    pointers.delete(e.pointerId);
    if(!drag?.moved && mode==='space' && level!=='cell') {
      const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*canvas.width/rect.width,y=(e.clientY-rect.top)*canvas.height/rect.height;
      const found=projected.findLast(face=>{
        let inside=false;
        for(let i=0,j=3;i<4;j=i++) {
          const a=face.points[i],b=face.points[j];
          if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
        }
        return inside;
      });
      if(found){controls.querySelector('.micro-events')?.replaceChildren();selected=found.value;focus=[...selected.coordinate];draw()}
    }
    drag=null;
  },options);
  canvas.addEventListener('pointercancel',()=>{pointers.clear();drag=null},options);
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-Math.sign(e.deltaY)*.12),.5,4);draw()},{...options,passive:false});
  doc.addEventListener('keydown',e=>{
    if(host.inert || host.hidden || e.defaultPrevented || e.isComposing)return;
    if(!panel.contains(e.target) && e.target!==doc.body)return;
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Escape' || e.key.toLowerCase()==='e'){e.preventDefault();e.stopPropagation();onClose()}
    else if(e.key.toLowerCase()==='i'){e.preventDefault();e.stopPropagation();onGuide('metallogenesis')}
    else if(e.key.toLowerCase()==='b'){e.preventDefault();e.stopPropagation();onInventory()}
    else if(e.key==='Tab') {
      const all=[...panel.querySelectorAll('button,select,input,canvas')];
      if(e.shiftKey && doc.activeElement===all[0] || !e.shiftKey && doc.activeElement===all.at(-1)) {
        e.preventDefault();all[e.shiftKey?all.length-1:0].focus();
      }
    }
  },options);
  doc.addEventListener("pearlite-language",()=>draw(),options);
  const resize=new ResizeObserver(()=>draw());resize.observe(canvas);
  configure();update(true);back.focus();
  return {update,locate(point) {
    if(!point)return;
    track?.reset();item=getItem();focus=point.slice();selected=createSampler(item)(focus);
    isolated=null;filter='all';level='grain';mode='space';signature='';configure();draw();
  },dispose() {
    if(dead)return;dead=true;track?.dispose();abort.abort();resize.disconnect();
    canvas.width=canvas.height=1;faces=[];projected=[];pointers.clear();
    host.replaceChildren();host.hidden=true;clearMicroCache();state.views--;state.voxels=state.faces=0;
  }};
}
