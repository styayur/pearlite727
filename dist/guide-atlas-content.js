import {recoveredChapters} from './lesson-retry.js';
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
