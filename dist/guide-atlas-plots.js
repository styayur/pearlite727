import ui from './guide-atlas-labels.json' with {type:'json'};
import explanations from './guide-atlas-derivations.json' with {type:'json'};
import {pair} from './i18n.js';
import {evidenceLevel} from './guide-atlas-models.js';
import {modelProbe} from './chart-probe.js';

const label=p=>pair(...p,true);
const ns='http://www.w3.org/2000/svg';
const show=v=>String(+v.toPrecision(6)).replace(/e-([0-9]+)/,(_,digits)=>
  '\u00a0×\u00a010⁻'+digits.replace(/./g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]));
const withUnit=(v,u)=>show(v)+(u?'\u00a0'+u:'');
const unit=u=>u?' ('+u+')':'';
const between=(low,high,n)=>Math.min(high,Math.max(low,n));

function experiment(m,{doc,el,button},values) {
  const plot=el('div','','at-plot');
  const svg=doc.createElementNS(ns,'svg');
  const left=82,right=425,top=20,bottom=162;
  const n=Math.round((m.max-m.min)/m.step);
  const sample=i=>m.min+(m.max-m.min)*i/n;
  // Continuous curves use a bounded number of points. Discrete models only
  // show their admissible states, with no interpolation between them.
  const count=Math.min(120,n);
  const samples=Array.from({length:count+1},(_,i)=>m.value(sample(i*n/count)));
  const low=Math.min(...samples),high=Math.max(...samples);
  const px=x=>left+(right-left)*(x-m.min)/(m.max-m.min);
  const py=y=>bottom-(bottom-top)*(y-low)/(high-low);
  const title=m.lhs+unit(m.yUnit)+' · '+m.x+unit(m.xUnit);
  svg.setAttribute('viewBox','0 0 450 202');
  svg.setAttribute('role','img');
  const credibility=label(ui.credibility)+' L'+evidenceLevel(m.id);
  svg.setAttribute('aria-label',title+' · '+label(ui.figure)+' · '+credibility);
  function draw(name,props,text) {
    const item=doc.createElementNS(ns,name);
    for(const [key,v] of Object.entries(props))item.setAttribute(key,v);
    if(text!==undefined)item.textContent=text;
    svg.append(item);
    return item;
  }
  draw('path',{d:'M'+left+' '+top+' V'+bottom+' H'+right,class:'at-axis'});
  for(const value of [low,high]) {
    draw('text',{x:left-7,y:py(value)+5,'text-anchor':'end'},String(+value.toPrecision(3)));
    draw('path',{d:'M'+(left-4)+' '+py(value)+' h4',class:'at-axis'});
  }
  draw('text',{x:left,y:184,'text-anchor':'middle'},String(m.min));
  draw('text',{x:right,y:184,'text-anchor':'end'},String(m.max));
  draw('text',{x:(left+right)/2,y:188,'text-anchor':'middle'},m.x+unit(m.xUnit));
  const coords=samples.map((y,i)=>[px(sample(i*n/count)),py(y)]);
  if(count<=2) {
    for(const [cx,cy] of coords)draw('circle',{cx,cy,r:4,class:'at-observation'});
  } else {
    draw('polyline',{points:coords.map(p=>p.join(',')).join(' '),class:'at-line'});
  }
  const pointer=draw('path',{class:'at-pointer'});
  const mark=draw('circle',{r:6,class:'at-reading'});
  const input=el('input');
  input.type='range';
  input.min=String(m.min);
  input.max=String(m.max);
  input.step=String(m.step);
  input.value=String(values.get(m.id)??m.start);
  const prompt=el('label',label(ui.try)+' · '+m.x+unit(m.xUnit));
  prompt.append(input);
  const output=el('output','','at-output');
  const reset=button(label(ui.reset),()=>{
    input.value=String(m.start);
    update();
  });
  const reading=(value,result)=>m.x+' = '+withUnit(value,m.xUnit)+'    →    '+m.lhs+' = '+withUnit(result,m.yUnit);
  const frame=el('div');
  frame.append(svg);
  const clear=modelProbe(svg,mark,x=>{
    const value=sample(Math.round(n*between(0,1,(x-left)/(right-left))));
    const result=m.value(value);
    return {x:px(value),y:py(result),text:reading(value,result),value};
  },value=>{input.value=String(value);update()});
  function update() {
    clear();
    const value=between(m.min,m.max,+input.value);
    const result=m.value(value);
    const x=px(value),y=py(result);
    mark.setAttribute('cx',x);
    mark.setAttribute('cy',y);
    pointer.setAttribute('d','M'+left+' '+y+' H'+x+' V'+bottom);
    const text=reading(value,result);
    if(output.textContent!==text)output.textContent=text;
    input.setAttribute('aria-valuetext',text);
    values.set(m.id,value);
  }
  input.oninput=update;
  update();
  const scope=el('p',explanations[m.id].evidence,'at-limit');
  scope.prepend(el('strong',credibility+' · '));
  plot.append(el('span',title),frame,output,prompt,reset,scope,el('small',ui.noValidation));
  return plot;
}

export function derivation(entry,view,values) {
  const {el,button,doc,cite}=view;
  const lesson=explanations[entry.id];
  const root=el('details','','at-derivation');
  root.dataset.model=entry.id;
  const summary=el('summary',lesson.title);
  const equation=el('div','','at-equation');
  const math=doc.createElementNS('http://www.w3.org/1998/Math/MathML','math');
  math.setAttribute('aria-label',entry.plain);
  math.setAttribute('display','block');
  math.setAttribute('tabindex','0');
  function expression([tag,...children]) {
    const node=doc.createElementNS(math.namespaceURI,tag);
    for(const child of children)node.append(typeof child==='string'?child:expression(child));
    return node;
  }
  math.append(expression(entry.formula));
  const text=el('code',entry.plain);
  const note=el('span');
  note.setAttribute('role','status');
  const copy=button(label(ui.copyMath),async()=>{
    try {
      await doc.defaultView.navigator.clipboard.writeText(entry.plain);
      note.textContent=label(ui.copied);
    } catch {
      note.replaceChildren(text);
      doc.getSelection().selectAllChildren(text);
    }
  });
  equation.append(math,copy,note);
  const example=el('p',lesson.worked);
  example.prepend(el('strong',label(ui.example)+' · '));
  const limit=el('p',lesson.pitfall,'at-limit');
  limit.prepend(el('strong',label(ui.warning)+' · '));
  cite(entry.refs,limit);
  root.append(summary);
  if(lesson.question)root.append(el('p',lesson.question,'tb-prompt'),el('small',lesson.category));
  root.append(el('p',lesson.assume));
  if(lesson.symbols)root.append(el('p',lesson.symbols));
  root.append(el('p',lesson.derive),equation,example);
  if(lesson.dimensions){
    const units=el('p',lesson.dimensions);
    units.prepend(el('strong',pair('量纲检验','Dimensional check',true)+' · '));
    root.append(units,el('p',lesson.limits));
  }
  root.append(experiment(entry,view,values),limit);
  return root;
}
