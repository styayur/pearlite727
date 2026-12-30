import {manufacture,measure,assemble,histogram,inspection,processes} from './precision.js';
import {mountLab,choice,action,row,slider,slot,status,drawing,line,fmt,tr,link} from './lab-kit.js';
import {element} from './guide-plot.js';
import {chartProbe} from './chart-probe.js';

const routes={turn:"车削",finish:"精车",grind:"磨削"};
const devices={caliper:"卡尺",micrometer:"内外径千分尺",comparator:"比较仪"};
const pct=v=>v===null?'—':fmt(v*100,1)+'%';
function distribution(host,batch){
  const g=drawing(host,"偏差分布 · 孔与轴");
  const groups=['hole','shaft'].map(kind=>histogram(batch.parts.filter(x=>x.kind===kind).map(x=>x.actual)));
  const hi=Math.max(...groups.flat());
  g.fillStyle='#294638';
  g.fillText(hi,5,34);g.fillText('µm',490,190);
  line(g,26,154,520,154);
  const series=[];
  groups.forEach((counts,k)=>{
    const points=[];
    g.fillStyle=k?'#9a4f26':'#346f5c';
    g.fillText(k?tr("轴"):tr("孔"),k?335:175,18);
    counts.forEach((count,i)=>{
      const height=120*count/hi;
      g.fillRect(29+35*i+k*15,154-height,14,height);
      const lo=(i-1)*5-30;
      const range=i===0?'< −30':i===13?'≥ 30':'['+lo+', '+(lo+5)+')';
      points.push([36+35*i+k*15,154-height/2,range+' µm · n = '+count]);
    });
    series.push({name:k?tr("轴"):tr("孔"),points,scatter:true});
  });
  for(let i=1;i<=13;i+=2)g.fillText((i-1)*5-30,21+35*i,173);
  chartProbe(g.canvas,{series,scope:'bins',source:'Pearlite727 · precision.js · #'+batch.p.seed});
}
function compare(batch){
  const {p}=batch;
  return '#'+p.seed+' · '+tr(routes[p.process])+' / '+tr(devices[p.instrument])+
    ' · n = '+p.n+' · Δd '+p.bias+' µm · '+batch.success+'/'+batch.pairs.length+
    ' ('+pct(batch.rate)+') · '+(batch.cost===null?'—':fmt(batch.cost,1)+' s');
}

const history=[];
export function precision(host){
  let p={process:'finish',instrument:'micrometer',seed:727,bias:0,n:100},batch;
  let seedDraft;
  return mountLab(host,refresh=>{
    const form=slot(host,'lab-fields');
    const plan=slot(host,'lab-note');
    const actions=row(host);
    const result=status(host);
    const visual=slot(host);
    const records=slot(host);
    function reset(key,value){p[key]=value;batch=null;update()}
    for(const [key,title,choices] of [['process',"加工方案",routes],['instrument',"检验方案",devices]]){
      choice(form,title,Object.entries(choices),p[key],v=>reset(key,v)).name=key;
    }
    slider(form,"每类零件数量",10,500,10,p.n,n=>reset('n',n)).name='count';
    slider(form,"轴的中心漂移",-20,20,1,p.bias,v=>reset('bias',v),'µm').name='bias';
    const field=slot(form,'pg-select');
    const seed=element(field,'label',tr("随机种子"),'pg-select');
    const number=element(seed,'input');
    Object.assign(number,{type:'number',min:0,max:4294967295,step:1,value:seedDraft??p.seed,required:true,id:'seed'});
    const error=element(field,'small','','lab-error');
    error.id='seed-error';
    error.setAttribute('role','status');
    number.oninput=()=>{
      seedDraft=number.value;
      if(number.validity.valid)reset('seed',number.valueAsNumber);
      else {batch=null;update()}
    };
    const make=action(actions,"批量加工",()=>{batch=manufacture(p);update()});
    const inspect=action(actions,"测量与分选",()=>{batch=measure(batch);update()});
    const join=action(actions,"随机装配",()=>{
      batch=assemble(batch);history.unshift(batch);if(history.length>6)history.pop();
      update();drawHistory();
    });
    make.id='machine';inspect.id='inspect';join.id='assemble';
    function update(){
      const route=processes[p.process],tool=inspection[p.instrument];
      plan.textContent=tr("以 20 mm 为零线，孔 0 至 +21 µm，轴 −18 至 −5 µm。目标间隙 5 至 39 µm。下列是教学假设，正态独立误差。")+'\n'+
        tr("加工")+' σ '+route.sigma+' µm · '+route.time+' s / '+tr("件")+' · '+
        tr("测量")+' σ '+tool.sigma+' µm · Δ '+tool.step+' µm · '+tool.time+' s / '+tr("件")+' · '+
        tr("每次装配 6 s，成本按设备占用时间比较。");
      make.disabled=!number.validity.valid;inspect.disabled=!batch||batch.accepted!=null;
      join.disabled=batch?.accepted==null||!!batch.pairs;
      visual.replaceChildren();
      number.setAttribute('aria-invalid',String(make.disabled));
      if(make.disabled){
        number.setAttribute('aria-describedby',error.id);
        if(!error.textContent)error.textContent=tr("种子须为 0 至 4294967295 的整数。");
        result.textContent='';
        return;
      }
      number.removeAttribute('aria-describedby');
      error.textContent='';
      if(!batch){
        result.textContent=tr("先预测，提高量具分辨力会减少多少错收？固定种子再比较。");
        return;
      }
      const lines=[tr("真实合格率")+' '+pct(batch.good/batch.parts.length)+' · '+batch.good+'/'+batch.parts.length+' · '+batch.time+' s'];
      distribution(visual,batch);
      if(batch.accepted!=null){
        lines.push(tr("检验放行")+' '+batch.accepted+' · '+tr("错收")+' '+batch.falseAccept+
          ' · '+tr("错拒")+' '+batch.falseReject);
        const holes=batch.parts.filter(x=>x.kind==='hole'&&x.accept).length;
        lines.push(tr("孔")+' '+holes+' · '+tr("轴")+' '+(batch.accepted-holes));
        if(p.instrument==='caliper')lines.push(tr("50 µm 一格，轴公差带内没有可显示的读数。试换更细的量具。"));
        const details=element(visual,'details');
        element(details,'summary',tr("逐件核对 · 真实偏差 / 示值 / 判定"));
        const output=element(details,'pre');
        output.tabIndex=0;
        output.textContent=batch.parts.map(x=>(x.kind==='hole'?'D':'d')+(x.index+1)+' · '+fmt(x.actual,2)+' / '+x.reading+' µm · '+(x.accept?'✓':'×')).join('\n');
      }
      if(batch.pairs){
        lines.push(tr("装配成功率")+' '+pct(batch.rate)+' · '+batch.success+'/'+batch.pairs.length+
          ' · '+tr("未配对放行件")+' '+batch.remaining,
          tr("每对合格装配工时")+' '+(batch.cost===null?tr("无成功装配"):fmt(batch.cost,1)+' s'));
        const pairs=element(visual,'details');
        element(pairs,'summary',tr("配对与实际间隙"));
        const listing=element(pairs,'pre',batch.pairs.map(x=>'D'+(x.hole+1)+' / d'+(x.shaft+1)+' · '+fmt(x.gap,2)+' µm '+(x.pass?'✓':'×')).join('\n')||'—');
        listing.tabIndex=0;
      }
      result.textContent=lines.join('\n');
    }
    function drawHistory(){
      records.replaceChildren();
      if(!history.length)return;
      element(records,'h2',tr("批次对照 · 点击恢复方案"));
      for(const record of history){
        action(row(records),compare(record),()=>{p={...record.p};seedDraft=undefined;batch=record;refresh()});
      }
    }
    update();drawHistory();
    link(row(host),'fits',"检查配合");
  });
}
