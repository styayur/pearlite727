import {pair} from './i18n.js';
import {element as el,numeric,comparison,explain,chapterLink,fmt,saveFile,unit} from './lab-ui.js';
import {equilibrium,freeEnergy,boundaries,bounds,R} from './thermodynamics.js';
import {plot} from './lab-plot.js';

const tr=(zh,en)=>pair(zh,en,true);
const initial={T:900,x:.3,omega:24000};
// Resolve the dilute branches near pure components, where a uniform x
// mesh would draw an artificial straight edge to the diagram origin.
const tails=Array.from({length:48},(_,i)=>10**(-14+i/4));
const grid=[...new Set([...Array.from({length:201},(_,i)=>i/200),...tails,...tails.map(x=>1-x)])].sort((a,b)=>a-b);
const percent=x=>fmt(x*100,2)+'%';
const energy=g=>Number.isFinite(g)?fmt(g,2)+' J/mol':'−∞';
const states={
  stable:['均匀态稳定','Stable homogeneous state'],
  critical:['临界点','Critical point'],
  metastable:['均匀态亚稳，分解需克服形核能垒','Metastable homogeneous state. Decomposition requires nucleation.'],
  spinodal:['旋节边界，二阶项为零','Spinodal limit. The quadratic term vanishes.'],
  unstable:['均匀态不稳定，微小成分起伏可降低自由能','Unstable. Small composition fluctuations can lower the energy.']
};
const formula='ΔGₘ = RT[x ln x + (1−x) ln(1−x)] + Ωx(1−x)';
const route='https://ocw.mit.edu/courses/3-012-fundamentals-of-materials-science-fall-2005/9fa239d16926f0de29a87ed6f2e963d0_lec19t.pdf#page=11';

export function mount(host,{snapshot}) {
  let model={...initial,...snapshot?.inputs};
  const stored=comparison(snapshot?.reference);
  let cleanup,controls={},active;
  function render(){
    cleanup?.();
    const pane=el('section',null,'td-lab');
    const rail=el('div',null,'td-rail'),diagrams=el('div',null,'td-figures');
    const summary=el('div',null,'td-state');
    const mix=el('div',null,'td-mix');
    const details=el('div');
    const report=el('div',null,'td-info');
    const bar=el('div',null,'td-actions'),compare=el('div',null,'td-compare');
    const button=(zh,en,run)=>{
      const b=el('button',tr(zh,en));b.onclick=run;bar.append(b);return b;
    };
    function set(changes,cause) {
      Object.assign(model,changes);
      for(const [k,v] of Object.entries(changes))if(k!==cause)controls[k].set(k==='omega'?v/1000:v);
      refresh();
    }
    controls={};
    for(const [key,name,units,step] of [
      ['x',tr('总成分 xB','Overall xB'),'mol/mol',.001],
      ['T',tr('温度 T','Temperature T'),'K',1],
      ['omega',tr('相互作用 Ω','Interaction Ω'),'kJ/mol',.1]]){
      const scale=key==='omega'?1000:1;
      const [min,max]=bounds[key].map(n=>n/scale);
      const field=numeric({key,name,units,min,max,step,value:model[key]/scale,
        onInput:n=>set({[key]:n*scale},key)});
      controls[key]=field;
      rail.append(field.root);
    }
    const round=x=>Math.round(x*1000)/1000;
    const left=plot(tr('混合自由能','Mixing free energy'),x=>set({x:round(x)}));
    const right=plot(tr('温度与成分','Temperature and composition'),(x,y)=>
      set({x:round(x),T:Math.max(350,Math.min(2000,Math.round(y)))}));
    diagrams.append(left.root,right.root);
    const help=el('small',pair('拖动左图改变成分，右图还可改变温度。键盘可用上方数值框与滑块。圆点是当前均匀态，方块是共存端点。',
      'Drag on the left for composition or on the right for composition and temperature. The fields and sliders offer the same controls. Circles mark the sample, squares the contacts.'));
    const ideal=button('理想溶液','Ideal',()=>set({omega:0}));
    const regular=button('正规溶液','Regular',()=>set({omega:24000}));
    const keep=button('保存对照','Keep reference',()=>{stored.pin(model);comparisonText()});
    const drop=button('清除对照','Clear reference',()=>{stored.clear();comparisonText()});
    button('复位','Reset',()=>set(initial));
    const download=button('下载曲线','Download CSV',()=>{
      const {T,omega,x}=model;
      const table=['xB_mol_per_mol,T_K,Omega_J_per_mol,Gmix_J_per_mol,Geq_J_per_mol,binodal_K,spinodal_K'];
      for(const u of [...new Set([...grid,x])].sort((a,b)=>a-b)){
        const r=equilibrium({x:u,T,omega}),b=boundaries(u,omega);
        table.push([u,T,omega,r.curve.G,r.G,b?.binodal,b?.spinodal].join(','));
      }
      saveFile('regular-solution-model.csv',table.join('\r\n'),'text/csv');
    });
    function validate(){
      keep.disabled=download.disabled=!!rail.querySelector('[aria-invalid=true]');
    }
    rail.addEventListener('input',validate);
    const study=el('details');
    study.append(el('summary',tr('由一条公切线构造相图','Build the diagram from the common tangent')),
      el('p',formula,'td-equation'),
      el('p',pair('同一晶格上 A 与 B 随机占位。纯组元同温同压分别作零点，x 为 B 的摩尔分数，R = 8.314462618… J/(mol·K)。Ω 是每摩尔的能量参数。端点按 x ln x → 0 取极限。',
        'A and B mix randomly on one lattice. Each pure component at the same T and p is its reference. x is the mole fraction of B. R = 8.314462618… J/(mol·K), and Ω is energy per mole. Use x ln x → 0 at the endpoint.')),
      el('p',pair('若两相能量连线低于均匀态，体系可以降低自由能。平衡时两端切线斜率相等，在 x=0 和 1 的截距分别给出 A、B 相对化学势。还须整条线不高于任意候选均匀态。',
        'Two phases can lower the energy when their chord lies below the uniform state. At equilibrium their tangents coincide. The intercepts at zero and one give relative chemical potentials of A and B. No competing homogeneous state may lie below the line.')),
      el('p','G′ = RT ln[x/(1−x)] + Ω(1−2x)　·　G″ = RT/[x(1−x)] − 2Ω','td-equation'),
      el('p',pair('本例关于 x=½ 对称。低于临界温度时，水平公切线连接两个等深极小值。中央驻点为极大值，不能充当稳定切点。令 G″=0 得旋节线，变号处决定微小起伏的代价。临界点满足 G″=G‴=0。',
        'Below the critical temperature the two equal minima share a horizontal tangent by symmetry. The central maximum fails the global test. G″=0 gives the spinodal. The curvature sets the cost of infinitesimal fluctuations. At criticality both G″ and G‴ vanish.')),
      el('p',pair('试一试。先在 900 K、Ω = 24 kJ/mol 下从 x=0.1 走到 0.3。保持成分再升至 1600 K。最后令 Ω=0，解释为什么两相区消失。',
        'At 900 K and Ω = 24 kJ/mol move from x=0.1 to 0.3. Keep the composition and raise T to 1600 K. Then set Ω to zero and explain why the gap disappears.')),
      chapterLink('atlas-3/model-lever','试算杠杆定律','Practise the lever rule'),' · ',
      chapterLink('phase-diagram','对照 Fe–Fe₃C 教学图','Compare the Fe–Fe₃C diagram'));
    study.open=!!active;
    study.ontoggle=()=>active=study.open;
    pane.append(rail,summary,diagrams,help,mix,bar,compare,report,study,details);
    host.replaceChildren(pane);
    let lastOmega,lastT;
    function comparisonText(){
      const a=stored.read();
      drop.hidden=!a;
      if(!a){compare.replaceChildren();return}
      const item=(value,prefix)=>{
        const r=equilibrium(value);
        return el('p',prefix+' · '+r.T+' K · x = '+r.x+' · Ω = '+fmt(r.omega/1000)+' kJ/mol · '+
          tr('相数','Phases')+' '+r.phases.length+' · '+tr('分相降能','Energy reduction')+' '+energy(r.benefit));
      };
      compare.replaceChildren(item(a,tr('对照','Reference')),item(model,tr('当前','Current')));
    }
    function refresh(){
      const r=equilibrium(model),{x,T,omega,gap:g,curve:c}=r;
      validate();
      ideal.setAttribute('aria-pressed',String(!omega));
      regular.setAttribute('aria-pressed',String(omega===24000));
      summary.replaceChildren(el('strong',r.phases.length===2?tr('两相平衡','Two phases'):tr('单相平衡','One phase')),
        el('span',pair(...states[r.regime])));
      const ticks=[0,.25,.5,.75,1],xlabel='xB · mol/mol';
      const kg=y=>unit(y,'J/mol','kJ/mol');
      const sample=u=>kg(freeEnergy(u,T,omega));
      if(omega!==lastOmega||T!==lastT){
        const data=[...grid,...(g.contacts??[])].sort((a,b)=>a-b).map(u=>[u,sample(u)]),ys=data.map(v=>v[1]);
        const a=Math.floor(Math.min(...ys)*2)/2,b=Math.max(.5,Math.ceil(Math.max(...ys)*2)/2);
        const series=[{name:tr('均匀态','Homogeneous'),data}];
        if(g.contacts)series.push({name:tr('公切线','Tangent'),style:'aux',data:g.contacts.map(u=>[u,kg(g.G)])});
        left.draw({x:[0,1],y:[a,b],xticks:ticks,yticks:[a,(a+b)/2,b],xlabel,ylabel:'ΔGₘ · kJ/mol',series,
          preview:u=>'x = '+fmt(u)+' · Ghom = '+fmt(sample(u))+
            ' · Geq = '+fmt(kg(equilibrium({x:u,T,omega}).G))+' kJ/mol'});
      }
      if(omega!==lastOmega){
        const series=[];
        if(omega>0)for(const [k,name,style] of [['binodal',tr('双节线','Binodal'),'main'],['spinodal',tr('旋节线','Spinodal'),'aux']]){
          const curve=grid.map(u=>[u,boundaries(u,omega)[k]]);
          series.push({name,style,data:curve});
        }
        right.draw({x:[0,1],y:[0,2000],xticks:ticks,yticks:[0,500,1000,1500,2000],xlabel,ylabel:'T · K',series,
          preview:(u,v,hit)=>{
            const y=boundaries(u,omega);
            return 'x = '+fmt(u)+' · T = '+Math.round(v)+' K'+(hit&&y?
              ' · Tbin = '+fmt(y.binodal,1)+' K · Tspin = '+fmt(y.spinodal,1)+' K':'')+
              (v<350?' · '+tr('操作下限 350 K','Control minimum 350 K'):'');
          }});
      }
      lastT=T;lastOmega=omega;
      left.mark(x,kg(c.G),g.contacts?.map(u=>[u,kg(g.G)]));
      right.mark(x,T,g.contacts?.map(u=>[u,T]));
      const band=el('div',null,'td-band'),fractions=el('div',null,'td-fractions');
      band.setAttribute('aria-hidden','true');
      r.phases.forEach((phase,i)=>{
        const strip=el('div');strip.style.width=(100*phase.mole)+'%';band.append(strip);
        fractions.append(el('div',(i?'Ⅱ':'Ⅰ')+' · xB = '+fmt(phase.x,5)+' · '+
          tr('摩尔份额','Mole share')+' '+percent(phase.mole)+' · '+tr('质量份额','Mass share')+' '+percent(phase.weight)));
      });
      mix.replaceChildren(band,fractions,el('small',pair('分带按摩尔份额绘制。示意组织，不表示体积分数或晶粒形貌。假设 A、B 分别为 40、80 g/mol。',
        'Bands show mole shares, not volume or actual grain shapes. Assumed molar masses are 40 and 80 g/mol for A and B.')));
      const critical=g.tc?'Tc = '+fmt(g.tc,2)+' K':tr('无正临界温度','No positive critical temperature');
      const contacts=g.contacts?tr('切点','Contacts')+' '+g.contacts.map(u=>fmt(u,5)).join(' · ')+'　'+
        tr('拐点','Inflections')+' '+g.spinodal.map(u=>fmt(u,5)).join(' · '):tr('当前等温线无分离切点','No distinct contacts at this temperature');
      report.replaceChildren(el('p',critical+'　'+contacts),
        el('p',tr('均匀态','Uniform')+' '+energy(c.G)+'　'+tr('平衡','Equilibrium')+' '+energy(r.G)+'　'+tr('降能','Reduction')+' '+energy(r.benefit)),
        el('p','ΔμA = '+energy(r.muA)+'　ΔμB = '+energy(r.muB)+'　G″ = '+(Number.isFinite(c.curvature)?energy(c.curvature):'+∞')),
        el('small',pair('Ghom 为均匀态，Geq 为平衡态。Tbin、Tspin 对应双节线和旋节线。化学势用平衡切线。G″ 取自均匀曲线。虚构体系，不能预测钢中相变。',
          'Ghom and Geq denote uniform and equilibrium energies. Tbin and Tspin mark binodal and spinodal limits. Chemical potentials use the equilibrium tangent. G″ refers to the homogeneous curve. This fictitious system cannot predict steel transformations.')));
      const explanation=explain({level:2,formula:formula+'\nTc = Ω/(2R)　·　fⅡ = (x−xⅠ)/(xⅡ−xⅠ)',
        inputs:'xB = '+x+' · '+T+' K · Ω = '+omega+' J/mol · wB = '+percent(r.wB),
        scope:pair('定压、对称、常数 Ω。杠杆式仅在两相之间使用。无弹性、动力学或磁性项。',
          'Fixed pressure, symmetric constant Ω. Apply the lever rule only between contacts. Elastic, kinetic and magnetic effects are omitted.'),
        source:'MIT 3.012 · Lecture 19, pp. 11–14',href:route,
        validation:pair('用平衡条件、独立数值解及守恒检查。未用材料实测数据标定。','Checked against equilibrium conditions, independent numerical solutions and balances. No material calibration.'),
        repeat:pair('记录三个输入，从复位状态重新输入并下载曲线。','Record the three inputs, reset, re-enter and download the curves.')});
      explanation.open=!!details.firstChild?.open;
      details.replaceChildren(explanation);
      comparisonText();
    }
    refresh();
    cleanup=()=>{left.dispose();right.dispose()};
  }
  render();
  document.addEventListener('pearlite-language',render);
  const dispose=()=>{cleanup();document.removeEventListener('pearlite-language',render)};
  dispose.snapshot=()=>({inputs:{...model},reference:stored.read()});
  return dispose;
}
