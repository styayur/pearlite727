import {label} from './i18n.js';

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
  nav.append(select,launch,tip);
  document.body.append(nav);
  function refresh() {
    document.documentElement.dataset.learning=mode;
    nav.setAttribute('aria-label',label("学习路径"));
    select.setAttribute('aria-label',label("学习模式"));
    select.replaceChildren(...Object.entries(modes).map(([key,name])=>new Option(label(name,true),key)));
    select.value=mode;
    launch.textContent=label(({discovery:"从这里开始",laboratory:"选实验",sandbox:"手册"})[mode],true);
    if(matchMedia('(max-width:480px)').matches)launch.textContent=label(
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
