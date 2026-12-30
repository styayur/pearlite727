import {readTable} from './tabular.js';
import {replay,guessHeader,guessUnit,unitsOf,processingScript} from './personal-table.js';
import {templates,parameters,setupFor,fieldsFor,analyze,demoRows,inputFor} from './personal-model.js';
import {express} from './personal-math.js';
import {draw,serialize,raster,fmt,kinds} from './personal-chart.js';
import {exportReport,printReport,sources,sections} from './personal-report.js';

const now=()=>new Date().toISOString();
const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);
  return node;
};
const div=(parent,cls)=>el(parent,'div',null,cls);
const bar=parent=>div(parent,'pl-bar');
function button(host,key,label,onclick){
  const b=el(host,'button',label);
  b.type='button';b.dataset.pl=key;b.onclick=onclick;
  return b;
}
function choose(host,key,label,options,value,callback){
  const labelEl=el(host,'label',label);
  const s=el(labelEl,'select');s.dataset.pl=key;
  for(const [k,v] of options)s.add(new Option(v,k));
  s.value=String(value);
  s.onchange=()=>callback?.(s.value);
  return s;
}
function field(host,key,label,value,type='text'){
  const item=el(host,'label',label);
  const f=el(item,'input');f.type=type;f.dataset.pl=key;
  if(type==='number')f.step='any';
  if(type==='checkbox')f.checked=!!value;
  else f.value=value??'';
  return f;
}
function section(host,key,title){
  const d=el(host,'details');
  d.dataset.fold=key;
  el(d,'summary',title);
  return d;
}
function grid(host,names,rows){
  const wrap=div(host,'pl-scroll');wrap.tabIndex=0;
  const table=el(wrap,'table');
  const head=table.createTHead().insertRow();
  for(const name of names)el(head,'th',name).scope='col';
  const body=table.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    for(const text of row)tr.insertCell().textContent=text??'—';
  }
  return body;
}
function addValues(parent,entries){
  const dl=el(parent,'dl',null,'pl-values');
  for(const [name,value] of entries){
    const entry=div(dl);
    el(entry,'dt',name);el(entry,'dd',value);
  }
}
const namesOf=table=>table.names.map((name,i)=>[i,(i+1)+' · '+name.slice(0,60)]);
const parameterLabel=(key,t)=>{
  const [zh,en,,unit]=parameters[key];
  return t(zh,en)+(unit?' / '+unit:'');
};
function sourceText(e,t) {
  return [t(...sources[e.origin]),e.source,e.sheetName].filter(Boolean).join(' · ');
}
function create(raw,header,initial,meta={}) {
  return {id:crypto.randomUUID(),created:now(),software:'0.16.0',model:'personal-1',
    origin:'manual',source:'',decimal:'.',...meta,raw,header,initial,steps:[],cursor:0,report:{}};
}
function sample(id){
  const raw=demoRows(id);
  return create(raw,0,setupFor(id,raw[0]),{origin:'simulation',example:true,source:'Pearlite727 · '+id});
}
export function endpoint(exp) {
  const table=replay(exp),settings=table.settings;
  if(!settings||!Object.hasOwn(templates,settings.template)||!Object.hasOwn(kinds,settings.kind)||
    !Object.hasOwn(sources,exp.origin)||!Array.isArray(exp.steps)||exp.model!=='personal-1'||
    !['gauge','crosshead','engineering'].includes(settings.params.mode))throw new TypeError('personal-1');
  const result=analyze(table,exp.decimal);
  return {table,settings,result};
}

export function mount(host,ctx){
  const {t,download}=ctx;
  const root=div(host,'pl-lab');
  const templateNames=Object.entries(templates).map(([id,v])=>[id,t(...v.title)]);
  const error=el(root,'p',null,'pl-error');error.setAttribute('role','alert');
  const importer=div(root,'pl-import'),work=div(root,'pl-work');
  let experiment=ctx.state?.raw?{...ctx.state,report:ctx.state.report??{}}:sample('measure');
  // Cached summaries are for redacted packages only. Never re-export stale
  // results after restoring a project and editing its measurements.
  delete experiment.summary;
  let selected=0,page=0;
  let table,settings,result,svg,warnings,readController,stopPrint;
  const pageSize=40;
  const showError=e=>{
    error.textContent=t('未应用，保留上次有效结果。请核对输入。','Not applied. Check inputs. Previous results retained.')+' '+e.message;
  };
  const guarded=action=>async()=>{
    error.textContent='';
    try{await action()}catch(e){showError(e);error.scrollIntoView({block:'nearest'})}
  };
  function save(){
    const outputs={values:result.values,stats:result.stats,fit:result.fit,
      used:result.points.length,invalid:result.invalid.length,excluded:result.excluded.length};
    ctx.save({...experiment,summary:outputs},{privateKeys:['raw','source','report','steps','sheetName']});
  }
  function apply(next,{persist=true,reset=false}={}){
    const calculated=endpoint(next);
    experiment=next;
    ({table,settings,result}=calculated);
    if(reset){page=0;selected=0;for(const d of work.querySelectorAll('details[open]'))d.open=false}
    error.textContent='';
    render();
    if(persist)save();
  }
  function step(change){
    const steps=[...experiment.steps.slice(0,experiment.cursor),{...change,at:now()}];
    if(steps.length>1000)throw new RangeError(t('日志满 1000 步，请导出后另建实验。','Log full at 1000 steps. Export and start another experiment.'));
    apply({...experiment,steps,cursor:steps.length});
  }
  function setup(value){step({op:'setup',value})}
  function replace(exp){
    if((!experiment.example||experiment.steps.length||Object.keys(experiment.report).length)&&
      !confirm(t('替换本项目中的实验与报告？如需保留，请先另存项目。','Replace this experiment and report? Save a separate project first to keep them.')))return;
    apply(exp,{reset:true});closeImport();
  }
  function closeImport(){
    readController?.abort();
    importer.replaceChildren();work.hidden=false;
    work.querySelector('[data-pl="import"]')?.focus({preventScroll:true});
  }

  // Mapping changes are staged until the user confirms all dimensions and
  // conditions together. Blank numeric fields never become implicit zeros.
  function configure(parent,previewTable,current,commit,isPreview=false){
    const block=div(parent,'pl-config');
    const draft=structuredClone(current);
    const actions=div(block);
    const alert=el(block,'p',null,'pl-error');alert.setAttribute('role','alert');
    const update=()=>{
      actions.replaceChildren();
      const {template:id,params}=draft;
      const spec=templates[id];
      const top=bar(actions);
      if(isPreview)choose(top,'template-preview',t('实验模板','Experiment'),templateNames,id,next=>{
        Object.assign(draft,setupFor(next,previewTable.names));update();
      });
      if(id==='tension'){
        choose(top,'mode',t('信号','Signal'),[
          ['gauge',t('引伸计与载荷','Extensometer and force')],
          ['engineering',t('工程应变与应力','Engineering strain and stress')],
          ['crosshead',t('横梁位移与载荷','Crosshead and force')]],params.mode,mode=>{
          const next=setupFor(id,previewTable.names,{...params,mode});
          if(mode==='crosshead'){
            const cross=previewTable.names.findIndex(n=>/crosshead|横梁/i.test(n));
            if(cross>=0){next.columns[0]=cross;next.units[0]=guessUnit(previewTable.names[cross])||'mm'}
            next.params.uniform=false;
          }
          Object.assign(draft,next);update();
        });
      }
      const inputs=inputFor(id,params.mode);
      const mapped=div(actions,'pl-map');
      const cols=namesOf(previewTable);
      inputs.forEach(([zh,en,target],i)=>{
        const box=bar(mapped);
        const options=!target&&i===0?[[-1,t('原行号','Source row')],...cols]:cols;
        const name=i===0&&params.mode==='crosshead'?t('横梁位移','Crosshead'):t(zh,en);
        const pick=choose(box,'column-'+i,name,options,draft.columns[i],v=>{
          draft.columns[i]=Number(v);
          draft.units[i]=guessUnit(previewTable.names[Number(v)]??'')||target;
          update();
        });
        if(!pick.value)pick.selectedIndex=-1;
        const label=t('单位','Unit')+' '+String.fromCharCode(65+i);
        if(target){
          const available=unitsOf(target);
          const opts=available.map(u=>[u,u]);
          if(!available.includes(draft.units[i]))opts.unshift([draft.units[i],draft.units[i]+' ?']);
          choose(box,'unit-'+i,label,opts,draft.units[i],v=>draft.units[i]=v);
        }else{
          const u=field(box,'unit-'+i,label,draft.units[i]);
          u.maxLength=24;u.oninput=()=>draft.units[i]=u.value;
        }
      });
      if(id==='measure'){
        const extra=bar(actions);
        for(const [key,label] of [['overlay',t('叠加 Y','Overlay Y')],['error',t('误差列','Error column')]]){
          choose(extra,key,label,[[-1,t('无','None')],...cols],draft[key],v=>draft[key]=Number(v));
        }
        el(actions,'small',t('叠加列和误差列必须与读数同单位。','Overlay and error columns must use the reading unit.'));
      }
      const area=div(actions,'pl-inputs');
      for(const key of fieldsFor(id,params.mode)){
        const f=field(area,key,parameterLabel(key,t),params[key],'number');
        f.oninput=()=>params[key]=f.value===''?null:f.valueAsNumber;
        if(parameters[key][2]===null)f.placeholder=t('可留空','Optional');
      }
      if(id==='tension'&&params.mode!=='crosshead'){
        const toggle=field(actions,'uniform',t('已确认峰值前均匀变形并近似恒体积，叠加真值','Uniform deformation and constant volume up to peak confirmed. Overlay true curve.'),params.uniform,'checkbox');
        toggle.onchange=()=>params.uniform=toggle.checked;
      }
      if(params.mode==='crosshead')el(actions,'p',t('横梁位移包含设备与夹具变形，只报告名义峰值及独立断后标距。','Crosshead motion includes machine and fixture compliance. Only peak and independently measured final length are used.'),'pl-warn');
      el(actions,'p',spec.formula,'pl-formula');
      el(actions,'p',t(...spec.scope));
    };
    update();
    button(block,isPreview?'confirm':'apply',isPreview?t('确认单位并导入','Confirm units and import'):t('应用设置','Apply settings'),()=>{
      alert.textContent='';
      try{
        const calc=analyze({...previewTable,settings:draft},previewTable.decimal??experiment.decimal);
        if(isPreview&&!calc.points.length)throw new RangeError(t('没有有效行，检查表头、列、单位与小数点。','No valid rows. Check header, columns, units and decimal separator.'));
        commit(structuredClone(draft));
      }catch(e){
        alert.textContent=t('未应用。请核对列与参数。','Not applied. Check columns and parameters.')+' '+e.message;
      }
    }).className='primary';
  }

  function openImport(payload=null){
    work.hidden=true;importer.replaceChildren();
    const top=bar(importer);
    el(top,'strong',t('导入实验数据','Import observations'));
    button(top,'cancel-import',t('返回原实验','Back to experiment'),closeImport);
    const files=bar(importer);
    const input=field(files,'file',t('本地文件','Local file'),'','file');
    input.accept='.csv,.tsv,.txt,.xlsx,.json';
    const origin=choose(files,'origin',t('来源','Origin'),Object.entries(sources).map(([key,label])=>[key,t(...label)]),payload?.origin??(payload?.rows?'public':'manual'));
    const ingest=section(importer,'options',t('编码、分隔符和小数点','Encoding, delimiter and decimal'));
    const opt=bar(ingest);
    const encoding=choose(opt,'encoding',t('编码','Encoding'),['utf-8','gb18030','big5','utf-16le','utf-16be','windows-1252'].map(s=>[s,s]),'utf-8');
    const delimiter=choose(opt,'delimiter',t('分隔符','Delimiter'),[['',t('自动','Auto')],['\t','Tab'],[',',','],[';',';'],['|','|'],[' ',t('空格','Space')]],'');
    const decimal=choose(opt,'decimal',t('小数点','Decimal'),[['.','.'],[',',',']],'.');
    const paste=section(importer,'paste',t('粘贴表格','Paste a table'));
    const pasted=el(paste,'textarea');
    pasted.dataset.pl='paste';pasted.setAttribute('aria-label',t('剪贴板文本','Clipboard text'));
    pasted.placeholder='i\tD (mm)\n1\t20.01\n2\t19.99';
    button(paste,'read-paste',t('预览粘贴内容','Preview pasted text'),()=>read(pasted.value));
    const progress=bar(importer);
    const errors=el(importer,'p',null,'pl-error');errors.setAttribute('role','alert');
    const sheets=div(importer);
    const preview=div(importer);
    let last=null;
    function display({rows,warnings=[],sheets:tabs=[],sha256},meta,sheet=0){
      preview.replaceChildren();sheets.replaceChildren();errors.textContent='';
      let header=guessHeader(rows,meta.decimal);
      if(tabs.length)choose(sheets,'sheet',t('工作表','Sheet'),tabs.map((v,i)=>[i,v]),sheet,i=>read(last,Number(i)));
      const info=bar(preview);
      el(info,'strong',rows.length+' '+t('行','rows'));
      const headerRow=field(info,'header',t('表头行，0 表示无表头','Header row, 0 for none'),header+1,'number');
      headerRow.min='0';headerRow.max=String(rows.length-1);headerRow.step='1';
      if(meta.source)el(preview,'div',meta.source,'pl-subtle');
      if(warnings.length)el(preview,'p',warnings.map(s=>{const [en,zh]=s.split(' · ');return t(zh||en,en)}).join(' · '),'pl-warn');
      const sampleArea=div(preview);
      function previewRows(){
        sampleArea.replaceChildren();
        try{
          header=headerRow.valueAsNumber-1;
          const tablePreview=replay({raw:rows,header,decimal:meta.decimal});
          tablePreview.decimal=meta.decimal;
          const spec=setupFor(meta.template??settings.template,tablePreview.names,meta.params);
          // A catalogue series or multi-position bore survey is not a set
          // of independent repeats at identical conditions.
          if(payload?.rows&&!last){
            spec.params.repeats=false;
            if(spec.template==='measure')spec.kind='scatter';
          }
          grid(sampleArea,['#',...tablePreview.names],tablePreview.rows.slice(0,6).map(r=>[r.id,...r.cells]));
          el(sampleArea,'small',t('预览前六行。确认列、单位及试样尺寸，未知条件请先核实。','First six rows. Verify mappings, units and specimen dimensions before proceeding.'));
          configure(sampleArea,tablePreview,spec,s=>replace(create(rows,header,s,{
            origin:origin.value,catalogue:meta.catalogue,source:meta.source,license:meta.license,sha256,decimal:meta.decimal,
            sheetName:tabs[sheet],warnings,parse:meta.parse
          })),true);
        }catch(e){el(sampleArea,'p',t('检查表头行与表格大小。','Check header position and table size.')+' '+e.message,'pl-error')}
      }
      headerRow.onchange=previewRows;
      previewRows();
    }
    async function read(source,sheet=0){
      if(!source)return;
      if(payload&&!last&&origin.value==='public')origin.value='manual';
      readController?.abort();
      last=source;
      const controller=readController=new AbortController();
      sheets.replaceChildren();progress.replaceChildren();preview.replaceChildren();errors.textContent='';
      const load=el(progress,'progress');
      load.setAttribute('aria-label',t('读取进度','Reading progress'));
      button(progress,'abort',t('取消读取','Cancel reading'),()=>controller.abort());
      const parse={encoding:encoding.value,delimiter:delimiter.value,decimal:decimal.value,sheet};
      try{
        const data=await readTable(source,{...parse,signal:controller.signal,progress:v=>load.value=v});
        if(controller!==readController||controller.signal.aborted)return;
        display(data,{source:source.name||t('剪贴板','Clipboard'),decimal:parse.decimal,parse},sheet);
      }catch(e){
        if(controller===readController)errors.textContent=controller.signal.aborted?t('已取消，原实验未变。','Cancelled. Experiment unchanged.'):
          t('无法读取。请检查格式、编码、分隔符和容量。','Unable to read. Check format, encoding, separator and size.')+' '+e.message;
      }finally{if(controller===readController)progress.replaceChildren()}
    }
    input.onchange=()=>read(input.files[0]);
    for(const picker of [encoding,delimiter,decimal])picker.onchange=()=>{if(last)read(last)};
    if(payload?.rows){
      display({...payload,rows:payload.rows.map(row=>row.map(x=>String(x??'')))},{...payload,decimal:'.'});
    }
    input.focus();
  }

  function history(parent){
    const nav=bar(parent);
    button(nav,'undo',t('撤销','Undo'),guarded(()=>apply({...experiment,cursor:experiment.cursor-1}))).disabled=!experiment.cursor;
    button(nav,'redo',t('重做','Redo'),guarded(()=>apply({...experiment,cursor:experiment.cursor+1}))).disabled=experiment.cursor===experiment.steps.length;
    button(nav,'reset',t('恢复初始数据','Restore original'),guarded(()=>step({op:'reset'}))).disabled=!experiment.cursor;
    const ops=section(parent,'process',t('编辑与派生列','Edit or derive columns'));
    const select=bar(ops);
    const operation=choose(select,'operation',t('操作','Operation'),[
      ['edit',t('修订单元格','Edit cell')],['derive',t('换算 a·x + b','Convert a·x + b')],
      ['smooth',t('向后滑动平均','Trailing mean')],['sort',t('数值排序','Sort numerically')],['filter',t('保留区间','Keep range')]
    ],'edit',edit);
    const col=choose(select,'op-column',t('列','Column'),namesOf(table),settings.columns[1],edit);
    const fields=div(ops);
    function edit(){
      fields.replaceChildren();
      const op=operation.value,j=Number(col.value);
      const target=table.rows.find(r=>r.id===selected);
      const inputs=bar(fields);
      const read={};
      function param(key,name,value,type='number'){
        const input=field(inputs,'op-'+key,name,value,type);
        if(type==='text')input.maxLength=512;
        read[key]=()=>type==='number'?input.valueAsNumber:type==='checkbox'?input.checked:input.value;
      }
      if(op==='edit')param('value','#'+target.id+' · '+t('新值','New value'),target.cells[j],'text');
      if(['derive','smooth'].includes(op))param('name',t('派生列名及单位','Column and unit'),table.names[j].slice(0,42)+'′','text');
      if(op==='derive'){param('scale','a',1);param('offset','b',0)}
      if(op==='smooth'){
        param('window','n',3);
        el(fields,'small',t('仅使用此前及当前连续有效值。排除行与缺失值重启窗口。','Uses consecutive values through this row. Gaps and exclusions restart the window.'));
      }
      if(op==='sort')param('reverse',t('降序','Descending'),false,'checkbox');
      if(op==='filter'){param('min','min',0);param('max','max',1)}
      button(fields,'record',t('记录操作','Record step'),guarded(()=>{
        if(op==='filter'&&!confirm(t('确认排除范围外与缺失行？保留原值，可撤销。','Exclude missing and out-of-range rows? Originals are retained.')))return;
        const values=Object.fromEntries(Object.entries(read).map(([k,get])=>[k,get()]));
        step({op,col:j,...(op==='edit'?{id:target.id,before:target.cells[j]??null}:{}),...values});
      }));
    }
    edit();
    const details=section(parent,'audit',t('处理历史','Processing history')+' · '+experiment.cursor+'/'+experiment.steps.length);
    const log=el(details,'ol',null,'pl-log');
    for(const [i,item] of experiment.steps.entries()){
      const li=el(log,'li',item.at+' · '+item.op);
      if(i>=experiment.cursor)li.append(' · '+t('未应用','Inactive'));
      const small=el(li,'details');
      el(small,'summary',t('参数','Details'));el(small,'pre',JSON.stringify(item,null,2));
    }
    el(details,'p','node personal-replay.mjs personal-report.json > table.json','pl-formula');
    el(details,'small',t('与 JSON 报告一起保存。脚本重放表格处理并输出当前拟合参数，原观测保存在 JSON。','Save with the JSON report. The script replays table operations and returns the current fit settings. Observations reside in JSON.'));
    button(details,'script',t('导出处理脚本','Export replay script'),()=>download('personal-replay.mjs',processingScript()));
    return edit;
  }
  function statistics(parent){
    const {stats,axes,fit}=result;
    if(!stats)return;
    const isMeasure=settings.template==='measure';
    const p=settings.params;
    if(!isMeasure&&settings.template!=='rosette'){
      addValues(parent,Object.entries(result.values).map(([name,v])=>[name,fmt(v,7)]));
    }
    if(settings.template==='tension'){
      if(p.mode!=='crosshead'&&!result.proof)el(parent,'p',t('拟合不足或未在峰值前观测到偏移交点。','Insufficient fit or no offset crossing observed up to the peak.'),'pl-warn');
      if(!p.Lu)el(parent,'small',t('未输入断后标距，A 留空。','A requires measured final length.'));
    }
    if(settings.showFit||settings.kind==='residual'){
      if(fit)el(parent,'p','ŷ = '+fmt(fit.slope)+' x + ('+fmt(fit.intercept)+') · n = '+fit.n+
        ' · ['+fmt(fit.lo)+', '+fmt(fit.hi)+'] · RMSE '+fmt(fit.rmse)+' · R² '+fmt(fit.r2),'pl-fit');
      else el(parent,'p',t('拟合不可用。请核对采样区、斜率和横坐标。','Fit unavailable. Check range, slope and distinct X values.'),'pl-warn');
    }
    if(p.repeats){
      el(parent,'strong',axes[1]+' · '+(stats.n===1?fmt(stats.mean)+' · '+t('单个读数','Single observation'):express(stats)),'pl-estimate');
      addValues(parent,[['n',stats.n],[t('均值','Mean'),fmt(stats.mean,8)],['s',fmt(stats.sd)],['uₐ',fmt(stats.uA)],['uᵦ',fmt(stats.uB)],['u꜀',fmt(stats.uc)],['U',fmt(stats.U)],
        ...Object.entries(result.values).filter(()=>isMeasure)]);
    }
    if(isMeasure&&!p.repeats){
      el(parent,'small',t('当前为不同条件下的观测，不估计重复性。','Different conditions assumed. Repeatability is not estimated.'));
      addValues(parent,[[t('均值','Mean'),fmt(stats.mean,8)],['s',fmt(stats.sd)],...Object.entries(result.values)]);
    }
    const sectionStats=section(parent,'stats',t('统计与不确定度','Statistics and uncertainty'));
    el(sectionStats,'p',t('仅对同一量的独立重复观测解释均值区间。沿曲线的采样点通常不满足这一条件。','Interpret the interval only for independent repeats of one quantity. Curve samples usually violate this condition.'));
    addValues(sectionStats,[[t('中位数','Median'),fmt(stats.median)],[t('极差','Range'),fmt(stats.range)],
      ['Q₁',fmt(stats.q1)],['Q₃',fmt(stats.q3)],['s²',fmt(stats.variance)],['SE',fmt(stats.se)],['CV / %',fmt(stats.cv)],
      ['df',stats.df]]);
    if(p.repeats){
      if(stats.n<2)el(sectionStats,'p',t('至少需要两次观测估计重复性。','Repeatability requires at least two observations.'),'pl-warn');
      else el(sectionStats,'p',t('均值 95% t 区间','95% t interval for mean')+' · ['+fmt(stats.lower,8)+', '+fmt(stats.upper,8)+']');
    }
    const config=bar(sectionStats);
    const repeats=field(config,'repeats',t('确认为同一量的重复测量','Confirm repeated measurements of one quantity'),p.repeats,'checkbox');
    const entries=['uB','k','rho'].map(key=>[key,field(config,key,parameterLabel(key,t),p[key],'number')]);
    button(config,'uncertainty',t('更新不确定度','Update uncertainty'),guarded(()=>{
      const params={...p,repeats:repeats.checked};
      for(const [key,f] of entries)params[key]=f.valueAsNumber;
      setup({...settings,params});
    }));
    el(sectionStats,'p','uₐ = s/√n · u꜀² = uₐ² + uᵦ² + 2ρuₐuᵦ · U = ku꜀','pl-formula');
    el(sectionStats,'p',t('t 区间仅含 A 类重复性，假设近似正态，df = n−1。B 类输入与 Y 同单位的标准不确定度。分辨力 Δ 的均匀舍入可取 Δ/√12。独立时 ρ = 0，k = 2 不保证 95% 覆盖率。CV 只适用于有绝对零点的量。','The t interval covers type A repeatability only, assuming normality, df = n−1. Enter standard type B in Y units. Uniform rounding of resolution Δ gives Δ/√12. Independence gives ρ = 0. k = 2 does not guarantee 95% coverage. CV is for ratio scales only.'));
  }
  function graphControls(parent){
    const opts=section(parent,'plot-settings',t('图题、注释与拟合区间','Title, annotation and fit range'));
    const p=settings.params;
    const area=bar(opts);
    const title=field(area,'title',t('图题','Title'),settings.title);
    title.maxLength=24;
    const note=field(area,'annotation',t('注释','Annotation'),settings.annotation);
    note.maxLength=16;
    const canFit=settings.template!=='rosette'&&p.mode!=='crosshead';
    const fitInputs=bar(opts);
    const fit=canFit&&field(fitInputs,'showFit',t('叠加线性拟合','Show linear fit'),settings.showFit,'checkbox');
    const from=canFit&&field(fitInputs,'fit-low','X min',p.fitMin,'number');
    const to=canFit&&field(fitInputs,'fit-high','X max',p.fitMax,'number');
    const err=field(fitInputs,'absolute',t('统一误差棒 ±Y','Common error ±Y'),p.bar,'number');
    if(settings.error>=0)err.disabled=true;
    el(opts,'small',t('拟合在原坐标进行，仅在散点和折线图叠加。残差取拟合值减观测值。','Fit uses untransformed coordinates and overlays line or scatter plots. Residual is fitted minus observed.'));
    button(opts,'plot-apply',t('更新图表','Update chart'),guarded(()=>{
      const params={...p,bar:err.value===''?null:err.valueAsNumber};
      if(params.bar!=null&&!(params.bar>=0))throw new RangeError('±Y');
      if(canFit){
        params.fitMin=from.value===''?null:from.valueAsNumber;
        params.fitMax=to.value===''?null:to.valueAsNumber;
        if(params.fitMin!=null&&params.fitMax!=null&&params.fitMin>=params.fitMax)throw new RangeError('X min < X max');
      }
      setup({...settings,params,title:title.value,annotation:note.value,showFit:!!fit.checked});
    }));
  }
  function report(parent){
    const group=section(parent,'report',t('实验报告与导出','Report and export'));
    const outputs=bar(group);
    const deliver=kind=>exportReport(kind,{experiment,table,result,svg,warnings,t});
    for(const [key,label] of [['json','JSON'],['md','Markdown'],['html','HTML'],['raw',t('原始 CSV','Raw CSV')],['csv',t('处理 CSV','Processed CSV')],['values',t('计算 CSV','Results CSV')],['print',t('打印 / PDF','Print / PDF')]]){
      button(outputs,'export-'+key,label,guarded(()=>{
        if(key==='print'){stopPrint?.();stopPrint=printReport(deliver('html'));return}
        const csv=['raw','csv','values'].includes(key);
        download('personal-'+(csv?key+'.csv':'report.'+key),deliver(key));
      }));
    }
    el(group,'small',t('报告包含原始数据、操作记录、来源和个人填写内容。分享前检查隐私及许可。CSV 对疑似公式加前导单引号，JSON 保留原文。','Reports include raw data, history, attribution and your notes. Check privacy and permissions before sharing. CSV prefixes formula-like text with an apostrophe. JSON retains originals.'));
    const notes=div(group,'pl-notes');
    for(const [key,label] of Object.entries(sections)){
      const area=el(el(notes,'label',t(...label)),'textarea');
      area.dataset.pl='notes-'+key;
      area.rows=key==='title'?1:3;area.maxLength=10000;
      area.value=experiment.report[key]??'';
      if(key==='title')area.placeholder=t(...templates[settings.template].title);
      if(key==='principle')area.placeholder=templates[settings.template].formula;
      area.oninput=()=>{
        experiment={...experiment,report:{...experiment.report,[key]:area.value}};
        save();
      };
    }
    return group;
  }

  function render(){
    const open=[...work.querySelectorAll('details[open][data-fold]')].map(d=>d.dataset.fold);
    const focus=document.activeElement?.dataset?.pl;
    work.replaceChildren();
    const id=settings.template;
    const rows=table.rows,pts=result.points;
    const byId=new Map(pts.map(q=>[q.id,q]));
    if(!rows.some(r=>r.id===selected))selected=pts[0]?.id??rows[0].id;
    page=Math.min(page,Math.floor((rows.length-1)/pageSize));
    const top=bar(work);top.classList.add('pl-head');
    button(top,'import',t('导入实验数据','Import data'),()=>openImport()).className='primary';
    const example=choose(top,'example',t('练习','Practice'),[['',t('选择模板','Choose example')],...templateNames],'',v=>{
      if(v)replace(sample(v));
      example.value='';
    });
    if(id==='metallography')button(top,'metal',t('打开数字金相','Open metallography'),()=>ctx.go('metal'));
    button(top,'report',t('实验报告','Report'),()=>{
      reportBox.open=true;reportBox.querySelector('summary').focus();reportBox.scrollIntoView({block:'start'});
    });
    const layout=div(work,'pl-layout');
    const left=div(layout,'pl-data'),right=div(layout,'pl-plot');
    const heading=bar(left);
    el(heading,'h2',t(...templates[id].title));
    el(heading,'small',pts.length+' / '+rows.length+' · '+t('有效行','valid rows'));
    const source=el(left,'div',sourceText(experiment,t),'pl-source');
    source.title=source.textContent;
    const rawSource=section(left,'source',t('来源与原始数据','Source and read-only table'));
    el(rawSource,'p',source.textContent);
    if(experiment.sha256)el(rawSource,'small','SHA-256 · '+experiment.sha256);
    if(experiment.license)el(rawSource,'p',experiment.license);
    const compare=div(rawSource);
    const config=section(left,'setup',t('列映射、单位与试验条件','Columns, units and conditions'));
    const item=choose(config,'template',t('当前数据套用模板','Apply template to this data'),templateNames,id,()=>{
      edit.replaceChildren();
      const s=item.value===id?settings:setupFor(item.value,table.names);
      configure(edit,table,s,setup);
    });
    const edit=div(config);
    configure(edit,table,settings,setup);

    const warn=div(left,'pl-warn');
    const risks=[];
    if(experiment.warnings?.length)risks.push(...experiment.warnings.map(v=>{const [en,zh]=v.split(' · ');return t(zh||en,en)}));
    if(result.invalid.length)risks.push(t('缺失、非数值或条件无效，未参与计算的行数','Rows with missing, non-numeric or physically invalid input skipped')+' '+result.invalid.length);
    if(result.excluded.length)risks.push(t('已排除','Excluded')+' '+result.excluded.length);
    if(id==='measure'&&result.stats?.n===1)risks.push(t('单个观测无法估计重复性。','A single observation cannot estimate repeatability.'));
    if(result.flagged?.length)risks.push(t('超出四分位数外侧 1.5 IQR，已标记并保留','Beyond quartiles ± 1.5 IQR, marked and retained')+' × '+result.flagged.length);
    if(!result.stats)risks.push(t('没有有效行。请检查数据和单位。','No valid rows. Check data and units.'));
    if(settings.params.mode==='crosshead')risks.push(t('横梁位移不能代替试样变形。','Crosshead motion includes fixture compliance.'));
    if(settings.template==='tension'&&experiment.steps.slice(0,experiment.cursor).some(s=>s.op==='sort'))
      risks.push(t('表格已排序，拉伸曲线和交点仍按原行号计算。','Table sorted. The curve and proof calculation retain acquisition order.'));
    warn.textContent=risks.join(' · ');
    const cells=div(left);
    const pages=bar(left);
    const prev=button(pages,'previous',t('上一页','Previous'),()=>{page--;showRows()});
    const position=el(pages,'small');
    const next=button(pages,'next',t('下一页','Next'),()=>{page++;showRows()});
    const selection=bar(left);
    const rowLabel=el(selection,'strong');
    const exclude=button(selection,'exclude','',guarded(()=>{
      const row=rows.find(r=>r.id===selected);
      if(!row.excluded&&!confirm(t('确认排除此原行？原值和行号将保留。','Exclude this row? Original values and row number will be retained.')+' #'+selected))return;
      step({op:'exclude',id:selected,excluded:!row.excluded});
    }));
    const editSelection=history(left);
    const current=div(right,'pl-current');
    el(current,'strong',t(...templates[id].title));
    el(current,'small',t(...sources[experiment.origin])+' · n = '+pts.length);
    const chartHeading=bar(right);
    const chartTypes=Object.entries(kinds).filter(([key])=>key!=='mohr'||id==='rosette');
    choose(chartHeading,'kind',t('绘图','Plot'),chartTypes.map(([key,label])=>[key,t(...label)]),settings.kind,
      kind=>guarded(()=>setup({...settings,kind}))());
    const asSvg=button(chartHeading,'svg','SVG',guarded(()=>download('personal.svg',new Blob([serialize(svg)],{type:'image/svg+xml'}))));
    const asPng=button(chartHeading,'png','PNG',guarded(async()=>download('personal.png',await raster(svg))));
    if(id==='tension'&&result.fit&&['line','scatter'].includes(settings.kind)){
      button(chartHeading,'elastic',settings.detail?t('全曲线','Full curve'):t('放大弹性段','Elastic detail'),
        guarded(()=>setup({...settings,detail:!settings.detail})));
    }
    const chart=div(right,'pl-chart');
    const value=div(right,'pl-read');value.setAttribute('role','status');
    const chartRisk=div(right,'pl-warn');
    const readMore=div(right);
    const describe=(point,name)=>{
      if(!point){value.textContent=t('所选行未参与计算。','Selected row was not used.');readMore.replaceChildren();return}
      const {id,x,y,lo,hi,label,mohr}=point;
      const before=id?'#'+id+' · '+result.axes[0]+' '+fmt(x,7):
        lo!=null?'['+fmt(lo)+', '+fmt(hi)+']':label??'σ '+fmt(x);
      value.textContent=before+' · '+name+' '+fmt(y,7)+(point.error!=null&&settings.kind==='errors'?' ± '+fmt(point.error):'');
      if(!id&&settings.kind==='mohr')return;
      readMore.replaceChildren();
      if(mohr)addValues(readMore,[['εx / µε',fmt(mohr.ex)],['εy / µε',fmt(mohr.ey)],['γxy / µε',fmt(mohr.gxy)],
        ['ε₁ / µε',fmt(mohr.e1)],['ε₂ / µε',fmt(mohr.e2)],['θ₁ / °',fmt(mohr.angle)],
        ['σ₁ / MPa',fmt(mohr.s1)],['σ₂ / MPa',fmt(mohr.s2)],['τₘₐₓ / MPa',fmt(mohr.radius)]]);
    };
    function selectRow(rowId){
      selected=rowId;
      const at=rows.findIndex(r=>r.id===selected);
      const target=Math.floor(at/pageSize);
      if(page!==target){page=target;showRows()}
      for(const element of cells.querySelectorAll('tr[data-row]')){
        const match=element.dataset.row===String(rowId);
        element.toggleAttribute('data-selected',match);
        if(match){
          const scroller=cells.firstChild;
          const y=element.offsetTop;
          if(y<scroller.scrollTop+32||y+element.offsetHeight>scroller.scrollTop+scroller.clientHeight)
            scroller.scrollTop=y-scroller.clientHeight/2;
        }
      }
      rowLabel.textContent='#'+rowId;
      exclude.textContent=rows[at].excluded?t('恢复此行','Restore row'):t('排除此行','Exclude row');
      editSelection();
    }
    function showPlot(){
      const graph=draw(chart,result,settings,t,(p,name)=>{
        if(p.id)selectRow(p.id);
        describe(p,name);
      },selected);
      svg=graph.svg;asSvg.disabled=asPng.disabled=!svg;
      warnings=[...risks,...graph.warnings];
      chartRisk.textContent=graph.warnings.join(' · ');
      describe(byId.get(selected),result.axes[1]);
    }
    function showRows(){
      cells.replaceChildren();compare.replaceChildren();
      const begin=page*pageSize,end=Math.min(rows.length,begin+pageSize);
      const list=rows.slice(begin,end);
      const headers=['#',...table.names];
      const body=grid(cells,headers,[]);
      for(const r of list){
        const tr=body.insertRow();
        tr.dataset.row=r.id;tr.toggleAttribute('data-selected',r.id===selected);
        const b=button(tr.insertCell(),'row-'+r.id,'#'+r.id,()=>{selectRow(r.id);showPlot()});
        b.setAttribute('aria-label',t('查看原行','Inspect row')+' '+r.id);
        if(result.flagged?.includes(r.id))el(b.parentNode,'small',t('复核','Check'),'pl-warn');
        if(r.excluded||!byId.has(r.id)){
          tr.dataset.inactive='';
          el(b.parentNode,'small',r.excluded?t('排除','Out'):t('无效','Invalid'));
        }
        table.names.forEach((_,i)=>{
          const cell=tr.insertCell();
          const v=r.cells[i];
          cell.textContent=v==null||v===''?'—':typeof v==='number'?fmt(v,9):v;
          if(i<experiment.raw[r.id-1].length&&experiment.raw[r.id-1][i]!==v)cell.dataset.edited='';
        });
      }
      const names=experiment.header>=0?experiment.raw[experiment.header]:table.names;
      grid(compare,['#',...names],list.map(r=>[r.id,...experiment.raw[r.id-1]]));
      prev.disabled=!page;next.disabled=end===rows.length;
      position.textContent=(begin+1)+'–'+end+' / '+rows.length;
    }
    showRows();selectRow(selected);showPlot();
    statistics(right);
    graphControls(right);
    const method=section(right,'method',t('公式与适用条件','Formula and scope')+' · L2');
    el(method,'p',templates[id].formula,'pl-formula');
    el(method,'p',t(...templates[id].scope));
    el(method,'p',t('点按图形或选择行号读数。图上可用左右键逐点检查，Home 与 End 跳到首末点。','Select the plot or a row number to inspect values. Use arrow keys on the plot, or Home and End.'));
    const reportBox=report(work);
    for(const d of work.querySelectorAll('details[data-fold]'))d.open=open.includes(d.dataset.fold);
    if(focus)Array.from(work.querySelectorAll('[data-pl]')).find(n=>n.dataset.pl===focus)?.focus({preventScroll:true});
  }
  apply(experiment,{persist:false});
  if(ctx.state&&!ctx.state.raw){
    error.textContent=t('精简包未附原始观测，下方仅显示模拟练习。导入完整包后可复算。','No raw data in this package. A simulation is shown below. Import a complete package to recompute.');
    if(ctx.state.summary)el(error,'pre',JSON.stringify(ctx.state.summary,null,2));
  }
  if(ctx.payload?.rows||ctx.payload?.import)openImport(ctx.payload);
  const breakpoint=matchMedia('(max-width: 550px)');
  breakpoint.addEventListener('change',()=>{if(!work.hidden)render()},{signal:ctx.signal});
  return ()=>{readController?.abort();stopPrint?.()};
}
