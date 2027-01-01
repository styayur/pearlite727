import data from './t-open-water.json' with {type:'json'};
import {el,btn,field,fold,table,link,choose,row,download,plot,need,bounded,fmt,route,tr} from './t-field.js';
import {entryURL} from './revision.js';
import {library} from './t-course.js';
export function coefficient(x,k){
  need(['KT','KQ'].includes(k));bounded(x,0,1.6563);
  const a=data['11F0394'],i=a.findIndex(r=>r[0]>=x),lo=a[Math.max(0,i-1)],hi=a[i];
  const w=i?(x-lo[0])/(hi[0]-lo[0]):1,c=k==='KT'?1:2;
  return (lo[c]+w*(hi[c]-lo[c]))/(c===1?1:10);
}
export function pairs(k){
  return data['11F0395'].map(([x,kt,q])=>({x,y:k==='KT'?kt:q/10,ref:x>1.6563?null:coefficient(x,k)}));
}
export function errors(rows){
  const r=rows.filter(a=>a.ref!==null).map(a=>bounded(a.ref,-1e12,1e12)-bounded(a.y,-1e12,1e12));
  const n=r.length;need(n>0);
  const mean=f=>r.reduce((sum,x)=>sum+f(x),0)/n;
  return {n,excluded:rows.length-n,bias:mean(x=>x),mae:mean(Math.abs),rmse:Math.sqrt(mean(x=>x*x)),max:Math.max(...r.map(Math.abs))};
}
export const quantities={KT:'1',KQ:'1',stress:'MPa',pressure:'kPa',deflection:'mm',head:'m',flow:'L/s',force:'N',
  temperature:'°C',rpm:'r/min',friction:'1',film:'μm',torque:'N·m',frequency:'Hz',life:'cycle',hardness:'HV',strain:'1',time:'s'};
const decimal=s=>{need(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s));return bounded(Number(s),-1e12,1e12)};
export function readPairs(text,key){
  need(Object.hasOwn(quantities,key)&&typeof text==='string'&&text.length<=64000);
  const [header,...lines]=text.trim().split(/\r?\n/);
  need(header==='x,observed,predicted,unit'&&lines.length>=2&&lines.length<=512,'CSV · header / 2–512');
  return lines.map((line,i)=>{
    const [x,y,ref,unit,...end]=line.split(',').map(s=>s.trim());
    need(!end.length&&unit===quantities[key],'CSV #'+(i+2)+' · '+quantities[key]);
    return {x:decimal(x),y:decimal(y),ref:decimal(ref)};
  });
}
export function mount(host,ctx){
  const {state,t,lang,record}=ctx;
  host.classList.add('tf');
  const nav=el(host,'nav');
  for(const [p,a,b] of [['water','敞水实测','Open water'],['compare','实测导入','Import pairs'],['scope','证据等级','Evidence levels']]){
    route(nav,'evidence/'+p,t(a,b),p===(ctx.sub||'water'));
  }
  if(ctx.sub==='scope')return levels(host,ctx);
  const custom=ctx.sub==='compare';
  el(host,'h2',custom?t('观测和预测的逐行复验','Check predictions against observations'):t('VP1304 · 改变转速后，系数能否迁移？','VP1304 · Do coefficients transfer across speeds?'));
  const area=el(host,'div',null,'tf-split'),main=el(area,'section'),side=el(area,'section',null,'tf-aside');
  const chart=el(main,'div'),info=el(main,'div'),issue=el(side,'p');issue.setAttribute('role','alert');
  function render(model){
    const {rows,key,source,axis,conditions,rights}=model,unit=quantities[key],s=errors(rows);
    chart.replaceChildren();info.replaceChildren();issue.textContent='';
    plot(chart,ctx,rows,axis,key+' / '+unit,(r,i)=>[
      '#'+(i+1),axis+' '+fmt(r.x),t('实测','Measured')+' '+fmt(r.y),
      r.ref===null?t('域外 · 保留未预测','Retained outside range'):
        t('预测','Predicted')+' '+fmt(r.ref)+' · Δ '+fmt(r.ref-r.y)
    ].join(' · '));
    el(chart,'p',t('点为观测，线连接同一横坐标上的预测值，竖线为残差。','Dots show observations, the line joins paired predictions and verticals show residuals.'),'tech-note');
    const add=table(info,['n',t('域外','Outside'),t('均差','Bias'),'MAE','RMSE','max |Δ|'],true);
    add(s.n,s.excluded,...[s.bias,s.mae,s.rmse,s.max].map(x=>fmt(x,5)));
    el(info,'p',t('残差为预测减实测。MAE 是平均绝对误差，RMSE 是均方根误差。各值沿用原单位。','Residual is prediction minus observation. MAE averages absolute errors and RMSE is the root mean square error. Both retain the original unit.'));
    el(info,'p',[source,conditions,rights].join(' · '),'tech-note');
    const audit=table(fold(info,t('检查每一行','Inspect every row')),[axis,t('实测','Observed'),t('预测','Predicted'),'Δ'],true);
    for(const r of rows)audit(r.x,r.y,fmt(r.ref,7),r.ref===null?'—':fmt(r.ref-r.y,6));
    const result={title:key+' · '+source,method:'pairs',inputs:model,outputs:s,units:{axis,quantity:unit},
      level:custom?'L2':'L3',scope:custom?t('仅验证配对算术，未认证来源','Arithmetic only, source unverified'):data.source};
    record(result);
    btn(info,'export-pairs',t('下载复验 JSON','Save comparison JSON'),()=>download('pairs.json',JSON.stringify(result,null,2)));
  }
  if(!custom){
    const refresh=()=>{
      const key=state.column??'KT';
      render({rows:pairs(key),key,axis:'J',source:data.source,conditions:'VP1304 · D 0.25 m · 15.6 °C · 10 → 15 s⁻¹ · '+data.correction,rights:'SVA Potsdam'});
    };
    choose(side,t('系数','Coefficient'),'coefficient',[['KT',t('推力 KT','Thrust KT')],['KQ',t('扭矩 KQ','Torque KQ')]],state.column??'KT',v=>{state.column=v;refresh()});
    el(side,'p','J = V/(nD)\nKT = T/(ρn²D⁴)\nKQ = Q/(ρn²D⁵)','tf-result').style.whiteSpace='pre-line';
    el(side,'p',t('11F0394 在 10 转每秒测得 12 点，以相邻点直线插值。11F0395 的 14 点全部隔离。转速为每秒 15 转，最后一个 J 超出范围。已将原列 10KQ 除以十。','Interpolate between 12 adjacent observations from 11F0394 at 10 r/s. Reserve all 14 from 11F0395 at 15 r/s. The last J is outside range. The reported 10KQ is divided by ten.'));
    el(side,'p',t('L3 · 同台架留出。与流体实验的通用示教曲线分开，不能证明其他桨型或空蚀预测。','L3 · Same facility holdout. Independent of the generic teaching curve in Flow. No validation of other propellers or cavitation.'),'tf-warn');
    link(side,'U. H. Barkmann · SVA 3752 ↗',data.url);
    el(side,'br');link(side,t('来源与使用条件','Source and usage terms'),data.permission);
    btn(row(side),'csv',t('导出实测配对 CSV','Measured pairs CSV'),()=>{
      const valid=pairs(state.column??'KT').filter(v=>v.ref!==null);
      download('VP1304-'+(state.column??'KT')+'.csv',['x,observed,predicted,unit',...valid.map(r=>[r.x,r.y,r.ref,1].join(','))].join('\n'));
    });
    route(side,'flow/propeller',t('螺旋桨实验','Propeller lab'));refresh();return;
  }
  const saved=state.custom;
  const kind=choose(side,t('量与单位','Quantity and unit'),'quantity',Object.entries(quantities).map(([k,v])=>[k,k+' / '+v]),saved?.key??'KT');
  const inputs={};
  for(const [k,name] of [['axis',t('横轴与单位','Axis and unit')],['source',t('来源、作者、日期','Source, author, date')],['conditions',t('材料、工况及分组','Material, conditions and split')],['rights',t('许可与共享范围','License and sharing limits')]]){
    inputs[k]=field(side,name,k,saved?.[k]??'','text');
  }
  el(side,'p',t('仅在本页处理。同量同单位，原始表头如下，2 至 512 行。新表通过校验后才会替换上次结果。','Processed in this tab. Use matching quantities and units, the exact header and 2–512 rows. Only a valid table replaces the previous result.'));
  el(side,'code','x,observed,predicted,unit');
  const f=el(el(side,'label',t('选择 CSV','Choose CSV')),'input');f.id='pairs';f.type='file';f.accept='.csv,text/csv';
  f.onchange=async()=>{
    const file=f.files[0];f.value='';if(!file)return;
    try{
      need(file.size<=64000);
      const model={key:kind.value};
      for(const [k,v] of Object.entries(inputs)){model[k]=v.value.trim();need(model[k],v.parentElement.firstChild.textContent)}
      model.rows=readPairs(await file.text(),model.key);
      if(ctx.signal.aborted)return;
      render(model);state.custom=model;
    }catch(e){issue.textContent=t('未替换，请核对','No replacement. Check')+' · '+e.message}
  };
  if(saved)render(saved);
  else el(info,'p',t('先在敞水实测导出配对表。填写来源后可复验，也可用自己的实验。请保留原始记录。','Export a paired table from Open water, then enter provenance to recompute. You can also bring your own experiment. Keep original records.'));
  link(side,t('研究实验室 · 原始表与标定','Research · raw data and calibration'),entryURL('./research.html',lang,'personal'));
}
async function levels(host,ctx){
  const {t}=ctx,h=tr(ctx);
  el(host,'p',t('L0 示意 · L1 定性规律 · L2 理论计算 · L3 指定条件标定 · L4 独立外部实验验证','L0 visual · L1 qualitative · L2 theory · L3 calibration under specified conditions · L4 independent external validation'));
  const lib=await library();
  if(ctx.signal.aborted)return;
  const add=table(host,[t('输出','Output'),t('等级','Level'),t('范围','Scope')]);
  for(const r of lib.ratings){
    const [cell,,scope]=add('',r.level,h(r.scope));
    route(cell,r.lab,h(r.output));
    el(scope,'small',' '+[r.material,r.dataset].filter(Boolean).map(h).join(' · '));
  }
}
