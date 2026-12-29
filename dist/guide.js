import {catalog,knowledge} from './phase-knowledge.js';
import {experiments} from './guide-experiments.js';
import {names as instruments} from './instruments.js';
import {fits} from './fits-view.js';
import {features} from './geometry-lab.js';
import {lines} from './phase-map.js';
import {glossary,termMatches,discover} from './knowledge.js';
import { topics, anchorFor, references } from './guide-content.js';
import { constituents, presets } from './materials.js';
import { mountFigure } from './guide-figures.js';
import { entryChapter, specimenIntro } from './guide-context.js';
import { isReference, fractionOf } from './kinetics.js';

import {registerText,english,languageControl,mode} from './i18n.js';
import {handbook} from './guide-en.js';
for(const t of topics) {
  const [title,intro,...body]=handbook[t.id];
  registerText(t.title,title);
  registerText(t.intro,intro);
  body.forEach((p,i)=>registerText(t.paragraphs[i],p));
}

export { topics, anchorFor };
const opened = new WeakMap();
const byId = new Map(topics.map(t => [t.id, t]));
const cssURL = new URL('./guide.css', import.meta.url).href;
const readingKey='pearlite727.reading.v1';
const order=[...new Set(topics.map(t=>t.group))].flatMap(group=>topics.filter(t=>t.group===group));
const index=new Map();

function node(doc, tag, content, className) {
  const el = doc.createElement(tag);
  if (content) el.textContent = content;
  if (className) el.className = className;
  return el;
}

function chapterLink(doc, id) {
  const link = node(doc, 'a', byId.get(id).title);
  link.href = '#guide/' + id;
  link.dataset.chapter = id;
  return link;
}

// Index the same labels and explanations users encounter inside the figures.
const experimentIndex={
  praxis:["焊接",...Object.values(experiments).flatMap(([title,metric,,,controls,why])=>
    [title,metric,why,...Object.values(controls).map(p=>p[0])])],
  measurement:Object.values(instruments),
  geometry:Object.values(features).flat(),
  fits:[...Object.values(fits),"基孔制","基轴制","尺寸链",'IT6 IT7 IT8'],
  precision:["合格率","误差分布","装配成功率"],
  'phase-diagram':['A1 A3 A4 Acm',...catalog.flatMap(k=>knowledge(k).aliases),...lines.flatMap(l=>[l.id,l.note])]
};
export function searchTopics(query) {
  const words = query.trim().normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return topics;
  return topics.filter(topic => {
    if(topic.id==='discover' && glossary.some(t=>termMatches(t,words)))return true;
    const labels=experimentIndex[topic.id]??[];
    if(!index.has(topic)) index.set(topic,[topic.keywords,topic.group,english(topic.group),...labels,...labels.map(english),topic.id, topic.title, topic.intro, ...topic.paragraphs, ...handbook[topic.id], ...topic.paragraphs.map(english)].join(' ').normalize('NFKC').toLowerCase());
    return words.every(word => index.get(topic).includes(word));
  });
}

function context(doc, item) {
  const aside = node(doc, 'aside', '', 'pg-context');
  const name = item.name || item.id;
  aside.append(node(doc, 'strong', (item.stored ? '个人收藏' : item.id && item.history ? '现场' : '物品栏') + ' · ' + name));
  const recipe = item.recipe;
  const model = presets.find(p => p.id === recipe?.id);
  const values = [];
  if (isReference(item)) {
    values.push('MC-2-2', item.kinetics.holdT === null ? '待等温处理' : item.kinetics.holdT + ' °C 等温',
      '贝氏体 ' + +(fractionOf(item) * 100).toFixed(1) + '%（measured）');
  }
  if (model) values.push(recipe.name || model.name);
  if (Number.isFinite(recipe?.carbon)) values.push(recipe.carbon + ' wt%C');
  if (Number.isFinite(item.thermal?.temperature)) values.push(+item.thermal.temperature.toFixed(1) + ' °C');
  if (Array.isArray(item.marks)) values.push(item.marks.length + ' 处加工痕迹');
  if (item.parts?.length) values.push(item.parts.length + ' 个部件');
  aside.append(node(doc, 'span', values.join(' · ')));
  if (model && item.thermal?.structure && 'solidFraction' in item.thermal) {
    const parts = constituents(item);
    const row = node(doc, 'div', '此刻可观察　');
    for (const part of parts) {
      const link = chapterLink(doc, entryChapter(part.id, item));
      link.textContent = part.name;
      row.append(link, '　');
    }
    aside.append(row);
  }
  return aside;
}

/** Mount in the supplied host. Return an idempotent disposer for router-driven exits. */
export function openGuide(host, { anchor, item = null, scene, world, onCommit, sampleIndex, coordinate, onProbe, onClose } = {}) {
  opened.get(host)?.();
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  if (![...doc.querySelectorAll('link[rel="stylesheet"]')].some(l => l.href === cssURL)) {
    const sheet = node(doc, 'link');
    sheet.rel = 'stylesheet';
    sheet.href = cssURL;
    doc.head.append(sheet);
  }
  const previousFocus = doc.activeElement;
  const root = node(doc, 'section', '', 'pg-guide');
  const updateLang=()=>{
    root.lang=mode==='en'?'en':'zh-CN';
    win.requestAnimationFrame(reveal);
  };
  updateLang();
  doc.addEventListener('pearlite-language',updateLang);
  root.setAttribute('aria-label', '材料手册');
  root.innerHTML = `<div class="pg-shell"><header class="pg-head"><button type="button" data-contents>目录与搜索</button>
    <span>珠熹 727 · 材料手册</span><button type="button" data-close>返回现场</button></header>
    <div class="pg-body"><nav aria-label="手册目录" class="pg-nav"><label>搜索手册<input type="search" placeholder="术语或章节名"></label>
    <div class="pg-list"></div>
    <a class="pg-source" href="https://github.com/styayur/pearlite727/tree/main" target="_blank" rel="noopener noreferrer">AGPL-3.0-only · <span>源码</span></a></nav><article class="pg-article"></article></div></div>`;
  root.querySelector('[data-close]').before(languageControl());
  host.replaceChildren(root);
  const article = root.querySelector('article');
  const nav = root.querySelector('nav');
  const search = nav.querySelector('input');
  const list = nav.querySelector('.pg-list');
  const resize=new ResizeObserver(reveal);
  resize.observe(list);
  const menu = root.querySelector('[data-contents]');
  let active = '';
  let releaseFigure;
  let disposed = false;
  const collapsed=new Set();
  const desk={selected:item?.id,initial:null,world,onCommit,go};
  let readingTimer;
  function remember(){
    win.clearTimeout(readingTimer);
    if(!active || !article.clientHeight)return;
    try {win.localStorage.setItem(readingKey,JSON.stringify({id:active,top:article.scrollTop,
      details:[...article.querySelectorAll('details')].flatMap((d,i)=>d.open?[i]:[])}))} catch {}
  }
  article.addEventListener('scroll',()=>{
    win.clearTimeout(readingTimer);
    readingTimer=win.setTimeout(remember,250);
  },{passive:true});
  win.addEventListener('pagehide',remember);

  function directory(show) {
    root.classList.toggle('pg-browsing', show);
    menu.setAttribute('aria-expanded', String(show || win.matchMedia('(min-width: 761px)').matches));
    if(show)reveal();
  }

  function reveal(){
    if(disposed)return;
    const link=list.querySelector('[aria-current]');
    if(!link || !list.clientHeight)return;
    const r=link.getBoundingClientRect(),b=list.getBoundingClientRect();
    if(r.top<b.top || r.bottom>b.bottom)list.scrollTop+=r.top-b.top-b.height*.35;
  }
  function drawList() {
    list.replaceChildren();
    const found = searchTopics(search.value);
    for (const group of new Set(found.map(t => t.group))) {
      const section=node(doc,'details');
      section.open=!!search.value||!collapsed.has(group)||byId.get(active)?.group===group;
      section.ontoggle=()=>{
        if(!search.value&&section.isConnected) section.open?collapsed.delete(group):collapsed.add(group);
      };
      section.append(node(doc,'summary',group));
      list.append(section);
      for (const t of found.filter(t => t.group === group)) {
        const link = chapterLink(doc, t.id);
        link.dataset.number=String(order.indexOf(t)+1).padStart(2,'0');
        if (t.id === active) link.setAttribute('aria-current', 'page');
        section.append(link);
      }
    }
    if (!list.childElementCount) list.append(node(doc, 'p', '没有找到相关章节。试试“形核”或“压痕”。'));
  }
  function markCurrent(){
    if(!list.childElementCount)return drawList();
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const next=list.querySelector('[data-chapter="'+active+'"]');
    if(next){
      next.setAttribute('aria-current','page');
      next.closest('details').open=true;
    }
  }

  function go(id, focus = true, saved=null) {
    remember();
    releaseFigure?.();
    releaseFigure = null;
    active = anchorFor(id);
    const topic = byId.get(active);
    if(world) {
      scene=world.scene;
      if(item?.id)item=scene.items.find(p=>p.id===item.id)??item;
    }
    const hash = '#guide/' + active;
    if (win.location.hash !== hash) win.history.replaceState(win.history.state, '', hash);
    article.classList.toggle('pg-phase', topic.figure === 'phase');
    article.dataset.topic=active;
    article.replaceChildren();
    const title = node(doc, 'h1', topic.title);
    title.tabIndex = -1;
    const intro = specimenIntro(active, item, scene);
    const group=node(doc,'div',topic.group,'pg-group');
    group.dataset.number=String(order.indexOf(topic)+1).padStart(2,'0');
    article.append(group, title, node(doc, 'p', intro || topic.intro, 'pg-intro'));
    if (item) article.append(context(doc, item));
    if (intro) article.append(node(doc, 'p', topic.intro));
    const figure = topic.figure && node(doc, 'figure');
    if (figure) article.append(figure);
    const learning=doc.documentElement.dataset.learning??'discovery';
    if(learning==='laboratory'&&topic.group==="学习路径"){
      const paths=node(doc,'div','','pg-links lab-navigation');
      for(const id of ['praxis','phase-diagram','engineering','dossier','measurement','fits','geometry','precision']){
        if(id!==active)paths.append(chapterLink(doc,id));
      }
      article.insertBefore(paths,figure??null);
    }
    let reading=article;
    for(const [i,p] of topic.paragraphs.entries()){
      if(i===1&&learning==='discovery'){
        reading=node(doc,'details');
        reading.append(node(doc,'summary',"展开原理与边界"));
        article.append(reading);
      }
      reading.append(node(doc,'p',p));
    }
    if (topic.sources.length) {
      const details = node(doc, 'details');
      details.append(node(doc, 'summary', '出处与适用范围'));
      for (const key of topic.sources) {
        const [title, url] = references[key];
        const link = node(doc, 'a', title);
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        details.append(link);
      }
      details.append(node(doc, 'small', '外部原文需联网'));
      article.append(details);
    }
    const more = node(doc, 'footer');
    more.append(node(doc, 'h2', active === 'index' ? '从这里读起' : '接着读'));
    for (const id of topic.related) more.append(chapterLink(doc, id));
    article.append(more);
    const pagination=node(doc,'div','','pg-pages');
    for(const dir of [-1,1]){
      const next=order[order.indexOf(topic)+dir];
      if(!next)continue;
      const link=chapterLink(doc,next.id);
      link.rel=dir<0?'prev':'next';
      link.prepend(node(doc,'small',dir<0?'上一章':'下一章'));
      pagination.append(link);
    }
    article.append(pagination);
    function restore(){
      if(!saved || disposed || !title.isConnected)return;
      article.querySelectorAll('details').forEach((d,i)=>{if(saved.details?.includes?.(i))d.open=true});
      article.scrollTop=Number(saved.top)||0;
    }
    const lazy=(module,mount)=>{
      figure.setAttribute('aria-busy','true');
      module.then(api=>{
        if(disposed || !figure.isConnected)return;
        releaseFigure=mount(api);
        figure.removeAttribute('aria-busy');
        restore();
      }).catch(error=>{
        if(!figure.isConnected)return;
        figure.removeAttribute('aria-busy');
        figure.setAttribute('role','alert');
        figure.textContent='资源未载入，请检查离线包或网络后重新打开本章。';
        console.error(error);
      });
    };
    if(topic.figure==='discover')discover(figure);
    else if(topic.figure==='atlas')lazy(import('./guide-atlas.js'),api=>api.mountAtlas(figure,active));
    else if(topic.figure==='dossier')lazy(import('./dossier-view.js'),api=>api.mountDossier(figure,desk));
    else if(topic.figure==='engineering')lazy(Promise.all([import('./engineering-view.js'),import('./dossier-view.js')]),
      ([engine,records])=>engine.mountEngineering(figure,records.contextFor(desk,figure)));
    else if (figure) releaseFigure = mountFigure(figure, topic.figure, item, sampleIndex, coordinate, onProbe);
    directory(false);
    markCurrent();
    article.scrollTop = 0;
    win.requestAnimationFrame(()=>{reveal();restore()});
    if (focus) title.focus({ preventScroll: true });
  }

  function dispose() {
    if (disposed) return;
    remember();
    doc.dispatchEvent(new Event('pearlite-bookmark'));
    resize.disconnect();
    win.removeEventListener('pagehide',remember);
    win.removeEventListener('hashchange',route);
    disposed = true;
    releaseFigure?.();
    doc.removeEventListener('pearlite-language',updateLang);
    doc.removeEventListener('keydown', navigationKeys);
    root.remove();
    opened.delete(host);
    if (previousFocus?.isConnected && (doc.activeElement === doc.body || host.contains(doc.activeElement))) {
      previousFocus.focus({ preventScroll: true });
    }
  }
  function close() {
    dispose();
    onClose?.();
  }
  search.addEventListener('input', drawList);
  menu.onclick = () => {
    const show = !root.classList.contains('pg-browsing');
    directory(show);
    if (show) search.focus();
    else menu.focus({preventScroll:true});
  };
  root.querySelector('[data-close]').onclick = close;
  root.addEventListener('click', e => {
    const link = e.target.closest('a[data-chapter]');
    if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      go(link.dataset.chapter);
    }
  });
  // WebKit can leave focus on <body> after a pointer click in the guide.
  function navigationKeys(e) {
    if(e.defaultPrevented)return;
    if (!root.contains(e.target) && e.target!==doc.body) return;
    if(e.key==='Tab' && host.id==='reader') {
      const controls=[...root.querySelectorAll('button,a[href],input,select,summary,[tabindex="0"]')].filter(n=>!n.disabled && n.getClientRects().length);
      const first=controls[0],last=controls.at(-1);
      if(e.shiftKey && doc.activeElement===first || !e.shiftKey && doc.activeElement===last) {
        e.preventDefault();(e.shiftKey?last:first)?.focus();
      }
    }
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      if(root.classList.contains('pg-browsing') && menu.offsetWidth){
        directory(false);menu.focus();return;
      }
      close();
    }
  }
  doc.addEventListener('keydown', navigationKeys);
  opened.set(host, dispose);
  function route(){
    if(win.location.hash.startsWith('#guide/'))go(anchorFor(win.location.hash));
  }
  if(host.tagName!=='MAIN')win.addEventListener('hashchange',route);
  let saved;
  if(anchor==='resume')try{saved=JSON.parse(win.localStorage.getItem(readingKey))}catch{}
  go(entryChapter(saved?.id ?? anchor ?? win.location.hash, item),true,saved);
  if (active === 'index' && !win.matchMedia('(min-width: 761px)').matches) {
    directory(true);
    menu.focus({ preventScroll: true });
  }
  return dispose;
}
