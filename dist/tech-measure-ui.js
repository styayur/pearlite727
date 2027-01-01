// Shared controls for the inspection and assembly benches.
export function add(parent,tag,text='',className=''){
  const el=document.createElement(tag);
  if(text!=='')el.textContent=text;
  if(className)el.className=className;
  parent.append(el);
  return el;
}
export function number(x,n=5){
  return Number.isFinite(x)?Number(x.toFixed(n)).toString():'—';
}
export function line(parent,title,value,danger=false){
  const div=add(parent,'div','','tx-row');
  add(div,'span',title);add(div,'strong',value,danger?'tech-risk':'');
  return div;
}
export function section(parent,name,open=false){
  const details=add(parent,'details');details.open=open;add(details,'summary',name);
  return details;
}
export function controls(prefix,values,t,change){
  const fields=new Map();
  function bind(el,key){
    el.dataset[prefix]=key;
    fields.set(key,el);
    return el;
  }
  function button(host,key,label,fn,primary=false){
    const b=bind(add(host,'button',label,primary?'tech-main':''),key);
    b.type='button';b.addEventListener('click',fn);return b;
  }
  function field(host,key,label,initial,opt={}){
    const box=add(host,'label',label);
    const isSelect=Array.isArray(opt);
    const wrap=isSelect?add(box,'span','','tx-select'):box;
    const el=bind(add(wrap,isSelect?'select':'input'),key);
    values[key]??=initial;
    if(isSelect){
      for(const [value,title] of opt)add(el,'option',title).value=value;
      if(!opt.some(([id])=>id===values[key]))values[key]=initial;
      el.value=values[key];
      const selected=add(wrap,'span',el.selectedOptions[0]?.textContent??'');
      selected.setAttribute('aria-hidden','true');
      el.addEventListener('change',()=>{selected.textContent=el.selectedOptions[0]?.textContent??''});
    }else if(opt.check){
      box.className='tx-check';el.type='checkbox';el.checked=values[key];
    }else{
      el.type='number';el.step=opt.step??'any';
      if(opt.min!=null)el.min=opt.min;
      if(opt.max!=null)el.max=opt.max;
      el.value=values[key];el.required=true;
    }
    el.addEventListener(isSelect||opt.check?'change':'input',()=>{
      values[key]=isSelect?el.value:opt.check?el.checked:el.valueAsNumber;
      el.setAttribute('aria-invalid',String(!el.validity.valid));
      change(key);
    });
    return el;
  }
  const group=host=>add(host,'div','','tech-pair tx-pair');
  const actions=host=>add(host,'div','','tech-actions');
  const note=(host,title)=>add(host,'p',title,'tech-note');
  return {field,button,group,actions,note,fields};
}
export function painter(canvas,w,h){
  const dpr=Math.max(2,Math.min(3,window.devicePixelRatio||1));
  canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
  const g=canvas.getContext('2d');
  g.scale(dpr,dpr);g.lineCap='round';g.lineJoin='round';
  return g;
}
export function stroke(g,points,color,width=1.5,fill=null){
  g.beginPath();
  for(const [x,y] of points)g.lineTo(x,y);
  if(fill){g.closePath();g.fillStyle=fill;g.fill()}
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
export function disk(g,x,y,r,fill,border='#305448',line=1.5){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);
  g.fillStyle=fill;g.fill();g.strokeStyle=border;g.lineWidth=line;g.stroke();
}
export function guide(g,x,y,w,h){
  g.fillStyle='#eef1e9';g.fillRect(x,y,w,h);
  g.beginPath();
  for(let i=x+15;i<x+w;i+=24){g.moveTo(i,y);g.lineTo(i,y+h)}
  for(let j=y+15;j<y+h;j+=24){g.moveTo(x,j);g.lineTo(x+w,j)}
  g.lineWidth=.6;g.strokeStyle='#d4ded5';g.stroke();
}
export function outline(g,body,X,Y,sx,sy,fill,edge){
  for(const s of body.sections){
    const left=X+s.x0*sx,right=X+s.x1*sx;
    for(const side of [-1,1]){
      const k=side*sy/2;
      stroke(g,[[left,Y+s.d0*k],[right,Y+s.d1*k],[right,Y+s.b1*k],[left,Y+s.b0*k]],edge,1.2,fill);
    }
  }
}
