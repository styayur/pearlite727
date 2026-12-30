import {baseRun,solve,diffusionChecks,audit,length} from './diffusion.js';
import {fmt,confidence} from './lab-ui.js';
import {session,el,button,choice,readout,details,range,table,csv,next,evidence,tr} from './microstructure-ui.js';
import {curvePlot} from './microstructure-plot.js';

const units={wt:'wt% C',flux:'kg/(m²·s)',gradient:'kg/m⁴'};
const start=()=>({run:{...baseRun},probe:.25,metric:'wt',pinned:null});
const sci=x=>x?x.toExponential(3):'0';
function checks(host){
  const group=details(host,'audit');
  const test=audit();
  el(group,'p',tr('auditMethod',false),'ms-guide');
  table(group,['N','Δt / s','cos(πx/L)',tr('slab')],test.grids.map(r=>[r.n,fmt(r.dt),sci(r.error),sci(r.slab)]));
  el(group,'p',tr('timeStudy',false),'ms-guide');
  table(group,['rₘₐₓ','Δt / s',tr('timeError'),tr('allError')],test.times.map(r=>[r.ratio,fmt(r.dt),sci(r.timeError),sci(r.error)]));
  const d=details(host,'observations'),check=diffusionChecks();
  el(d,'p',tr('diffFail',false),'ms-guide');
  el(d,'p',tr('symbolUnit',false),'ms-guide');
  table(d,['K',tr('parentC')+' / wt%',tr('observed'),'A1',tr('residual')],check.rows.map(row=>[
    row.T,row.bulk,fmt(row.reported*1e11),fmt(row.model*1e11),fmt(row.residual*1e11)]));
  table(d,['C / wt%','MAE','RMSE','MAPE'],[check.fit,check.fixed].map((s,i)=>[
    i?'0.50':'0.70 / 0.95',fmt(s.mae*1e11),fmt(s.rmse*1e11),fmt(100*s.relative,1)+'%']));
  el(d,'p',tr('tableWarning',false),'ms-guide');
  return evidence(d,'diffusivity',tr('symbolUnit'),tr('diffFail',false));
}
export function mount(host,{snapshot}={}){
  const state=snapshot?structuredClone(snapshot):start();
  return session(host,state,render=>{
    const p=state.run;
    let result=solve(p);
    const other=state.pinned?solve(state.pinned):null;
    const open=['surface','reservoirs'].includes(p.boundary);
    const top=el(host,'div','','ms-tools');
    choice(top,'boundaryType',['surface','closed','cosine','reservoirs'],p.boundary,v=>{p.boundary=v;render()});
    choice(top,'diffMode',['thermal','manual'],p.mode,v=>{p.mode=v;render()});
    choice(top,'quantity',Object.keys(units),state.metric,v=>{state.metric=v;render()});
    const layout=el(host,'div','','ms-layout');
    const left=el(layout,'div'),right=el(layout,'div');
    const plot=curvePlot(left,'diffCanvas',pin,describe);
    const legend=el(left,'div','','ms-guide');
    const probe=range(left,'face',Math.round(state.probe*p.cells),0,p.cells,1,'',pin);
    const actions=el(left,'div','','ms-bar');
    button(actions,'compare',()=>{state.pinned={...p};render()});
    if(other)button(actions,'erase',()=>{state.pinned=null;render()});
    button(actions,'reset',()=>{Object.assign(state,start());render()});
    const metrics=el(left,'dl','','ms-readings');
    const values={};
    for(const key of ['coefficient','depth','balance','minimum'])values[key]=readout(metrics,key);
    const warning=el(left,'div','','ms-warning');
    const note=el(left,'div','','ms-guide');
    const display=el(right,'div','','ms-info');
    const controls=el(right,'div','','ms-pair');
    function input(parent,key,min,max,step,unit,field=key){
      return range(parent,key,p[field],min,max,step,unit,v=>{
        p[field]=v;
        if(key==='cells'){
          probe.slider.max=probe.field.max=String(v);
          probe.set(Math.round(state.probe*v));
        }
        recalc();
      });
    }
    if(p.mode==='thermal'){
      input(controls,'temperature',1183,1400,1,'K');
      input(controls,'representative',0,1,.01,'wt% C');
    }else input(controls,'dInput',.01,150,.01,'10⁻¹² m²/s','manual');
    input(controls,'hours',0,12,.01,'h');
    input(controls,'initial',0,1,.01,'wt% C');
    input(controls,'cLeft',0,1,.01,'wt% C','surface');
    if(p.boundary==='surface')input(controls,'threshold',0,1,.01,'wt% C');
    if(p.boundary==='reservoirs')input(controls,'right',0,1,.01,'wt% C');
    el(right,'div',tr(p.mode+'Note',false),'ms-guide');
    right.append(confidence(2));
    el(host,'div',tr(p.boundary+'Note',false),'ms-info');
    el(host,'div',tr(open?'external':'sealed',false),'ms-guide');
    const book=el(host,'dl','','ms-readings');
    for(const key of ['total','inlet','outlet'])values[key]=readout(book,key);
    const d=details(host,'numerics');
    const settings=el(d,'div','','ms-pair');
    input(settings,'cells',10,160,2,'');
    input(settings,'ratio',.05,.33,.01,'');
    const detail=el(d,'p','','ms-info');
    for(const key of ['algorithm','gradientHelp','massRule'])el(d,'p',tr(key,false),'ms-guide');
    const samples=details(host,'table');
    const rows=()=>result.faces.map(({x,wt,gradient,flux},i)=>[i,fmt(x*1000,6),fmt(wt,8),sci(gradient),sci(flux)]);
    const header=['i','x / mm','C / wt%','∇c / kg·m⁻⁴','J / kg·m⁻²·s⁻¹'];
    button(samples,'savePair',()=>{
      const fields=['run','boundary','D_m2_s','time_s','initial_wt_pct','left_wt_pct','right_wt_pct',
        'mode','N','T_K','representative_wt_pct','threshold_wt_pct','dt_s','r_max'];
      const data=(run,label)=>{
        const p=run.p;
        return run.faces.map((f,i)=>[label,p.boundary,run.D,run.t,p.initial,p.surface,
          p.boundary==='reservoirs'?p.right:'',p.mode,p.cells,p.mode==='thermal'?p.temperature:'',
          p.mode==='thermal'?p.representative:'',p.boundary==='surface'?p.threshold:'',run.dt,p.ratio,
          i,1000*f.x,f.wt,f.gradient,f.flux]);
      };
      csv('diffusion',[[...fields,...header],...data(result,'current'),...other?data(other,'reference'):[]]);
    });
    const scroll=el(samples,'div','','ms-table');
    function replaceRows(){scroll.replaceChildren();table(scroll,header,rows())}
    samples.ontoggle=()=>{if(samples.open)replaceRows()};
    const diffusivityProof=checks(host);
    const fluxProof=evidence(host,'flux',tr('massRule',false),tr('algorithm',false));
    const depthProof=evidence(host,'depth',tr('surfaceNote',false),tr('auditMethod',false));
    fluxProof.bindReadings(values.minimum,values.balance,values.total,values.inlet,values.outlet);
    if(p.mode==='thermal')diffusivityProof.bindReadings(values.coefficient);
    else fluxProof.bindReadings(values.coefficient);
    if(p.boundary==='surface')depthProof.bindReadings(values.depth);
    next(host,'atlas-2/topic-7','crystal','grains','thermodynamics');
    function describe(i){
      const f=result.faces[i];
      const label='x = '+fmt(f.x*1000,5)+' mm · C = '+fmt(f.wt,5)+' wt%\n'+
        '∂c/∂x = '+sci(f.gradient)+' kg/m⁴ · J = '+sci(f.flux)+' kg/(m²·s)';
      if(!other)return label;
      const j=i*other.n/result.n,k=Math.floor(j),weight=j-k,key=state.metric;
      const ref=other.faces[k][key]*(1-weight)+other.faces[Math.ceil(j)][key]*weight;
      const print=key==='wt'?v=>fmt(v,5):sci;
      return label+'\n'+tr('refProfile')+' · '+print(ref)+' '+units[key]+' · Δ = '+print(f[key]-ref)+' '+units[key]+
        (weight?'\n'+tr('betweenFaces'):'');
    }
    function pin(i){
      state.probe=i/result.n;
      probe.set(i);plot.move(i);
    }
    function refresh(){
      const {D,t,n,dx,dt,r,steps,leftMass,rightMass,initialMass,finalMass,depth,minimum,residual}=result;
      const metric=state.metric;
      const series=run=>run.faces.map(f=>[1000*f.x,f[metric]]);
      const lines=[{points:series(result),index:0}];
      const captions=[tr('present')];
      if(metric==='wt'){
        lines.push({points:Array.from(result.first,(c,i)=>[(i+.5)*dx*1000,c]),index:1});
        captions.push(tr('baseLine'));
      }
      if(other){lines.push({points:series(other),index:2});captions.push(tr('compareLine'))}
      const guide=metric==='wt'&&depth?.metres!=null&&!depth.reason&&t>0?[depth.metres*1000,p.threshold]:null;
      if(guide)captions.push('▪ '+tr('depth')+' '+fmt(guide[0],3)+' mm');
      const ys=lines.flatMap(line=>line.points.map(p=>p[1]));
      const yMin=Math.min(0,...ys);
      const yMax=metric==='wt'?1:Math.max(0,...ys);
      plot.set({xMax:length*1000,yMin,yMax:yMin===yMax?1:yMax,
        xTitle:'x / mm',yTitle:tr(metric)+' · '+units[metric],lines,
        guide,last:n,cursor:Math.round(state.probe*n)});
      legend.textContent=captions.join(' · ')+'\n'+tr('hintProbe',false);
      note.textContent=other?tr('reference')+' · '+tr(other.p.boundary)+' · '+(other.p.mode==='thermal'?other.p.temperature+' K · ':'')+other.p.hours+' h · D = '+sci(other.D)+' m²/s':'';
      values.coefficient.textContent=sci(D)+' m²/s';
      display.textContent='D = '+sci(D)+' m²/s · '+tr('sheet');
      values.depth.textContent=depth?.metres!=null?(depth.reason?'≥ ':'')+fmt(depth.metres*1000,4)+' mm':'—';
      values.minimum.textContent=fmt(minimum,5)+' wt%';
      const perArea=x=>sci(x)+' kg/m²';
      values.balance.textContent=perArea(residual);
      values.total.textContent=perArea(finalMass-initialMass);
      values.inlet.textContent=perArea(leftMass);values.outlet.textContent=perArea(rightMass);
      const flags=[];
      if(depth?.reason)flags.push(tr(depth.reason,false));
      if(!t&&open)flags.push(tr('t0',false));
      if(t>0&&Math.sqrt(D*t)<2*dx)flags.push(tr('shallow',false));
      warning.textContent=flags.join('\n');
      detail.textContent='Δx = '+fmt(dx*1e6,3)+' µm · Δt = '+fmt(dt,5)+' s · r = '+fmt(r,5)+' · n = '+steps+
        '\nm₀ = '+perArea(initialMass)+' · m = '+perArea(finalMass)+(result.powered?'\n'+tr('propagate',false):'');
      const run=[tr(p.boundary),'C₀ = '+p.initial+' wt%','Cₗ = '+p.surface+' wt%',
        ...(p.boundary==='reservoirs'?['Cᵣ = '+p.right+' wt%']:[]),'t = '+t+' s',
        'D = '+sci(D)+' m²/s','N = '+n,'r = '+fmt(r,5)].join(' · ');
      fluxProof.current(run);
      depthProof.current(depth?run+' · C* = '+p.threshold+' wt%':tr(p.boundary+'Note',false));
      diffusivityProof.current(p.mode==='thermal'?'T = '+p.temperature+' K · C* = '+p.representative+' wt%':tr('noManual'));
      if(samples.open)replaceRows();
    }
    function recalc(){result=solve(p);refresh()}
    refresh();
    return plot.dispose;
  });
}
