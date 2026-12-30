import {entryURL} from './revision.js';
// A short-lived same-origin channel passes one explicit snapshot to a new tab.
// No part of the specimen or the scene is put in the URL or persistent storage.
const name=id=>'pearlite727.copy.'+id;
export function copyForResearch(item,lang){
  const id=crypto.randomUUID(),channel=new BroadcastChannel(name(id));
  const copy=structuredClone(item);
  channel.onmessage=({data})=>{
    if(data==='ready')channel.postMessage({workpiece:copy});
    if(data==='received')channel.close();
  };
  setTimeout(()=>channel.close(),60000);
  const url=entryURL('./research.html',lang,'reliability');
  url.searchParams.set('copy',id);
  window.open(url,'_blank','noopener');
}
export function takeCopy(id){
  if(!/^[a-f\d-]{36}$/.test(id))return;
  const channel=new BroadcastChannel(name(id));
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{channel.close();reject(Error('Copy expired. Reopen from the workpiece.'))},10000);
    channel.onmessage=({data})=>{
      if(!data?.workpiece)return;
      clearTimeout(timer);channel.postMessage('received');channel.close();resolve(data);
    };
    channel.postMessage('ready');
  });
}
