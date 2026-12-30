// Ordinary single-disk ZIP only. Never extract paths to a filesystem or evaluate their contents.
export const bytes=s=>new TextEncoder().encode(s);
export const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function digest(value){
  const hash=await crypto.subtle.digest('SHA-256',typeof value==='string'?bytes(value):value);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc(data){
  let v=-1;
  for(const n of data)v=table[(v^n)&255]^(v>>>8);
  return (~v)>>>0;
}
function check(ok){if(!ok)throw Error('ZIP · invalid structure, checksum or size limit')}
function path(name){
  check(name.length>0&&name.length<=320&&!/[\\:\x00-\x1f]/.test(name)&&
    name.replace(/\/$/,'').split('/').every(s=>s&&s!=='.'&&s!=='..'));
  return name;
}
function header(length,magic){
  const a=new Uint8Array(length),view=new DataView(a.buffer);
  view.setUint32(0,magic,true);
  return {a,u:(offset,n)=>view.setUint16(offset,n,true),v:(offset,n)=>view.setUint32(offset,n,true)};
}
export function zip(files){
  const chunks=[],dir=[];
  let offset=0,size=0,count=0;
  for(const [key,value] of Object.entries(files)){
    const name=bytes(path(key)),data=typeof value==='string'?bytes(value):value;
    const local=header(30,0x04034b50),entry=header(46,0x02014b50),hash=crc(data);
    check(data instanceof Uint8Array&&++count<=512);
    local.u(4,20);local.u(6,2048);local.u(12,33);local.v(14,hash);
    local.v(18,data.length);local.v(22,data.length);local.u(26,name.length);
    entry.u(4,20);entry.a.set(local.a.subarray(4),6);entry.v(42,offset);
    chunks.push(local.a,name,data);dir.push(entry.a,name);
    offset+=30+name.length+data.length;size+=46+name.length;
    check(size+offset+22<=96*1024**2);
  }
  const end=header(22,0x06054b50);
  end.u(8,count);end.u(10,count);end.v(12,size);end.v(16,offset);
  return new Blob([...chunks,...dir,end.a],{type:'application/zip'});
}
export function openZip(data,{limit=96*1024**2,entries=512,signal}={}){
  check(data.length>=22&&data.length<=limit);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const u=i=>view.getUint16(i,true),v=i=>view.getUint32(i,true);
  let end=data.length-22;
  while(end>=0&&end>=data.length-65557&&v(end)!==0x06054b50)end--;
  check(end>=0&&v(end)===0x06054b50&&u(end+20)+end+22===data.length&&!v(end+4));
  const count=u(end+10),start=v(end+16),index=new Map();
  check(count&&count<=entries&&u(end+8)===count&&start+v(end+12)===end);
  let pos=start,total=0;
  for(let i=0;i<count;i++){
    check(pos+46<=end&&v(pos)===0x02014b50&&!(u(pos+8)&1)&&!u(pos+34));
    const method=u(pos+10),hash=v(pos+16),length=v(pos+20),size=v(pos+24),offset=v(pos+42);
    const name=path(text(data.subarray(pos+46,pos+46+u(pos+28))));
    check([0,8].includes(method)&&!index.has(name)&&(total+=size)<=limit&&offset+30<=start);
    check(v(offset)===0x04034b50&&u(offset+8)===method&&u(offset+6)===u(pos+8));
    // With a data descriptor (flag bit 3), local sizes may still be zero.
    if(!(u(pos+8)&8))check(v(offset+14)===hash&&v(offset+18)===length&&v(offset+22)===size);
    const head=offset+30+u(offset+26),at=head+u(offset+28);
    check(at+length<=start&&text(data.subarray(offset+30,head))===name);
    index.set(name,{at,length,size,method,hash});
    pos+=46+u(pos+28)+u(pos+30)+u(pos+32);
  }
  check(pos===end);
  return {names:[...index.keys()],async read(name,max=limit){
    signal?.throwIfAborted();
    const item=index.get(name);
    check(item&&item.size<=max);
    const {at,length,size,method,hash}=item;
    let body=data.subarray(at,at+length);
    if(method===8){
      const reader=new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      body=new Uint8Array(size);
      let used=0;
      try{
        for(;;){
          signal?.throwIfAborted();
          const {done,value}=await reader.read();
          if(done)break;
          check(used+value.length<=size);
          body.set(value,used);used+=value.length;
        }
        check(used===size);
      }finally{await reader.cancel().catch(()=>{})}
    }
    check(body.length===size&&crc(body)===hash);
    return body;
  }};
}
