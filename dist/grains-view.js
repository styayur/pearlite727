import {side,createGrains,nucleus} from './grains.js';
import {properties,strengthDefaults} from './grains-properties.js';
import {el,button,choice,readout,details,range,table,csv,session,surface,player,next,evidence,tr} from './microstructure-ui.js';
import {fmt,confidence} from './lab-ui.js';
import {curvePlot} from './microstructure-plot.js';

const initial=()=>({kind:'solidify',seed:727,sites:8,seeds:45,stored:4,step:9,
  under:120,surfaceEnergy:.2,embryo:4,selected:null,...strengthDefaults});
const pct=v=>fmt(v*100,2)+'%';
const diameter=a=>2*Math.sqrt(a/Math.PI);
const maxSteps={solidify:68,recrystallize:180,coarsen:300};
const palette=['#d9bb82','#8eb5a0','#cf977e','#a4b6bf','#bdc171','#79a9ae','#c99b99','#b2bfad',
  '#99b9d2','#dab77a','#90aebb','#b7a1a2','#7fb693','#c7b590','#8db1c6','#d9b39e'];

function paintField(ctx,w,h,model,stats,s){
  if(!model)return;
  const n=side,d=Math.min(w,h)/n,left=(w-d*n)/2,top=(h-d*n)/2;
  const ratio=ctx.getTransform().a;
  const pixel=v=>Math.round(v*ratio)/ratio;
  ctx.translate(pixel(left),pixel(top));
  const active=stats.seen[s.selected]||0;
  const coord=i=>pixel(i*d);
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),label=model.labels[i],group=stats.seen[i];
    if(!label)continue;
    const x0=coord(x),y0=coord(y),x1=coord(x+1),y1=coord(y+1);
    ctx.fillStyle=palette[Math.abs(label*7)%palette.length];
    ctx.fillRect(x0,y0,x1-x0,y1-y0);
    if(label>0&&s.kind==='recrystallize'&&(x+y)%3===0){
      ctx.fillStyle='#324e5344';ctx.fillRect(x0,y0,x1-x0,y1-y0);
    }
    if(group===active){
      ctx.fillStyle='#2857474a';ctx.fillRect(x0,y0,x1-x0,y1-y0);
    }
  }
  // Draw boundaries after fills. A white outline survives greyscale printing.
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),a=stats.seen[i],u=stats.seen[i+(x===n-1?1-n:1)],
      v=stats.seen[i+(y===n-1?n-n*n:n)];
    const x0=coord(x),y0=coord(y),x1=coord(x+1),y1=coord(y+1);
    if(a!==u){
      const pick=active&&(a===active||u===active);
      ctx.fillStyle=pick?'#fff':'#36534e';ctx.fillRect(x1-1,y0,pick?2:1,y1-y0);
    }
    if(a!==v){
      const pick=active&&(a===active||v===active);
      ctx.fillStyle=pick?'#fff':'#36534e';ctx.fillRect(x0,y1-1,x1-x0,pick?2:1);
    }
  }
  if(active){
    const x=(s.selected%n+.5)*d,y=(Math.floor(s.selected/n)+.5)*d;
    ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.stroke();
    ctx.strokeStyle='#103d35';ctx.lineWidth=2;ctx.stroke();
  }
}

export function mount(host,{snapshot}={}){
  const s=snapshot?structuredClone(snapshot):initial();
  return session(host,s,render=>{
    const front=s.kind==='solidify',rx=s.kind==='recrystallize';
    const head=el(host,'div','','ms-tools');
    choice(head,'kind',['solidify','coarsen','recrystallize'],s.kind,id=>{
      s.kind=id;s.step=id==='solidify'?9:0;s.selected=null;render();
    });
    button(head,'grainReset',()=>{Object.assign(s,initial());render()});
    let model,stats,animation,barrier,trial,resetPanel;
    const layout=el(host,'div','','ms-layout');
    const left=el(layout,'div'),right=el(layout,'div');
    const pane=el(left,'div','','ms-poly');
    const field=surface(pane,'grainImage',(ctx,w,h)=>paintField(ctx,w,h,model,stats,s));
    const actions=el(left,'div','','ms-bar');
    const counter=el(actions,'strong','','ms-mono');
    const pick=el(left,'div','','ms-info');
    const key=el(left,'p',tr('grainLegend',false),'ms-guide');
    if(rx||front)key.textContent+=' '+tr(rx?'oldLegend':'liquidLegend',false);
    const values=el(left,'dl','','ms-readings');
    const count=readout(values,'grainsCount'),mean=readout(values,'diameter');
    const phase=readout(values,front?'front':rx?'renewed':'bonds');
    const move=readout(values,front?'moves':'energy');
    const sliders=el(right,'div','','ms-pair');
    const param=(key,min,max,step,unit='',name=key)=>range(sliders,key,s[name],min,max,step,unit,v=>{
      s[name]=v;animation?.pause();s.selected=null;reset(front?9:0);
    });
    let limits,critical,energy,trialRadius;
    if(front){
      param('under',0,300,1,'K');param('surfaceEnergy',.05,.55,.01,'J/m²');
      trialRadius=param('embryo',.1,10,.1,'nm');
      const output=el(right,'dl','','ms-readings');
      critical=readout(output,'critical');energy=readout(output,'barrierG');
      limits=el(right,'div','','ms-info');
    }else if(rx){
      param('sites',1,32,1);
      param('stored',0,8,1);
    }
    param(front?'seeds':'grainSeeds',1,120,1,'','seeds');param('seed',1,9999,1);
    el(right,'p',tr('resetExplain',false),'ms-guide');
    el(right,'p',tr('simUnit',false),'ms-guide');
    right.append(confidence(1));
    const algorithm=details(host,'grainPanel');
    for(const name of ['grainHint',front?'frontRule':'potts',...(rx?['rxRule']:[]),'sizeRule'])
      el(algorithm,'p',tr(name,false),'ms-guide');
    const modelProof=evidence(algorithm,front?'front':rx?'recrystallization':'coarsening',tr('simUnit',false),tr('sizeRule',false));
    modelProof.bindReadings(count,mean,phase,move);
    const records=details(host,'grainTable');
    const heading=['#','A / cell²','d / cell'];
    const rows=()=>stats.areas.slice(1).map((a,i)=>[i+1,a,fmt(diameter(a),5)]);
    button(records,'csv',()=>csv('grains-'+s.kind,[['mode','step','seed','count','nuclei','stored','under_K','gamma_J_m2','embryo_nm',...heading],
      ...rows().map(row=>[s.kind,s.step,s.seed,s.seeds,rx?s.sites:'',rx?s.stored:'',front?s.under:'',front?s.surfaceEnergy:'',front?s.embryo:'',...row])]));
    const areaList=el(records,'div','','ms-table');
    function showRows(){areaList.replaceChildren();table(areaList,heading,rows())}
    records.ontoggle=()=>{if(records.open)showRows()};
    if(front){
      const work=el(host,'section','','ms-mechanism');
      el(work,'h3',tr('nucleation',false));
      const halves=el(work,'div','','ms-pair');
      const plot=el(halves,'div'),notes=el(halves,'div');
      let curve=[];
      trial=curvePlot(plot,'nucleusGraph',i=>{
        s.embryo=Math.max(1,i)/10;trialRadius.set(s.embryo);animation.pause();reset(9);
      },i=>'r = '+fmt(i/10,1)+' nm · ΔG = '+fmt(curve[i][1],3)+' aJ',true);
      el(notes,'p',tr('nucRule',false),'ms-guide');
      notes.append(confidence(2));
      const nucleusProof=evidence(work,'nucleus',tr('nucRule',false),tr('frontRule',false));
      nucleusProof.bindReadings(critical,energy);
      resetPanel=()=>{
        barrier=nucleus(s.under,s.surfaceEnergy);
        const {critical:r,barrier:g}=barrier;
        const ok=r!=null&&s.embryo*1e-9>r;
        limits.textContent=tr(!r?'noDelta':ok?'growing':'unstable',false);
        limits.className=ok?'ms-info':'ms-warning';
        critical.textContent=r?fmt(r*1e9,3)+' nm':'—';
        energy.textContent=g?fmt(g*1e18,3)+' aJ':'—';
        curve=Array.from({length:101},(_,i)=>[i/10,barrier.energy(i*1e-10)*1e18]);
        const ys=curve.map(p=>p[1]);
        trial.set({xMax:10,yMin:Math.min(...ys),yMax:Math.max(...ys),
          xTitle:'r / nm',yTitle:'ΔG / aJ',lines:[{points:curve,index:0}],last:100,cursor:Math.round(10*s.embryo),
          guide:r&&r*1e9<10?[r*1e9,g*1e18]:null});
        nucleusProof.current('ΔT = '+s.under+' K · γ = '+s.surfaceEnergy+' J/m² · r = '+s.embryo+' nm');
        return ok;
      };
    }
    const refreshStrength=properties(host,s,()=>stats?.diameter);
    next(host,'atlas-4/topic-1','crystal','diffusion','validation');
    function selected(){
      const i=stats.seen[s.selected];
      const area=stats.areas[i]??0;
      pick.textContent=!area?tr('pickGrain'):tr('grainProbe')+' '+i+' · A = '+area+' '+tr('cellsUnit')+
        '² · d = '+fmt(diameter(area),2)+' '+tr('cellsUnit');
      field.request();
    }
    function refresh(){
      stats=model.stats();
      if(!stats.seen[s.selected]){
        const center=(side+1)*side/2;
        s.selected=stats.seen[center]?center:stats.cells.reduce((closest,i)=>{
          const r=k=>Math.hypot(k%side-side/2,Math.floor(k/side)-side/2);
          return closest==null||r(i)<r(closest)?i:closest;
        },null);
      }
      selected();
      count.textContent=stats.number;
      mean.textContent=stats.number?fmt(stats.diameter,2)+' '+tr('cellsUnit'):'—';
      phase.textContent=front?pct(stats.filled):rx?pct(stats.renewed):stats.bonds;
      move.textContent=front?stats.moves:stats.energy+' J₀';
      counter.textContent=tr('stepNumber')+' '+s.step;
      modelProof.current(tr('seed')+' '+s.seed+' · N = '+s.seeds+' · n = '+s.step+
        (rx?' · h = '+s.stored+' · '+tr('sites')+' '+s.sites:'')+(front?' · r = '+s.embryo+' nm · ΔT = '+s.under+' K':''));
      refreshStrength();
      if(records.open)showRows();
      animation?.sync();
    }
    function reset(step=0){
      const active=front?resetPanel():true;
      model=createGrains({...s,active});
      s.step=active?step:0;
      for(let i=0;i<s.step;i++)model.advance();
      refresh();
      const disable=front&&!active;
      actions.querySelector('[data-action=play]').disabled=disable;
    }
    field.canvas.onpointerup=e=>{
      if(e.button!==0||!e.isPrimary)return;
      const b=field.canvas.getBoundingClientRect(),k=Math.min(b.width,b.height);
      const x=Math.floor(side*((e.clientX-b.left-b.width/2)/k+.5));
      const y=Math.floor(side*((e.clientY-b.top-b.height/2)/k+.5));
      if(x<0||x>=side||y<0||y>=side||!stats.seen[x+side*y])return;
      s.selected=x+side*y;selected();
    };
    field.canvas.onkeydown=e=>{
      const current=stats.seen[s.selected],n=stats.number;
      const id=({Home:1,End:n,ArrowLeft:current-1,ArrowUp:current-1,ArrowRight:current+1,ArrowDown:current+1})[e.key];
      if(id==null||!n)return;
      s.selected=stats.cells[(id+n-1)%n];selected();
      e.preventDefault();e.stopPropagation();
    };
    animation=player(actions,()=>{model.advance();s.step++;refresh()},()=>reset(),
      ()=>s.step>=maxSteps[s.kind]||front&&stats&&(stats.filled===1||!stats.number),front?240:105);
    reset(s.step);
    return ()=>{animation.dispose();field.dispose();trial?.dispose()};
  });
}
