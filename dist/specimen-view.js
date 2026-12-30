import {add,button,choose,fmt} from './research-ui.js';
import {active,summary,selectSpecimen,addSpecimen,editSpecimen,addExperiment,
  selectExperiment,moveExperiment,renameExperiment,capacity,importTables} from './project.js';

const short=id=>id?.slice(0,8);
const mb=size=>(size/1024**2).toFixed(2)+' MiB';
const countImages=s=>Array.isArray(s?.summary)?s.summary.length:s?.fields?.length??0;
const label=(e,t,titles)=>[e.code,t(...titles[e.key]),e.title,short(e.id)].filter(Boolean).join(' · ');

// Present each observation in its own system of units. Never subtract arbitrary
// columns or pool fields from unrelated microscopes into a new measurement.
function readings(p,e,t){
  const row=new Map(),s=p.specimens.find(s=>s.id===e.specimen);
  const state=e.record.state,out=state.summary??{};
  const put=(name,value)=>{
    if(typeof value==='string'&&value)row.set(name,value);
    if(Number.isFinite(value))row.set(name,fmt(value,7));
  };
  put(t('试样','Specimen'),s.code);
  put(t('热处理','Treatment'),s.treatment);
  put(t('实验','Experiment'),e.title||short(e.id));
  put(t('记录','Record'),short(e.record.id));
  put(t('模型','Model'),e.record.model);
  put(t('重放','Replay'),e.incomplete?t('仅结果','Results only'):t('可打开','Open in lab'));
  if(e.key==='personal'){
    put(t('来源','Origin'),state.origin==='simulation'?t('模拟','Simulation'):state.origin==='public'&&state.catalogue?
      t('目录','Catalogue')+' · '+state.catalogue:t('用户输入','User input'));
    put(t('有效行','Valid rows'),out.used);
    put('Y',out.axes?.[1]||t('请查原表','Check the source table'));
    put(t('均值','Mean')+' (Y)',out.stats?.mean);
    put(t('标准差','SD')+' (Y)',out.stats?.sd);
    for(const [key,value] of Object.entries(out.values??{}))put(key,value);
  }else if(e.key==='metal'){
    put(t('视场','Fields'),countImages(state));
    if(Array.isArray(out))out.forEach((f,i)=>{
      const n='#'+(i+1)+' ';
      put(n+t('来源','Source'),f.source==='synthetic'?t('合成','Synthetic'):t('用户图像','User image'));
      put(n+'µm/px',f.scaleUmPerPixel);
      if(Number.isFinite(f.fraction))put(n+t('蒙版比例','Mask fraction'),f.fraction);
      put(n+t('测量数','Measurements'),f.measurements?.length);
    });
  }else if(e.key==='datasets'){
    put(t('数据集','Dataset'),state.id);put(t('单位','Units'),state.units);
    put(t('行数','Rows'),out.rows);
  }else if(e.key==='calibration'){
    put(t('标定','Calibration'),state.kind);
    put(t('单位','Units'),state.unit);
    for(const key of ['fit','hold','shift']){
      const g=state.groups?.[key];
      put(key+' · n',g?.n);put(key+' · RMSE',g?.rmse);put(key+' · MAE',g?.mae);
    }
  }else{
    const kind=state.kind??state.id;
    put(t('工况','Case'),kind);
    for(const [key,value] of Object.entries(state.records?.[kind]?.output??{}))put(key,value);
  }
  put(t('更新','Updated'),e.record.updated);
  put('SHA-256',state.sha256);
  return row;
}
function compare(root,ctx,rows){
  const {project:p,t,titles,current}=ctx;
  const data=rows.filter(e=>e.record);
  if(!data.length){
    add(root,'p',t('完成一次实验后可在此查看结果。','Run an experiment to review its results here.'));
    return;
  }
  const first=data.find(e=>e.id===active(p).active[current])??data[0];
  const second=data.find(e=>e.key===first.key&&e.specimen!==first.specimen)??
    data.find(e=>e.key===first.key&&e.id!==first.id)??data.find(e=>e.id!==first.id);
  const options=data.map(e=>[e.id,[e.code,e.title||t(...titles[e.key]),short(e.id)].join(' · ')]);
  const pair=add(root,'div',null,'pair');
  const selectors=[first,second].map((e,i)=>{
    const select=choose(pair,i?'B':'A',i?[['—','—'],...options]:options,e?.id??'—',draw);
    select.id='compare-'+(i?'b':'a');return select;
  });
  const note=add(root,'p');
  const table=add(root,'table');table.id='results-pair';
  function draw(){
    const entries=selectors.map(el=>data.find(e=>e.id===el.value));
    const [a,b]=entries.map(e=>e?readings(p,e,t):new Map());
    note.textContent=!entries[1]?t('选择另一条记录，或先建立实验分支。','Choose a second record or branch an experiment.')
      :entries[0]===entries[1]?t('两列是同一记录。','Both columns show the same record.')
      :t('并列显示各自的结果。请先核对单位、试样来源、标尺和工况。','Check units, provenance, image scales and conditions before comparing.');
    table.replaceChildren();
    const head=add(add(table,'thead'),'tr');
    for(const key of [t('读数','Reading'),'A','B'])add(head,'th',key).scope='col';
    const body=add(table,'tbody');
    for(const key of new Set([...a.keys(),...b.keys()])){
      const line=add(body,'tr');
      add(line,'th',key).scope='row';add(line,'td',a.get(key)??'—');add(line,'td',b.get(key)??'—');
    }
  }
  draw();
}
function batch(parent,ctx){
  const sheet=parent.parentElement;
  const {project:p,t,open,signal,error}=ctx;
  const box=add(parent,'details');
  add(box,'summary',t('批量导入表格','Import multiple tables'));
  add(box,'p',t('每份文件新增一组实验。按 UTF-8、小数点和首张表读取，取前两列数值或按行号绘图。导入后请逐表核对单位和列。其他设置请在实验台逐一预览。',
    'Each file starts a separate experiment. Uses UTF-8, decimal point, first sheet and first two numeric columns or row number. Verify units and mappings in each lab. Preview other layouts one at a time.'));
  const controls=add(box,'div',null,'actions');
  const files=add(add(controls,'label',t('本地文件','Local files')),'input');
  files.id='batch-tables';files.type='file';files.multiple=true;files.accept='.csv,.tsv,.txt,.xlsx,.json';
  const start=button(controls,t('添加到','Add to')+' '+active(p).code,run,'primary');
  const bar=add(controls,'progress');bar.hidden=true;bar.setAttribute('aria-label',t('导入进度','Import progress'));
  const stop=button(controls,t('取消','Cancel'));stop.hidden=true;
  start.disabled=true;files.onchange=()=>{start.disabled=!files.files.length};
  async function run(){
    const task=new AbortController(),combined=AbortSignal.any([task.signal,signal]);
    stop.onclick=()=>task.abort();bar.value=0;
    files.disabled=start.disabled=true;stop.hidden=bar.hidden=false;
    const frozen=[...sheet.querySelectorAll('button,input,select')].filter(e=>e!==stop&&!e.disabled);
    for(const el of frozen)el.disabled=true;
    const updated=p.updated;
    try{
      const next=await importTables(p,files.files,{signal:combined,progress:x=>bar.value=x});
      if(p.updated!==updated)throw Error(t('实验已改变，请重试。','Experiment changed. Retry the import.'));
      if(!combined.aborted)open('personal',()=>next);
    }catch(e){if(!combined.aborted)error(e)}
    finally{
      for(const el of frozen)el.disabled=false;
      files.disabled=start.disabled=false;stop.hidden=bar.hidden=true;
    }
  }
}
export function workbook(host,ctx){
  const {project:p,t,titles,current,attempt,change,open,signal,error}=ctx;
  const root=add(host,'div',null,'specimen-sheet');
  const tabs=add(root,'div',null,'actions'),pane=add(root,'div',null,'specimen-sheet');
  const choices=[['samples',t('试样','Specimens')],['records',t('实验记录','Experiments')],['compare',t('结果对照','Compare results')]];
  for(const [key,title] of choices)button(tabs,title,()=>show(key)).dataset.sheet=key;
  button(tabs,t('项目与导出','Project & export'),ctx.manage);
  const status=add(root,'small');
  function show(key){
    const s=active(p),rows=summary(p);
    for(const b of tabs.querySelectorAll('[data-sheet]'))b.setAttribute('aria-pressed',String(b.dataset.sheet===key));
    pane.replaceChildren();
    if(key==='compare')compare(pane,ctx,rows);
    if(key==='samples')samples(s);
    if(key==='records')records(s,rows);
    const tables=rows.filter(e=>e.key==='personal'&&e.record).length;
    const photos=rows.filter(e=>e.key==='metal').reduce((n,e)=>n+countImages(e.record?.state),0);
    status.textContent=[p.title,p.specimens.length+' '+t('试样','specimens'),rows.length+' '+t('实验','experiments'),
      tables+' '+t('表格','tables'),photos+' '+t('视场','fields')].join(' · ');
    const size=add(status,'span');
    capacity(p).then(({bytes,limit,available})=>{
      if(signal.aborted)return;
      size.textContent=' · '+mb(bytes)+' / '+mb(limit)+(available==null?'':' · '+t('预计可用','Est. free')+' '+mb(available));
      if(bytes>=limit||available!=null&&bytes>=available)size.className='problem';
    }).catch(e=>{if(!signal.aborted)error(e)});
  }
  function field(parent,name,id,value=''){
    const input=add(add(parent,'label',name),'input');
    input.type='text';input.maxLength=256;input.id=id;input.value=value;return input;
  }
  function samples(s){
    const edit=add(pane,'div',null,'columns');
    const fields=[['code',t('试样编号','Specimen ID')],['treatment',t('热处理状态','Heat treatment')],
      ['tags',t('标签','Tags')],['status',t('状态','Status')]];
    const inputs=fields.map(([k,name])=>field(edit,name,'specimen-'+k,s[k]));
    const controls=add(pane,'div',null,'actions');
    button(controls,t('保存信息','Save details'),attempt(()=>{
      editSpecimen(p,s.id,Object.fromEntries(fields.map(([k],i)=>[k,inputs[i].value])));
      change();show('samples');pane.querySelector('#specimen-code').focus();
    }),'primary').id='save-specimen';
    for(const [id,name,from,linked] of [
      ['new',t('新建试样','New specimen'),null,false],['copy',t('复制试样','Copy specimen'),s.id,false],
      ['branch',t('试样分支','Branch specimen'),s.id,true]]){
      button(controls,name,attempt(()=>open(current,()=>{addSpecimen(p,null,{from,linked})}))).id='specimen-'+id;
    }
    batch(pane,ctx);
    const directory=add(pane,'section');
    const filter=field(directory,t('筛选编号、标签、状态和热处理','Filter by ID, tag, status or treatment'),'specimen-filter');
    filter.type='search';
    const list=add(directory,'div');
    const refresh=()=>{
      list.replaceChildren();
      for(const item of p.specimens){
        const meta=[item.code,item.tags,item.status,item.treatment].filter(Boolean);
        if(!meta.join(' ').toLowerCase().includes(filter.value.trim().toLowerCase()))continue;
        const row=add(list,'div',null,'actions record');
        const b=button(row,meta.join(' · '),attempt(()=>open(current,()=>{selectSpecimen(p,item.id)})));
        b.dataset.specimen=item.id;
        if(item===s)b.setAttribute('aria-current','true');
        const parent=p.specimens.find(v=>v.id===item.parent);
        add(row,'small',[item===s?t('当前','Current'):'',item.experiments.length+' '+t('组实验','experiments'),
          item.parent?t('源自','From')+' '+(parent?.code??short(item.parent)):''].filter(Boolean).join(' · '));
      }
      if(!list.childElementCount)add(list,'p',t('没有匹配的试样。','No matching specimen.'));
    };
    filter.oninput=refresh;refresh();
  }
  function records(s,rows){
    const bar=add(pane,'div',null,'actions');
    const lab=choose(bar,s.code,Object.keys(titles).map(k=>[k,t(...titles[k])]),current,()=>{});
    const name=field(bar,t('实验名','Experiment name'),'experiment-title');
    button(bar,t('新建实验','New experiment'),attempt(()=>open(lab.value,()=>{addExperiment(p,lab.value,name.value)})),'primary').id='new-experiment';
    batch(pane,ctx);
    if(!s.experiments.length)add(pane,'p',t('添加实验或直接在工作台记录读数。','Add an experiment or work directly in the lab.'));
    for(const e of rows.filter(e=>e.specimen===s.id)){
      const item=add(pane,'div',null,'record');
      const take=()=>open(e.key,()=>{selectExperiment(p,e.id)});
      const b=button(item,label(e,t,titles),attempt(take));
      b.dataset.experiment=e.id;b.disabled=e.incomplete;
      const parent=rows.find(v=>v.id===e.parent);
      add(item,'small',[s.active[e.key]===e.id?t('当前','Current'):'',e.incomplete?t('仅结果 · 请在对照中查看','Results only · use Compare'):'',
        e.parent?t('分支自','From')+' '+(parent?.code??'')+' '+short(e.parent):'',e.record?.updated].filter(Boolean).join(' · '));
      const details=add(item,'details');
      add(details,'summary',t('重命名、移动与分支','Rename, move or branch'));
      const actions=add(details,'div',null,'actions');
      const title=field(actions,t('实验名','Experiment name'),'edit-'+e.id,e.title);
      button(actions,t('重命名','Rename'),attempt(()=>{renameExperiment(p,e.id,title.value);change();show('records')}));
      if(!e.incomplete)button(actions,t('分析分支','Branch analysis'),attempt(()=>open(e.key,()=>{
        addExperiment(p,e.key,title.value,e.id);
      })));
      if(!e.incomplete&&p.specimens.length>1){
        const dest=p.specimens.filter(v=>v!==s);
        const to=choose(actions,t('目标试样','Destination'),dest.map(v=>[v.id,v.code]),dest[0].id,()=>{});
        button(actions,t('移动','Move'),attempt(()=>open(e.key,()=>{moveExperiment(p,e.id,to.value)})));
      }
      add(details,'small',[e.record?.id,e.record?.state?.sha256].filter(Boolean).join(' · '));
    }
  }
  show(ctx.tab??'samples');
}
