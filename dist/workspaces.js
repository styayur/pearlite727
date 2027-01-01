// A route change never implies copying an object, continuing a different
// tab's unsaved project or reusing a one-shot exchange token.
import {entryURL} from './revision.js';

const translate=locale=>(zh,en)=>locale==='zh'?zh:locale==='en'?en:zh+' · '+en;
const pages={
  bench:['材料台面','Sandbox','./',''],
  workshop:['制造工坊','Technē','./techne.html',''],
  research:['研究实验室','Research','./research.html','datasets'],
  thalassa:['轮机与工程','Thalassa','./thalassa.html','courses'],
  book:['材料手册','Handbook','./guide.html','guide/index']
};

export function workspaces(parent,here,readHere){
  const doc=parent.ownerDocument;
  const element=(kind,cls,text='')=>{
    const el=doc.createElement(kind);
    el.className=cls;el.textContent=text;el.dataset.localized='';
    return el;
  };
  const trigger=element('button','spaces-trigger','727');
  trigger.type='button';
  const panel=element('div','spaces-panel');
  panel.id=here+'-spaces';
  panel.popover='auto';
  trigger.setAttribute('popovertarget',panel.id);
  // Retain native keyboard navigation. Prevent a keyboard dismissal from
  // also closing the reader or triggering a bench action behind the menu.
  function dismiss(){
    if(panel.matches(':popover-open'))panel.hidePopover();
    trigger.focus({preventScroll:true});
  }
  function key(e){
    if(!panel.matches(':popover-open'))return;
    if(e.key==='Escape'){e.preventDefault();dismiss()}
    e.stopPropagation();
  }
  function leave(event){
    // Keyboard navigation can leave a native popover without dismissing it.
    if(event.relatedTarget&&event.relatedTarget!==trigger&&!panel.contains(event.relatedTarget)&&
       panel.matches(':popover-open'))panel.hidePopover();
  }
  trigger.addEventListener('focusout',leave);
  panel.addEventListener('focusout',leave);
  trigger.addEventListener('keydown',key);
  panel.addEventListener('keydown',key);
  panel.addEventListener('click',event=>{
    if(event.target.closest('a,button'))dismiss();
  });
  panel.addEventListener('beforetoggle',event=>{
    if(event.newState==='open'){
      const b=trigger.getBoundingClientRect();
      panel.style.setProperty('--menu-origin',Math.round(b.bottom+4)+'px');
    }
  });
  parent.prepend(trigger,panel);
  return locale=>{
    const t=translate(locale);
    const title=t('切换工作环境','Switch workspace');
    trigger.title=title;
    trigger.setAttribute('aria-label','727 · '+title);
    panel.setAttribute('role','navigation');
    panel.setAttribute('aria-label',title);
    const note=element('small','spaces-note',t('链接在新标签页打开，原现场保留。','Links open in a new tab. This tab keeps your work.'));
    panel.replaceChildren();
    for(const [id,[zh,en,path,hash]] of Object.entries(pages)){
      const name=t(zh,en),current=id===here;
      const link=element(current?'strong':id==='book'&&readHere?'button':'a','spaces-route',name);
      if(current)link.setAttribute('aria-current','page');
      else if(link.tagName==='BUTTON'){
        link.type='button';link.onclick=()=>readHere(trigger);
      }else{
        link.href=entryURL(path,locale,hash);link.rel='noopener';link.target='_blank';
        link.setAttribute('aria-describedby',panel.id+'-hint');
      }
      link.dataset.workspace=id;
      panel.append(link);
    }
    note.id=panel.id+'-hint';panel.append(note);
  };
}

// Retain text input, IME and native select shortcuts. A pointer-activated
// help panel returns to the field or figure the reader was examining.
export function helpShortcut(info){
  info.setAttribute('aria-keyshortcuts','I Alt+I');
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='i'||event.defaultPrevented||event.repeat||event.isComposing||
      event.ctrlKey||event.metaKey||(!event.altKey&&event.target.closest?.('input:not([type=range]),textarea,select,[contenteditable]'))||
      document.querySelector('dialog[open],.spaces-panel:popover-open'))return;
    event.preventDefault();info.click();
  });
}

const checks={
  design:['continuity','对照实物和目标尺寸。图纸预览不会切除材料。','Compare actual and target dimensions. A preview removes no material.'],
  process:['continuity','比较加工前后质量，把切屑单列。','Compare mass before and after cutting. Count chips separately.'],
  structure:['grains','沿截面比较工艺位置、组织和局部读数。','Compare position, structure and local readings on the section.'],
  measure:['continuity','核对取样位置、名义值、测量偏差和允许范围。','Check location, nominal value, measured deviation and allowable range.'],
  assembly:['continuity','对照孔与轴的上下限。最小间隙由最小孔和最大轴决定。','Check both limits. Minimum clearance pairs the smallest bore with the largest shaft.'],
  missions:['curriculum','先读通过条件，再加工。可在履历核对每次操作。','Read the criterion before machining. Check each step in History.'],
  store:['dossier','区分项目和工件。改动前先分支，重要版本另存 ZIP。','Distinguish projects and parts. Branch before editing and keep a ZIP backup.'],
  record:['continuity','比较操作前后的工件、尺寸和材料去向。','Compare the part, dimensions and material balance before and after each step.'],
  research:['validation','取样时记下位置和工件版本。保留原始工件。','Record the location and part revision when sampling. Keep the original.'],
  datasets:['validation','先固定曲线上的测点，再核对表格原值与通道单位。','Pin a point and check the original row and channel units.'],
  personal:['validation','为每列指定物理量和单位。排除数据时留下理由。','Assign a quantity and unit to each column. Record reasons for exclusions.'],
  metal:['grains','先用已知长度标定，再测量组织。没有标尺时仅报告像素。','Calibrate against a known length first. Without a scale, report pixels only.'],
  calibration:['validation','分开拟合和留出数据，检查残差及适用范围。','Separate fitting and holdout data. Inspect residuals and model limits.'],
  fields:['diffusion','核对初值、边界与步长。换网格后比较同一位置的读数。','Check initial values, boundaries and step size. Compare the same point after remeshing.'],
  reliability:['marine','核对载荷、失效假设和观察时间。教学估算不构成放行依据。','Check loads, failure assumptions and observation time. An estimate is not engineering approval.']
};

export function explainHere(host,station,identity,locale,focused){
  const check=checks[station];
  if(!check)return;
  const [chapter,zh,en]=check;
  const title=document.createElement('strong');
  title.textContent=identity;
  const text=document.createElement('p');
  text.textContent=locale==='zh'?zh:locale==='en'?en:zh+' '+en;
  const link=document.createElement('a');
  link.href=entryURL('./guide.html',locale,'guide/'+chapter);
  link.target='_blank';link.rel='noopener';
  link.textContent=translate(locale)('查看手册（新标签页）','Read handbook (new tab)');
  host.append(title);
  const local=focused?.closest('main')?focused:null;
  const name=local?.getAttribute('aria-label')||local?.labels?.[0]?.firstChild?.nodeValue?.trim();
  const probe=local?.getAttribute('aria-valuetext')||
    local?.closest('figure')?.querySelector('.rp-reading')?.textContent||
    document.querySelector('main .geo-probe output,main .mt-readout,main .rp-reading')?.textContent;
  // Only copy a label and rendered readout, never a draft, file or hidden field.
  if(name||probe){
    const readout=document.createElement('p');
    readout.className='spaces-probe';
    // Keep a dimension's symbol, number and unit together in narrow dialogs.
    readout.textContent=[name,probe].filter(Boolean).join(' · ')
      .replace(/([ØHx]) (?=[−-]?\d)/gu,'$1\u202f')
      .replace(/(\d) (?=(?:mm|µm|μm|cm|MPa|GPa|kN|N|kg|g|°C|%)(?![a-z]))/gu,'$1\u202f');
    host.append(readout);
  }
  host.append(text,link);
}
