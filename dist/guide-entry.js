// Both reader entries have the same import map. Restrict early reads to the
// selected chapter. Importing these modules does not mount a chart or editor.
const id=location.hash.split('/')[1];
if(/^atlas-[1-9]\d*$/.test(id)){
  import('./guide-atlas.js').catch(()=>{});
  import('./guide-atlas-content.js').then(api=>api.loadChapter(id)).catch(()=>{});
}else if(id==='validation'){
  import('./validation-view.js').catch(()=>{});
  import('./lab-directory.js').then(api=>api.loadStudy(document,api.labs.find(t=>t.id===id))).catch(()=>{});
}
