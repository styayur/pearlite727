import {entryURL} from './revision.js';
import {workspaces} from './workspaces.js';
import {label,pair,mode as locale} from './i18n.js';

const modeKey='pearlite727.learning';
export const modes={discovery:"探索",laboratory:"实验模式",sandbox:"沙盒"};
export function learningMode(value) {
  return Object.hasOwn(modes,value)?value:'discovery';
}

export function installLearning(open) {
  let mode,seen;
  try {mode=localStorage.getItem(modeKey);seen=localStorage.getItem(modeKey+'.visited')} catch {}
  mode=learningMode(mode);
  const nav=document.createElement('nav');
  nav.id='learning';
  nav.dataset.localized='';
  const select=document.createElement('select'),launch=document.createElement('button');
  const tip=document.createElement('button');
  select.id='learn-mode';
  launch.id='learn-go';
  tip.id='first-step';
  const lab=document.createElement('a');
  lab.id='research-link';
  lab.rel='noopener';
  lab.target='_blank';
  const make=document.createElement('a');
  make.id='techne-link';
  make.rel='noopener';
  make.target='_blank';
  nav.append(select,launch,make,tip,lab);
  const refreshSpaces=workspaces(nav,'bench',source=>visit('index',source));
  const resume=document.createElement('button');
  resume.id='resume-guide';
  resume.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M5 3H19V21L12 16 5 21Z"/><path d="M9 8H15"/></svg>';
  resume.setAttribute('aria-label','继续阅读');
  resume.title='继续阅读';
  resume.onclick=()=>visit('resume',resume);
  resume.hidden=true;
  try {resume.hidden=!localStorage.getItem('pearlite727.reading.v1')}catch{}
  document.addEventListener('pearlite-bookmark',()=>resume.hidden=false);
  document.body.append(nav,resume);
  // Pages adds a direct link to the source at the release commit. Give that
  // link its own name while keeping the same help action online and offline.
  const source=document.querySelector('a[href="./source-info.html"]');
  if(source){
    source.dataset.sourceLabel='';
    source.dataset.localized='';
  }
  const info=document.createElement('button');
  info.id='model-info';
  info.textContent='i';
  info.setAttribute('aria-label','使用说明与版本');
  info.onclick=()=>visit('boundaries',info);
  document.body.append(info);
  const compact=matchMedia('(max-width:480px)');
  compact.addEventListener('change',refresh);
  function refresh() {
    document.documentElement.dataset.learning=mode;
    refreshSpaces(locale);
    make.href=entryURL('./techne.html',locale);
    make.textContent=pair('工坊','Make',true);
    lab.href=entryURL('./research.html',locale,'datasets');
    lab.textContent=pair('实验室','Lab',true);
    if(source)source.textContent=label('源码',true);
    nav.setAttribute('aria-label',label("学习路径"));
    select.setAttribute('aria-label',label("学习模式"));
    select.replaceChildren(...Object.entries(modes).map(([key,name])=>new Option(label(name,true),key)));
    select.value=mode;
    launch.textContent=label(({discovery:"从这里开始",laboratory:"选实验",sandbox:"手册"})[mode],true);
    if(compact.matches)launch.textContent=label(
      ({discovery:"开始",laboratory:"选实验",sandbox:"手册"})[mode],true);
    tip.hidden=!!seen||mode!=='discovery';
    tip.textContent=label("初次见面？试着把钢冷却一度，看看里面多了什么。");
  }
  function visit(chapter,source) {
    seen='1';
    try {localStorage.setItem(modeKey+'.visited',seen)} catch {}
    tip.hidden=true;
    open(chapter,source);
  }
  select.onchange=()=>{
    mode=learningMode(select.value);
    try {localStorage.setItem(modeKey,mode)} catch {}
    refresh();
  };
  tip.onclick=()=>visit('phase-diagram',launch);
  launch.onclick=()=>visit(({discovery:'discover',laboratory:'praxis',sandbox:'index'})[mode],launch);
  document.addEventListener('pearlite-language',refresh);
  refresh();
}
