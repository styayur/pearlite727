import {mode,pair} from './i18n.js';
import {data,experiments} from './evidence.js';
import {plot} from './lab-plot.js';
import {saveFile,explain,fmt,chapterLink,element as el} from './lab-ui.js';
import research from './episteme-research.json' with {type:'json'};

const names={
  thermal:['钢的热膨胀','Expansion of steels'],fatigue:['S460NL 疲劳','S460NL fatigue'],
  cooling:['连续冷却膨胀曲线','Cooling dilatometry'],tensile:['316L 拉伸峰值','316L peak tensile stress'],
  hardness:['316L 压痕与硬度','316L indents and hardness']};
// Keep the bilingual native picker compact. The full name heads the chart.
const brief={
  thermal:['钢膨胀','Steel expansion'],fatigue:['S460NL 疲劳','Fatigue'],
  cooling:['连续冷却','Cooling'],tensile:['316L 拉伸','Tension'],hardness:['316L 硬度','Hardness']};
const roles={fit:['拟合','Fit'],hold:['内部留出','Holdout'],shift:['材料或环境改变','Transfer']};
const samples=experiments();
const text=v=>Array.isArray(v)&&v.length===2?pair(...v):Array.isArray(v)?v.join(' · '):v;
const gloss=x=>pair(...x,true);
const number=x=>typeof x==='number'?fmt(x,5):x;
function table(parent,titles,rows){
  const box=el('div',null,'ev-table');
  box.tabIndex=0;
  const t=el('table');
  const title=t.createTHead().insertRow();
  for(const name of titles)title.append(el('th',name));
  const body=t.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    row.forEach(x=>tr.insertCell().textContent=String(number(x)));
  }
  box.append(t);
  parent.append(box);
}

function bounds(values){
  const low=Math.min(...values),high=Math.max(...values);
  const pad=(high-low)*.07||1;
  return [low-pad,high+pad];
}
function ticks([a,b]){return [a,(a+b)/2,b].map(n=>+n.toPrecision(4))}
function link(p){
  const a=el('a',p.title);
  a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';
  return a;
}

function inspect(parent,state,alive){
  const group=el('details',null,'ev-inspect');
  group.append(el('summary',pair('按术语、公式或来源追问','Look up a term, equation or source')));
  parent.append(group);
  const input=el('input');
  input.type='search';input.placeholder=pair('试试 GS、膨胀、Hall','Try GS, expansion or Hall');
  input.setAttribute('aria-label',pair('查找知识对象','Search the knowledge index'));
  input.value=state.search??'';
  const results=el('div'),display=el('div'),count=el('small');
  const download=el('button',pair('下载知识索引','Download index'));
  const select=el('select');
  select.setAttribute('aria-label',pair('筛选对象','Filter objects'));
  const kinds={all:['全部','All'],result:['模型输出','Model results'],reference:['资料','Sources'],phase:['相图','Phase objects'],
    formula:['算例','Equations'],term:['术语','Terms'],part:['零件','Parts'],unit:['单位','Units'],dataset:['数据集','Datasets'],failure:['失效','Failure']};
  for(const [k,name] of Object.entries(kinds))select.add(new Option(gloss(name),k));
  select.value=state.filter??'all';
  let requested=false,retry=false;
  group.ontoggle=async()=>{
    if(requested||!group.open)return;
    requested=true;
    group.append(count);
    count.textContent=pair('正在建立本地索引…','Building the local index…');
    try{
      // A previously interrupted lesson may have left a failed dependency
      // in this document's module map, even after that lesson recovered.
      async function load(alternate){
        const api=await (alternate?import('./knowledge-map.js?retry'):import('./knowledge-map.js'));
        return api.graph(alternate);
      }
      const db=await load(retry).catch(error=>{
        if(retry||!alive()||!(error instanceof TypeError))throw error;
        return load(true);
      });
      if(!alive())return;
      const all=[...db.values()];
      download.onclick=()=>saveFile('knowledge-'+data.version+'.json',JSON.stringify(all,null,2),'application/json');
      function button(n) {
        const a=el('button',text(n.name)+' · '+n.id);
        a.onclick=()=>show(n);
        return a;
      }
      function show(n){
        display.replaceChildren(el('strong',text(n.name)));
        if(n.definition)display.append(el('p',text(n.definition)));
        if(n.formula)display.append(el('p',n.formula+(n.unit?' · '+n.unit:'')));
        if(n.level!=null)display.append(el('p','L'+n.level+' · '+text(n.scope)),el('p',text(n.validation)));
        if(n.paper){
          const p=n.paper;
          display.append(el('p',[p.authors.join(', '),p.year,p.publisher,p.edition,p.chapter,p.page,p.doi].filter(Boolean).join(' · ')),
            link(p),el('p',[p.license,p.accessed].join(' · ')),
            el('p',p.supportedClaims?.length===2&&/\p{Script=Han}/u.test(p.supportedClaims[0])?text(p.supportedClaims):p.supportedClaims?.join(' · ')),el('p',text(p.dataScope)),el('p',text(p.limitations)));
        }
        if(n.route!=='validation')display.append(chapterLink(n.route,'打开对应章节','Open chapter'));
        const neighbors=all.filter(r=>n.links.includes(r.id)||r.links.includes(n.id));
        display.append(el('p',pair('相关对象','Related objects')+' · '+neighbors.length));
        const related=el('div',null,'ev-related');
        related.append(...neighbors.map(button));display.append(related);
        display.tabIndex=-1;display.focus();
      }
      // Keep all objects searchable and downloadable. Limit layout and tab
      // traversal to one page instead of mounting the entire knowledge graph.
      const corpus=all.map(n=>[n.id,...n.name,n.formula,n.paper?.doi,...(n.paper?.authors??[])].join(' ').toLowerCase());
      const size=40;
      function page(rows,start=0){
        const end=Math.min(start+size,rows.length);
        count.textContent=(rows.length?(start+1)+'–'+end:'0')+' / '+rows.length+' · '+
          pair('选择对象查看依据与关联','Select an object to inspect its evidence');
        results.replaceChildren(...rows.slice(start,end).map(button));
        results.scrollTop=0;display.replaceChildren();
        for(const [offset,label] of [[start-size,pair('上一页','Previous')],[end,pair('下一页','Next')]]){
          if(offset<0||offset>=rows.length)continue;
          const move=el('button',label);
          move.onclick=()=>{page(rows,offset);results.firstElementChild?.focus()};
          results.append(move);
        }
      }
      const update=()=>{
        state.search=input.value;
        state.filter=select.value;
        const words=input.value.trim().toLowerCase().split(/\s+/);
        page(all.filter((n,i)=>(select.value==='all'||select.value===n.kind)&&words.every(w=>corpus[i].includes(w))));
      };
      group.append(select,input,results,display,download);
      select.onchange=update;input.oninput=update;
      update();
    }catch(e){
      if(!alive())return;
      console.warn(e);
      count.textContent=pair('索引未就绪。检查资源后重试。','Index unavailable. Check resources and retry.');
      const again=el('button',pair('重试','Retry'));
      again.onclick=()=>{retry=true;requested=false;group.ontoggle()};
      count.append(again);
    }
  };
}
export function mount(host,{snapshot}){
  const state={key:'thermal',...snapshot};
  let chart,alive=true,serial=0;
  function render(){
    const id=++serial;
    chart?.dispose();
    const panel=el('section',null,'ev-lab');
    const select=el('select');
    for(const [k,name] of Object.entries(names)){
      const option=new Option(gloss(mode==='bi'?brief[k]:name),k);
      option.title=gloss(name);
      select.add(option);
    }
    select.value=state.key;select.setAttribute('aria-label',pair('观测数据','Observations'));
    const save=el('button',pair('下载观测与计算','Download observations and calculations'));
    const bar=el('div',null,'ev-bar');
    bar.append(select,save);
    const body=el('div');
    panel.append(bar,body);
    const doShow=()=>{
      chart?.dispose();
      const key=state.key=select.value;
      const source=research.sources.find(r=>r.id===({thermal:'ep-heat',fatigue:'ep-sn',cooling:'ep-cct'})[key]||
        (['tensile','hardness'].includes(key)&&r.id==='ep-am'));
      body.replaceChildren();
      const caption=el('div');
      chart=plot(text(names[key]));
      const output=el('div');
      const raw=el('details');
      raw.append(el('summary',pair('逐点查看与核对单位','Read individual observations and check units')));
      const lower=el('div',null,'ev-pair');
      lower.append(chart.root,output);
      body.append(caption,lower,raw);
      const study=samples[key],cool=key==='cooling';
      let formula,scope,validation,inputs,repeat,level=2;
      function draw(series,xlabel,ylabel){
        const values=series.flatMap(s=>s.data);
        const x=bounds(values.map(v=>v[0])),y=bounds(values.map(v=>v[1]));
        chart.draw({x,y,xlabel,ylabel,xticks:ticks(x),yticks:ticks(y),series,
          preview:(a,b,h)=>{
            const point=h&&series.find(s=>s.name===h.name)?.data[h.index];
            return fmt(point?.[0]??a)+' · '+fmt(point?.[1]??b);
          }});
      }
      if(study?.line){
        level=3;
        const heat=key==='thermal';
        const {line,results,groups}=study;
        const train=results.filter(r=>r.role==='fit').map(r=>r.x);
        const limits=[Math.min(...train),Math.max(...train)];
        const unit=heat?'µm/(m·K)':'log₁₀ N';
        formula='ŷ = '+fmt(line.intercept,6)+(line.slope<0?' − ':' + ')+fmt(Math.abs(line.slope),6)+' x';
        inputs=heat?'x = Tmid / °C · y = α / [µm/(m·K)]':'x = log₁₀(σa / MPa) · y = log₁₀ N';
        caption.append(el('p',pair('用一组试样拟合直线，保留其余试样检验误差。对照为训练组的平均值。',
          'Fit one group, then check the remaining specimens. The baseline is the training mean.')));
        const series=Object.keys(roles).map((k,i)=>({name:gloss(roles[k]),style:['main','aux','alt'][i],scatter:true,
          data:results.filter(r=>r.role===k).map(r=>[r.x,r.y])}));
        series.push({name:pair('拟合线','Fit line'),data:limits.map(x=>[x,line.intercept+x*line.slope])});
        draw(series,heat?'Tmid · °C':'log₁₀(σa / MPa)',unit);
        output.append(el('p',formula+' · '+unit),el('small',inputs));
        table(output,[pair('组','Set'),'n','MAE','RMSE',pair('基线 MAE','Mean MAE')],Object.entries(groups).map(([k,v])=>
          [gloss(roles[k]),v.n,...[v.mae,v.rmse,v.baseline.mae].map(n=>fmt(n))]));
        scope=heat?pair('按实验号分隔。S546–552 拟合，S553–557 留出，S484 含约 34.52% Ni，单列检验成分外推。',
          'Fit S546–552, hold out S553–557. S484 with about 34.52% Ni tests transfer to another composition.'):
          pair('只拟合 Pure。按最大应力整组留出 500、520、540 MPa。六天腐蚀组 7 件中有 5 件低于拟合应力范围，误差大于均值基线，不能只归因于腐蚀或据此外推至海水。缺值和可能截止记录未拟合。',
          'Fit Pure only. Withhold all 500, 520 and 540 MPa maximum-stress tests. Five of seven six-day specimens are below the fit stress range. Transfer is worse than the mean baseline. Corrosion alone cannot explain the difference, and this is not seawater evidence. Incomplete and possible runout rows are excluded.');
        validation=pair('同源内部留出。没有独立实验室验证。正残差表示预测偏高，近零读数不计算百分误差。',
          'Internal holdout, no independent laboratory validation. Positive residual means overprediction. No percentage error near zero.');
        repeat=pair('下载观测，按分组对拟合行做含截距最小二乘，重新计算各组预测值减实测值。',
          'Download the rows, fit least squares with intercept on the training set and subtract observed from predicted by group.');
        output.append(el('p',scope),el('strong',pair('换条件后误差增大，不能据此外推。','Transfer error rises. Do not extrapolate.')));
        table(raw,[pair('试件','Specimen'),heat?'°C':'σa / MPa',...(heat?['Tmid / °C','α / [µm/(m·K)]']:['N','log₁₀(σa / MPa)','log₁₀ N']),'ŷ',pair('残差','Residual')],
          results.map(r=>[r.id+' · '+gloss(roles[r.role]),r.window??r.amplitude,...(heat?[]:[r.cycles]),r.x,r.y,r.predicted,r.residual]));
      }else if(cool){
        level=1;
        const series=Object.entries(data.cooling).map(([k,c],i)=>({style:['main','aux','alt'][i],name:k+' K/s',
          data:c.samples.map(([,t,l])=>[t,l])}));
        draw(series,'T · °C','ΔL · µm');
        inputs='Grade 3 · 900 °C · 5 min';
        scope=pair('标称冷速取自文件名。试样总长度变化还含热收缩，不能从拐点直接读出相含量。',
          'Nominal rates follow file names. Length change includes thermal contraction. A bend alone cannot give phase fraction.');
        formula='v̄ = (T₁ − T₂)/(t₂ − t₁)';
        validation=pair('实测信号，未拟合相变。','Measured signals. No transformation fit.');
        repeat=pair('保温后从 850 °C 到 100 °C 每隔 10 °C 取首次降至该温度的原始行。','After holding, take the first downward crossing at each 10 °C step from 850 to 100 °C.');
        output.append(el('p',inputs),el('p',scope));
        table(output,[pair('标称','Nominal'),pair('区间平均','Mean'),pair('原始行','Source rows')],Object.entries(data.cooling).map(([k,c])=>{
          const a=c.samples[0],b=c.samples.at(-1);
          return [k+' K/s',fmt((a[1]-b[1])/(b[0]-a[0]))+' K/s',c.rows];
        }));
        table(raw,['K/s','s','°C','µm'],Object.entries(data.cooling).flatMap(([k,c])=>c.samples.map(r=>[k,...r])));
      }else{
        const tensile=key==='tensile',u=tensile?'MPa':'HV 1';
        formula=tensile?'Rm = max(F/A₀)':'HV 1 = 2 sin(68°)/(d/mm)²';
        inputs=pair('增材 316L。VS 为原态，VZS 为退火。ref、1 和 5 对应未充氢及两种充氢条件。',
          'Additive 316L. VS as built, VZS annealed. ref, 1 and 5 distinguish uncharged and two charging conditions.');
        scope=pair('同一份记录的计算核对，不能推出处理效果或独立验证精度。','An internal arithmetic check. It cannot establish treatment effects or independent predictive accuracy.');
        repeat=tensile?pair('提取每张表的应力峰值，对照汇总行。','Compare each sheet maximum stress with its summary row.'):
          pair('将平均对角线从 µm 换算为 mm，逐点复算。','Convert each mean diagonal from µm to mm before calculating hardness.');
        validation=repeat;
        draw([{scatter:true,name:pair('记录','Record'),data:study.map((r,i)=>[i+1,r.y])},
          {style:'aux',name:pair('复算','Recalculation'),scatter:true,data:study.map((r,i)=>[i+1,r.predicted])}],pair('记录序号','Record'),u);
        output.append(el('p',inputs),el('p',repeat),el('p',scope),
          el('strong',pair('最大绝对偏差 ','Max difference ')+fmt(Math.max(...study.map(r=>Math.abs(r.residual))),5)+' '+u));
        table(raw,[pair('试件','Specimen'),tensile?pair('行数','Rows'):'d / µm',u,pair('复算','Calculated'),'Δ'],
          study.map(r=>[r.id+(r.n?' · '+r.n:''),r.count??r.d,r.y,r.predicted,r.residual]));
      }
      body.append(explain({level,formula,inputs,scope,source:source.title,href:source.url,validation,repeat}),
        el('small',source.authors.join(', ')+' · '+source.year+' · '+source.license),' ',link(source));
      save.onclick=()=>saveFile(key+'-observations.json',JSON.stringify({version:data.version,source,formula,inputs,scope,validation,repeat,
        observations:cool?data.cooling:study},null,2),'application/json');
    };
    select.onchange=doShow;
    doShow();
    panel.append(el('p',pair('L0 示意 · L1 定性 · L2 理论 · L3 指定条件标定 · L4 独立数据验证。等级针对输出，原始观察另列。',
      'L0 illustration · L1 qualitative · L2 theoretical · L3 calibrated in scope · L4 independent validation. Ratings apply to outputs. Observations are separate.')));
    inspect(panel,state,()=>alive&&id===serial);
    host.replaceChildren(panel);
  }
  render();
  document.addEventListener('pearlite-language',render);
  const dispose=()=>{alive=false;chart?.dispose();document.removeEventListener('pearlite-language',render)};
  dispose.snapshot=()=>({...state});
  return dispose;
}
