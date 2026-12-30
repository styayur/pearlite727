import {terms} from './terms.js';

const modes=['zh','en','bi'], key='pearlite727.lang';
export function language(query,saved) {
  const mode=({bilingual:'bi','zh-CN':'zh'})[query]??query;
  return modes.includes(mode)?mode:modes.includes(saved)?saved:'zh';
}
export let mode='zh';
const han=/\p{Script=Han}/u;
const phrases=new RegExp(Object.keys(terms).sort((a,b)=>b.length-a.length)
  .map(t=>t.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('|'),'gu');
const articles=new Map();
export function registerText(zh,en) {articles.set(zh,en)}
export function english(raw) {
  const s=raw.trim();
  if(articles.has(s))return articles.get(s);
  if(Object.hasOwn(terms,s))return terms[s];
  if(!han.test(s))return raw;
  // Older scene labels compose names, units and event fragments. Match whole
  // phrases before shorter terms and leave identifiers and measurements intact.
  return s.replace(phrases,t=>' '+terms[t]+' ').replaceAll('、',', ').replaceAll('。','. ')
    .replaceAll('，',', ').replaceAll('（','(').replaceAll('）',')').replaceAll('：',' — ')
    .replace(/\s+([,.)])/g,'$1').replace(/ {2,}/g,' ').trim();
}
export function pair(zh,en,compact=false) {
  if(mode==='zh'||!en||zh===en)return zh;
  if(mode==='en')return en;
  if(!compact)return zh+'\n'+en;
  const shared=zh.match(/^(?:°C · |· |s · |°C |Fe₃C |δ )/)?.[0];
  if(shared && en.startsWith(shared))return zh+' ('+en.slice(shared.length)+')';
  return zh+' ('+en+')';
}
export function label(zh,compact=false) {
  if(mode==='zh'||!han.test(zh))return zh;
  const en=english(zh);
  if(mode==='bi' && /\d/.test(zh) && !articles.has(zh) && !Object.hasOwn(terms,zh.trim()))
    return zh.replace(phrases,t=>pair(t,terms[t],true));
  return pair(zh,en,compact);
}

// A reversible boundary for existing DOM renderers. Never replace an element,
// a form value or a listener. Detached menu layers retain only weak entries.
const source=new WeakMap();
const attrs=['aria-label','title','placeholder','alt'];
function renderText(node,attr) {
  const el=attr?node:node.parentElement;
  if(!el||el.closest('[data-language], [data-localized], script, style, textarea'))return;
  const current=attr?node.getAttribute(attr):node.data;
  if(!current)return;
  const record=source.get(node)??{};
  const previous=record[attr];
  const raw=previous?.out===current?previous.raw:current;
  if(!han.test(raw))return;
  const out=label(raw,!!attr||el.matches('option,svg *,dt,dd'));
  record[attr]={raw,out};
  source.set(node,record);
  if(out!==current) {
    if(attr)node.setAttribute(attr,out);
    else node.data=out;
  }
}
export function localize(root) {
  if(root.nodeType===3)return renderText(root,'');
  if(root.nodeType!==1)return;
  if(root.matches('[data-language]')){root.value=mode;return}
  if(root.matches('[data-localized],script,style,textarea'))return;
  for(const attr of attrs)if(root.hasAttribute(attr))renderText(root,attr);
  for(const node of root.childNodes)localize(node);
}
export function setLanguage(next) {
  mode=language(next);
  try{localStorage.setItem(key,mode)}catch{}
  const url=new URL(location.href);
  url.searchParams.set('lang',mode);
  history.replaceState(history.state,'',url);
  apply();
}
function apply() {
  document.documentElement.dataset.lang=mode;
  document.documentElement.lang=mode==='en'?'en':'zh-CN';
  localize(document.body);
  localize(document.querySelector('title'));
  document.dispatchEvent(new Event('pearlite-language'));
}
const compactLanguage=()=>matchMedia('(max-width:760px)').matches?'中 / EN':'中英对照 / Bilingual';
export function languageControl() {
  const menu=document.createElement('select');
  menu.dataset.language='';
  menu.setAttribute('aria-label','语言 / Language');
  for(const [i,name] of ['简体中文','English',compactLanguage()].entries())
    menu.add(new Option(name,modes[i]));
  menu.value=mode;
  menu.onchange=()=>setLanguage(menu.value);
  return menu;
}
export function installLanguage() {
  // One listener for connected menus, including restored handbook views.
  matchMedia('(max-width:760px)').addEventListener('change',()=>{
    for(const item of document.querySelectorAll('select[data-language] option[value=bi]'))item.text=compactLanguage();
  });
  let saved;
  try{saved=localStorage.getItem(key)}catch{}
  mode=language(new URL(location.href).searchParams.get('lang'),saved);
  apply();
  new MutationObserver(changes=>{
    if(mode==='zh')return;
    for(const change of changes) {
      if(change.type==='attributes')renderText(change.target,change.attributeName);
      else if(change.type==='characterData')renderText(change.target,'');
      else for(const node of change.addedNodes)if(node.isConnected)localize(node);
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs});
}
