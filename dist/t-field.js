import {el,btn,field,fold,table,link,choose,row,download} from './tech-ui.js';
import {scene,line,path,text,circle,rect,arrow,svg,colors,route} from './t-marine-ui.js';
export {el,btn,field,fold,table,link,choose,row,download,scene,line,path,text,circle,rect,arrow,svg,colors,route};
export const fmt=(x,n=4)=>Number.isFinite(x)?String(+x.toPrecision(n)):'—';
export const tr=ctx=>v=>Array.isArray(v)?ctx.t(...v):v;
export const need=(x,reason=['请核对输入','Check inputs'].join(' · '))=>{if(!x)throw RangeError(reason)};
export const bounded=(x,a,b)=>{need(Number.isFinite(x)&&x>=a&&x<=b,a+' … '+b);return x};
export function params(host,items,values,update){
  const wrap=el(host,'div',null,'tf-fields');
  for(const [key,label,min,max,unit=''] of items){
    const input=field(wrap,label+' '+unit,key,bounded(values[key],min,max));
    input.min=min;input.max=max;input.title=min+' … '+max+' '+unit;
    input.required=true;
    input.onchange=()=>{
      if(!input.reportValidity()){input.value=values[key];return}
      const previous=values[key];values[key]=input.valueAsNumber;
      try{update()}catch(e){input.value=values[key]=previous;update();input.setCustomValidity(e.message);input.reportValidity()}
    };
    input.oninput=()=>input.setCustomValidity('');
  }
  return wrap;
}
export function point(node,label,preview,pin=preview,leave=()=>{}){
  node.setAttribute('tabindex','0');node.setAttribute('role','button');node.setAttribute('aria-label',label);
  node.onpointerenter=node.onfocus=preview;
  node.onpointerleave=node.onblur=leave;
  node.onclick=pin;node.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();pin()}};
}
// Orthogonal axes from data bounds. No splines between observations.
export function plot(root,ctx,values,xName,yName,describe){
  const {t}=ctx;const fig=el(root,'figure');
  const h=314,w=620,a=62,b=598,c=36,d=261;
  const chart=scene(fig,w,h,xName+' / '+yName);chart.classList.add('tf-plot');chart.setAttribute('role','group');
  const xs=values.map(v=>v.x),ys=values.flatMap(v=>[v.y,v.ref].filter(Number.isFinite));
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const X=v=>a+(b-a)*(x1===x0?.5:(v-x0)/(x1-x0)),Y=v=>d-(d-c)*(y1===y0?.5:(v-y0)/(y1-y0));
  for(let i=0;i<=4;i++){
    const xx=x0+i*(x1-x0)/4,yy=y0+i*(y1-y0)/4;
    if(i===0||x1!==x0)text(chart,X(xx),d+22,fmt(xx,3));
    if(i&&y0===y1)continue;
    line(chart,a,Y(yy),b,Y(yy),'#cdd6cc');text(chart,a-9,Y(yy)+5,fmt(yy,3),'end');
  }
  line(chart,a,c,a,d);line(chart,a,d,b,d);
  text(chart,b,h-4,xName,'end');text(chart,a,18,yName,'start');
  const sorted=values.filter(v=>Number.isFinite(v.ref)).sort((u,v)=>u.x-v.x);
  if(sorted.length)path(chart,sorted.map((v,i)=>(i?'L':'M')+X(v.x)+' '+Y(v.ref)).join(' '),colors[0],1.8);
  const out=el(fig,'figcaption');out.setAttribute('aria-live','polite');
  let selected=0;
  const show=i=>{out.textContent=describe(values[i],i)};
  const dots=values.map((v,i)=>{
    const x=X(v.x),y=Y(v.y);
    if(Number.isFinite(v.ref))line(chart,x,y,x,Y(v.ref),colors[1],1,'4,3');
    const dot=circle(chart,x,y,5,v.color??colors[1],'#faf9f3',1.3);
    point(dot,describe(v,i),()=>show(i),()=>select(i),()=>show(selected));
    return dot;
  });
  const chooser=field(fig,t('固定测点','Pin point'),'pin',1,'range');chooser.min=1;chooser.max=values.length;chooser.step=1;chooser.value=1;
  chooser.style.width='100%';chooser.oninput=()=>select(+chooser.value-1);
  function select(i){
    selected=i;chooser.value=i+1;show(i);
    dots.forEach((v,j)=>{v.setAttribute('aria-pressed',String(i===j));v.setAttribute('r',i===j?8:5)});
    chooser.setAttribute('aria-valuetext',out.textContent);
  }
  select(0);return fig;
}
