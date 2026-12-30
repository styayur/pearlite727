// Carry only the chosen language and this build's cache identity between
// pages. One-use transfer tokens and unrelated query strings stay behind.
const rev=new URL(import.meta.url).searchParams.get('rev');
export function entryURL(path,locale,chapter=''){
  const url=new URL(path,location.href);
  url.searchParams.set('lang',locale==='both'?'bi':locale);
  if(rev)url.searchParams.set('rev',rev);
  url.hash=chapter;
  return url;
}

// A browser can cache /, /index.html and ?lang=... separately. Leave the open
// document and its unsaved state intact while offering the current entry URL.
export function watchVersion(){
  if(!rev)return;
  let pending=false;
  async function check(){
    if(pending||document.hidden)return;
    pending=true;
    try{
      const res=await fetch('./version.json?rev='+rev,{cache:'no-store'});
      if(!res.ok)return;
      const {commit}=await res.json();
      if(!/^[a-f0-9]{40}$/.test(commit)||rev===commit)return;
      const a=document.getElementById('upgrade')??document.createElement('a');
      // Reading a chapter or selecting a different lab may use pushState
      // without emitting hashchange. Resolve again at activation time.
      const update=()=>{
        const url=new URL(location.href);
        url.searchParams.set('rev',commit);
        a.href=url.href;
      };
      a.id='upgrade';a.target='_blank';a.rel='noopener';
      a.onfocus=a.onpointerdown=a.oncontextmenu=a.onclick=update;
      update();
      a.textContent=['请先备份 · 在新窗口打开新版','Save first · Open update in new tab'][document.documentElement.lang==='en'?1:0];
      document.body.append(a);
    }catch{/* A local offline copy may have no network. Never discard it. */}
    finally{pending=false}
  }
  window.addEventListener('online',check);
  window.addEventListener('pageshow',check);
  document.addEventListener('visibilitychange',check);
  if(document.readyState==='complete')check();
}
