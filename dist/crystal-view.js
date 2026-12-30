import {fmt,confidence} from './lab-ui.js';
import {session,el,button,choice,readout,details,range,table,csv,player,surface,next,evidence,tr} from './microstructure-ui.js';
import {add,sub,mul,norm,dot,cart,coordination,supercell,section,lattice,indices,structures,orientation,edges} from './crystal.js';
import {defectScene,defects,dislocated} from './crystal-defects.js';
import {look,controls,paintCrystal} from './crystal-render.js';

const view=()=>({yaw:-1.02,pitch:.41,zoom:1});
const axes=[[1,0,0],[0,1,0],[0,0,1]];
function sample(id='cementite'){
  const s=structures[id];
  return {id,lengths:[...s.axes],hkl:s.plane,uvw:s.direction,
    hText:s.plane.join(' '),uText:s.direction.join(' '),index:id==='cementite'?12:0,
    offset:50,copies:1,radius:60,show:'unit'};
}
function initial(){
  return {...sample(),mode:'cell',defect:'edge',step:20,screwCircuit:false,enclose:true,remove:false,camera:view()};
}
function scene(s,cell,around){
  const n=s.copies,space=v=>cart(cell.basis,v),center=space([n/2,n/2,n/2]);
  const cut=section(cell,s.hkl,n,s.offset/100);
  const orient=orientation(cell,s.hkl,s.uvw);
  const shell=s.show==='shell';
  const origin=cell.sites[s.index].f;
  const base=s.id==='cementite' ? .122:around.shortest/2;
  const sphere=(p,symbol,index,focus)=>({p:space(p),kind:symbol,index,focus,
    radius:base*s.radius/100*(symbol==='C' ? .66:1)});
  const lines=[],atoms=[];
  let radius=Math.max(...edges().flat().map(v=>norm(sub(space(mul(v,n)),center))));
  let focus=center;
  if(shell){
    focus=space(origin);
    atoms.push(sphere(origin,cell.sites[s.index].symbol,s.index,true));
    radius=Math.max(around.shortest,...around.neighbours.map(a=>a.distance))+base*s.radius/100;
    for(const a of around.neighbours){
      const p=add(origin,a.offset);
      atoms.push(sphere(p,a.symbol,null,false));
      lines.push({from:focus,to:space(p),kind:'bond'});
    }
  }else{
    let first=true;
    for(const a of supercell(cell,n)){
      if(s.show==='half'&&dot(s.hkl,a.point)>cut.q+1e-7)continue;
      const selected=a.index===s.index&&first;
      if(selected)first=false;
      atoms.push(sphere(a.point,a.symbol,a.index,selected));
    }
    for(const [a,b] of edges(n))lines.push({from:space(a),to:space(b),kind:'edge'});
    const delta=mul(orient.direction,radius*.74);
    lines.push({from:sub(center,delta),to:add(center,delta),kind:'direction'});
  }
  return {lines,atoms,axes:cell.basis,center:focus,radius,cut,orient,
    direction:orient.direction,plane:['slice','half'].includes(s.show)?cut.points.map(space):null};
}

export function mount(host,{snapshot}={}){
  const s=snapshot?structuredClone(snapshot):initial();
  return session(host,s,render=>{
    const cellMode=s.mode==='cell',theta=s.id==='cementite';
    const tools=el(host,'div','','ms-tools');
    choice(tools,'mode',['cell','defects'],s.mode,v=>{s.mode=v;s.camera=view();if(v==='defects')look(s.camera,axes[2]);render()});
    if(cellMode){
      const phases={alpha:'α-Fe · 300 K',gamma:'γ-Fe · 1200 K'};
      const items=Object.keys(structures).map(k=>phases[k]?[k,tr(k)+' · '+phases[k]]:k);
      choice(tools,'structure',items,s.id,v=>{Object.assign(s,sample(v));render()});
    }else{
      choice(tools,'defect',defects,s.defect,v=>{
        Object.assign(s,{defect:v,step:['edge','screw'].includes(v)?20:0,remove:false,enclose:true});
        s.camera=view();
        look(s.camera,axes[v==='screw'?0:2]);
        render();
      });
    }
    const layout=el(host,'div','','ms-layout');
    const left=el(layout,'div','','ms-viewdeck'),right=el(layout,'div','','ms-settings');
    const graph=el(left,'div','','ms-axes');
    let model,sprites=[],selectSite=()=>{};
    const panel=surface(graph,'scene',(ctx,w,h)=>{sprites=paintCrystal(ctx,w,h,model,s.camera)});
    function reset(){Object.assign(s.camera,view());panel.request()}
    const zoom=controls(panel.canvas,s.camera,panel.request,()=>sprites,a=>selectSite(a),reset);
    const overlay=el(graph,'div','','ms-overlay');
    for(const [op,k] of [['−',.85],['+',1/.85]]){
      const b=button(overlay,op,()=>zoom(k));
      b.setAttribute('aria-label',tr('zoom')+' '+op);
    }
    const views=el(left,'div','','ms-bar');
    for(const [i,key] of ['viewA','viewB','viewC'].entries()){
      button(views,key,()=>{look(s.camera,model.axes[i]);panel.request()});
    }
    button(views,'home',reset);
    const keys=el(left,'div','','ms-guide');
    const values=el(left,'dl','','ms-readings');
    const data=(...names)=>Object.fromEntries(names.map(key=>[key,readout(values,key)]));
    const note=el(left,'div','','ms-info');
    const theory=el(host,'div');
    let animation;
    if(cellMode){
      const labels=data('units','volume','density','dSpacing','near','short');
      keys.textContent=tr(theta?'thetaKey':'pureKey',false)+'\n'+tr('guideAxes',false);
      const row=el(right,'div','','ms-tools');
      const style=choice(row,'show',['unit','slice','half','shell'],s.show,v=>{s.show=v;refresh()});
      const ids=structures[s.id].sites.map((a,i)=>[i,(i+1)+' · '+a.label]);
      const site=choice(row,'site',ids,s.index,v=>{s.index=+v;refresh()});
      selectSite=atom=>{
        if(atom.index==null)return;
        site.value=String(s.index=atom.index);refresh();
      };
      const siteInfo=el(right,'div','','ms-mono');
      const fields=el(right,'div','','ms-fields');
      const error=el(right,'div','','ms-warning');
      const h=el(fields,'label',tr('hkl')),u=el(fields,'label',tr('uvw'));
      const hInput=el(h,'input'),uInput=el(u,'input');
      hInput.value=s.hText;uInput.value=s.uText;
      error.hidden=true;error.setAttribute('role','alert');
      for(const [input,key,field] of [[hInput,'hkl','hText'],[uInput,'uvw','uText']]){
        input.name=key;input.maxLength=22;input.spellcheck=false;
        input.oninput=()=>{
          s[field]=input.value;
          if(!valid())return;
          if(key==='hkl'&&s.show!=='half')s.show=style.value='slice';
          if(key==='uvw'&&s.show==='shell')s.show=style.value='unit';
          refresh();
        };
      }
      function valid(){
        let ok=true;
        const both=[];
        for(const input of [hInput,uInput]){
          try{both.push(indices(input.value));input.removeAttribute('aria-invalid')}
          catch{input.setAttribute('aria-invalid','true');ok=false}
        }
        error.hidden=ok;error.textContent=ok?'':tr('badIndex',false);
        if(ok)[s.hkl,s.uvw]=both;
        return ok;
      }
      valid();
      const planeInfo=el(right,'div','','ms-info');
      const face=el(right,'div','','ms-bar');
      button(face,'normal',()=>{look(s.camera,model.orient.normal);panel.request()});
      button(face,'axial',()=>{look(s.camera,model.orient.direction);panel.request()});
      const slice=range(right,'offset',s.offset,0,100,1,'%',v=>{s.offset=v;refresh()});
      const copies=range(right,'copies',s.copies,1,3,1,'',v=>{s.copies=v;refresh()});
      range(right,'radius',s.radius,20,100,1,'%',v=>{s.radius=v;refresh()});
      const counts=el(right,'div','','ms-guide');
      const block=details(right,'axes',theta);
      siteInfo.after(block);
      const axisRow=el(block,'div','','ms-triple');
      const sliders=[];
      for(const [i,key] of ['a','b','c'].entries()){
        if(!theta&&i!==0&&!(s.id==='hcp'&&i===2))continue;
        const axis=range(axisRow,key,+fmt(s.lengths[i],8),.2,.9,.00000001,'nm',v=>{
          s.lengths[i]=v;
          if(!theta){s.lengths[1]=s.lengths[0];if(s.id!=='hcp')s.lengths[2]=s.lengths[0]}
          refresh();
        });
        axis.slider.step='.001';
        axis.slider.value=fmt(s.lengths[i],3);
        sliders.push([i,axis]);
      }
      function rescale(v){
        s.lengths=[...v];
        for(const [i,control] of sliders)control.set(+fmt(v[i],8));
        refresh();
      }
      const actions=el(block,'div','','ms-bar');
      if(theta)button(actions,'equal',()=>rescale([s.lengths[0],s.lengths[0],s.lengths[0]]));
      button(actions,'fit',()=>rescale(structures[s.id].axes));
      button(actions,'reset',()=>{Object.assign(s,sample(s.id),{camera:view()});render()});
      const raw=()=>structures[s.id].sites.map((p,i)=>[i+1,p.label,...p.f.map(v=>fmt(v,6))]);
      const heading=['#','Site','x/a','y/b','z/c'];
      button(actions,'csv',()=>csv('cell-'+s.id,[['a (nm)','b (nm)','c (nm)'],s.lengths,heading,...raw()]));
      const status=el(block,'div','','ms-info');
      if(theta)el(theory,'div',tr('referenceC')+' · '+structures[s.id].axes.join(' × ')+' nm','ms-mono');
      el(theory,'div',tr(theta?'thetaWarn':'countRule',false),'ms-guide');
      const baseText=({alpha:'alphaNote',gamma:'gammaNote',cementite:'thetaExplain'})[s.id]??'hypothetical';
      const dense=({alpha:'denseBCC',gamma:'denseFCC',cementite:'thetaDense'})[s.id]??'dense'+s.id.toUpperCase();
      el(theory,'div',tr(baseText,false),'ms-guide');
      el(theory,'div',tr(dense,false),'ms-info');
      const samples=details(theory,'table');
      const listing=el(samples,'div','','ms-table');
      table(listing,heading,raw());
      const use=details(theory,'use');
      for(const key of ['pick','siteRule','geomRule',theta?'thetaCoord':'countRule'])
        el(use,'p',tr(key,false),'ms-guide');
      const densityProof=evidence(theory,theta?'cementite':'density',tr(baseText,false),tr(theta?'thetaCount':'countRule',false));
      const planeProof=evidence(theory,'plane',tr('geomRule',false),tr('pick',false));
      densityProof.bindReadings(labels.units,labels.volume,labels.density,labels.near,labels.short);
      planeProof.bindReadings(labels.dSpacing);
      left.append(confidence(2));
      function refresh(){
        const cell=lattice(s.id,s.lengths),around=coordination(cell,s.index);
        model=scene(s,cell,around);
        const p=cell.sites[s.index],n=s.copies;
        siteInfo.textContent=p.label+' · ('+p.f.map(v=>fmt(v,5)).join(', ')+')';
        labels.units.textContent=theta?'12 Fe + 4 C':String(cell.sites.length);
        labels.volume.textContent=fmt(cell.volume,6)+' nm³';
        labels.density.textContent=fmt(cell.density,4)+' g/cm³';
        labels.dSpacing.textContent=fmt(model.orient.spacing,5)+' nm';
        labels.near.textContent=String(around.neighbours.length)+(theta?(p.symbol==='Fe'?' C':' Fe'):'');
        labels.short.textContent=fmt(around.shortest,5)+' nm';
        const show=!!model.plane;
        slice.root.hidden=!show;copies.root.hidden=s.show==='shell';
        planeInfo.textContent=model.orient.inPlane?tr('inPlane'):tr('inclined')+' '+fmt(model.orient.angle,1)+'°';
        if(show)planeInfo.textContent+='\n'+(model.cut.points.length<3?tr('noSlice',false):
          tr('formula')+' · q = '+fmt(model.cut.q,3));
        note.textContent=theta?tr('thetaCoord',false):tr(dense,false);
        if(s.show==='shell')note.textContent+='\n'+(around.neighbours.length?
          around.neighbours.map(a=>fmt(a.distance,4)).join(' / ')+' nm':tr('minNear',false));
        if(s.show==='half'&&!model.atoms.some(a=>a.focus))note.textContent+='\n'+tr('referenceCut',false);
        counts.textContent=s.show==='shell'?tr('siteRule',false):tr('multiplicity')+' · '+n+'³ × '+cell.sites.length+' = '+n**3*cell.sites.length;
        const original=s.lengths.every((v,i)=>v===structures[s.id].axes[i]);
        status.textContent=tr(original?'defaultMetric':'editedMetric')+' · '+s.lengths.map(v=>fmt(v,6)).join(' × ')+' nm';
        densityProof.current(status.textContent+' · '+fmt(cell.mass,6)+' g/mol');
        planeProof.current(status.textContent+' · ('+s.hkl.join(' ')+') ['+s.uvw.join(' ')+'] · q = '+fmt(model.cut.q,3));
        panel.request();
      }
      refresh();
    }else{
      const id=s.defect,line=dislocated(id);
      keys.textContent=tr(line?'loopKey':'defectKey',false);
      const labels=data('stepNumber',...(line?['core','jump']:id==='boundary'?['bend']:[]));
      const actions=el(right,'div','','ms-bar');
      const track=range(right,'stepNumber',s.step,0,20,1,'',v=>{animation.pause();s.step=v;refresh()});
      const options=el(right,'div','','ms-tools');
      if(id==='circuit')choice(options,'circuitType',['edge','screw'],s.screwCircuit?'screw':'edge',v=>{s.screwCircuit=v==='screw';refresh()});
      if(line)choice(options,'jump',['enclose','outside'],s.enclose?'enclose':'outside',v=>{s.enclose=v==='enclose';refresh()});
      let obstacle;
      if(id==='barrier')obstacle=button(options,'remove',()=>{s.remove=!s.remove;refresh()});
      const warning=el(right,'div','','ms-warning');
      el(right,'div',tr(id==='circuit'?'circuitNote':id+'Note',false),'ms-info');
      el(right,'div',tr('defectKey',false),'ms-guide');
      right.append(confidence(1));
      if(line)el(theory,'p',tr('loopTheory',false),'ms-guide');
      const expl=details(theory,'use');
      el(expl,'p',tr('moveView',false),'ms-guide');
      const proof=evidence(theory,line?'burgers':'defects',tr('defectKey',false),tr(id+'Note',false));
      proof.bindReadings(...Object.values(labels));
      function refresh(){
        const v=defectScene(id,s.step,s);
        for(const a of v.atoms){
          a.radius=({interstitial:.21,vacant:.31,solute:.45,obstacle:.44})[a.kind]??(line ? .23:.32);
        }
        model={...v,axes,center:[0,0,0],radius:5.95,marker:v.head};
        labels.stepNumber.textContent=s.step+' / 20';track.set(s.step);
        if(line){
          labels.core.textContent='('+v.core.slice(0,2).map(x=>fmt(x,2)).join(', ')+') a';
          labels.jump.textContent=v.closure?'['+v.closure.map(x=>fmt(x)).join(' ')+']':tr('wait');
        }
        if(v.angle)labels.bend.textContent=fmt(v.angle,1)+'°';
        warning.textContent=v.pinned?tr('stopped',false):'';
        if(obstacle)obstacle.textContent=tr(s.remove?'replace':'remove');
        proof.current(tr(id)+' · '+tr('stepNumber')+' '+s.step+(line?' · '+tr(s.enclose?'enclose':'outside'):''));
        animation?.sync();
        panel.request();
      }
      animation=player(actions,()=>{s.step++;refresh()},()=>{s.step=0;s.remove=false;refresh()},()=>s.step>=20);
      refresh();
    }
    const topics=cellMode?['atlas-1/topic-5','atlas-1/topic-6']:['atlas-2/topic-4'];
    next(host,...topics,'grains','diffusion','thermodynamics');
    return ()=>{animation?.dispose();panel.dispose()};
  });
}
