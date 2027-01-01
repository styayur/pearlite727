import {engine} from './t-marine-engine.js';
import {mechanism} from './t-marine-mechanism.js';
import {cycle,slider,engineDefaults} from './t-marine-cycle.js';
import {el,btn,fmt,heading,layout,explain,panel,saved,results,chart} from './t-marine-ui.js';
import {series,number,requireValue} from './t-marine-math.js';

function thermal(host,ctx){
  const {t,state}=ctx,x=saved(state,'inputs',engineDefaults),{view,controls,lower}=layout(host);
  const form=panel(controls,ctx,x);
  const row=el(controls,'div',null,'sea-row');
  for(const [key,a,name] of [['diesel',1,t('理想柴油','Ideal Diesel')],['dual',1.5,t('混合加热','Dual cycle')]])
    btn(row,'marine-'+key,name,()=>form.attempt(()=>compute({...x,pressureRatio:a,cutoff:2})));
  form.add('compression',t('压缩比','Compression')+' ε',2,50);
  form.add('cutoff',t('截止比','Cutoff')+' β',1,10);
  form.add('pressureRatio',t('升压比','Pressure ratio')+' α',1,5);
  form.add('gamma',t('比热比','Heat ratio')+' γ',1.05,1.67);
  form.add('inlet',t('初压','Intake')+' · kPa',20,1000);
  form.add('ambient',t('初温','Initial')+' · K',150,1200);
  form.add('radius',t('曲柄半径','Crank r')+' · mm',1,1500);
  form.add('bore',t('缸径','Bore')+' · mm',10,2000);
  btn(controls,'marine-reset',t('恢复示例','Restore example'),()=>form.attempt(()=>compute(engineDefaults)));
  const scope=t('空气标准闭式循环，定比热，压缩和膨胀等熵。理想净指示功按单缸单循环计。','Closed air-standard cycle, constant heat capacities, isentropic compression and expansion. Ideal net indicated work per cylinder and cycle.');
  el(controls,'p',scope);
  const label=el(view,'h3'),hero=el(view,'div',null,'sea-hero'),plot=el(hero,'div'),states=el(hero,'div');
  const warning=el(view,'p','','sea-warn'),values=el(view,'div');
  el(lower,'h3',t('理想图与实测示功图','Ideal loop and indicator diagram'));
  el(lower,'p',t('A → B 等熵压缩，B → C 定容加热，C → D 定压加热，D → E 等熵膨胀，E → A 定容放热。α = 1 时 B 与 C 重合，β = 1 时 C 与 D 重合。','A → B isentropic compression, B → C constant-volume heating, C → D constant-pressure heating, D → E isentropic expansion and E → A constant-volume rejection. B coincides with C at α = 1 and C with D at β = 1.'));
  el(lower,'p',t('实际示功图还含有限燃烧时间、传热、漏气和换气损失。轴功还要扣除机械损失。不能用此温压直接预测缸套热负荷、爆压或排放。','A measured indicator diagram includes finite combustion duration, wall losses, leakage and gas exchange. Shaft work also excludes mechanical losses. These states cannot predict liner heat loading, firing pressure or emissions.'));
  explain(lower,t('面积为什么等于功？','Why is the enclosed area work?'),
    'Wᵢ = ∮p dV = Qᵢₙ − Qₒᵤₜ · η = Wᵢ/Qᵢₙ · pₘ = Wᵢ/Vₛ · 1 kPa × 1 L = 1 J',
    t('等熵段用 pVᵞ 常数积分。定压段功等于 pΔV，定容段边界功为零。用热量差和各段功之差检查闭合。','Integrate each isentrope using constant pVᵞ. Constant pressure gives pΔV and constant volume gives zero boundary work. Check the result against net heat.'),'marine-cycle',t);
  function compute(p){
    const q=cycle(p);
    slider(p);requireValue(['trunk','crosshead'].includes(p.engine),'engine');
    number(p.angle,0,p.engine==='crosshead'?360:720,'angle');
    Object.assign(x,p);state.inputs={...x};
    label.textContent=x.pressureRatio===1?t('理想柴油循环','Ideal Diesel cycle'):x.cutoff===1?t('定容加热循环','Otto cycle'):t('混合加热循环','Dual cycle');
    plot.replaceChildren();states.replaceChildren();
    const [a,b,c,d,e]=q.states;
    const curve=(low,high)=>series(101,i=>{
      const v=low.volume*(high.volume/low.volume)**(i/100);
      return [v,low.pressure*(low.volume/v)**x.gamma];
    });
    const data=([a,b])=>[[a.volume,a.pressure],[b.volume,b.pressure]];
    chart(plot,ctx,{name:'indicator',title:t('绝压','Absolute pressure'),unit:'kPa',xLabel:'V',xUnit:'L',
      curves:[{label:'A → B',data:curve(b,a)},{label:'D → E',data:curve(d,e)},
        {label:'B → C → D',data:[...data([b,c]),[d.volume,d.pressure]]},{label:'E → A',data:data([e,a])}],guide:false});
    const table=el(el(states,'div',null,'t-scroll'),'table',null,'sea-table');
    el(table,'caption',t('循环状态','Cycle states'));
    const head=el(el(table,'thead'),'tr');
    for(const name of ['','V / L','p / kPa','T / K'])el(head,'th',name).scope='col';
    const body=el(table,'tbody');
    q.states.forEach(({volume,pressure,temp},i)=>{
      const row=el(body,'tr');el(row,'th','ABCDE'[i]).scope='row';
      for(const v of [volume,pressure,temp])el(row,'td',fmt(v,3));
    });
    warning.textContent=d.temp>2500?t('峰温很高，定比热近似明显失效。','At this high peak temperature, constant heat capacity is a poor approximation.'):'';
    results(ctx,values,label.textContent,x,q,[
      ['efficiency',t('理想效率','Ideal efficiency'),100*q.efficiency,'%'],
      ['work',t('净指示功','Net indicated work'),q.work,'J'],
      ['imep',t('平均指示压力','IMEP'),q.imep,'kPa'],
      ['heat',t('加热量','Heat in'),q.heat,'J'],['rejected',t('放热量','Heat out'),q.rejected,'J'],
      ['volume',t('排量','Swept volume'),q.volume,'L'],['charge',t('空气质量','Air mass'),q.charge*1000,'g'],
      ['peak',t('峰值压力','Peak pressure'),d.pressure,'kPa'],['peakT',t('峰值温度','Peak temperature'),d.temp,'K'],
      ['boundary','∮p dV',q.boundary,'J'],['residual',t('能量残差','Energy residual'),q.thermalResidual,'J',8]
    ],scope+' '+warning.textContent,'L2',null,'cycleCompare');
  }
  form.change=compute;compute(x);
}
export function mount(host,ctx){
  const {t,sub}=ctx;
  const mode=['cycle','mechanism','cam'].includes(sub)?sub:'motion';
  const names={motion:t('柴油机剖面','Engine cutaway'),cycle:t('理想循环','Ideal cycles'),mechanism:t('四杆机构','Four-bar linkage'),cam:t('凸轮','Cam')};
  heading(host,t,names[mode],Object.entries(names).map(([k,label])=>[k==='motion'?'diesel':'diesel/'+k,label,k===mode]));
  return (mode==='motion'?engine:mode==='cycle'?thermal:mechanism)(host,ctx);
}
