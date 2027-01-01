import {add,fmt} from './research-ui.js';

const ns='http://www.w3.org/2000/svg';
function shape(host,tag,attrs,label){
  const el=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  if(label!=null)el.textContent=label;
  host.append(el);return el;
}
const colors=['#246350','#9b492e','#554d84','#31577c','#76476a'];
const pattern=['','7 4','2 3','10 4 2 4'];
function marker(g,x,y,index,color){
  const attrs={fill:'#fcfbf7',stroke:color,'stroke-width':2};
  if(index%3===0)shape(g,'circle',{cx:x,cy:y,r:4,...attrs});
  if(index%3===1)shape(g,'rect',{x:x-4,y:y-4,width:8,height:8,...attrs});
  if(index%3===2)shape(g,'path',{d:'M'+x+' '+(y-5)+'l5 9h-10z',...attrs});
}
function axis(values,log){
  const range=log?values.map(Math.log10):values;
  if(!range.every(Number.isFinite))throw RangeError('Plot domain');
  const lo=Math.min(...range),hi=Math.max(...range),space=hi-lo||Math.abs(lo)*.05||1;
  const a=lo-.047*space,b=hi+.047*space,n=4;
  return {coord:v=>((log?Math.log10(v):v)-a)/(b-a),
    ticks:Array.from({length:n+1},(_,i)=>{const v=lo===hi?a+(b-a)*i/n:lo+(hi-lo)*i/n;return log?10**v:v})};
}
// Each sample is [x,y,optional source row]. Drawing can be decimated without
// changing the input, tooltip, keyboard selection or quantitative analysis.
export function chart(parent,options){
  const root=add(parent,'figure',null,'rp');
  // Reflow only when changing tick density. Keep the actual selection, not a
  // transient mouse preview. The table owns the same stable show() handle.
  let narrow=root.clientWidth>0&&root.clientWidth<500;
  let plot=draw(root,options,narrow);
  if(!plot)return;
  let frame=0;
  function dispose(){
    observer.disconnect();cancelAnimationFrame(frame);plot.cancel();
  }
  const observer=new ResizeObserver(([entry])=>{
    if(!root.isConnected)return dispose();
    if(frame||!entry.contentRect.width||(entry.contentRect.width<500)===narrow)return;
    // Changing the SVG aspect ratio during observer delivery can resize
    // this figure in the same layout pass. Read the settled width next frame.
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!root.isConnected||!root.clientWidth||(root.clientWidth<500)===narrow)return;
      narrow=root.clientWidth<500;
      const focused=root.contains(document.activeElement);
      plot.cancel();
      root.replaceChildren();
      plot=draw(root,{...options,initial:plot.pinned},narrow);
      if(focused)root.querySelector('input').focus({preventScroll:true});
    });
  });
  observer.observe(root);
  return {show:(...args)=>{plot.cancel();plot.show(...args)},dispose};
}
function draw(root,{series,xlabel,ylabel,log=false,t,pick,domain,initial=0},narrow){
  const holder=add(root,'div'),legend=add(root,'figcaption');
  const all=series.flatMap(s=>s.points);
  if(!all.length)return;
  const X=axis(all.map(p=>p[0]),log),Y=axis(all.map(p=>p[1]),log);
  const width=narrow?410:680,height=narrow?320:350,L=narrow?68:86,R=width-26,B=height-55,T=36;
  const px=x=>L+X.coord(x)*(R-L),py=y=>B-Y.coord(y)*(B-T);
  const svg=shape(holder,'svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':ylabel+' × '+xlabel});
  const label=(x,y,s,anchor='start')=>shape(svg,'text',{x,y,fill:'#344940','text-anchor':anchor},s);
  if(domain){
    const x=px(domain[0]);
    shape(svg,'rect',{x,y:T,width:px(domain[1])-x,height:B-T,fill:'#e6eee7'});
  }
  label(L,21,ylabel);label(R,height-5,xlabel,'end');
  for(const value of Y.ticks){
    const y=py(value);
    shape(svg,'path',{d:'M'+L+' '+y+'H'+R,stroke:'#ccd4cd'});
    label(L-9,y+5,Math.abs(value)>=1e5?value.toExponential(1).replace('e+','e'):fmt(value,4),'end');
  }
  for(const [i,value] of X.ticks.entries()){
    if(narrow&&i%2)continue;
    const x=px(value);
    shape(svg,'path',{d:'M'+x+' '+B+'v6',stroke:'#71857b'});
    label(x,B+24,fmt(value,4),i===4?'end':'middle');
  }
  shape(svg,'path',{d:'M'+L+' '+T+'V'+B+'H'+R,stroke:'#62766c',fill:'none'});
  const selectable=[];
  for(const [i,s] of series.entries()){
    const color=colors[i%colors.length],dash=pattern[i%4],g=shape(svg,'g',{'aria-hidden':true});
    if(!s.guide)for(const p of s.points)selectable.push({p,i,x:px(p[0]),y:py(p[1])});
    if(!s.scatter){
      const every=Math.max(1,Math.ceil(s.points.length/1700));
      const pts=s.points.filter((_,j)=>j%every===0||j===s.points.length-1);
      shape(g,'polyline',{points:pts.map(([x,y])=>px(x)+','+py(y)).join(' '),fill:'none',stroke:color,'stroke-width':s.faint?1.2:2.3,'stroke-dasharray':dash});
    }
    if(s.scatter||s.points.length===1)for(const [x,y] of s.points)marker(g,px(x),py(y),i,color);
    const item=add(legend,'span'),symbol=shape(item,'svg',{viewBox:'0 0 24 14',width:24,height:14,'aria-hidden':true});
    if(s.scatter)marker(symbol,12,7,i,color);
    else shape(symbol,'path',{d:'M0 7h24',stroke:color,'stroke-width':2,'stroke-dasharray':dash});
    item.append(s.name);
  }
  if(!selectable.length)return;
  const cursor=shape(svg,'g',{'pointer-events':'none'});
  const cross=shape(cursor,'path',{fill:'none',stroke:'#4f554e','stroke-dasharray':'3 3'});
  const dot=shape(cursor,'circle',{r:6,fill:'#fcfbf7',stroke:'#9b492e','stroke-width':2.5});
  const readout=add(root,'div',null,'rp-reading');
  const slider=add(root,'input');
  slider.type='range';slider.min=0;slider.max=selectable.length-1;slider.setAttribute('aria-label',t('逐点读数','Inspect observations'));
  let pinned=initial;
  function show(j,commit=true,preview=false){
    if(!preview)pinned=j;
    const {p,i,x,y}=selectable[j];slider.value=j;
    cross.setAttribute('d','M'+x+' '+B+'V'+y+'H'+L);
    dot.setAttribute('cx',x);dot.setAttribute('cy',y);
    readout.textContent=(preview?t('预览','Preview')+' · ':'')+series[i].name+'  ·  '+xlabel+'  '+fmt(p[0],6)+'   /   '+ylabel+'  '+fmt(p[1],6);
    slider.setAttribute('aria-valuetext',readout.textContent);
    if(commit)pick?.(p,i);
  }
  function inspect(e,commit){
    const matrix=svg.getScreenCTM();
    if(!matrix)return;
    const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    let best=Infinity,at=0;
    selectable.forEach(({x,y},j)=>{const d=(q.x-x)**2+(q.y-y)**2;if(d<best){best=d;at=j}});
    show(at,commit,!commit);
  }
  // Exact nearest-point search once per frame, across all source rows.
  // A pending hover must never overwrite a click or keyboard selection.
  let frame=0,last;
  function cancel(){cancelAnimationFrame(frame);frame=0;last=null}
  svg.onpointermove=e=>{
    if(e.pointerType!=='mouse')return;
    last=e;
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      if(svg.isConnected&&last)inspect(last,false);
      last=null;
    });
  };
  svg.onpointerleave=()=>{cancel();show(pinned,false)};
  svg.onclick=e=>{cancel();inspect(e,true)};
  slider.oninput=()=>{cancel();show(slider.valueAsNumber)};
  show(Math.max(0,Math.min(initial,selectable.length-1)),false);
  return {show,cancel,get pinned(){return pinned}};
}
