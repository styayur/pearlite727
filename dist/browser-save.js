import {decodeScene, saveKey} from './storage.js';

const name='pearlite727.workshop';
function open() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);
    let blocked=false;
    req.onupgradeneeded=()=>req.result.createObjectStore('scenes');
    req.onblocked=()=>{blocked=true;reject(Error('请关闭其他版本的台面后重试'))};
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>blocked?req.result.close():resolve(req.result);
  });
}
function run(db,mode,work) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('scenes',mode);
    tx.onabort=()=>reject(tx.error??new DOMException('写入中断','AbortError'));
    try {
      const request=work(tx.objectStore('scenes'));
      tx.oncomplete=()=>resolve(request?.result);
    } catch(error) {tx.abort();reject(error)}
  });
}
async function withStore(fn) {
  try {
    return await navigator.locks.request(name,async()=>{
      const db=await open();
      try {return await fn(db)} finally {db.close()}
    });
  } catch(e) {
    if(e.name==='QuotaExceededError')throw Error('浏览器存储空间不足，请导出现场 JSON');
    throw Error('浏览器存档失败：'+e.message+'。可尝试恢复副本或导出现场 JSON');
  }
}
function legacy() {
  const raw=localStorage.getItem(saveKey);
  if(raw!==null)decodeScene(raw);
  return raw;
}
const read=(db,key)=>run(db,'readonly',s=>s.get(key));
function validate(row) {
  if(row?.version!==1)throw Error('无法识别存档版本');
  return decodeScene(row.raw);
}
async function publish(db,raw,previous) {
  decodeScene(raw);
  // An interrupted staging write is never the active scene.
  await run(db,'readwrite',s=>s.put({version:1,raw},'pending'));
  const row=await read(db,'pending');
  if(row?.version!==1||row.raw!==raw)throw Error('存档读回不一致');
  await run(db,'readwrite',s=>{
    if(previous)s.put(previous,'previous');
    s.put(row,'active');
    s.delete('pending');
  });
  const saved=await read(db,'active');
  if(saved?.version!==1||saved.raw!==raw)throw Error('存档验证失败');
  return saved;
}
async function current(db) {
  const row=await read(db,'active');
  if(row!==undefined)return {row,scene:validate(row),migrated:false};
  const raw=legacy();
  return raw===null?{}:{row:await publish(db,raw),migrated:true};
}
export const migrate=()=>withStore(async db=>(await current(db)).migrated);
export const save=raw=>withStore(async db=>publish(db,raw,(await current(db)).row));
export const load=()=>withStore(async db=>{
  const {row,scene}=await current(db);
  if(!row)throw Error('此浏览器尚无重铸版存档');
  return scene??validate(row);
});
export async function backup() {
  const row=await withStore(db=>read(db,'previous')).catch(()=>undefined);
  if(row!==undefined)return validate(row);
  const raw=legacy();
  if(raw===null)throw Error('没有可读取的迁移副本或上一份现场');
  return decodeScene(raw);
}

// Never touch the open scene, research projects, language or reading progress.
export const clearScenes=()=>withStore(async db=>{
  localStorage.removeItem(saveKey);
  await run(db,'readwrite',s=>s.clear());
});
