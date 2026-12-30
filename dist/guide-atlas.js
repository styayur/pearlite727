import {recoveredChapters} from './lesson-retry.js';
import {mode, pair} from './i18n.js';
import {topics} from './guide-content.js';
import {handbook} from './guide-en.js';
import {atlasIndex} from './guide-atlas-index.js';

// The directory is the allowlist. Each successful chapter import is cached by
// the module loader. A rejected chapter has one alternate URL for recovery.
export async function loadChapter(id,retry=false,display=true) {
  if(!atlasIndex.some(row=>row.id===id))throw new RangeError('Unknown atlas chapter');
  const url=new URL('./guide-'+id+'.json',import.meta.url);
  retry=retry||recoveredChapters.has(id);
  if(retry)url.search='retry';
  // The global knowledge index uses terms and references only.
  // Leave each chapter's practice and textbook material demand-loaded.
  if(!display){
    const {default:items}=await import(url.href,{with:{type:'json'}});
    if(retry)recoveredChapters.add(id);
    return items;
  }
  const supplement=new URL('./textbook-'+id.slice(6)+'.json'+url.search,import.meta.url);
  const [chapter,book]=await Promise.all([import(url.href,{with:{type:'json'}}),
    import(supplement.href,{with:{type:'json'}}),chapterStyles(globalThis.document,retry)]);
  if(retry)recoveredChapters.add(id);
  return Object.assign([...chapter.default],{book:book.default});
}
import ui from './guide-atlas-labels.json' with {type:'json'};
import library from './guide-atlas-references.json' with {type:'json'};
import {engineeringReferences} from './engineering-references.js';
import {exercises} from './guide-atlas-models.js';
import {derivation} from './guide-atlas-plots.js';

import extension from './textbook-sources.json' with {type:'json'};
import {practice,chapterLink,listenLanguage} from './textbook-practice.js';

export const sources = [...library,...engineeringReferences,...extension];
const byId = new Map(sources.map(r => [r.id,r]));
const style = new URL('./guide-atlas.css',import.meta.url).href;
// A deep link is positioned on the first frame after mounting. Wait for
// chapter metrics so a late stylesheet cannot leave that anchor off screen.
function chapterStyles(doc,retry){
  if(!doc)return;
  let sheet=doc.querySelector('link[data-atlas]');
  if(sheet?.sheet)return;
  return new Promise((resolve,reject)=>{
    const add=!sheet;
    if(add){
      sheet=doc.createElement('link');
      sheet.rel='stylesheet';
      const href=new URL(style);
      if(retry)href.searchParams.set('retry','1');
      sheet.href=href.href;
      sheet.dataset.atlas='';
    }
    sheet.addEventListener('load',resolve,{once:true});
    sheet.addEventListener('error',()=>{
      sheet.remove();
      reject(new Error('Chapter stylesheet unavailable'));
    },{once:true});
    if(add)doc.head.append(sheet);
  });
}
const tr = p => pair(...p,true);

export function citation(r) {
  return [r.authors.join(', ') || r.publisher, '(' + (r.year ?? 'n.d.') + ')', r.title,
    r.edition, r.publisher, r.chapter, r.page, r.doi && 'DOI ' + r.doi, r.url,
    '[accessed ' + r.accessed + ']'].filter(Boolean).join('. ');
}
const escapeTex = s => String(s).replace(/[&$#_%]/g, c => '\\'+c);
export function bibtex(records) {
  return records.map(r => {
    const fields = {
      title:'{'+escapeTex(r.title)+'}',
      [r.id==='selection'?'editor':'author']: r.authors.map(name=>'{'+escapeTex(name)+'}').join(' and '),
      year:r.year, publisher:escapeTex(r.publisher), doi:r.doi, url:r.url, urldate:r.accessed,
      note:escapeTex([r.edition,r.chapter,r.page].filter(Boolean).join(', '))
    };
    return '@misc{pearlite-'+r.id+',\n'+Object.entries(fields).filter(([,v])=>v)
      .map(([k,v])=>'  '+k+' = {'+v+'}').join(',\n')+'\n}';
  }).join('\n\n')+'\n';
}
function save(doc,name,content,type) {
  const url = URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  const a=doc.createElement('a');
  a.href=url;
  a.download=name;
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}

export function mountAtlas(host,id,items,saved) {
  const doc=host.ownerDocument;
  if(!items) throw new RangeError('Unknown atlas chapter');
  host.classList.add('atlas');
  host.dataset.localized='';
  function el(tag,text='',cls='') {
    const n=doc.createElement(tag);
    if(cls)n.className=cls;
    if(typeof text==='string')n.textContent=text;
    else if(text[0]===text[1])n.textContent=text[0];
    else for(const lang of mode==='bi'?[0,1]:[mode==='en'?1:0]) {
      const span=el('span',text[lang]);
      span.lang=lang?'en':'zh-CN';
      n.append(span);
    }
    return n;
  }
  function button(label,action) {
    const b=el('button',label);
    b.type='button';
    b.onclick=action;
    return b;
  }
  function focus(n) {
    n.focus({preventScroll:true});
    n.scrollIntoView({block:'start'});
  }
  const models=exercises.filter(m=>m.chapter===id);
  const values=new Map(saved?.values);
  const readings=[...items,...models].map(t=>t.refs);
  const refs=[...new Set(readings.flat())].map(key=>byId.get(key));
  const preference='pearlite727.textbook.depth.v1';
  let preferred=0;
  try {preferred=Number(doc.defaultView.localStorage.getItem(preference))}catch{}
  let depth=[0,1,2,3].includes(saved?.depth)?saved.depth:[0,1,2,3].includes(preferred)?preferred:0;
  const book=items.book;
  const workbook=saved?.workbook?structuredClone(saved.workbook):{kind:'concept',variant:0,drafts:{}};
  host.dataset.depth=String(depth);
  let from;
  function render() {
    const open=[...host.querySelectorAll('details')].map(d=>d.open);
    host.replaceChildren();
    const bar=el('div','','at-bar');
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label',tr(ui.level));
    const source=el('details','','at-refs');
    const list=el('ol');
    function level(index,remember=true) {
      depth=index;
      if(remember)try{doc.defaultView.localStorage.setItem(preference,String(index))}catch{}
      [...bar.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
      const lessons=host.querySelectorAll('.at-unit');
      for(const unit of lessons)unit.open=index>0;
      host.querySelectorAll('.at-derivation,.tb-inquiry').forEach(d=>d.open=index>=2);
      host.dataset.depth=String(index);
      source.open=index===3;
      if(!remember)return;
      if(index===3)focus(source.firstChild);
      else if(index===2&&host.querySelector('.at-math'))focus(host.querySelector('.at-math'));
    }
    ui.levels.forEach((label,i)=>bar.append(button(label,()=>level(i))));
    host.append(bar);
    const jump=el('div','','tb-contents');
    if(book){
      const go=button(['练习','Exercises'],()=>{
        const area=host.querySelector('.tb-practice');
        area.open=true;
        focus(area.firstChild);
      });
      jump.append(go,chapterLink(el,'curriculum',['路径','Study paths']));
      host.append(jump);
    }
    function cite(ids,parent) {
      const cluster=el('span','','at-cite');
      for(const key of ids) {
        const index=refs.findIndex(r=>r.id===key);
        const b=button('['+(index+1)+']',()=>{
          from=b;
          source.open=true;
          focus(list.children[index]);
        });
        b.setAttribute('aria-label',tr(ui.source)+' '+(index+1)+' · '+refs[index].title);
        b.title=refs[index].title;
        cluster.append(b);
      }
      parent.append(cluster);
    }
    items.forEach((t,i)=>{
      const section=el('section','','at-topic');
      const title=el('h2',t.term);
      title.dataset.ordinal=String(i+1).padStart(2,'0');
      const intro=el('p',t.intuition);
      cite(t.refs,intro);
      const details=el('details','','at-unit');
      const target=topics.find(topic=>topic.id===t.related);
      const link=el('a',tr(ui.linked)+' · '+pair(target.title,handbook[t.related][0],true));
      link.dataset.chapter=t.related;
      link.href='#guide/'+t.related;
      const summary=el('summary',tr(ui.show));
      summary.setAttribute('aria-label',tr(ui.show)+' · '+tr(t.term));
      const limit=el('p',t.limit,'at-limit');
      limit.prepend(el('strong',tr(ui.scope)+' · '));
      details.append(summary,el('p',t.mechanism));
      if(t.study)details.append(el('p',t.study));
      details.append(limit);
      if(t.inquiry){
        const analysis=el('details','','tb-inquiry');
        analysis.append(el('summary',['深入推演与验证','Examine the reasoning']),el('p',t.inquiry));
        details.append(analysis);
      }
      details.append(link);
      section.append(title,intro,details);
      host.append(section);
    });
    const math=el('section','','at-math');
    math.tabIndex=-1;
    math.append(el('h2',ui.math));
    for(const m of models)math.append(derivation(m,{doc,el,button,cite},values));
    host.append(math);
    if(book)host.append(practice(book,{el,button},workbook));
    source.append(el('summary',ui.source));
    if(book){
      const evidence=el('p',book.evidence);
      cite(book.refs,evidence);
      source.append(el('h3',['读证据','Read the evidence']),evidence,el('p',book.investigate));
    }
    source.append(el('p',ui.external));
    const controls=el('div','','at-bar');
    controls.append(button(tr(ui.export),()=>save(doc,id+'.bib',bibtex(refs),'application/x-bibtex')),
      button(tr(ui.full),()=>save(doc,'Pearlite727.bib',bibtex(sources),'application/x-bibtex')),
      button(tr(ui.download),()=>save(doc,'academic-sources.json',JSON.stringify(sources,null,2),'application/json')));
    source.append(controls,list);
    for(const r of refs) {
      const row=el('li');
      row.tabIndex=-1;
      const link=el('a',r.title);
      link.href=r.url;
      link.target='_blank';
      link.rel='noopener noreferrer';
      const meta=[r.authors.join(', '),r.year??'n.d.',r.publisher,r.edition,r.chapter,r.page,r.doi&&'DOI '+r.doi].filter(Boolean);
      row.append(link,el('p',meta.join(' · ')),el('p',r.supportedClaims.join(' · ')));
      for(const [label,value] of [[ui.data,r.dataScope],[ui.caveat,r.limitations],[ui.license,r.license],[ui.access,r.accessed]])
        row.append(el('div',tr(label)+' · '+value));
      const status=el('span');
      status.setAttribute('role','status');
      row.append(button(tr(ui.copy),async()=>{
        try {
          await doc.defaultView.navigator.clipboard.writeText(citation(r));
          status.textContent=tr(ui.copied);
        } catch {
          const box=el('textarea');
          box.readOnly=true;
          box.value=citation(r);
          box.setAttribute('aria-label',tr(ui.manual));
          status.replaceChildren(box);
          box.focus();
          box.select();
        }
      }),button(tr(ui.back),()=>focus(from?.isConnected ? from : bar.firstChild)),status);
      list.append(row);
    }
    host.append(source);
    level(depth,false);
    if(open.length)host.querySelectorAll('details').forEach((d,i)=>d.open=open[i]??d.open);
  }
  render();
  const dispose=listenLanguage(host,'.at-bar,.tb-contents,summary,h2,h3,p,.at-equation,.at-plot,.tb-kind,.tb-variants,.tb-answer,.tb-check,.at-refs li>a',render);
  dispose.snapshot=()=>({values:[...values],depth,workbook:structuredClone(workbook)});
  return dispose;
}
