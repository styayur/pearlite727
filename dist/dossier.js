import {version,legacyVersion,validate,sourceEligible} from './engineering-input.js';
import {simulate} from './engineering.js';

// Scene data contains inputs only. Neither calculated values nor any markup are
// ever accepted from the file. A replay interprets inputs with the named model.
export const recordLimit=12;
export const notes=['name','purpose','controls','prediction','observations','measured','error','discussion','conclusion'];
const exact=(obj,keys)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
function requireValid(condition) {
  if(!condition)throw Error('实验参数或记录无效');
}
export function checkNotes(memo) {
  requireValid(exact(memo,notes)&&notes.every(k=>typeof memo[k]==='string'&&memo[k].length<=1200));
}
export function checkRecord(record) {
  requireValid(exact(record,['model','id','serial','time','params','memo','source','committed']));
  const {model,id,serial,time,params,memo,source,committed}=record;
  requireValid((model===version||model===legacyVersion) && typeof id==='string' && Number.isSafeInteger(serial) && serial>0 &&
    typeof time==='string' && Number.isFinite(Date.parse(time)) && new Date(time).toISOString()===time &&
    typeof committed==='boolean');
  checkNotes(memo);
  requireValid(params?.material==='source'?sourceEligible(source):source===null&&!committed);
  if(source) for(const key of ['report','casebook','results','operations','committed','svg','__proto__'])
    requireValid(!Object.hasOwn(source,key));
  try {validate(id,params,source)} catch {requireValid(false)}
  if(committed) {
    const run=simulate(id,params,source,model);
    requireValid(run.pass && run.operations.length>0);
    return run.operations;
  }
}
export function checkBook(book) {
  requireValid(exact(book,['next','runs'])&&Number.isSafeInteger(book.next)&&book.next>0&&book.next<1e9&&
    Array.isArray(book.runs)&&book.runs.length<=recordLimit);
  let prev=0;
  for(const entry of book.runs){
    checkRecord(entry);
    requireValid(entry.serial>prev&&entry.serial<book.next);
    prev=entry.serial;
  }
}
export function archive(scene,{id,params,source=null,time,committed},applied=null) {
  requireValid(committed===undefined||committed===false);
  const book=scene.casebook??={next:1,runs:[]};
  requireValid(book.next<999999999);
  if(book.runs.length>=recordLimit)throw Error('已保存十二组方案，请先导出并移除一组');
  const memo=Object.fromEntries(notes.map(k=>[k,'']));
  const run={id,model:version,serial:book.next,time,committed:applied!==null,memo,
    params:structuredClone(params),source:params.material==='source'?structuredClone(source):null};
  const expected=checkRecord(run);
  if(applied!==null)requireValid(applied.length===expected.length&&expected.every(({op,effort},i)=>
    exact(applied[i],['op','effort']) && op===applied[i].op && effort===applied[i].effort));
  book.runs.push(run);
  book.next++;
  return run.serial;
}
export function changeRecord(scene,{serial,memo},remove=false) {
  const runs=scene.casebook?.runs;
  const index=runs?.findIndex(r=>r.serial===serial);
  requireValid(index>=0);
  if(remove)runs.splice(index,1);
  else {
    checkNotes(memo);
    runs[index].memo=structuredClone(memo);
  }
}
