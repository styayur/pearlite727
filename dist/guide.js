import {entryURL} from './revision.js';
import {workspaces} from './workspaces.js';
import {loadStudy} from './lab-directory.js';
import {catalog,knowledge} from './phase-knowledge.js';
import {experiments} from './guide-experiments.js';
import {names as instruments,fits} from './measurement-labels.js';
import {features} from './geometry-model.js';
import {lines} from './phase-map.js';
import {glossary,termMatches,discover} from './knowledge.js';
import { topics, anchorFor, references } from './guide-content.js';
import { constituents, presets } from './materials.js';
import { entryChapter, specimenIntro } from './guide-context.js';
import { isReference, fractionOf } from './kinetics.js';

import {registerText,english,languageControl,mode,pair} from './i18n.js';
import {handbook} from './guide-en.js';
for(const t of topics) {
  const [title,intro,...body]=handbook[t.id];
  registerText(t.title,title);
  registerText(t.intro,intro);
  body.forEach((p,i)=>registerText(t.paragraphs[i],p));
}

export { topics, anchorFor };
let figures;
const opened = new WeakMap();
const byId = new Map(topics.map(t => [t.id, t]));
const cssURL = new URL('./guide.css', import.meta.url).href;
const readingKey='pearlite727.reading.v1';
const order=[...new Set(topics.map(t=>t.group))].flatMap(group=>topics.filter(t=>t.group===group));
const index=new Map();
const normalize=s=>s.normalize('NFKC').toLowerCase();
const queryWords=query=>normalize(query.trim()).split(/\s+/).filter(Boolean);

// Excerpts are plain text from the chapter or its bilingual index. Never put
// user input into markup, a regular expression or a selector.
export function matchingSection(topic,query) {
  const words=queryWords(query);
  if(!topic.terms || !words.length)return null;
  const i=topic.terms.findIndex(pair=>words.every(w=>pair.some(t=>normalize(t).includes(w))));
  if(i<0)return null;
  return {id:topic.id+'/topic-'+(i+1),excerpt:topic.terms[i].join(' · ')};
}

export function searchExcerpt(topic,query) {
  const words=queryWords(query);
  if(!words.length)return '';
  const bodies=[topic.intro,...topic.paragraphs,...handbook[topic.id].slice(1)];
  if(topic.id==='discover')for(const term of glossary.filter(t=>termMatches(t,words))){
    const lines=[term.plain,term.definition,term.deep];
    bodies.push(...lines,...lines.map(english));
  }
  const labels=experimentIndex[topic.id]??[];
  bodies.push(...labels,...labels.map(english),topic.keywords??'');
  for(const sentence of bodies) {
    const s=normalize(sentence);
    const word=words.find(w=>s.includes(w));
    if(!word)continue;
    const pos=s.indexOf(word),a=Math.max(0,pos-18),b=Math.min(sentence.length,pos+word.length+32);
    return (a?'…':'')+sentence.slice(a,b)+(b<sentence.length?'…':'');
  }
  return mode==='en'?handbook[topic.id][1]:topic.intro;
}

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
  const words = queryWords(query);
  if (!words.length) return topics;
  return topics.filter(topic => {
    if(topic.id==='discover' && glossary.some(t=>termMatches(t,words)))return true;
    const labels=experimentIndex[topic.id]??[];
    if(!index.has(topic)) index.set(topic,[topic.keywords,...(topic.terms?.flat()??[]),topic.group,english(topic.group),...labels,...labels.map(english),topic.id, topic.title, topic.intro, ...topic.paragraphs, ...handbook[topic.id], ...topic.paragraphs.map(english)].join(' ').normalize('NFKC').toLowerCase());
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
  let refreshSpaces;
  const updateLang=()=>{
    refreshSpaces?.(mode);
    root.lang=mode==='en'?'en':'zh-CN';
    const lab=root.querySelector('[data-research]');
    if(lab){
      lab.href=entryURL('./research.html',mode,lab.dataset.research);
      lab.textContent=pair('进入研究实验室','Open research lab',true);
    }
    win.requestAnimationFrame(reveal);
  };
  updateLang();
  doc.addEventListener('pearlite-language',updateLang);
  root.setAttribute('aria-label', '材料手册');
  root.innerHTML = `<div class="pg-shell"><header class="pg-head"><button type="button" data-contents aria-label="目录与搜索" title="目录与搜索">目录与搜索</button><button type="button" data-back hidden title="回到上一处">返回</button>
    <span>材料手册</span><button type="button" class="pg-info" aria-keyshortcuts="I" aria-label="使用说明与版本" title="使用说明与版本">i</button><button type="button" data-close aria-label="返回现场" title="返回现场">返回现场</button></header>
    <div class="pg-body"><nav aria-label="手册目录" class="pg-nav"><label>搜索手册<input type="search" placeholder="如珠光体"></label>
    <div class="pg-list"></div>
    <div class="pg-meta"><button type="button" class="pg-about">使用说明与版本</button><a class="pg-source" href="https://github.com/styayur/pearlite727/tree/main" target="_blank" rel="noopener noreferrer">AGPL-3.0-only · <span>源码</span></a></div></nav><article class="pg-article"></article></div></div>`;
  root.querySelector('[data-close]').before(languageControl());
  host.replaceChildren(root);
  const article = root.querySelector('article');
  const nav = root.querySelector('.pg-nav');
  refreshSpaces=workspaces(root.querySelector('.pg-head'),'book');
  refreshSpaces(mode);
  const search = nav.querySelector('input');
  const list = nav.querySelector('.pg-list');
  const resize=new ResizeObserver(reveal);
  resize.observe(list);
  const menu = root.querySelector('[data-contents]');
  const back=root.querySelector('[data-back]');
  // History holds values only. Never keep the detached article or its listeners.
  const trail=[];
  const positions=new Map();
  const actions='a[href],button,summary,input,select,textarea,[tabindex="0"]';
  let active = '';
  let lastLink;
  let activeTarget='';
  let pendingFrame;
  back.onclick=()=>{
    const previous=trail.pop();
    if(previous)go(previous.id,true,previous);
  };
  root.querySelector('.pg-info').onclick=root.querySelector('.pg-about').onclick=()=>go('boundaries');
  let releaseFigure;
  let disposed = false;
  const collapsed=new Set();
  const desk={selected:item?.id,initial:null,world,onCommit,go};
  let readingTimer,drawerTop=0;
  function bookmark(){
    // Even if a first-time figure import is pending, this is already the
    // current chapter. Details indices are safe only after mounting the figure.
    const state={id:active,top:article.clientHeight?article.scrollTop:drawerTop};
    if(!article.querySelector('[aria-busy=true]'))
      state.details=[...article.querySelectorAll('details')].flatMap((d,i)=>d.open?[i]:[]);
    return state;
  }
  function remember(){
    win.clearTimeout(readingTimer);
    if(!active)return;
    try {win.localStorage.setItem(readingKey,JSON.stringify(bookmark()))} catch {}
  }
  article.addEventListener('scroll',()=>{
    win.clearTimeout(readingTimer);
    readingTimer=win.setTimeout(remember,250);
  },{passive:true});
  win.addEventListener('pagehide',remember);

  function directory(show) {
    // Narrow drawers hide the article with display:none. Capture its last
    // visible offset before the browser starts reporting zero scrollTop.
    if(show && article.clientHeight)drawerTop=article.scrollTop;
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
        if(search.value.trim()){
          const match=matchingSection(t,search.value);
          if(match){
            link.href='#guide/'+match.id;
            link.dataset.target=match.id;
          }
          const context=node(doc,'small',match?.excerpt??searchExcerpt(t,search.value),'pg-match');
          context.dataset.localized='';
          link.append(context);
        }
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

  function go(id, focus = true, saved=null, retry=false) {
    const [chapter,section='']=String(id).replace(/^#?guide\//,'').split('/');
    const next=anchorFor(chapter);
    const target=/^(?:math|sources|practice|topic-[1-9]\d?|model-[a-z0-9-]+)$/.test(section)?section:'';
    win.clearTimeout(readingTimer);
    win.cancelAnimationFrame(pendingFrame);
    if(active && !retry && (active!==next || target!==activeTarget)) {
      const state=bookmark();
      if(activeTarget)state.id+='/'+activeTarget;
      const clicked=lastLink??doc.activeElement;
      state.focus=[...article.querySelectorAll(actions)].indexOf(clicked);
      if(active==='discover')state.term=article.querySelector('input[type=search]')?.value;
      state.figure=releaseFigure?.snapshot?.();
      if(!saved) {
        trail.push(state);
        if(trail.length>32)trail.shift();
      }
      if(state.figure)positions.set(active,state.figure);
    }
    lastLink=null;
    back.hidden=!trail.length;
    releaseFigure?.();
    releaseFigure = null;
    active=next;
    activeTarget=target;
    const snapshot=saved?.figure??positions.get(active);
    const topic = byId.get(active);
    if(world) {
      scene=world.scene;
      if(item?.id)item=scene.items.find(p=>p.id===item.id)??item;
    }
    const hash = '#guide/' + active + (target?'/'+target:'');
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
    const labs={marine:'shaft',validation:'evidence',continuity:'fits',grains:'materials',curriculum:'courses',index:'courses',thermodynamics:'read/mat-gibbs'};
    if(Object.hasOwn(labs,active)){
      const a=node(doc,'a',pair('工程课程与实验','Engineering courses and labs',true));
      a.href=entryURL('./thalassa.html',mode,labs[active]);
      a.target='_blank';a.rel='noopener';a.dataset.localized='';
      group.append(' · ',a);
    }
    const research={validation:'calibration',marine:'reliability',thermodynamics:'fields',diffusion:'fields',grains:'metal',praxis:'personal',curriculum:'datasets'};
    if(Object.hasOwn(research,active)){
      const a=node(doc,'a',pair('进入研究实验室','Open research lab',true));
      a.href=entryURL('./research.html',mode,research[active]);
      a.dataset.research=research[active];
      a.target='_blank';a.rel='noopener';a.dataset.localized='';
      group.append(' · ',a);
    }
    if(active==='boundaries') {
      const version=doc.querySelector('meta[name=application-version]')?.content;
      const info=node(doc,'aside','','pg-context');
      info.append(node(doc,'strong','Pearlite727 · '+version),
        node(doc,'p','按 B 取材，E 操作，i 查看说明，Esc 返回。触屏可长按物品或空处。'),
        node(doc,'p','台面按 Ctrl / ⌘ + S 打开保存与载入，回车确认保存。工坊与实验室按此快捷键直接保存。'),
        node(doc,'p','应用采用 AGPL-3.0-only，原创教材采用 MIT。外部数据和文献按各自许可使用。'),
        chapterLink(doc,'index'),' · ',chapterLink(doc,'handling'),' · ',nav.querySelector('.pg-source').cloneNode(true));
      article.append(info);
    }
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
      if(disposed || !title.isConnected || figure?.hasAttribute('aria-busy'))return;
      if(saved) {
        const lookup=article.querySelector('.lexicon')?.previousElementSibling;
        if(lookup && saved.term){lookup.value=saved.term;lookup.dispatchEvent(new Event('input'))}
        if(Array.isArray(saved.details))article.querySelectorAll('details').forEach((d,i)=>d.open=saved.details.includes(i));
        const offset=Number(saved.top)||0;
        article.scrollTop=offset;
        if(saved.focus>=0 && doc.activeElement===title)
          article.querySelectorAll(actions)[saved.focus]?.focus({preventScroll:true});
        // WebKit can commit a delayed scroll to zero when the previous chapter
        // was replaced, even after the correct saved offset had taken effect.
        // Recheck once after layout, only while focus is still on this title.
        if(offset>0 && doc.activeElement===title)pendingFrame=win.requestAnimationFrame(()=>{
          if(!disposed && title.isConnected && doc.activeElement===title && article.scrollTop===0)
            article.scrollTop=offset;
        });
      } else if(target) {
        const section=target==='math'?article.querySelector('.at-math'):
          target==='practice'?article.querySelector('.tb-practice'):
          target==='sources'?article.querySelector('.at-refs'):
          target.startsWith('model-')?article.querySelector('[data-model="'+target.slice(6)+'"]'):
          article.querySelectorAll('.at-topic')[Number(target.slice(6))-1];
        if(!section)return;
        if(section.tagName==='DETAILS')section.open=true;
        section.tabIndex=-1;
        section.scrollIntoView({block:'start'});
        if(doc.activeElement===title)section.focus({preventScroll:true});
      }
    }
    const lazy=(module,mount)=>{
      figure.setAttribute('aria-busy','true');
      module.then(api=>{
        if(disposed || !figure.isConnected)return;
        releaseFigure=mount(api);
        figure.removeAttribute('aria-busy');
        win.cancelAnimationFrame(pendingFrame);
        pendingFrame=win.requestAnimationFrame(restore);
      }).catch(error=>{
        if(!figure.isConnected)return;
        figure.removeAttribute('aria-busy');
        delete figure.dataset.localized;
        figure.setAttribute('role','alert');
        figure.textContent='暂时无法载入，检查网络或离线包后再试。';
        const button=node(doc,'button','再试一次','pg-retry');
        button.onclick=()=>go(hash,true,saved,true);
        figure.append(button);
        console.warn(error);
      });
    };
    if(topic.figure==='discover')discover(figure);
    else if(topic.figure==='study')lazy(loadStudy(doc,topic,retry),api=>{
      figure.classList.add('ep-lab');
      figure.dataset.localized='';
      return api.mount(figure,{desk,snapshot,chapter:active});
    });
    else if(topic.figure==='atlas')lazy(
      Promise.all([retry?import('./guide-atlas.js?retry'):import('./guide-atlas.js'),
        (retry?import('./guide-atlas-content.js?retry'):import('./guide-atlas-content.js'))
          .then(api=>api.loadChapter(next,retry))]),
      ([api,items])=>api.mountAtlas(figure,next,items,snapshot));
    else if(topic.figure==='dossier')lazy(retry?import('./dossier-view.js?retry'):import('./dossier-view.js'),api=>api.mountDossier(figure,desk));
    else if(topic.figure==='engineering')lazy(Promise.all([
      retry?import('./engineering-view.js?retry'):import('./engineering-view.js'),
      retry?import('./dossier-view.js?retry'):import('./dossier-view.js')]),
      ([engine,records])=>engine.mountEngineering(figure,records.contextFor(desk,figure)));
    else if (figure) {
      const mount=api=>{
        figures=api;
        return api.mountFigure(figure, topic.figure, item, sampleIndex, coordinate, onProbe, snapshot);
      };
      if(figures)releaseFigure=mount(figures);
      else lazy(retry?import('./guide-figures.js?retry'):import('./guide-figures.js'),mount);
    }
    directory(false);
    markCurrent();
    article.scrollTop = 0;
    pendingFrame=win.requestAnimationFrame(()=>{reveal();restore()});
    if (focus) title.focus({ preventScroll: true });
  }

  function dispose() {
    if (disposed) return;
    remember();
    doc.dispatchEvent(new Event('pearlite-bookmark'));
    resize.disconnect();
    win.cancelAnimationFrame(pendingFrame);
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
      lastLink=link;
      go(link.dataset.target??link.dataset.chapter);
    }
  });
  // WebKit can leave focus on <body> after a pointer click in the guide.
  function navigationKeys(e) {
    if(e.defaultPrevented)return;
    if (!root.contains(e.target) && e.target!==doc.body) return;
    if(e.key.toLowerCase()==='i'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat&&!e.isComposing&&
      !e.target.closest('input,textarea,select,[contenteditable]')){
      e.preventDefault();root.querySelector('.pg-info').click();return;
    }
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
    if(win.location.hash.startsWith('#guide/'))go(win.location.hash);
  }
  if(host.tagName!=='MAIN')win.addEventListener('hashchange',route);
  let saved;
  if(anchor==='resume')try{
    const entry=JSON.parse(win.localStorage.getItem(readingKey));
    if(byId.has(entry?.id))saved={id:entry.id,
      top:Number.isFinite(entry.top)&&entry.top>=0?entry.top:0,
      details:Array.isArray(entry.details)?entry.details.filter(Number.isSafeInteger).slice(0,256):[]};
  }catch{}
  const [initial,section]=String(saved?.id??anchor??win.location.hash).replace(/^#?guide\//,'').split('/');
  go(entryChapter(initial,item)+(section?'/'+section:''),true,saved);
  if (active === 'index' && !win.matchMedia('(min-width: 761px)').matches) {
    directory(true);
    menu.focus({ preventScroll: true });
  }
  return dispose;
}
