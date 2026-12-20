import {localize} from './i18n.js';
export function el(tag,txt='',props={}) {
  const node=document.createElement(tag);node.textContent=txt;
  Object.assign(node,props);return node;
}
export function button(label,action,fn) {
  const b=el('button',label,{type:'button'});b.dataset.help=action;b.onclick=fn;return b;
}
export function choices(rows) {
  const grid=el('div','','');grid.className='choices'+(rows.length<4?' single':'');
  for(const [label,key,fn,context] of rows) {
    const option=button(label,key,fn);
    option.menuContext=context;
    grid.append(option);
  }
  return grid;
}
export function field(parent,label,input) {
  input.setAttribute('aria-label',label);
  const wrapper=el('label',label);wrapper.append(input);parent.append(wrapper);return input;
}
export function numeric(value,min,max,step='any') {
  return el('input','',{type:'number',required:true,value:String(value),min:String(min),max:String(max),step:String(step)});
}
export function select(options,current) {
  const input=el('select');
  for(const [value,label] of options) input.add(new Option(label,value));
  if(current!==undefined) input.value=current;
  return input;
}
export class Popover {
  constructor(host,canvas) {this.host=host;this.canvas=canvas;this.stack=[];this.anchor=[0,0]}
  get open() {return this.stack.length>0}
  get layer() {return this.stack.at(-1)}
  contextFor(node) {return node?.closest('[data-help]')?.menuContext??this.layer?.context}
  start(x,y) {this.stack=[];this.anchor=[x,y]}
  show(build,title='',context=this.layer?.context,help=build.dataset.help??context?.feature??(context?.id?'inspect':'scene')) {
    if(this.open) this.layer.focus=document.activeElement;
    const pane=el('div');
    pane.dataset.help=help;
    if(title) {
      const h=el('div','','');h.className='heading';
      h.append(button('‹ 返回',help,()=>this.back()),el('span',title));pane.append(h);
    }
    pane.append(build);
    this.stack.push({pane,focus:null,context});this.render();
  }
  render() {
    const top=this.stack.at(-1);
    if(this.onLayer && !this.onLayer(top.context))return;
    this.host.hidden=false;this.host.replaceChildren(top.pane);
    localize(top.pane);this.place();
    (top.focus?.isConnected?top.focus:this.host.querySelector('button,input,select'))?.focus({preventScroll:true});
  }
  place() {
    if(!this.open)return;
    const rect=this.host.getBoundingClientRect();
    const [x,y]=this.anchor;
    this.host.style.left=Math.max(8,Math.min(innerWidth-rect.width-8,x+9))+'px';
    this.host.style.top=Math.max(8,Math.min(innerHeight-rect.height-8,y-10))+'px';
  }
  back() {this.stack.pop();if(this.open)this.render();else this.close()}
  close() {this.stack=[];this.host.replaceChildren();this.host.hidden=true;this.canvas.focus({preventScroll:true})}
  error(message) {
    const pane=this.stack.at(-1)?.pane;if(!pane)return;
    pane.querySelector('.error')?.remove();const p=el('p',message,{className:'error'});p.setAttribute('role','alert');pane.append(p);this.place();
  }
}
