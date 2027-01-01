import {derive,measure,pathTools,record,reusable,summarize,validateProject} from './metal-model.js';
import {decode,base64,digest,maxBytes,unpackImage} from './metal-codec.js';
import {createStage,annotatedPNG,fmt,releaseCanvas,releaseTone} from './metal-stage.js';

const model='metallography-1';
const sources=['https://store.astm.org/e0112-24.html','https://doi.org/10.1109/TSMC.1979.4310076',
  'https://doi.org/10.1109/34.87344'];
function el(parent,tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  parent.append(n);return n;
}
const row=(p,cls='')=>el(p,'div',null,'mt-row '+cls);
const note=(p,str)=>el(p,'p',str,'mt-note');
function fold(p,str,open=false){
  const d=el(p,'details');d.open=open;el(d,'summary',str);return d;
}
function btn(parent,key,title,onClick,cls){
  const b=el(parent,'button',title,cls);b.type='button';b.dataset.metal=key;b.onclick=onClick;return b;
}
function choice(parent,key,label,entries,value,change){
  const input=el(el(parent,'label',label),'select');
  input.dataset.metal=key;
  for(const [id,text] of entries)input.add(new Option(text,id));
  input.value=value;input.onchange=()=>change(input.value);
  return input;
}
function input(parent,key,label,type,value,limits={}){
  const wrap=el(parent,'label',label),n=el(wrap,'input');
  Object.assign(n,{type,...limits});
  if(type==='checkbox'){n.checked=value;wrap.className='mt-check'}
  else n.value=value;
  n.dataset.metal=key;return n;
}
function showLayers(raw,analysis,kind){
  if(!raw||!analysis||kind==='original')return null;
  const mask=analysis.mask;
  if(kind!=='gray'&&!mask)return null;
  const canvas=document.createElement('canvas');
  canvas.width=raw.width;canvas.height=raw.height;
  const r=analysis.region??{x:0,y:0,width:raw.width,height:raw.height};
  const g=canvas.getContext('2d'),im=g.createImageData(r.width,r.height),p=im.data;
  if(kind==='overlay'){
    for(let i=0;i<mask.length;i++)if(mask[i]){
      const j=i*4;
      p[j]=255;p[j+1]=125;p[j+2]=52;p[j+3]=143;
    }
  }else{
    for(let i=0,j=0;i<analysis.gray.length;i++,j+=4){
      p[j]=p[j+1]=p[j+2]=kind==='gray'?analysis.gray[i]:mask[i]*255;p[j+3]=255;
    }
  }
  g.putImageData(im,r.x,r.y);return canvas;
}
function trainingImage(){
  const c=document.createElement('canvas'),g=c.getContext('2d');
  c.width=960;c.height=600;g.fillStyle='#283833';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#ebe8d6';
  for(const [x,y,r] of [[190,186,90],[400,245,90],[196,394,52],[390,430,46]]){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  g.fillRect(598,130,200,100);
  for(let x=588;x<=808;x+=20)g.fillRect(x,300,7,150);
  g.fillRect(60,538,200,6);g.font='21px system-ui';g.fillText('100 µm · synthetic',60,575);
  return new Promise(resolve=>c.toBlob(resolve));
}
// Account for the entries added to the two dictionaries without making
// another copy of large base64 strings. Reattaching an omitted original
// keeps its existing field, history, summary and notes.
export function imageGrowth(file,id,images,metadata,relink){
  const length=value=>new TextEncoder().encode(JSON.stringify(value)).length;
  const entry=(map,value)=>{
    const added=length({[id]:value})-2;
    return Object.hasOwn(map,id)?added-(length({[id]:map[id]})-2):added+(Object.keys(map).length?1:0);
  };
  const next={...(metadata[id]??{notes:{}}),name:file.name.slice(0,1000)};
  const bytes=4*Math.ceil(file.size/3)+entry(images,'')+entry(metadata,next);
  // Reserve space for a new field, summary and, if needed, experiment.
  return bytes+(relink?0:2048);
}
export function mount(host,ctx){
  const {t}=ctx;
  // The Research shell supplies a private working copy on every mount.
  const state=ctx.state??{model,fields:[],current:null,excludeEdges:true};
  try{validateProject(state)}catch{throw new Error(t('无法读取金相记录，原项目未变。','Cannot read these microscopy records. Original project retained.'))}
  const {fields}=state;
  let newMaps=(state.images==null?',"images":{}'.length:0)+(state.metadata==null?',"metadata":{}'.length:0);
  const images=state.images??={},metadata=state.metadata??={};
  const names={
    window:t('分析框','Analysis frame'),pan:t('平移','Pan'),scale:t('标定','Scale'),line:t('距离','Distance'),polyline:t('折线','Polyline'),
    angle:t('角度','Angle'),area:t('多边形','Polygon'),grain:t('晶粒','Grain'),boundary:t('晶界','Boundary'),
    pore:t('孔洞','Pore'),inclusion:t('夹杂物','Inclusion'),lamella:t('层片间距','Lamellar pitch'),
    intercept:t('截线','Intercept'),diameter:t('等效圆直径','Equivalent diameter'),
    paint:t('补入','Paint'),erase:t('擦除','Erase'),threshold:t('阈值','Threshold'),
    erode:t('腐蚀','Erode'),dilate:t('膨胀','Dilate'),watershed:t('分水岭','Watershed'),
    reset:t('清空蒙版','Clear mask'),invert:t('反选','Invert'),rotate:t('旋转','Rotate'),
    tone:t('明暗','Tone'),delete:t('移除测量','Delete mark')
  };
  const tools=['pan','scale',...pathTools,'window','paint','erase'];
  let field=fields.find(f=>f.id===state.current)??fields[0],s=field?derive(field):null;
  let source=null,compare=null,analysis=null,layer=null,view='overlay',tool='line',draft=[],loupe=false,
    selected=null,tab='measure',radius=5,worker=null,dead=false,loading=false,compareId='',serial=0;
  let scaleLength='',scaleUnit='µm',count=1,pendingNote='',edge=false;
  let options={mode:'otsu',level:127,radius:7,offset:0,dark:false,denoise:false,edge:false};
  const root=el(host,'section',null,'mt-lab'),bar=row(root,'mt-bar');
  root.setAttribute('aria-label',t('数字金相实验室','Metallography'));
  const upload=el(bar,'input');
  Object.assign(upload,{type:'file',multiple:true,accept:'.png,.jpg,.jpeg,.webp,.tif,.tiff',hidden:true});
  const other=row(bar,'mt-other');
  btn(other,'open',t('添加照片','Add images'),()=>upload.click(),'mt-primary');
  const chooser=el(bar,'select');chooser.dataset.metal='field';
  chooser.setAttribute('aria-label',t('当前视场','Field of view'));
  const remove=btn(other,'remove',t('移除','Remove'),removeField);
  const undo=btn(bar,'undo',t('撤销','Undo'),()=>step(-1));
  const redo=btn(bar,'redo',t('重做','Redo'),()=>step(1));
  const png=btn(other,'png',t('标注图 PNG','Annotated PNG'),async()=>{
    try{ctx.download('micrograph.png',await annotatedPNG(data()))}
    catch{warn(t('图像导出失败，请重试。','Image export failed. Retry.'))}
  });
  btn(other,'help',t('量法','Methods'),()=>help.showModal(),'mt-help').setAttribute('aria-label',t('量法','Methods')+' · '+t('金相操作说明','Microscopy help'));
  const busy=row(root,'mt-progress'),progress=el(busy,'span'),stop=btn(busy,'stop',t('取消计算','Cancel'),()=>cancelWorker(true));
  const notice=el(root,'div',null,'mt-error');
  notice.setAttribute('role','alert');notice.hidden=true;
  const main=el(root,'div',null,'mt-main'),viewer=el(main,'div',null,'mt-viewer');
  const controls=row(viewer,'mt-controls');
  const toolSelect=choice(controls,'tool',t('工具','Tool'),tools.map(id=>[id,names[id]]),tool,chooseTool);
  btn(controls,'fit',t('适应','Fit'),()=>stage.reset());
  btn(controls,'actual','1:1',()=>stage.actual());
  btn(controls,'out','−',()=>stage.zoomBy(.8)).setAttribute('aria-label',t('缩小','Zoom out'));
  btn(controls,'in','+',()=>stage.zoomBy(1.25)).setAttribute('aria-label',t('放大','Zoom in'));
  const finish=btn(controls,'finish',t('完成','Finish'),complete,'mt-primary');
  const back=btn(controls,'back',t('撤点','Undo point'),()=>{draft.pop();refresh()});
  controls.append(undo,redo);
  const area=el(viewer,'div',null,'mt-image'),canvas=el(area,'canvas');
  canvas.tabIndex=0;canvas.setAttribute('aria-label',t('显微照片。方向键移光标，回车落点，Shift 加回车完成。','Micrograph. Move with arrows, Enter to mark, Shift + Enter to finish.'));
  const empty=el(area,'div',null,'mt-empty');
  const readout=el(viewer,'div',null,'mt-readout'),tip=el(viewer,'div',null,'mt-tip');
  const aside=el(main,'aside',null,'mt-inspector');
  const summary=el(aside,'div',null,'mt-summary'),tabs=row(aside,'mt-tabs'),panel=el(aside,'div',null,'mt-panel');
  summary.setAttribute('aria-live','polite');
  const tabList=[['measure',t('量取','Measure')],['mask',t('分割','Mask')],['view',t('显示','View')],['log',t('记录','Log')]];
  for(const [id,name] of tabList)btn(tabs,'tab-'+id,name,()=>changeTab(id));
  const help=el(root,'dialog',null,'mt-dialog');
  help.setAttribute('aria-label',t('金相操作说明','Microscopy help'));
  btn(help,'close-help',t('继续观察','Resume'),()=>help.close());
  el(help,'h3',t('在原图坐标中测量','Measure in source coordinates'));
  for(const p of [
    t('先量已知标尺，按实际长度标定。假设像素为正方形，图像未经非等比拉伸。不能从显微镜倍率推回尺寸。','Trace a known scale bar. Assume square pixels and no anisotropic resizing. Magnification alone cannot calibrate length.'),
    t('两点可点选或拖线。多边形和折线逐点绘制，再按完成。滚轮缩放，按住 Shift 拖动平移。触屏可选平移工具。','Tap two points or drag a line. For polygons and paths, mark points then finish. Wheel zooms. Shift-drag or use Pan on touchscreens.'),
    t('画布上方向键移动 1 像素，按住 Shift 移动 10 像素。回车落点，Shift 加回车结束，Esc 撤销草稿，Home 适应。','Arrow keys move 1 px, Shift moves 10 px. Enter adds a point, Shift + Enter finishes, Esc discards a draft, Home fits.'),
    t('半自动分割使用原始像素。画面亮度、旋转与对比度只影响显示。先用分析框排除标尺和文字，再分割。','Segmentation uses source pixels. Rotation and tone affect display only. Use an analysis frame to exclude labels and scale bars before segmentation.'),
    t('限制为每图 16 MiB、最长边 8192 px、总像素 16 M、分割 8 M。每组实验最多 24 个视场，标注图按原图方向导出。','Each image is limited to 16 MiB, 8192 px per side, 16 M pixels and 8 M for segmentation. Up to 24 fields per experiment. Annotated exports retain the source orientation.'),
    t('TIFF 仅支持单页条带，灰度 8 或 16 位、RGB 8 位及独立透明通道，未压缩、PackBits 或 LZW。16 位线性映射至 8 位。','Single-page stripped TIFF only. Gray 8/16 or RGB 8 with optional unassociated alpha. Raw, PackBits or LZW. 16-bit gray is linearly mapped to 8-bit.'),
    t('本地处理。项目可含原始照片。默认报告不附原图和身份信息。标注图依然可见照片内容。','Local processing. Projects may store originals. Reports omit originals and identity by default. Annotated PNGs still show image content.')
  ])el(help,'p',p);
  for(const [idx,text] of ['ASTM E112-24','Otsu · 1979','Vincent & Soille · 1991'].entries()){
    const a=el(help,'a',text);a.href=sources[idx];a.target='_blank';a.rel='noopener noreferrer';
  }
  const stage=createStage(canvas,readout,{t,get:data,place,cancel:()=>{draft=[];refresh()},complete});
  function data(){
    return {field,s,source,compare,analysis,layer,tool,draft,radius,loupe,selected,busy:loading||!!worker};
  }
  function warn(str=''){notice.textContent=str;notice.hidden=!str}
  function save(){
    state.current=field?.id??null;
    state.summary=fields.map(f=>{
      const {scale,marks}=derive(f);
      return {width:f.width,height:f.height,source:f.source,sha256:f.sha256,
        scaleUmPerPixel:scale,fraction:f.analysis?.fraction??null,
        measurements:marks.map(m=>({id:m.id,tool:m.tool,...measure(m,scale)}))};
    });
    ctx.save(state,{privateKeys:['images','metadata']});newMaps=0;
  }
  function fieldName(f){
    return (fields.indexOf(f)+1)+' · '+(metadata[f.id]?.name||f.sha256.slice(0,10));
  }
  function missing(){
    empty.replaceChildren();
    el(empty,'strong',field?t('原图未随项目附带','Original image omitted'):t('拖入显微照片，或粘贴图像','Drop or paste a micrograph'));
    note(empty,field?field.sha256:t('PNG、JPEG、WebP、TIFF · 照片只在本机处理','PNG, JPEG, WebP, TIFF · Processed on this device'));
    const links=row(empty);
    btn(links,'browse',field?t('按摘要匹配原图','Match by SHA-256'):t('选择照片','Choose image'),()=>upload.click(),'mt-primary');
    if(!field)btn(links,'demo',t('用几何图练习','Try a geometry target'),async()=>{
      const blob=await trainingImage();await addFiles([new File([blob],'Geometry · 960 × 600.png')],true);
    });
  }
  function setBusy(){
    busy.hidden=!loading&&!worker;
    stop.hidden=!worker;progress.textContent=loading?t('正在读取本地照片…','Reading local image…'):t('正在计算蒙版…','Computing mask…');
    for(const n of [chooser,remove,undo,redo,png])n.disabled=true;
    controls.inert=panel.inert=!!worker||loading;
    if(!loading&&!worker){
      chooser.disabled=fields.length<2;remove.disabled=!field;
      undo.disabled=!source||field.cursor===0;redo.disabled=!source||field.cursor===field.history.length;
      png.disabled=!source;
    }
  }
  function cancelWorker(report=false){
    worker?.terminate();worker=null;setBusy();
    if(report)warn(t('已取消，保留上次结果。','Cancelled. Previous result retained.'));
  }
  function compute(next,commit){
    cancelWorker();
    const {region,pipeline}=derive(next);
    const {width,height,x=0,y=0}=region??next;
    if(!source||width*height>8_388_608){
      if(!pipeline.length){analysis=null;next.analysis=null;commit();return}
      warn(t('分割最多处理 8 M 像素，请先框选分析范围。','For masks, select a frame with at most 8 M pixels.'));return;
    }
    const url=new URL('./metal-analysis.js',import.meta.url);
    url.search=new URL(import.meta.url).search;
    try{
      const running=new Worker(url,{type:'module'});worker=running;setBusy();
      const fail=error=>{
        if(worker!==running)return;
        cancelWorker();warn(error==='uniform'?t('灰度恒定，Otsu 无法划分。改用手动阈值。','Uniform image. Otsu cannot separate classes. Use a manual threshold.'):
          t('处理失败。请减少笔迹长度、检查文件或重试。原始照片未变。','Processing failed. Use a shorter stroke, check the file or retry. Original retained.'));
      };
      running.onerror=()=>fail();running.onmessageerror=()=>fail();
      running.onmessage=({data:a})=>{
        if(worker!==running||dead)return;
        if(a.error){fail(a.error);return}
        cancelWorker();analysis={...a,region};
        next.analysis=a.result?{...a.result,level:a.level??null,sensitivity:a.sensitivity??null}:null;
        commit();
      };
      const steps=pipeline.map(op=>op.points?{...op,points:op.points.map(([a,b])=>[a-x,b-y])}:op);
      const rgba=source.getContext('2d').getImageData(x,y,width,height).data;
      running.postMessage({rgba,width,height,steps},[rgba.buffer]);
    }catch{cancelWorker();warn(t('无法启动计算，请通过本地 HTTP 服务打开。','Unable to start worker. Use a local HTTP server.'))}
  }
  function update(next){
    if(!source||loading||worker)return;
    warn();
    const derived=derive(next);
    const changed=s.region!==derived.region||s.pipeline.length!==derived.pipeline.length||
      s.pipeline.some((op,i)=>op!==derived.pipeline[i]);
    const commit=()=>{
      if(s.bar!==derived.bar){scaleLength=derived.bar?.length??'';scaleUnit=derived.bar?.unit??'µm'}
      if(next.history!==field.history&&metadata[field.id]?.notes){
        const keep=new Set(next.history.filter(m=>pathTools.includes(m.tool)).map(m=>String(m.id)));
        const values=metadata[field.id].notes;
        for(const key of Object.keys(values))if(!keep.has(key))delete values[key];
      }
      fields[fields.indexOf(field)]=next;field=next;s=derived;
      if(changed){
        view='overlay';releaseCanvas(layer);layer=showLayers(source,analysis,view);
      }
      if(!s.marks.some(m=>m.id===selected))selected=null;
      draft=[];save();refresh();
    };
    if(changed)compute(next,commit);else commit();
  }
  function act(op){
    if(!source||loading||worker)return;
    if((op.points||op.bar?.points)&&fields.reduce((sum,f)=>sum+f.history.slice(0,f===field?f.cursor:undefined)
      .reduce((n,e)=>n+(e.points?.length??e.bar?.points?.length??0),0),(op.points??op.bar.points).length)>250000){
      warn(t('已达到坐标上限，请导出并分批处理。','Coordinate limit reached. Export and split the batch.'));return;
    }
    if(field.cursor>=500){warn(t('已达到 500 步。导出记录后新建项目。','500 steps reached. Export and start a new project.'));return}
    try{update(record(field,op))}
    catch{warn(t('请检查标尺、点数、重复点、交叉边或计数。','Check the scale, point count, repeated points, crossing edges or counts.'))}
  }
  function step(delta){
    if(!source||loading||worker)return;
    const cursor=field.cursor+delta;
    if(cursor>=0&&cursor<=field.history.length)update({...field,cursor});
  }
  // Retain a single verified raw field for back-and-forth comparisons.
  // Do not cache masks or processed canvases. The spare is limited to 8 MiB
  // of RGBA pixels; larger fields are decoded from the preserved original.
  let spare;
  function releaseField(keep){
    releaseCanvas(spare?.raw);spare=null;
    releaseCanvas(layer);
    if(compare!==source)releaseCanvas(compare);
    if(keep&&source&&source.width*source.height<=2_097_152&&images[field.id]){
      releaseTone(source);spare={id:field.id,hash:field.sha256,raw:source};
    }else releaseCanvas(source);
  }
  function activate(f,raw){
    releaseField(!!f);
    cancelWorker();serial++;field=f;s=f?derive(f):null;source=raw;
    compare=null;compareId='';layer=null;analysis=null;view='overlay';selected=null;
    draft=[];pendingNote='';edge=false;tool='line';tab='measure';loupe=false;
    scaleLength=s?.bar?.length??'';scaleUnit=s?.bar?.unit??'µm';
    options={...options,...s?.pipeline.findLast(op=>op.tool==='threshold')};
    stage.reset();refresh();
    if(raw&&s.pipeline.length){
      const next={...field};
      compute(next,()=>{
        if(field.analysis?.total!==next.analysis?.total)warn(t('重新分割的选区面积与存档不同。请核对解码环境及原图。','Recomputed mask area differs. Check source and decoder.'));
        field.analysis=next.analysis;releaseCanvas(layer);layer=showLayers(source,analysis,view);refresh();
      });
    }
  }
  async function switchField(f,initial=false){
    if(worker||loading||!f)return;
    warn();loading=true;setBusy();
    try{
      let raw=null;
      if(images[f.id]&&spare?.id===f.id&&spare.hash===f.sha256){
        raw=spare.raw;spare=null;
      }else if(images[f.id])raw=await unpackImage(f,images[f.id]);
      if(dead){releaseCanvas(raw);return}
      activate(f,raw);if(!initial)save();
    }catch{warn(t('摘要、图像或解码尺寸不符。保留当前视场。','Digest, image or decoded dimensions differ. Current field retained.'))}
    finally{loading=false;if(!dead){setBusy();refresh()}}
  }
  function removeField(){
    if(!field||loading||worker||!confirm(t('移除此视场及其全部标注？','Remove this field and all its marks?')))return;
    const i=fields.indexOf(field);
    fields.splice(i,1);delete images[field.id];delete metadata[field.id];
    activate(null,null);save();
    if(fields.length)switchField(fields[Math.min(i,fields.length-1)]);
  }
  async function addFiles(files,synthetic=false){
    if(loading||worker||dead)return;
    warn();loading=true;setBusy();const errors=[];
    let remaining;
    for(const file of files){
      if(dead)break;
      try{
        if(file.size>maxBytes||!file.size)throw Error('size');
        const bytes=new Uint8Array(await file.arrayBuffer()),hash=await digest(bytes);
        const match=fields.find(f=>f.sha256===hash);
        if(match&&images[match.id])throw Error('duplicate');
        if(!match&&fields.length>=24)throw Error('batch');
        if(Object.values(images).reduce((s,x)=>s+x.length,0)+Math.ceil(bytes.length/3)*4>44*1024**2)throw Error('batch');
        if(dead)break;
        // Read the whole project budget once per batch, before modifying
        // the current view or allocating the next decoded canvas.
        remaining??=ctx.remaining?.()??Infinity;
        const id=match?.id??crypto.randomUUID();
        const growth=newMaps+imageGrowth(file,id,images,metadata,!!match);
        if(growth>remaining)throw Error('project');
        const {canvas:raw,type}=await decode(bytes);
        if(dead){releaseCanvas(raw);break}
        if(match&&(match.width!==raw.width||match.height!==raw.height)){
          releaseCanvas(raw);throw Error('resolution');
        }
        const f=match??{id,width:raw.width,height:raw.height,type,sha256:hash,
          source:synthetic?'synthetic':'user',history:[],cursor:0,analysis:null};
        if(!match)fields.push(f);
        images[f.id]=base64(bytes);metadata[f.id]??={notes:{}};
        metadata[f.id].name=file.name.slice(0,1000);
        activate(f,raw);save();remaining-=growth;
      }catch(e){
        const message=e.message==='duplicate'?t('相同摘要的视场已存在，未重复计数。','Field with the same hash already exists. No duplicate count.'):
          e.message==='project'?t('项目将超过 64 MiB。已保留原记录，请在新项目中添加这张照片。','Project would exceed 64 MiB. Previous records retained. Add this image in a new project.'):
          e.message==='batch'?t('最多 24 视场、合计约 33 MiB。','24 fields and about 33 MiB total.'):
          e.message==='size'||e.message==='resolution'?t('请检查文件大小及分辨率。','Check size and resolution.'):
          t('文件损坏或格式不支持。请另存为 PNG、JPEG、WebP 或单页基线 TIFF。','Damaged or unsupported image. Save as PNG, JPEG, WebP or single-page baseline TIFF.');
        errors.push(file.name+' · '+message);
      }
    }
    loading=false;if(!dead){setBusy();warn(errors.join(' '));refresh()}
  }
  chooser.onchange=()=>switchField(fields.find(f=>f.id===chooser.value));
  upload.onchange=()=>{const files=[...upload.files];upload.value='';addFiles(files)};
  root.ondragover=e=>e.preventDefault();
  root.ondrop=e=>{e.preventDefault();addFiles([...e.dataTransfer.files])};
  const onPaste=e=>{
    if(document.querySelector('dialog[open]'))return;
    if(!e.clipboardData?.files.length||e.target.closest?.('input,textarea,[contenteditable]'))return;
    e.preventDefault();addFiles([...e.clipboardData.files]);
  };
  document.addEventListener('paste',onPaste);

  function changeTab(id){
    tab=id;
    if(id==='mask'&&!analysis&&source&&!worker){
      compute({...field},()=>refresh());
    }
    refresh();
  }
  function chooseTool(id){
    if(tool!==id){draft=[];tool=id}
    if(id==='paint'||id==='erase'||id==='window')tab='mask';
    else if(id!=='pan')tab='measure';
    selected=null;warn();refresh();
  }
  function place(points){
    if(worker||loading||!source)return;
    warn();
    if(tool==='paint'||tool==='erase'){
      const r=s.region;
      if(r&&points.some(([x,y])=>x<r.x||y<r.y||x>r.x+r.width||y>r.y+r.height)){
        warn(t('请把笔迹留在分析框内。','Keep the entire stroke inside the analysis frame.'));return;
      }
      act({tool,points,radius});return;
    }
    if(tool==='window'){
      draft.push(...points);
      if(draft.length===2){
        const [[a,b],[c,d]]=draft,x=Math.round(Math.min(a,c)),y=Math.round(Math.min(b,d));
        const width=Math.round(Math.max(a,c))-x,height=Math.round(Math.max(b,d))-y;
        if(!width||!height||width*height>8388608){
          draft=[];refresh();warn(t('分析框须包含 1 至 8,388,608 个像素。','Choose 1 to 8,388,608 pixels.'));return;
        }
        act({tool,region:{x,y,width,height}});
      }else refresh();
      return;
    }
    if(tool==='pan')return;
    if(tool==='scale'&&draft.length===2)draft=[];
    if(draft.length+points.length>512){warn(t('每条路径最多 512 个点。','Limit of 512 points per path.'));return}
    draft.push(...points);
    if((['line','lamella','intercept'].includes(tool)&&draft.length===2)||
      (tool==='angle'&&draft.length===3))complete();
    else refresh();
  }
  function complete(){
    if(!source||loading||worker)return;
    if(tool==='scale'){
      const points=draft.length?draft:s.bar?.points;
      if(!points||points.length!==2){warn(t('请先点选标尺两端。','First mark both ends of the bar.'));return}
      const bar={points,length:Number(scaleLength),unit:scaleUnit};
      if(!draft.length&&s.bar?.from)bar.from=s.bar.from;
      act({tool,bar});
      return;
    }
    if(!pathTools.includes(tool))return;
    const id=Math.max(0,...field.history.filter(m=>pathTools.includes(m.tool)).map(m=>m.id))+1;
    const op={id,tool,points:draft};
    if(tool==='intercept'||tool==='lamella')op.count=count;
    if(tool==='grain')op.edge=edge;
    try{measure(op)}catch{
      warn(t('检查点数、交叉边和计数。重复点须撤回，多边形将自动闭合。','Check point count, crossing edges and counts. Undo repeated points. Polygons close automatically.'));return;
    }
    if(field.cursor>=500){act(op);return}
    if(pendingNote.trim())notes()[id]=pendingNote;
    pendingNote='';edge=false;selected=id;
    act(op);
  }
  function notes(){
    metadata[field.id]??={};
    return metadata[field.id].notes??={};
  }
  function guidance(){
    if(!source)return '';
    if(tool==='scale')return draft.length===2?t('输入标尺真实长度，再确认标定。','Enter the known length and confirm calibration.'):
      t('沿标尺拖线或依次点选两端。','Drag along a scale bar or tap its endpoints.');
    if(tool==='window')return t('拖选矩形或点选两角。改变分析框会清空蒙版，可撤销。','Drag a rectangle or tap opposite corners. A new frame clears the mask. Undo to restore.');
    if(tool==='pan')return t('拖动平移。用适应恢复全图。','Drag to pan. Fit restores the full field.');
    if(['paint','erase'].includes(tool))return t('在左侧操作图上拖动笔刷。橙色为选区。','Drag on the working image. Orange shows the selection.');
    if(tool==='angle')return t('依次选起点、顶点和终点。','Select the first point, vertex and last point.');
    if(['line','lamella','intercept'].includes(tool))return t('拖线或依次点选两端。按住 Shift 拖动平移。','Drag a line or tap its ends. Shift-drag to pan.');
    return t('依次点选节点，再按完成。多边形自动闭合。','Mark vertices, then finish. Polygons close automatically.');
  }
  function calibration(p){
    const c=fold(p,t('标尺与批次','Calibration and batch'),tool==='scale');
    if(tool!=='scale')btn(c,'calibrate',t('沿标尺画线','Trace scale bar'),()=>chooseTool('scale'));
    else{
      const points=draft.length===2?draft:s.bar?.points;
      if(points)el(c,'strong',fmt(Math.hypot(points[0][0]-points[1][0],points[0][1]-points[1][1]))+' px');
      const line=row(c);
      const length=input(line,'length',t('实际长度','Known length'),'number',scaleLength,{min:0,step:'any'});
      length.oninput=()=>scaleLength=length.value;
      choice(line,'unit',t('单位','Unit'),['µm','nm','mm'].map(k=>[k,k]),scaleUnit,v=>scaleUnit=v);
      btn(c,'set-scale',t('确认标定','Confirm scale'),complete,'mt-primary');
    }
    if(s.bar){
      const len=Math.hypot(s.bar.points[0][0]-s.bar.points[1][0],s.bar.points[0][1]-s.bar.points[1][1]);
      if(s.bar.from)note(c,t('沿用视场摘要 ','Scale copied from ')+s.bar.from.slice(0,10));
      note(c,t('若标尺长度读数相差 1 px，相对影响约 ','Approximate relative effect of a 1 px bar error ')+fmt(100/len)+'%.');
      btn(c,'clear-scale',t('取消标定','Clear scale'),()=>{scaleLength='';act({tool:'scale',bar:null})});
    }
    const others=fields.filter(f=>reusable(field,f)&&derive(f).bar);
    if(others.length){
      const from=choice(c,'from',t('同分辨率视场','Matching dimensions'),others.map(f=>[f.id,fieldName(f)+' · '+fmt(derive(f).scale)+' µm/px']),others[0].id,()=>{});
      btn(c,'reuse',t('复用标定','Copy scale'),()=>{
        const target=others.find(f=>f.id===from.value),bar=derive(target).bar;
        if(confirm(t('确认同一批次、相同像素比例，未缩放或拉伸？分辨率相同不足以证明尺度相同。','Confirm same batch, same pixel scale and no resizing or stretching. Equal dimensions alone cannot establish scale.'))){
          scaleLength=bar.length;scaleUnit=bar.unit;
          act({tool:'scale',bar:{...bar,from:target.sha256}});
        }
      });
    }
    note(c,t('只使用已知标尺。不同分辨率不允许复用。','Use a known bar. Reuse requires matching dimensions.'));
  }
  function results(p){
    const records=el(p,'div',null,'mt-marks');
    if(!s.marks.length)return;
    el(records,'h3',t('测量','Measurements')+' · '+s.marks.length);
    for(const m of [...s.marks].reverse()){
      const r=measure(m,s.scale),wrap=el(records,'div',null,'mt-record');
      const b=btn(wrap,'mark-'+m.id,'#'+m.id+'  '+names[m.tool]+'   '+fmt(r.value)+' '+r.unit,()=>{
        selected=selected===m.id?null:m.id;refresh();
        if(selected)stage.focus(m.points[0]);
      });
      b.setAttribute('aria-expanded',String(selected===m.id));
      if(selected!==m.id)continue;
      if(r.diameter!=null)note(wrap,names.diameter+' '+fmt(r.diameter)+' '+r.diameterUnit);
      if(r.count!=null)note(wrap,fmt(r.length)+' '+r.unit+' / '+r.count+(r.count===0?t(' · 无交点，单线均长未定',' · No crossings. Single-line mean undefined.'):''));
      if(m.edge)note(wrap,t('标作边界晶粒','Marked as cut by the frame'));
      const text=input(wrap,'memo',t('备注','Note'),'text',notes()[m.id]??'',{maxLength:500});
      text.oninput=()=>{notes()[m.id]=text.value;save()};
      btn(wrap,'delete',t('移除此项','Remove mark'),()=>act({tool:'delete',id:m.id}));
    }
  }
  function measurePanel(){
    if(tool!=='scale')btn(panel,'bar',s.scale?t('编辑标尺','Edit scale'):t('沿标尺标定','Calibrate scale'),()=>chooseTool('scale'));
    if(tool==='lamella'||tool==='intercept'){
      const n=input(panel,'count',tool==='lamella'?t('跨越的完整周期数','Full periods spanned'):t('晶界交点数','Boundary crossings'),
        'number',count,{min:tool==='lamella'?1:0,max:100000,step:1});
      n.oninput=()=>count=n.valueAsNumber;
      note(panel,tool==='lamella'?t('沿层片法向量取同类层片间距，长度除以完整周期数。','Measure normal to equivalent lamellae and divide by the number of full periods.'):
        t('先数与所选测线相交的晶界。合并均截距为总线长除以总交点数。教学简化，不能签发 ASTM 等级。','Count boundary intersections first. Pool by total length over total crossings. Teaching method only, no ASTM grade.'));
    }
    if(tool==='grain'){
      const c=input(panel,'edge',t('晶粒被视场截断','Grain cut by frame'),'checkbox',edge);
      c.onchange=()=>edge=c.checked;
    }
    if(pathTools.includes(tool)){
      const n=input(panel,'pending',t('下一项备注','Next note'),'text',pendingNote,{maxLength:500});
      n.oninput=()=>pendingNote=n.value;
    }
    calibration(panel);
    results(panel);
    if(s.marks.length)btn(panel,'stats',t('多视场统计','Field statistics'),()=>changeTab('log'));
    if(['area','grain','pore','inclusion'].includes(tool)){
      const method=fold(panel,t('面积与直径如何换算','Area and diameter'));
      note(method,t('多边形面积乘标定系数的平方。等效圆直径 d = 2√(A/π)。同面积的颗粒可有不同形状。','Multiply pixel area by the squared scale. Equivalent diameter d = 2√(A/π). Equal areas do not imply equal shape.'));
    }
  }
  function displayPanel(){
    const v=row(panel);
    btn(v,'rotate',t('顺时针 90°','Rotate 90°'),()=>{act({tool:'rotate'});stage.reset()});
    const glass=input(v,'loupe',t('局部放大','Loupe'),'checkbox',loupe);
    glass.onchange=()=>{loupe=glass.checked;stage.schedule()};
    const options=[['',t('单图','Single')],['original',t('当前原图','Current original')],
      ...fields.filter(f=>f!==field&&images[f.id]).map(f=>[f.id,fieldName(f)])];
    choice(panel,'compare',t('右侧对照','Compare at right'),options,compareId,async value=>{
      const id=++serial;
      try{
        const other=value==='original'?source:value?await unpackImage(fields.find(f=>f.id===value),images[value]):null;
        if(id!==serial||dead){if(other!==source)releaseCanvas(other);return}
        if(compare!==source)releaseCanvas(compare);
        compareId=value;compare=other;stage.reset();refresh();
      }catch{warn(t('对照图无法解码。','Cannot decode comparison.'))}
    });
    if(compare)note(panel,compare===source?t('左侧为工作图，右侧原图同步查看。','Left is the working image. The right shows the original in sync.'):
      t('右图独立适应窗口。不可按屏幕长度比较。','The right field fits independently. Do not compare screen lengths.'));
    const brightness=input(panel,'brightness',t('亮度变化 %','Brightness change %'),'number',s.brightness,{min:-100,max:100}),
      contrast=input(panel,'contrast',t('对比度 %','Contrast %'),'number',s.contrast,{min:0,max:300}),
      mono=input(panel,'mono',t('灰度显示','Grayscale'),'checkbox',s.mono);
    btn(panel,'tone',t('应用显示调整','Apply tone'),()=>{
      if([brightness,contrast].every(n=>n.value!==''&&n.validity.valid)){
        act({tool:'tone',brightness:+brightness.value,contrast:+contrast.value,mono:mono.checked});
      }else warn(t('亮度 −100 至 100，对比度 0 至 300。','Brightness −100 to 100, contrast 0 to 300.'));
    });
    note(panel,t('显示调整不参与阈值计算。右侧原图保留原色。','Display adjustments do not change thresholds. The reference retains original colours.'));
    if(field.type==='image/tiff')note(panel,t('TIFF 灰度取 8 位，16 位源按满量程换算。','TIFF grayscale is 8-bit. 16-bit sources use full-range conversion.'));
  }
  function maskPanel(){
    const a=field.analysis;
    const frame=s.region??field,windowControls=row(panel);
    btn(windowControls,'window',names.window,()=>chooseTool('window')).setAttribute('aria-pressed',String(tool==='window'));
    if(s.region)btn(windowControls,'whole',t('恢复全图并清空蒙版','Full frame, clear mask'),()=>act({tool:'window',region:null}));
    note(windowControls,frame.width+' × '+frame.height+' px');
    if(frame.width*frame.height>8388608){note(panel,t('分割上限为 8 M 像素。请框选较小的范围。','8 M pixel mask limit. Choose a smaller frame.'));return}
    const modes=[['overlay',t('叠加','Overlay')],['original',t('原图','Source')],['gray',t('中间灰度','Processed gray')],['mask',t('黑白蒙版','Binary')]];
    choice(panel,'layer',t('图层','Layer'),modes,view,id=>{
      view=id;releaseCanvas(layer);layer=showLayers(source,analysis,id);stage.schedule();
    });
    if(a){
      const result=el(panel,'div',null,'mt-result');
      if(s.scale)el(result,'strong',fmt(a.total*s.scale**2)+' µm²');
      el(result,'strong',t('四连通区 ','4-connected regions ')+a.count+t('，其中触边 ',' · on frame ')+a.edge);
      if(a.sensitivity){
        note(result,t('阈值参数 ','Threshold parameter ')+a.level+
          t('，处理前 −5 / 0 / +5',' · before edits −5 / 0 / +5')+' → '+a.sensitivity.map(v=>fmt(v*100)+'%').join(' / '));
      }
      const label=input(result,'label',t('选区名称','Region label'),'text',metadata[field.id]?.label||'',{maxLength:100});
      label.onchange=()=>{metadata[field.id]??={};metadata[field.id].label=label.value.trim();save()};
    }
    if(analysis){
      const bins=analysis.bins,c=el(panel,'canvas',null,'mt-hist');
      c.width=512;c.height=106;c.setAttribute('role','img');
      c.setAttribute('aria-label',t('灰度直方图，0 至 255，线性像素计数。','Gray levels 0 to 255, linear pixel count.'));
      const g=c.getContext('2d'),peak=Math.max(1,...bins);
      g.fillStyle='#245e49';bins.forEach((v,i)=>g.fillRect(i*2,102,2,-Math.ceil(100*v/peak)));
      if(a?.level!=null&&s.pipeline.findLast(op=>op.tool==='threshold')?.mode!=='local'){
        g.fillStyle='#a54220';g.fillRect(a.level*2,0,3,106);
      }
      note(panel,t('灰度 0 至 255 · 峰值 ','Gray 0 to 255 · peak ')+peak+' px');
    }
    const threshold=fold(panel,t('选择阈值','Threshold selection'),!a);
    choice(threshold,'method',t('方法','Method'),[['otsu','Otsu'],['manual',t('手动','Manual')],['local',t('局部均值','Local mean')]],options.mode,v=>{options.mode=v;refresh()});
    const settings=[];
    const number=(k,title,min,max)=>{
      const n=input(threshold,k,title,'number',options[k],{min,max,step:1});
      n.oninput=()=>options[k]=n.valueAsNumber;settings.push(n);
    };
    if(options.mode==='manual')number('level',t('灰度阈值','Gray threshold'),0,255);
    if(options.mode==='local'){number('radius',t('窗口半径 px','Window radius px'),1,100);number('offset',t('均值偏移','Mean offset'),-255,255)}
    for(const [k,title] of [['dark',t('选择暗区 ≤ 阈值','Dark pixels ≤ threshold')],['denoise',t('3 × 3 均值降噪','3 × 3 denoise')],['edge',t('边界增强','Edge magnitude')]]){
      const c=input(threshold,k,title,'checkbox',options[k]);c.onchange=()=>options[k]=c.checked;
    }
    btn(threshold,'threshold',a?t('重新分割','Replace mask'):t('生成蒙版','Create mask'),()=>{
      if(settings.some(n=>!n.validity.valid||!n.value)){warn(t('请检查阈值参数。','Check threshold inputs.'));return}
      act({tool:'threshold',mode:options.mode,level:options.mode==='manual'?options.level:127,
        radius:options.mode==='local'?options.radius:7,offset:options.mode==='local'?options.offset:0,
        dark:options.dark,edge:options.edge,denoise:options.denoise});
    },'mt-primary');
    note(threshold,t('在原始灰度上先降噪、再增强、最后划分。新阈值将替换当前蒙版，可撤销。','From source gray, denoise, enhance and threshold. A new threshold replaces the mask. Undo to recover.'));
    note(threshold,t('Otsu 选择类间方差最大的阈值。局部法按窗口均值加偏移量。边界增强使用灰度差分幅值。','Otsu maximizes between-class variance. Local mode adds an offset to each window mean. Edge enhancement uses gray differences.'));
    const edit=row(panel);
    for(const key of ['paint','erase']){
      btn(edit,'tool-'+key,names[key],()=>chooseTool(key)).setAttribute('aria-pressed',String(tool===key));
    }
    const brush=input(edit,'brush',t('半径 px','Radius px'),'number',radius,{min:1,max:80});
    brush.onchange=()=>{if(brush.value&&brush.validity.valid)radius=+brush.value;else brush.value=radius;stage.schedule()};
    if(a){
      const ops=row(panel);
      for(const key of ['invert','erode','dilate','watershed','reset'])btn(ops,key,names[key],()=>act({tool:key}));
      const method=fold(panel,t('怎样切分相接区域','How are touching regions split?'));
      note(method,t('腐蚀和膨胀使用十字邻域，框外按背景处理。分水岭从到背景距离的峰顶向外扩展，在相邻区域间切开一侧像素。请用叠加层检查是否过分割。','Morphology uses a cross, with background outside the frame. Watershed grows from distance peaks and cuts one pixel along shared borders. Inspect the overlay for over-segmentation.'));
      const dist=fold(panel,t('连通区等效圆直径','Region diameters'));
      regionDistribution(dist,a);
    }
    note(panel,t('亮暗不决定相身份。面积分数以整个分析框为分母，请排除标尺和文字。估计体积分数需要有代表性的随机截面，质量分数另需密度。','Contrast cannot identify a phase. The whole analysis frame counts. Exclude bars and text. Estimating volume fraction requires representative random sections. Mass fraction also needs density.'));
  }
  function regionDistribution(p,a){
    const n=a.distribution.filter(d=>d.count>(state.excludeEdges?d.edge:0));
    const k=s.scale??1,u=s.scale?'µm':'px',table=el(p,'table'),head=el(table,'tr');
    for(const title of ['A / '+u+'²','d / '+u,'n'])el(head,'th',title);
    for(const r of n.slice(0,100)){
      const tr=el(table,'tr');
      for(const v of [fmt(r.px*k*k),fmt(2*Math.sqrt(r.px/Math.PI)*k),r.count-(state.excludeEdges?r.edge:0)])el(tr,'td',v);
    }
    if(n.length>100)note(p,t('前 100 种面积。完整表见 JSON。','First 100 distinct areas. Complete table in JSON.'));
    note(p,(state.excludeEdges?t('已排除触边区域。','Frame contacts excluded. '):'')+
      t('连通区未必是晶粒，分水岭会减少选区面积。','Regions need not be grains. Watershed cuts reduce selected area.'));
  }
  function logPanel(){
    const exclude=input(panel,'exclude',t('统计直径时排除触边晶粒','Exclude cut grains from size statistics'),'checkbox',state.excludeEdges);
    exclude.onchange=()=>{state.excludeEdges=exclude.checked;save();refresh()};
    const subset=fields.filter(f=>f.source===field.source);
    const report=summarize(subset,state.excludeEdges,metadata);
    if(subset.length!==fields.length)note(panel,t('练习图与用户视场分组统计。这里只列当前来源。','Practice and user fields are separate. Showing current source only.'));
    el(panel,'h3',t('视场 ','Fields ')+subset.length+' · '+t('排除 ','Omitted ')+report.omitted);
    const line=(title,g,u)=>note(panel,title+' · n = '+g.n+' · '+fmt(g.mean)+' '+u+' · s = '+fmt(g.sd)+' · SE = '+fmt(g.se));
    for(const g of report.groups){
      const [key,u]=g.key.split(' ');line(names[key],g,u);
      if(key==='diameter'){
        const d=fold(panel,t('逐粒直径','Grain diameters'));
        note(d,[...g.values].sort((x,y)=>x-y).map(fmt).join(' · ')+' '+u);
      }
    }
    for(const g of report.intercepts)note(panel,t('合并截距 ','Pooled intercept ')+fmt(g.length)+' / '+g.count+' = '+fmt(g.value)+' '+g.unit);
    for(const g of report.fractions)line(t('视场等权面积分数 ','Equal-field area ')+(g.label||t('未命名','Unlabelled')),g,'%');
    note(panel,t('s 为样本标准差，SE 假设独立抽样。不同像素尺度、同视场重复量取和混合材料不可直接合并。触边排除会低估大晶粒比例。','s is sample SD. SE assumes independent samples. Avoid pooling unmatched pixel scales, repeated marks or different materials. Excluding cut grains can bias sizes low.'));
    const d=fold(panel,t('操作历史','History')+' · '+field.cursor+'/'+field.history.length);
    for(const [i,m] of field.history.entries()){
      const b=btn(d,'history-'+i,(i+1)+' · '+names[m.tool],()=>update({...field,cursor:i+1}));
      b.setAttribute('aria-pressed',String(i+1===field.cursor));
    }
    const out=fold(panel,t('导出测量报告','Export measurements'),true);
    const incImage=input(out,'include-image',t('原文件，可能包含 EXIF','Original bytes, possibly EXIF'),'checkbox',false);
    const incNotes=input(out,'include-notes',t('文件名、选区名和备注','File names, region labels and notes'),'checkbox',false);
    const incMarks=input(out,'include-marks',t('标注与蒙版操作','Marks and mask operations'),'checkbox',false);
    note(out,t('不附原图的项目可凭相同文件摘要重新关联。','Omitted images can be reattached using their original file hash.'));
    btn(out,'report',t('下载 JSON','Download JSON'),()=>{
      const summary=['user','synthetic'].map(source=>{
        const result=summarize(fields.filter(f=>f.source===source),state.excludeEdges,metadata);
        if(!incNotes.checked)result.fractions.forEach(r=>delete r.label);
        return {source,...result};
      });
      const output={model,software:document.querySelector('meta[name=application-version]')?.content,
        confidence:{geometry:'L2',mask:'pixel statistic',phaseIdentity:null},sources,summary,excludeEdges:state.excludeEdges,
        fields:fields.map(f=>{
          const {scale,marks,region}=derive(f),a=f.analysis?{...f.analysis}:null;
          if(a){
            a.analyzedPixels=(region??f).width*(region??f).height;
            a.areaUm2=scale===null?null:a.total*scale**2;
          }
          const details=incNotes.checked?{...metadata[f.id],notes:Object.fromEntries(
            marks.filter(m=>metadata[f.id]?.notes?.[m.id]).map(m=>[m.id,metadata[f.id].notes[m.id]]))}:null;
          return {id:f.id,sha256:f.sha256,type:f.type,source:f.source,width:f.width,height:f.height,
            scaleUmPerPixel:scale,analysis:a,results:marks.map(m=>({id:m.id,tool:m.tool,...measure(m,scale)})),
            ...(incImage.checked?{originalBase64:images[f.id]}:{}),
            ...(incNotes.checked?{metadata:details}:{}),
            ...(incMarks.checked?{steps:f.history.slice(0,f.cursor)}:{})};
        })};
      ctx.download('metallography.json',JSON.stringify(output,null,2));
    },'mt-primary');
    if(s.marks.length)results(panel);
  }
  function refresh(){
    if(dead)return;
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset.metal:null;
    chooser.replaceChildren(...fields.map(f=>new Option(fieldName(f),f.id)));
    chooser.title=field?fieldName(field):'';
    chooser.value=field?.id??'';chooser.hidden=remove.hidden=!field;
    bar.hidden=!field;controls.hidden=!source;canvas.hidden=!source;empty.hidden=!!source;
    readout.hidden=tip.hidden=!source;
    if(!source)missing();
    toolSelect.value=tool;
    finish.hidden=!['polyline','boundary','area','pore','inclusion','grain'].includes(tool);
    finish.disabled=draft.length<(['polyline','boundary'].includes(tool)?2:3);
    back.hidden=['pan','paint','erase'].includes(tool);back.disabled=!draft.length;
    tip.textContent=guidance()+(draft.length?' · '+draft.length+t(' 点',' points'):'');
    panel.replaceChildren();summary.replaceChildren();
    for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.metal==='tab-'+tab));
    tabs.hidden=!field;
    if(field){
      el(summary,'strong',s.scale?fmt(s.scale)+' µm/px':t('未标定 · 像素读数','Uncalibrated · pixels only'));
      if(field.source==='synthetic')note(summary,t('模拟图像 · 非实测','Simulated image'));
      const compared=fields.find(v=>v.id===compareId);
      if(compared){
        const kind=f=>f.source==='synthetic'?t('模拟','Simulation'):t('用户图像','User image');
        const legend=note(summary,t('左','Left')+' · '+kind(field)+' / '+t('右','Right')+' · '+kind(compared));
        legend.dataset.provenance='comparison';
      }
      if(tab==='mask'&&field.analysis){
        const n=el(summary,'strong',fmt(field.analysis.fraction*100)+'% · '+field.analysis.total+' px²');
        n.dataset.reading='mask';
      }else if(s.marks.length){
        const m=s.marks.find(m=>m.id===selected)??s.marks.at(-1),r=measure(m,s.scale);
        const n=el(summary,'div','#'+m.id+' · '+names[m.tool]+'   '+fmt(r.value)+' '+r.unit);
        n.dataset.reading='value';
      }
      if(!source||tab==='log')logPanel();
      else if(tab==='measure')measurePanel();
      else if(tab==='view')displayPanel();
      else maskPanel();
    }else{
      el(summary,'strong',t('数字金相实验室','Metallography'));
      el(panel,'h3',t('从标尺开始','Begin with the scale bar'));
      note(panel,t('先在照片上划过标尺，填入真实长度。缺少标尺时，只报告像素距离和面积。','Trace a known scale bar and enter its length. Without calibration, distances and areas use pixel units.'));
      note(panel,t('几何练习图中白色短线代表 100 µm。量取矩形宽度，再尝试分割。','On the practice target the white bar denotes 100 µm. Measure the rectangle width, then try thresholding.'));
      btn(panel,'instructions',t('操作说明','Instructions'),()=>help.showModal());
    }
    setBusy();stage.schedule();
    if(focused)panel.querySelector('[data-metal="'+focused+'"]')?.focus({preventScroll:true});
  }
  refresh();
  if(field)switchField(field,true);
  else if(ctx.payload?.simulation)addFiles([ctx.payload.simulation],true);
  function destroy(){
    if(dead)return;
    dead=true;serial++;cancelWorker();stage.destroy();document.removeEventListener('paste',onPaste);
    releaseField(false);source=compare=analysis=layer=null;
  }
  ctx.signal?.addEventListener('abort',destroy,{once:true});
  return destroy;
}
