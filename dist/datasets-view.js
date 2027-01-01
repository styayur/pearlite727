import {entryURL} from './revision.js';
import {registry,filterRecords,observations,labInput,citations} from './datasets.js';
import {add,button,choose,link,fmt} from './research-ui.js';
import {chart} from './research-plot.js';

const failed=new Set();
export function mount(host,ctx){
  const {t,go,download}=ctx;
  const root=add(host,'section',null,'db'),sidebar=add(root,'aside'),body=add(root,'div',null,'db-detail');
  const query=add(sidebar,'input');query.type='search';query.placeholder=t('如 IN625','e.g. IN625');
  query.setAttribute('aria-label',t('材料、作者、DOI','Material, author, DOI'));
  const filters=add(sidebar,'details');
  add(filters,'summary',t('筛选','Filters'));
  const controls=add(filters,'div',null,'actions'),filter={};
  for(const [key,name] of [['type',t('实验类型','Experiment')],['material',t('材料','Material')],['provider',t('来源','Provider')]]){
    const opts=key==='type'?registry.map(r=>[r.id,t(...r.topic)]):[...new Set(registry.map(r=>r[key]))].map(s=>[s,s]);
    choose(controls,name,[['',t('全部','All')],...opts],'',v=>{filter[key]=v;refresh()});
  }
  for(const [k,name] of [['temperature',t('覆盖温度 / °C','Temperature / °C')],['condition',t('工况','Condition')]]){
    const input=add(add(controls,'label',name),'input');if(k==='temperature')input.type='number';
    input.oninput=()=>{filter[k]=input.value;refresh()};
  }
  const list=add(sidebar,'div',null,'db-list'),compact=add(sidebar,'select',null,'db-select');
  compact.setAttribute('aria-label',t('选择数据集','Dataset'));
  let id=ctx.payload?.id??ctx.state?.id??'tension',generation=0,displayed,release;
  function select(key){id=key;refresh()}
  compact.onchange=()=>select(compact.value);query.oninput=refresh;

  function refresh(){
    const items=filterRecords({...filter,search:query.value});
    list.replaceChildren();compact.replaceChildren();
    if(!items.some(item=>item.id===id))id=items[0]?.id;
    for(const r of items){
      const title=t(...r.topic),b=button(list,title,()=>{select(r.id);list.querySelector('[aria-current]')?.focus({preventScroll:true})});
      b.dataset.dataset=r.id;
      add(b,'small',r.material+' · '+r.provider);
      if(id===r.id)b.setAttribute('aria-current','true');
      compact.add(new Option(r.material+' · '+title,r.id));
    }
    compact.value=id??'';compact.hidden=!id;
    // Keep the same chart, scroll position and pinned row while refining a
    // filter that still contains the selected dataset.
    if(generation&&displayed===id)return;
    release?.();release=null;displayed=id;
    body.replaceChildren();generation++;
    if(!id){add(body,'p',t('没有匹配记录，试着清除筛选。','No results. Clear filters to try again.'));return}
    const saved=generation;
    show(items.find(r=>r.id===id),saved).catch(e=>{
      if(generation!==saved||ctx.signal.aborted)return;
      failed.add(id);displayed=null;
      add(body,'p',e.message,'problem');
      button(body,t('重试','Retry'),refresh);
    });
  }
  async function show(r,token){
    const head=add(body,'div',null,'db-title');
    add(add(head,'h1',r.material),'small',t(...r.topic));
    const rows=await observations(r.id,failed.has(r.id));
    if(ctx.signal.aborted||token!==generation)return;
    const count=rows.length-1;
    if(generation>1||ctx.payload?.id||!ctx.state)ctx.save({id,model:'empiria-sources-1',version:r.edition,sha256:r.sha256,units:r.units,license:r.license,reference:r.url,summary:{rows:Math.max(0,count)}},{passive:generation===1&&!ctx.payload?.id});
    let selection=()=>rows;
    const open=button(head,r.id==='metal'?t('打开数字金相','Open microscopy'):rows.length?t('导入实验台','Open in lab'):t('导入本地文件','Import a local file'),
      ()=>r.id==='metal'?go('metal'):go('personal',rows.length?labInput(r,selection()):{import:true}),'primary');
    open.dataset.openLab=id;
    if(['thermal','fatigue','corrosion'].includes(id))button(head,t('核查模型','Check model'),()=>go('calibration',{kind:id==='thermal'?'thermal':'fatigue'}));
    add(body,'p',t(...r.condition)+'　·　'+(rows.length?count+' '+t('条记录','records'):t('仅引用','Reference only'))+'　·　'+r.units,'db-note');
    if(rows.length){
      const view=preview(body,r,rows,ctx);
      selection=view.selection;release=view.dispose;
    }
    add(body,'p',t(...r.limitations));
    const details=add(body,'details');
    add(details,'summary',t('试样、处理过程与来源摘要','Specimen, processing and source digests'));
    const meta=add(details,'dl',null,'db-meta');
    for(const [key,zh,en] of [['sample','试样','Sample'],['treatment','处理','Treatment'],['geometry','几何','Geometry'],['instrument','仪器','Instrument'],
      ['composition','成分','Composition'],['process','处理步骤','Processing'],['missing','缺失','Missing'],['outliers','异常点','Outliers'],['uncertainty','不确定度','Uncertainty'],['sourceFile','源文件','File'],['sha256','SHA-256','SHA-256'],['archiveSha256','ZIP SHA-256','ZIP SHA-256'],['script','复算','Reproduction']]){
      if(key==='archiveSha256'&&!r[key])continue;
      add(meta,'dt',t(zh,en));add(meta,'dd',r[key]??t('未核实','Unverified'));
    }
    const ref=add(body,'div',null,'db-ref');
    link(ref,r.authors.join(', ')+' ('+r.year+'). '+r.title,r.url);
    add(ref,'p',r.edition+' · '+r.license);
    const actions=add(body,'div',null,'actions');
    if(rows.length&&r.redistribute)button(actions,t('下载带出处的表格','Download cited data')+' · JSON',()=>download(id+'.json',JSON.stringify({registry:r,rows})));
    for(const format of ['bib','ris'])button(actions,format==='bib'?'BibTeX':'RIS',()=>download(id+'.'+format,citations(r,format)));
    if(r.download)link(actions,t('原始文件','Original file'),r.download);
    link(actions,t('教材与验证','Methods and validation'),entryURL('./',ctx.lang,'guide/validation'));
  }
  refresh();
  return ()=>{generation++;release?.()};
}
function preview(parent,r,rows,ctx){
  const {t}=ctx,limits=30,all=rows.slice(1),n=all.length;
  const grid=add(parent,'div',null,'db-grid'),left=add(grid,'div',null,'db-chart'),right=add(grid,'div');
  const bar=add(left,'div',null,'actions'),surface=add(left,'div');
  const box=add(right,'div',null,'rp-box');
  box.tabIndex=0;
  const table=add(box,'table'),header=table.createTHead().insertRow();
  for(const k of ['#',...rows[0]])add(header,'th',k).scope='col';
  const tbody=table.createTBody(),nav=add(right,'div',null,'db-pages');
  let page=0,chosen=0,plot;
  const prev=button(nav,t('上一页','Previous'),()=>paginate(page-1)),counter=add(nav,'span'),next=button(nav,t('下一页','Next'),()=>paginate(page+1));
  function paginate(index){
    page=index;tbody.replaceChildren();
    const start=page*limits;
    all.slice(start,start+limits).forEach((row,j)=>{
      const tr=tbody.insertRow(),number=start+j;
      const select=()=>{
        const k=order.indexOf(number);
        if(k===-1&&groups.length){
          part=String(row[2]);bar.querySelector('select').value=part;draw();
        }
        const point=order.indexOf(number);
        if(point!==-1)plot?.show(point,false);
        highlight(number);
      };
      const cell=tr.insertCell();button(cell,String(number+1),select);
      tr.onclick=select;
      for(const v of row)tr.insertCell().textContent=String(v);
      if(chosen===number)tr.setAttribute('aria-selected','true');
    });
    counter.textContent=(start+1)+'–'+Math.min(n,start+limits)+' / '+n;
    prev.disabled=!page;next.disabled=start+limits>=n;box.scrollTop=0;
  }
  function highlight(index){
    chosen=index;
    const k=Math.floor(index/limits);
    if(k!==page)paginate(k);
    tbody.querySelector('[aria-selected]')?.removeAttribute('aria-selected');
    const tr=tbody.rows[index%limits];tr.setAttribute('aria-selected','true');
    box.scrollTop=tr.offsetTop-box.clientHeight/2;
  }
  const {id}=r;
  const groups=['impact','ttt','cooling','thermal','hardness'].includes(id)?[...new Set(all.map(row=>row[2]))]:[];
  let order=[],part=groups[0],second=groups[1],instrument='gauge';
  if(id==='tension')choose(bar,t('位移通道','Displacement'),[['gauge',t('引伸计','Extensometer')],['both',t('对照横梁','Compare crosshead')]],instrument,x=>{instrument=x;draw()});
  if(groups.length){
    const options=groups.map(k=>[String(k),String(k)+(id==='ttt'?' °C':id==='cooling'?' K/s':'')]);
    choose(bar,t('试样或条件','Series'),options,part,v=>{part=v;draw()});
    choose(bar,t('对照','Compare'),[['',t('无','None')],...options],second??'',v=>{second=v;draw()});
  }
  if(['fatigue','corrosion'].includes(id)){
    const other=id==='fatigue'?'corrosion':'fatigue';
    button(bar,t('对照暴露条件','Compare exposure'),()=>ctx.go('calibration',{kind:'fatigue'}));
    observations(other).then(rows2=>{if(surface.isConnected&&!ctx.signal.aborted){extra=rows2.slice(1);draw()}})
      .catch(e=>{if(surface.isConnected&&!ctx.signal.aborted)add(left,'p',e.message,'problem')});
  }
  let extra;
  function draw(){
    plot?.dispose();surface.replaceChildren();order=[];
    const series=[],scatter=['fatigue','corrosion','impact','hardness'].includes(id);
    function line(name,point){
      const points=[];
      all.forEach((row,i)=>{const v=point(row);if(v){points.push([...v,i]);order.push(i)}});
      if(points.length)series.push({name,points,scatter});
    }
    if(groups.length)for(const key of new Set([String(part),String(second??'')].filter(Boolean)))
      line(key,row=>String(row[2])===key?[+row[0],+row[1]]:null);
    else line(id==='tension'?t('引伸计','Extensometer'):t(...r.condition),row=>[+row[0],+row[1]]);
    if(instrument==='both')line(t('横梁','Crosshead'),row=>[+row[3],+row[1]]);
    if(extra)series.push({name:id==='fatigue'?t('六天','6 days'):'Pure',points:extra.map(r=>r.slice(0,2)),scatter:true});
    plot=chart(surface,{series,xlabel:instrument==='both'?t('位移 / mm','Displacement / mm'):rows[0][0],ylabel:rows[0][1],t,pick:p=>{if(p.length>2)highlight(p[2])}});
    if(order.length)highlight(order[0]);
  }
  paginate(0);draw();
  if(groups.length)add(left,'small',t('仅将首选组送入实验台，保留原表分组。','Only the first selected series goes to the lab. The source table keeps every group.'));
  if(n>1700)add(left,'small',t('预览线抽稀，读数和计算保留全部记录。','Preview line subsampled. Readout and analysis use all rows.'));
  return {selection:()=>groups.length?[rows[0],...all.filter(row=>String(row[2])===String(part))]:rows,
    dispose:()=>plot?.dispose()};
}
