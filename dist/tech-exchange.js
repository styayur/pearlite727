import {linkSample,verifyStudy,verifyResearch} from './cohesion.js';
import {equivalent} from './tech-project.js';
// Short lived, same-origin, in-memory exchange. Only random handoff IDs are
// placed in URLs. Both sides require an explicit choice before attaching data.
import {column} from './tech-structure.js';
import {entryURL} from './revision.js';
import {el,row,btn,grid,field,note,fmt,link,table,fold} from './tech-ui.js';
import {sampleStructure,micrographRows} from './tech-process.js';
import {tr} from './tech-process-labels.js';
import {report} from './tech-archive.js';
import {digest} from './archive.js';
import {mountEvidence} from './tech-observations.js';

const sessions=new Map();
function drop(id){
  const s=sessions.get(id);
  if(!s)return;
  s.channel.close();clearTimeout(s.timer);sessions.delete(id);
}
function send(ctx,photo,sample,resume=null){
  const {part,project,t}=ctx,token=crypto.randomUUID();
  if(resume&&!confirm(t('将此份完整研究档案复制到新窗口续做？原结果保留。','Continue with a copy of this full study in a new window? The original stays here.')))return;
  if(!resume&&!confirm(t('将工件副本、工艺与模拟截面交给新研究窗口？不含已附的实验文件。','Send a copy with process history and simulated section to a new Research window? Attached experiment files stay here.')))return;
  for(const id of sessions.keys())drop(id);
  const channel=new BroadcastChannel('pearlite727.study.'+token);
  const packet={projectId:project.id,partId:part.id,revision:part.revision,sample,
    piece:report(project,[part]).parts[0],photo,resume};
  let delivered=false;
  channel.onmessage=({data})=>{
    if(data==='ready'&&!delivered){
      delivered=true;
      ctx.attempt(async()=>{
        packet.link=await linkSample(project,part,sample,resume?.id);
        if(sessions.has(token))channel.postMessage({packet});
      });
      return;
    }
    if(!delivered||data?.type!=='response')return;
    ctx.attempt(async()=>{
      const s=data.study;
      if(!s||s.projectId!==project.id||s.partId!==part.id||s.revision!==part.revision)throw Error('Reference mismatch');
      if(!packet.link||!equivalent(sample,s.summary?.sample))throw Error('Sample mismatch');
      await verifyStudy(project,s,packet.link);
      if(s.archive){
        if(s.archive.length>24*1024**2)throw Error('Research ZIP > 18 MiB');
        const bytes=Uint8Array.from(atob(s.archive),c=>c.charCodeAt(0));
        if(await digest(bytes)!==s.sha256)throw Error('Research ZIP · SHA-256');
        const {unpack}=await import('./project.js');
        const nested=await unpack(new Blob([bytes]));
        verifyResearch(s,nested.project,equivalent);
      }
      if(!sessions.has(token))return;
      if(!confirm(t('将研究结果附加到此版本？','Attach these study results to this revision?')+' '+part.name+' · r'+part.revision)){
        channel.postMessage('declined');return;
      }
      const attached=ctx.attach(s,part);
      channel.postMessage(attached?'accepted':'declined');
      if(attached)drop(token);
    });
  };
  sessions.set(token,{channel,timer:setTimeout(()=>drop(token),30*60*1000)});
  const url=entryURL('./research.html',ctx.lang,'metal');
  url.searchParams.set('study',token);window.open(url,'_blank','noopener');
}
export function mountResearch(root,ctx){
  const {t,part,project,adjacent}=ctx;
  el(root,'h2',t('工件与试样','Workpiece and specimen'));
  if(!column(part.actual,ctx.location)){
    note(root,t('该处已被切除，请移到有材料的截面。','Material removed here. Move to a solid section.'));
    btn(row(root),'sample',t('调整位置','Move sample'),()=>ctx.go('structure'));
    return;
  }
  const section=sampleStructure(part,ctx.location,ctx.depth);
  const fields=table(root,[t('模拟取样','Simulated sample'),part.name]);
  fields(t('轴向位置','Axial position'),fmt(section.x)+' mm');
  fields(t('取样深度','Depth'),fmt(section.distance)+' mm');
  fields(t('组织示意','Structure'),tr(t,section.phase));
  fields(t('相对硬化指数','Hardening index'),fmt(section.hardness));
  const canvas=el(root,'canvas',null,'tech-plate');
  canvas.width=768;canvas.height=512;canvas.setAttribute('aria-label',t('模拟金相','Simulated micrograph'));
  const actions=row(root);
  btn(actions,'sample',t('调整位置','Move sample'),()=>ctx.go('structure'));
  const transfer=btn(actions,'transfer',t('送至研究实验室','Send to Research'),()=>send(ctx,photo,section),true);
  transfer.disabled=true;
  const progress=el(root,'progress');progress.max=1;progress.setAttribute('aria-label',t('模拟截面','Generate section'));
  note(root,t('模拟图不含实物标尺。只在同源窗口间交接，保留工坊窗口以接收结果。新交接将关闭旧通道，30 分钟后失效。','No physical scale is implied. Keep this window open. The same-origin link expires after 30 minutes or a new transfer.'));
  let photo=null,frame,dead=false;
  const it=micrographRows(canvas,part,ctx.location,ctx.depth);
  const cancel=btn(actions,'cancel-micro',t('取消','Cancel'),()=>{
    it.return();cancelAnimationFrame(frame);progress.hidden=cancel.hidden=true;
    btn(actions,'resume-micro',t('重新生成','Regenerate'),ctx.refresh);
  });
  function draw(){
    try{
      const start=performance.now();
      do{
        const r=it.next();
        if(r.done){
          progress.hidden=cancel.hidden=true;
          canvas.toBlob(blob=>{if(blob&&!dead){photo=blob;transfer.disabled=false}});return;
        }
        progress.value=r.value;
      }while(performance.now()-start<8);
      frame=requestAnimationFrame(draw);
    }catch(e){ctx.notice(e.message)}
  }
  draw();
  const studies=project.studies.filter(s=>s.partId===part.id);
  el(adjacent,'h3',t('已附加的研究结果','Attached studies')+' · '+studies.length);
  for(const s of studies){
    const d=fold(adjacent,s.kind+' · r'+s.revision+' · '+s.created.slice(0,10),true);
    note(d,s.summary.note||s.projectName);
    const r=row(d);
    btn(r,'study',t('来源与读数','Provenance and readings'),()=>ctx.detail(s.projectName,s.summary));
    if(s.archive)btn(r,'study-archive',t('下载研究 ZIP','Download research ZIP'),()=>ctx.download('Research-'+s.id+'.zip',
      Uint8Array.from(atob(s.archive),c=>c.charCodeAt(0)),'application/zip'));
    if(s.revision!==part.revision){note(d,t('工件已更新。此记录仅对应原版本。','Historical record. This part has changed.'));continue}
    if(s.archive&&s.link){
      btn(r,'study-resume',t('从副本续做','Continue from copy'),()=>send(ctx,null,s.summary.sample,s));
    }
    const alpha=field(grid(d),t('核对后的平均膨胀系数 µm/(m·K)','Reviewed expansion µm/(m·K)'),'alpha',part.material.alpha*1e6);
    note(d,t('请从实验报告核实材料、温区和单位。该值按用户输入记录。','Confirm material, temperature interval and units in the report. Recorded as user input.'));
    btn(row(d),'study-fork',t('用此参数建立分支','Branch with this value'),()=>{
      if(confirm(t('已核对实验依据和单位？','Have you checked the evidence and units?')))
        ctx.run('parameter',{id:s.id,alpha:alpha.valueAsNumber/1e6});
    });
  }
  mountEvidence(adjacent,ctx);
  return ()=>{dead=true;it.return();cancelAnimationFrame(frame);canvas.width=canvas.height=0;photo=null};
}
