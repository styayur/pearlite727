// Only decode named raster formats after inspecting their actual magic,
// dimensions and compressed size. Never follow URLs embedded in a project.
export const maxBytes=16*1024**2;
function check(ok,key='format'){if(!ok)throw new RangeError(key)}
function dimensions(width,height,type){
  check(width>0&&height>0&&width<=8192&&height<=8192&&width*height<=16_777_216,'resolution');
  return {width,height,type};
}
const tag=(v,i,length)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+i,length));
export function identify(bytes){
  check(bytes.byteLength>12&&bytes.byteLength<=maxBytes,'size');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const magic=v.getUint32(0);
  if(magic===0x49492a00||magic===0x4d4d002a)return tiffInfo(v);
  if(magic===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&tag(v,12,4)==='IHDR'){
    return dimensions(v.getUint32(16),v.getUint32(20),'image/png');
  }
  if(magic===0x52494646&&tag(v,8,4)==='WEBP'){
    const type=tag(v,12,4);
    if(type==='VP8X'){
      check(!(v.getUint8(20)&2));
      return dimensions(1+(v.getUint32(24,true)&0xffffff),1+(v.getUint32(26,true)>>>8),'image/webp');
    }
    if(type==='VP8L'){
      const word=v.getUint32(21,true);
      return dimensions(1+(word&0x3fff),1+((word>>>14)&0x3fff),'image/webp');
    }
    if(type==='VP8 ')return dimensions(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383,'image/webp');
  }
  if(v.getUint16(0)===0xffd8){
    let k=2;
    while(k+8<v.byteLength&&v.getUint8(k)===255){
      while(v.getUint8(k)===255)k++;
      const marker=v.getUint8(k++);
      if([192,193,194].includes(marker))return dimensions(v.getUint16(k+5),v.getUint16(k+3),'image/jpeg');
      const n=v.getUint16(k);check(n>=2);k+=n;
    }
  }
  throw new RangeError('format');
}
function tiffInfo(v){
  const le=v.getUint8(0)===73,u16=i=>v.getUint16(i,le),u32=i=>v.getUint32(i,le);
  const start=u32(4),entries=u16(start);
  check(entries<=512&&u32(start+2+entries*12)===0,'tiff');
  const tags=new Map();
  for(let i=0;i<entries;i++){
    const k=start+2+12*i,id=u16(k);
    if(![256,257,258,259,262,273,274,277,278,279,284,317,338,339].includes(id))continue;
    const type=u16(k+2),count=u32(k+4),size=type===3?2:4;
    check([3,4].includes(type)&&count>0&&count<=8192&&!tags.has(id),'tiff');
    const a=count*size<=4?k+8:u32(k+8);
    tags.set(id,Array.from({length:count},(_,j)=>(type===3?u16:u32)(a+size*j)));
  }
  const get=(key,def)=>tags.get(key)?.[0]??def;
  const info=dimensions(get(256),get(257),'image/tiff');
  const spp=get(277,1),photo=get(262),compression=get(259,1),predictor=get(317,1);
  const rows=get(278,info.height),offsets=tags.get(273),sizes=tags.get(279),depth=get(258);
  check(get(274,1)===1&&get(284,1)===1&&[1,5,32773].includes(compression)&&[1,2].includes(predictor)&&
    (tags.get(339)??[1]).every(n=>n===1)&&tags.get(258)?.every(t=>t===depth)&&
    ((spp===1&&[0,1].includes(photo)&&(depth===8||(depth===16&&predictor===1)))||
      (photo===2&&depth===8&&(spp===3||(spp===4&&get(338)===2))))&&
    rows>0&&offsets?.length===Math.ceil(info.height/rows)&&sizes?.length===offsets.length,'tiff');
  return {...info,le,spp,photo,compression,predictor,rows,offsets,sizes,depth};
}
function unpack(input,size,compression){
  const out=new Uint8Array(size);
  let i=0,k=0;
  if(compression===1){
    check(input.length===size,'tiff');out.set(input);return out;
  }
  if(compression===32773){
    while(i<input.length&&k<size){
      const n=input[i++];
      if(n===128)continue;
      const length=n<128?n+1:257-n;
      check(k+length<=size&&i+(n<128?length:1)<=input.length,'tiff');
      if(n<128){out.set(input.subarray(i,i+length),k);i+=length}
      else out.fill(input[i++],k,k+length);
      k+=length;
    }
  }else{
    // TIFF 6.0 LZW, MSB first, early code width change. Dictionary entries
    // point to strings already written in this strip (including the KwKwK case).
    const begin=new Uint32Array(4096),length=new Uint16Array(4096);
    let width=9,next=258,previous=-1;
    while(i+width<=input.length*8&&k<size){
      const j=i>>3,word=input[j]<<16|input[j+1]<<8|input[j+2];
      const code=(word>>>(24-width-(i&7)))&((1<<width)-1);
      i+=width;
      if(code===256){width=9;next=258;previous=-1;continue}
      if(code===257)break;
      const start=k;
      if(code<256)out[k++]=code;
      else{
        check(previous>=0&&code<=next,'tiff');
        const pos=code===next?previous:begin[code],n=code===next?k-previous+1:length[code];
        check(n>0&&k+n<=size,'tiff');
        for(let t=0;t<n;t++)out[k++]=out[pos+t];
      }
      if(previous>=0&&next<4096){
        begin[next]=previous;length[next++]=start-previous+1;
        if(width<12&&next===(1<<width)-1)width++;
      }
      previous=start;
    }
  }
  check(k===size,'tiff');return out;
}
export function decodeTIFF(bytes){
  const info=identify(bytes);
  check(info.type==='image/tiff','tiff');
  const {width:w,height:h,offsets,sizes,rows,spp,predictor,compression,depth,le,photo}=info;
  const rgba=new Uint8ClampedArray(w*h*4);
  let consumed=0;
  for(let b=0,k=0;b<offsets.length;b++){
    const n=w*Math.min(rows,h-b*rows);
    consumed+=sizes[b];check(consumed<=bytes.length&&offsets[b]+sizes[b]<=bytes.length,'tiff');
    const input=bytes.subarray(offsets[b],offsets[b]+sizes[b]);
    const raw=unpack(input,n*spp*depth/8,compression);
    if(predictor===2)for(let i=spp;i<raw.length;i++)if(i%(w*spp)>=spp)raw[i]+=raw[i-spp];
    const v=new DataView(raw.buffer);
    for(let i=0;i<n;i++,k+=4){
      if(spp===1){
        const g=depth===16?Math.round(v.getUint16(i*2,le)/257):raw[i];
        rgba[k]=rgba[k+1]=rgba[k+2]=photo?g:255-g;
      }else{
        rgba[k]=raw[i*spp];rgba[k+1]=raw[i*spp+1];rgba[k+2]=raw[i*spp+2];
      }
      rgba[k+3]=spp===4?raw[i*spp+3]:255;
    }
  }
  return {width:w,height:h,rgba};
}
export async function decode(bytes){
  const {width,height,type}=identify(bytes);
  const canvas=document.createElement('canvas');
  const g=canvas.getContext('2d',{willReadFrequently:true});
  if(type==='image/tiff'){
    const {rgba}=decodeTIFF(bytes);
    canvas.width=width;canvas.height=height;
    g.putImageData(new ImageData(rgba,width,height),0,0);
  }else{
    const bmp=await createImageBitmap(new Blob([bytes],{type}));
    try{
      check((width===bmp.width&&height===bmp.height)||(width===bmp.height&&height===bmp.width));
      canvas.width=bmp.width;canvas.height=bmp.height;
      g.drawImage(bmp,0,0);
    }finally{bmp.close()}
  }
  return {canvas,type};
}
export async function digest(bytes){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function base64(bytes){
  let data='';
  for(let i=0;i<bytes.length;i+=12288)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)));
  return data;
}
export async function unpackImage(field,data){
  check(typeof data==='string'&&data.length<=Math.ceil(maxBytes/3)*4,'size');
  const raw=atob(data),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  check(await digest(bytes)===field.sha256,'digest');
  const {canvas}=await decode(bytes);
  check(canvas.width===field.width&&canvas.height===field.height,'resolution');
  return canvas;
}
