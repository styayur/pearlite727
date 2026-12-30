import {stockMass} from './contact.js';
import {optionsFor} from './processing.js';
import {casting} from './lab-formulas.js';
import {seeded} from './metrology.js';
import {evaluateFeature} from './geometry-model.js';
import {heat,temper,torsion,coupon,inspect,thermalGap,sliding} from './engineering-models.js';

import {version,legacyVersion,steelPart,validate} from './engineering-input.js';
export {version,controls,plans,defaults,validate,sourceEligible} from './engineering-input.js';

const materialCost={medium:3,low:2,high:4,bronze:5,grey:1,ductile:3,custom:4,source:0};
const processCost={forge:[3,2],form:[2,2],cast:[3,5],age:[1,5],heat:[4,3],temper:[1,2],
  rough:[2,1],hob:[4,3],grind:[5,4],finishTurn:[3,2],fastTurn:[1,1],inspect:[1,1],assemble:[1,1],service:[1,2]};
export function objectives(cost,time,weight){
  return (weight*cost+(100-weight)*time)/100;
}
function blank(id,p,item){
  const from=p.material==='source';
  const carbon=from?item.recipe.carbon:({medium:.45,low:.18,high:.9,custom:p.carbon})[p.material]??null;
  const condition=from?item.thermal.structure:p.condition;
  return {material:p.material,carbon,source:from?item.id:null,
    ...(from?{massG:stockMass(item),sizeCm:item.size.slice(),temperatureC:item.thermal.temperature,
      sourceStructure:item.thermal.structure,sourceSeed:item.seed}:{}),
    structure:['martensite','tempered'].includes(condition)?condition:steelPart(id)?'asReceived':p.material,
    cold:from?item.thermal.coldWork:condition==='coldDrawn'?.3:0,
    surface:'plain',grains:'originalGrain',caseLeft:0,carbonSkin:null,temperT:null,formed:false,rough:false,
    teeth:false,finished:false,inspected:false,assembled:false,served:false,stress:0,
    cost:materialCost[p.material],time:0};
}
function movable(state){
  const next={...state,inspected:false,assembled:false,served:false};
  for(const key of ['reading','holeReading','uncertainty','indicated','conforming','coldGap','hotGap','alphaD','tau',
      'localTau','pitch','toothForce','mu','velocity','friction','power','drift'])delete next[key];
  return next;
}
function within(x,mid,band){return Math.abs(x-mid)<=band+1e-8}

// The workpiece copy contributes recipe, structure and cold work. Geometry of
// the practice drawing and the two coupon tests is specified independently.
// Replay recomputes each prefix from inputs. A rejected operation leaves its
// entering state untouched. A later machining step invalidates inspection.
export function simulate(id,p,item=null,model=version){
  if(model!==version&&model!==legacyVersion)throw RangeError('model');
  const specs=validate(id,p,item);
  const base=id==='base',shaft=id==='shaft',gear=id==='gear',bearing=id==='bearing';
  const initial=blank(id,p,item),steps=[],operations=[],issues=new Set(),facts=new Set();
  let s={...initial};
  const trial=coupon(p);
  const rng=seeded(p.seed);
  const thermal=[[0,20]];
  const problems=new Set();
  const results={...trial.results};
  const irregularity=()=>2*rng()-1;
  const note=key=>facts.add(key);
  function warn(key,...ids){problems.add(key);ids.forEach(x=>issues.add(x))}
  function operation(op){
    let next=movable(s);
    let evidence=[],reason=null;
    const reject=why=>({state:s,reason:why,evidence:[]});
    if(op==='cast'){
      if(s.formed)return reject('alreadyFormed');
      const cavity=p.basic*p.length*p.length/2000;
      const {need,value}=casting({cavity,feed:p.feed,shrink:p.shrink});
      Object.assign(next,{formed:true,structure:'asCast',voidVolume:value,need,cavity,stress:p.gradient});
      evidence.push('castingVolume');
      if(p.gradient>=7)evidence.push('segregation');
      if(value>1e-8)evidence.push('shrinkage');
    }else if(op==='forge'||op==='form'){
      if(s.formed)return reject('alreadyFormed');
      next.formed=true;
      if(op==='forge'){
        next.cold=Math.min(1,s.cold+.12*p.effort);
        evidence.push('deform');
      }else evidence.push('blankTurn');
    }else if(!s.formed)return reject('needBlank');
    else if(op==='heat'){
      const result=heat(next,p);
      next=result.next;evidence=result.facts;
      const quench=['carburise','harden','induction'].includes(p.cycle);
      if(next.peakGamma===1&&p.hold>=2)next.stress=quench?6:1;
      // Partial or indeterminate austenitisation retains the previous structure
      // for illustration only. It cannot prove a successful heating operation.
      else if(model!==legacyVersion)warn('unresolvedHeating');
      if(s.finished&&p.hold&&quench){
        next.finished=false;
        evidence.push('reinspect');
      }
      if(p.hold&&quench&&s.carbon>.7)evidence.push('quenchRisk');
      evidence.push(...(s.teeth&&p.cycle==='carburise'?['diffuseTeeth']:[]));
      thermal.push([thermal.at(-1)[0]+2,p.peakT],[thermal.at(-1)[0]+2+p.hold,p.peakT]);
      if(p.cycle==='austemper')thermal.push([thermal.at(-1)[0]+1,400],[thermal.at(-1)[0]+6,400]);
      thermal.push([thermal.at(-1)[0]+(quench?1:p.cycle==='anneal'?9:3),20]);
    }else if(op==='temper'){
      next=temper(next,p.temperT);
      if(!next)return reject('needMartensite');
      next.stress=Math.max(0,s.stress-(p.temperT>=400?5:3));
      evidence.push('precipitation',p.temperT>=400?'highTemper':'lowTemper');
      const time=thermal.at(-1)[0];
      thermal.push([time+2,p.temperT],[time+5,p.temperT],[time+8,20]);
    }else if(op==='age'){
      next.stress=s.stress*(1-p.relief/100);
      if(s.finished)next.finished=false;
      evidence.push('stressRelief');
    }else if(op==='rough'){
      if(s.rough)return reject('alreadyRough');
      next.rough=true;
      next.outer=p.basic+.3;
      next.bore=p.basic-.3;
      next.stress=Math.min(10,s.stress+1);
      if(s.surface!=='plain')Object.assign(next,{caseLeft:0,surface:'plain',carbonSkin:null});
      evidence.push('allowance');
    }else if(!s.rough)return reject('needRough');
    else if(op==='hob'){
      if(s.teeth)return reject('alreadyHobbed');
      next.teeth=true;
      if(s.surface!=='plain'){
        Object.assign(next,{caseLeft:0,surface:'plain',carbonSkin:null});
        evidence.push('cutThrough');
      }
      evidence.push('profile');
    }else if(op==='finish'){
      if(gear&&!s.teeth)return reject('needHob');
      if(s.finished)return reject('alreadyFinished');
      const hard=s.surface!=='plain'||['martensite','tempered'].includes(s.structure);
      const amplitude={grind:1,finishTurn:4,fastTurn:12}[p.method];
      const spread=amplitude*(hard&&p.method!=='grind'?1.6:1)*(1+s.cold);
      const offset=p.bias+spread*irregularity();
      const hole=base?null:p.boreBias+spread*irregularity();
      Object.assign(next,{finished:true,offset,hole,outer:p.basic+offset/1000,bore:base?null:p.basic+hole/1000,
        spread,finish:p.method});
      if(base){
        const bow=s.stress+amplitude/2;
        const {required}=evaluateFeature({kind:'flat',a:bow,b:0,tolerance:p.flatLimit});
        next.flatness=required;
      }
      if(s.surface!=='plain'){
        const removed=gear?p.trim:Math.max(0,(s.outer-next.outer)/2);
        next.caseLeft=Math.max(0,s.caseLeft-removed);
        if(next.caseLeft<1e-8){
          Object.assign(next,{caseLeft:0,surface:'plain',carbonSkin:null});
          evidence.push('cutThrough');
        }
      }
      evidence.push(hard&&p.method!=='grind'?'hardCut':'finishSize');
    }else if(!s.finished)return reject('needFinish');
    else if(op==='inspect'){
      const gauge=inspect(s.outer,p.tool,p.zero);
      const holeReading=base?null:inspect(s.bore,p.tool,p.zero).reading;
      const inBand=d=>within((d-p.basic)*1000,0,p.limit);
      const indicated=inBand(gauge.reading)&&(base?s.flatness<=p.flatLimit:inBand(holeReading));
      const conforming=inBand(s.outer)&&(base?s.flatness<=p.flatLimit:inBand(s.bore));
      Object.assign(next,{inspected:true,...gauge,holeReading,indicated,conforming});
      evidence.push(indicated?'readingPass':'readingFail');
      if(conforming!==indicated)evidence.push('falseDecision');
    }else if(!s.inspected)return reject('needInspect');
    else if(op==='assemble'){
      next={...s,assembled:true,served:false};
      if(s.assembled)return reject('alreadyJoined');
      if(base)evidence.push('bolted');
      else{
        const alphaD=bearing?({bronze:18,grey:11,medium:12})[p.material]:12;
        const gap=thermalGap(s.bore,s.outer,alphaD,12,p.riseBore,p.riseShaft);
        Object.assign(next,gap,{alphaD});
        evidence.push(gap.coldGap>0?'runningFit':'pressFit');
      }
    }else if(!s.assembled)return reject('needJoin');
    else if(op==='service'){
      next={...s,served:true};
      if(shaft){
        Object.assign(next,torsion(p.torque,s.outer,p.kt));
        evidence.push('stressRiser');
      }else if(gear){
        next.pitch=p.teeth*p.module;
        next.toothForce=2000*p.torque/next.pitch;
        evidence.push('toothContact');
      }else if(bearing&&Math.min(s.hotGap,s.coldGap)>0){
        const mu={film:.005,mixed:.05,dry:.25}[p.lubrication];
        Object.assign(next,{mu},sliding(s.outer,p.rpm,p.radialLoad,mu));
        evidence.push('slide');
      }else if(bearing){
        evidence.push('seized');
      }else{
        next.drift=s.flatness+s.stress*(1+p.clampLoad/5000);
        evidence.push('bow');
      }
    }
    const charge=op==='finish'?p.method:op;
    const [cost,time]=processCost[charge];
    next.cost+=cost;next.time+=time;
    if(op==='heat')next.time+=p.hold;
    if(op==='age')next.time+=p.relief/20;
    if(op==='inspect'&&p.tool==='cmm')next.cost+=2;
    return {state:next,reason,evidence};
  }
  for(const op of p.route){
    const step=operation(op);
    steps.push({op,...step});
    if(step.reason){warn(step.reason);continue}
    s=step.state;
    step.evidence.forEach(note);
    if(s.source&&optionsFor(item).includes(op==='heat'?p.cycle:op)&&
        (op==='forge'||op==='heat'&&s.peakGamma===1&&p.hold>=2))
      operations.push({op:op==='heat'?p.cycle:op,effort:p.effort});
    else if(s.source&&op==='temper'&&(operations.at(-1)?.op==='harden'||optionsFor(item).includes(op)))
      operations.push({op,effort:p.effort});
  }
  if(!s.served)warn('unfinished');
  if(s.inspected&&(!s.indicated||!s.conforming))warn(s.indicated?'falseDecision':'outsideLimit','tolerance');
  if(!base&&s.assembled){
    if(!within(s.coldGap,p.gapAim,p.band)||!within(s.hotGap,p.gapAim,p.band))
      warn('gapOutside',s.hotGap<=0||s.coldGap<=0?'interference':'clearance');
    if(bearing&&Math.min(s.hotGap,s.coldGap)<=0)warn('seized','interference','wear');
  }
  if(steelPart(id)){
    if(facts.has('quenchRisk'))warn('quenchRisk','crack');
    if(facts.has('reinspect')&&!s.finished)warn('reinspect','distortion');
    if(s.structure==='martensite'||s.surface==='hardCase')warn('untempered','brittle','crack');
  }
  if(shaft){
    if(s.carbon<.35||s.carbon>.55||s.structure!=='tempered'||s.temperT<400)warn('needQT','fatigue');
    if(s.localTau>p.referenceShear)warn('overload','concentration','plasticity','fatigue');
    if(p.protection==='exposed')warn('salt','corrosion','fatigue');
    if(trial.results.damage>=1)warn('damageLimit','fatigue');
  }else if(gear){
    if(!s.teeth||s.surface!=='temperedCase'||s.caseLeft<.1-1e-8||s.temperT>250||s.structure!=='lowCore')
      warn('needCase','wear');
    if(p.lubrication!=='film')warn('scuff','wear');
    if(s.toothForce>2500)warn('pitting','fatigue','wear');
  }else if(bearing){
    if(p.lubrication==='dry'||p.material==='medium'&&p.lubrication!=='film')warn('starved','wear');
    if(s.power>p.powerLimit)warn('hot','wear','clearance');
  }else{
    if(!['grey','ductile'].includes(p.material))warn('needIron','casting');
    if(s.voidVolume>1e-8)warn('shrinkage','casting');
    if(p.gradient>=7)warn('segregation','casting');
    if(s.drift>p.flatLimit)warn('warped','distortion','tolerance');
  }
  const metrics=['cost','time','stress','cold','peakGamma','pearlite','caseLeft','carbonSkin','outer','bore',
    'spread','reading','holeReading','uncertainty','coldGap','hotGap','alphaD','tau','localTau','pitch','toothForce','mu',
    'velocity','friction','power','voidVolume','need','cavity','flatness','drift'];
  for(const key of metrics)if(Number.isFinite(s[key]))results[key]=s[key];
  results.weighted=objectives(s.cost,s.time,p.costWeight);
  return {id,model,params:structuredClone(p),initial,steps,state:s,results,
    units:{...units,...Object.fromEntries(Object.entries(specs).map(([k,row])=>[k,row.unit??'']))},
    trace:trial.trace,thermal,observations:[...facts],problems:[...problems],failures:[...issues],
    pass:!problems.size,operations:problems.size?[]:operations};
}
export const units={
  work:'MJ/m³',peak:'MPa',yieldStrain:'1',hardness:'HV',impact:'J',damage:'1',freeExtension:'mm',restrainedStress:'MPa',
  cost:'1',time:'1',weighted:'1',stress:'1',cold:'1',peakGamma:'1',pearlite:'1',caseLeft:'mm',carbonSkin:'wt% C',
  outer:'mm',bore:'mm',spread:'µm',reading:'mm',holeReading:'mm',uncertainty:'µm',coldGap:'µm',hotGap:'µm',alphaD:'µm/(m·K)',
  tau:'MPa',localTau:'MPa',pitch:'mm',toothForce:'N',mu:'1',velocity:'m/s',friction:'N',power:'W',
  voidVolume:'cm³',need:'cm³',cavity:'cm³',flatness:'µm',drift:'µm'
};
