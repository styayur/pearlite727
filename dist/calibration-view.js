import {histogram} from './personal-chart.js';
import {study,explore} from './calibration.js';
import {add,button,choose,fmt,link} from './research-ui.js';
import {chart} from './research-plot.js';
import {registry} from './datasets.js';

const f=x=>fmt(x,6);
const names={fit:['训练','Training'],hold:['留出','Holdout'],shift:['迁移','Transfer']};
function table(host,headers,rows){
  const box=add(host,'div',null,'rp-box'),table=add(box,'table');
  box.tabIndex=0;
  const head=table.createTHead().insertRow();
  for(const s of headers)add(head,'th',s).scope='col';
  const tbody=table.createTBody();
  for(const row of rows){
    const tr=tbody.insertRow();
    for(const v of row)tr.insertCell().textContent=v;
  }
  return tbody;
}
export function mount(host,ctx){
  const {t}=ctx;
  const root=add(host,'section',null,'cal'),bar=add(root,'div',null,'actions'),area=add(root,'div');
  const saved=ctx.state?.model==='empiria-plan-1'?ctx.state:{};
  let kind=ctx.payload?.kind??saved.kind;
  if(!['fatigue','thermal'].includes(kind))kind='fatigue';
  let role=Object.hasOwn(names,saved.role)?saved.role:'shift',mode='log',view='line';
  let history=Array.isArray(saved.history)?saved.history.slice(-80):[];
  choose(bar,t('条件标定 · L3','Conditional fit · L3'),[['fatigue',t('S460NL 腐蚀疲劳','S460NL corrosion fatigue')],['thermal',t('NBS 热膨胀','NBS thermal expansion')]],kind,v=>{kind=v;render()}).id='cal-model';
  choose(bar,t('核查组别','Evaluation set'),Object.entries(names).map(([k,a])=>[k,t(...a)]),role,v=>{role=v;render()}).id='cal-role';
  const scale=choose(bar,t('坐标','Axes'),[['log',t('双对数','Log–log')],['linear',t('线性','Linear')]],mode,v=>{mode=v;render()});
  scale.id='cal-scale';
  choose(bar,t('图形','View'),[['line',t('测点与拟合','Fit')],['residual',t('残差','Residuals')]],view,v=>{view=v;render()});
  const exportBtn=button(bar,t('下载验证记录','Export results')+' · JSON');
  function render(){
    area.replaceChildren();
    const studyData=study(kind),{points,train,domain,line,groups,cv,cvNonlinear,nonlinear,boot}=studyData;
    const isFatigue=kind==='fatigue',res=view==='residual';
    scale.parentElement.hidden=!isFatigue||res;
    const vals=groups[role],source=registry.find(d=>d.id===kind);
    const unit=isFatigue?'log₁₀ N':'µm/(m·K)',slopeUnit=isFatigue?'log₁₀ N / log₁₀(σₐ/MPa)':'µm/(m·K·°C)';
    const raw=x=>isFatigue?10**x:x;
    const selected=points.filter(r=>r.role===role),labels={fit:t(...names.fit),hold:t(...names.hold),
      shift:isFatigue?t('暴露六天','6 days exposed'):t('高镍 S484','High-Ni S484')};
    const grid=add(area,'div',null,'cal-grid'),left=add(grid,'div'),right=add(grid,'div');
    add(left,'h1',t('训练范围','Training range')+'　'+domain.map(x=>f(raw(x))).join(' – ')+(isFatigue?' MPa':' °C'));
    const figure=add(left,'div'),read=add(left,'p',null,'cal-read');
    const series=[],order=[];
    for(const k of Object.keys(names)){
      const rows=points.filter(p=>p.role===k);
      order.push(...rows);
      series.push({name:labels[k],scatter:true,points:rows.map(r=>[raw(r.x),res?r.residual:raw(r.y),r])});
    }
    const lo=Math.min(...points.map(r=>r.x)),hi=Math.max(...points.map(r=>r.x));
    const segment=(a,b,fn)=>Array.from({length:80},(_,j)=>{const x=a+(b-a)*j/79;return [raw(x),fn(x)]});
    if(!res){
      series.push({name:t('拟合','Fit'),points:segment(...domain,x=>raw(line.predict(x))),guide:true});
      if(lo<domain[0])series.push({name:t('外推','Extrapolation'),points:segment(lo,domain[0],x=>raw(line.predict(x))),guide:true});
      series.push({name:t('均值基线','Mean baseline'),points:segment(lo,hi,()=>raw(line.y0)),guide:true,faint:true});
    }else series.push({name:t('零误差','Zero error'),points:segment(lo,hi,()=>0),guide:true});
    const focus=selected.find(r=>r.outside)??selected[0];
    const current=chart(figure,{series,xlabel:isFatigue?'σₐ / MPa':'Tmid / °C',ylabel:res?'ŷ − y / '+unit:isFatigue?'N':unit,
      domain:domain.map(raw),log:isFatigue&&!res&&mode==='log',t,initial:order.indexOf(focus),pick:p=>inspect(p[2])});
    add(right,'h2',labels[role]+'　·　'+t('范围外','Out of range')+' '+vals.outside+' / '+vals.n);
    const metric=table(right,[t('指标','Metric'),t('回归','Model'),t('均值基线','Mean baseline')],
      [['MAE',f(vals.mae),f(vals.baseline.mae)],['RMSE',f(vals.rmse),f(vals.baseline.rmse)],
       ['R²',f(vals.r2),f(vals.baseline.r2)],[t('平均残差','Bias'),f(vals.bias),f(vals.baseline.bias)]]);
    metric.dataset.metrics=role;
    add(right,'p',t('误差单位','Error unit')+'　'+unit+'　·　ŷ − y');
    if(isFatigue&&role==='shift'){
      add(right,'p',t('迁移失败。七件的寿命均被高估。五件应力幅低于训练下界，暴露、应力分布和小样本互相混杂。不能将偏差全部归于腐蚀，也不能外推艉轴寿命。',
        'Transfer failed. All seven lives were overestimated. Five amplitudes fall below training. Exposure, stress distribution and small sample size are confounded. This cannot isolate corrosion or predict shaft life.'),'problem');
    }else add(right,'p',t('同源检验。绿色底纹标出训练横轴范围，成分、环境与批次仍需另查。','Same-source evaluation. Shading marks the training range. Check composition, environment and batch separately.'));
    add(right,'p',(isFatigue?'x = log₁₀(σₐ/MPa) · y = log₁₀ N':'x = Tmid / °C · y = α / [µm/(m·K)]')+'\nŷ = a + bx','cal-formula');
    add(right,'p','a = '+f(line.a)+' ± '+f(line.halfA)+' '+unit+'\nb = '+f(line.b)+' ± '+f(line.halfB)+' '+slopeUnit,'cal-formula');
    add(right,'small',t('95% t 区间假定独立、同方差正态误差。重复温区可能相关，区间仅用于演示。','95% t intervals assume independent, normal errors with constant variance. Repeated windows can correlate. Illustrative intervals only.'));
    const data=add(area,'section',null,'cal-data');
    add(data,'h2',labels[role]+' · '+t('逐件核对','Observation details'));
    const detail=table(data,[t('试样','ID'),isFatigue?'σₐ / MPa':'Tmid / °C',isFatigue?'N':'α',isFatigue?'N̂':'α̂',t('残差','Residual'),isFatigue?'N̂ / N':'|ŷ − y|',t('域','Domain')],
      selected.map(r=>[r.id,f(raw(r.x)),f(raw(r.y)),f(raw(r.predicted)),f(r.residual),f(isFatigue?10**r.residual:Math.abs(r.residual)),r.outside?t('外推','Outside'):t('区间内','Inside')]));
    for(const [i,tr] of Array.from(detail.rows).entries()){
      const cell=tr.cells[0];cell.replaceChildren();
      button(cell,selected[i].id,()=>current.show(order.indexOf(selected[i])));
    }
    function inspect(r){
      read.textContent=r.id+' · '+t('均值 95% CI','Mean 95% CI')+' '+f(r.value)+' ± '+f(r.confidence)+
        ' · '+t('单次 95% PI','Single 95% PI')+' ± '+f(r.prediction)+' '+unit+(r.outside?' · '+t('域外，区间不含模型失配','Extrapolation, model bias excluded'):'');
      Array.from(detail.rows).forEach((tr,i)=>{if(selected[i]===r)tr.setAttribute('aria-selected','true');else tr.removeAttribute('aria-selected')});
    }
    inspect(focus);
    const hist=add(area,'details');
    add(hist,'summary',t('残差分布','Residual distribution')+' · '+labels[role]+' · '+unit);
    const counts=add(hist,'div',null,'cal-bins');
    const bins=histogram(selected.map(r=>r.residual));
    for(const [i,bin] of bins.entries()){
      const row=add(counts,'div');
      add(row,'span','['+fmt(bin.lo,5)+', '+fmt(bin.hi,5)+(i===bins.length-1?']':')'));
      const meter=add(row,'meter');meter.max=selected.length;meter.value=bin.y;
      meter.setAttribute('aria-label',row.innerText||row.textContent);
      add(row,'span',bin.y+' / '+selected.length);
    }
    const analysis=add(area,'details');
    add(analysis,'summary',t('样本量、加权拟合、非线性比较与不确定度','Sample size, weighting, nonlinear comparison and uncertainty'));
    add(analysis,'p',t('仅使用训练组。按试样留一，每折重新标定，合并留一误差。重采样按试样有放回抽取，再用斜率分位数估计离散。','Training only. Leave one specimen out, refit and pool held-out errors. Bootstrap whole specimens with replacement and take slope percentiles.'));
    table(analysis,[t('模型','Model'),t('折数','Folds'),'CV MAE','CV RMSE'],
      [['a + bx',cv.folds,f(cv.mae),f(cv.rmse)],['a + b(1 − exp(−k(x−xmin)))',cvNonlinear.folds,f(cvNonlinear.mae),f(cvNonlinear.rmse)]]);
    add(analysis,'p','a = '+f(nonlinear.a)+' '+unit+' · b = '+f(nonlinear.b)+' '+unit+' · k = '+f(nonlinear.k)+(isFatigue?' / log₁₀(σₐ/MPa)':' / °C')+' · '+
      t('固定 k 后线性拟合，扫描 −5 ≤ ln(kΔx) ≤ 3。边界解可能退化成直线，不能据此重新选择已冻结的模型。','Fit the linear terms at each k with −5 ≤ ln(kΔx) ≤ 3. Boundary fits can approximate lines. The frozen model stays unchanged.'));
    add(analysis,'p','Bootstrap · '+boot.valid+'/'+boot.count+' · seed '+boot.seed+' · b 95% ['+f(boot.low)+', '+f(boot.high)+'] '+slopeUnit);
    const actions=add(analysis,'div',null,'actions');
    const omit=choose(actions,t('临时留出一件','Withhold one temporarily'),[['',t('全部保留','Keep all')],...[...new Set(train.map(r=>r.id))].map(k=>[k,k])],'',sensitivity);
    function numeric(name,value,min,max){
      const el=add(add(actions,'label',name),'input');
      Object.assign(el,{type:'number',min,max,step:'any',value});el.onchange=sensitivity;return el;
    }
    const precision=numeric(t('x > x̄ 权重','Weight above x̄'),1,.1,10),dx=numeric('u(x)',0,0,100);
    const output=add(analysis,'p');
    add(analysis,'p',t('最小化 Σwᵢ(ŷᵢ−yᵢ)²。若测量方差已知，取 w ∝ 1/u²。这里权重是假设。只传播自变量误差，u(ŷ) = |b|u(x)。原始记录始终保留。',
      'Minimise Σwᵢ(ŷᵢ−yᵢ)². When measurement variance is known, use w ∝ 1/u². These weights are hypothetical. Propagating x alone gives u(ŷ) = |b|u(x). All observations are retained.'));
    const report={migration:saved.migration,model:'empiria-plan-1',level:3,kind,role,domain,groups,unit,slopeUnit,points,boot,cv,cvNonlinear,nonlinear:{...nonlinear,predict:undefined},line:{...line,predict:undefined,interval:undefined},history,source,reference:source.url,license:source.license,sha256:source.sha256};
    function sensitivity(event){
      const params={omitted:omit.value,precision:precision.valueAsNumber,dx:dx.valueAsNumber};
      if(!precision.checkValidity()||!dx.checkValidity()||![params.precision,params.dx].every(Number.isFinite)){
        output.textContent=t('请检查权重与不确定度。','Check weight and uncertainty.');return;
      }
      const s=explore(studyData,params);
      output.textContent='n = '+s.n+' · a = '+f(s.a)+' · b = '+f(s.b)+' · Δb = '+f(s.shift)+' · u(ŷ) = '+f(s.ux)+' '+unit;
      if(event!==undefined){
        history=[...history,{kind,params,result:s}].slice(-80);report.history=history;ctx.save(report);
      }
    }
    sensitivity();ctx.save(report);
    exportBtn.onclick=()=>ctx.download('validation-'+kind+'.json',JSON.stringify(report,null,2));
    const footer=add(area,'div',null,'actions');
    link(footer,source.authors[0]+' et al. ('+source.year+') · '+source.title,source.url);
    button(footer,t('核对原始表格','Inspect source table'),()=>ctx.go('datasets',{id:kind}));
    if(isFatigue)button(footer,t('对照艉轴工况','Compare shaft loading'),()=>ctx.go('reliability',{id:'stern'}));
  }
  render();
}
