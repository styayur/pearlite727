import {engineeringClaims} from './tech-confidence.js';
import observations from './tech-evidence.json' with {type:'json'};
import {el,row,note,table,fmt,fold,link,choose,svg,btn} from './tech-ui.js';
import {experiments} from './evidence.js';
export function externalTransfer(){
  const {slope,intercept,constant}=experiments().thermal.line;
  const strain=K=>-295.54+K*(-.39811+K*(.0092683+K*(-2.0261e-5+1.7127e-8*K)));
  return Array.from({length:9},(_,i)=>{
    const a=100+20*i;
    return {K:a+10,predicted:intercept+(a+10-273.15)*slope,baseline:constant,observed:(strain(a+20)-strain(a))/2};
  });
}
export function mountEvidence(root,{t,download}){
  const {milling:m,expansion:e}=observations;
  const rating=fold(root,t('工坊模型的适用范围','Workshop model evidence'));
  note(rating,t('L0 示意，L1 趋势，L2 有条件的理论计算。变量或系数可能来自用户输入。','L0 illustration, L1 trend, L2 conditional theory. Parameters may be user inputs.'));
  const add=table(rating,[t('读数','Output'),t('级别','Level'),t('依据','Basis')]);
  for(const c of engineeringClaims)add(t(c.zh,c.en),'L'+c.level,c.formula);
  btn(row(rating),'confidence',t('导出评级和文档出处','Export ratings and references'),()=>download('techne-models.json',JSON.stringify(engineeringClaims,null,2),'application/json'));
  const host=fold(root,t('NASA 铣削磨损 · 16 组','NASA milling wear · 16 cases'));
  link(host,'Goebel & Agogino · NASA Ames / UC Berkeley',m.source);
  note(host,t('实测汇总。167 次试验中记录了 146 次 VB。各组停止条件与观测频率不同。','Observed flank wear on 146 of 167 runs. Stopping times and measurement schedules differ.'));
  const display=el(host,'div');
  const list=table(display,[t('组','Case'),'DOC mm','mm/r','n',t('VB 均值 mm','Mean VB mm'),t('峰值 mm','Peak mm')]);
  for(const c of m.cases)list(c.case+' · '+(c.material===1?t('铸铁','Cast iron'):t('钢','Steel')),c.depth,c.feed,c.valid+'/'+c.n,fmt(c.mean),fmt(c.peak));
  el(host,'p',t('原说明给出 200 m/min，但按刀径 70 mm 与 826 r/min 复算为 181.65 m/min。保留分歧，不据此校准工坊。','The source states 200 m/min. A 70 mm cutter at 826 rpm gives 181.65 m/min. This discrepancy precludes calibration.'),'tech-risk');
  const n=fold(root,t('低温外推失败 · 304 不锈钢','Failed transfer · 304 stainless steel'));
  link(n,'NIST · Cryogenic properties',e.source);
  const g=el(n,'div');
  function graph(k){
    g.replaceChildren();
    const s=svg(g,384,218,t('区间平均热膨胀','Interval expansion')),data=externalTransfer();
    const xx=x=>42+(x-100)*1.75,yy=y=>187-y*9.6;
    for(const a of [0,5,10,15]){
      s('path',{d:'M42 '+yy(a)+'H357',stroke:'#c3cec6'});
      s('text',{x:13,y:yy(a)+4,fill:'#294d41','font-size':12},a);
    }
    for(const x of [100,140,180,220,260])s('text',{x:xx(x)-8,y:205,fill:'#294d41','font-size':12},x);
    s('text',{x:355,y:205,fill:'#294d41','font-size':12},'K');
    s('text',{x:42,y:16,fill:'#294d41','font-size':12},'µm / (m·K)');
    s('polyline',{points:data.map(p=>xx(p.K)+','+yy(p[k])).join(' '),stroke:'#a44926','stroke-width':2,fill:'none'});
    for(const p of data)s('circle',{cx:xx(p.K),cy:yy(p.observed),r:3.5,fill:'#175442'});
    const q=k==='predicted'?e.linear:e.baseline;
    note(g,t('点为 NIST 参考拟合的区间差分，线为所选预测。','Dots show NIST interval differences. Line shows the selected prediction.')+' MAE '+fmt(q.mae)+' · RMSE '+fmt(q.rmse));
  }
  const model=choose(n,t('比较','Compare'),'validation',[['predicted',t('原线性模型','Linear fit')],['baseline',t('训练均值','Training mean')]],'predicted',graph);
  n.insertBefore(model.parentElement,g);graph('predicted');
  note(n,t('100–280 K 的九段都超出训练域。线性模型两项误差均高于均值基线。曲线不是独立试样实测。','All nine intervals lie outside the fit domain. Both errors exceed the mean baseline. Reference fits cannot stand in for independent specimens.'));
  btn(row(n),'observations',t('导出数据与来源','Export results and sources'),()=>download('transfer.json',JSON.stringify(observations,null,2),'application/json'));
}
