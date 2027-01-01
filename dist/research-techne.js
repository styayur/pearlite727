import {validateLink,observations as readings,sameLink} from './cohesion.js';
import {add,button,download} from './research-ui.js';
import {active,pack,unpack,selectSpecimen} from './project.js';
import {base64,digest} from './metal-codec.js';

export async function receive(token,{t,owner,render,change,error}){
  if(!/^[0-9a-f-]{36}$/.test(token))throw Error('Transfer ID');
  const channel=new BroadcastChannel('pearlite727.study.'+token);
  const data=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{channel.close();reject(Error(t('交接已失效','Transfer expired')))},20000);
    channel.onmessage=({data})=>{
      if(!data?.packet)return;
      clearTimeout(timer);resolve(data.packet);
    };
    channel.postMessage('ready');
  });
  const {piece,photo,projectId,partId,revision,sample,resume,link}=data;
  validateLink(link);
  if(link.projectId!==projectId||link.partId!==partId||link.revision!==revision||
     link.materialId!==piece.material.id||link.previous!==(resume?.id??null))throw Error('Transfer mismatch');
  const p=owner();
  const message=resume?t('在新项目中继续原试样的实验？','Continue this specimen in a new project?'):
    t('将模拟图作为新试样导入？','Open the simulated image as a new specimen?');
  if(!confirm(message+' '+piece.name)){
    channel.close();return render('metal');
  }
  const fresh=()=>owner()===p&&p.specimens.length===1&&!active(p).experiments.length;
  if(!fresh())throw Error('A fresh project is required');
  if(resume){
    if(!resume.archive||resume.archive.length>24*1024**2)throw Error('Research ZIP > 18 MiB');
    const bytes=Uint8Array.from(atob(resume.archive),c=>c.charCodeAt(0));
    if(await digest(bytes)!==resume.sha256)throw Error('Research ZIP · SHA-256');
    const {project}=await unpack(new Blob([bytes]));
    const src=selectSpecimen(project,resume.summary.specimen);
    if(!fresh()||project.parent!==resume.summary.research||!sameLink(src.engineering,resume.link))throw Error('Specimen changed');
    Object.assign(p,project);
  }
  const s=active(p);
  s.engineering=link;
  if(!resume){
    s.code=piece.name.trim().slice(0,90);s.status='SIMULATION';s.treatment=sample.phase;
    p.title=('Technē · '+s.code).slice(0,90);
    p.notes=JSON.stringify({projectId,partId,revision,model:link.model,structure:sample.phase,source:'simulation',seed:piece.seed,x:sample.x,depth:sample.depth});
  }
  change();
  const specimenId=s.id,researchId=p.id;
  const deck=document.createElement('details');deck.id='engineering-record';
  document.getElementById('sample-bar').after(deck);
  add(deck,'summary',t('模拟工件','Simulated workpiece')+' · '+piece.name+' · r'+revision+' · '+t('附加研究结果','Return results'));
  add(deck,'p',t('副本只用于研究。可添加实测照片对照，或在实验台导入对应力学试验表。请保留来源、标尺和试样关系。','This is a copy. Compare with a measured photo or import a matching mechanical test in Laboratory. Record provenance and scale.'));
  add(deck,'p',piece.material.id+(link.carbon===null?'':' · '+Number(link.carbon.toPrecision(7))+' wt% C')+' · '+piece.mass.toFixed(3)+' g · x '+sample.x.toFixed(3)+' mm · '+sample.phase+' · '+partId);
  add(deck,'p',t('模拟形貌 L0（示意） · 硬化 L1（趋势）','Simulated morphology L0 (illustration) · Hardening L1 (trend)')+
    ' · '+t('深度','Depth')+' '+link.distance.toFixed(3)+' mm · '+link.materialId+' · '+projectId);
  const actions=add(deck,'div',null,'rs-transfer');
  button(actions,t('工艺 JSON','Process JSON'),()=>download(partId+'.json',JSON.stringify(piece,null,2)));
  const note=add(add(deck,'label',t('分析结论及试样对应依据','Analysis and specimen correspondence')),'textarea');
  note.maxLength=1500;note.id='study-note';
  const raw=add(add(deck,'label',t('同时附完整研究 ZIP，含原表、照片、标注与元数据','Attach full study ZIP with raw data, photos, annotations and metadata')),'input');
  raw.type='checkbox';raw.id='study-raw';
  const status=add(deck,'p');status.setAttribute('role','status');
  const send=button(deck,t('返回结果副本','Send results back'),async()=>{
    try{
      // Atomic batch import replaces the in-memory project while preserving
      // its persistent project/specimen identity. A different project is unsafe.
      const p=owner(),s=active(p);
      if(p.id!==researchId||s.id!==specimenId)throw Error(t('请切回原试样','Return to the original specimen'));
      if(!confirm(t('发送本试样分析摘要和已选择的附件？','Send this specimen summary and the selected attachments?')))return;
      if(!sameLink(s.engineering,link))throw Error('Sample changed');
      const observations=readings(s);
      const study={link,projectId,partId,revision,projectName:p.title,kind:'Research',created:new Date().toISOString(),
        summary:{research:p.id,parent:p.parent,specimen:s.id,code:s.code,observations,note:note.value,source:'user',sample}};
      if(raw.checked){
        const blob=await pack(p,{raw:true,metadata:true,annotations:true});
        if(blob.size>18*1024**2)throw Error('Research ZIP > 18 MiB');
        const bytes=new Uint8Array(await blob.arrayBuffer());
        study.archive=base64(bytes);study.sha256=await digest(bytes);
      }
      if(owner()!==p||active(p)!==s)throw Error('Specimen changed');
      channel.postMessage({type:'response',study});
      status.textContent=t('请在原工坊窗口确认。','Confirm in the original workshop window.');
      setTimeout(()=>{if(!send.disabled)status.textContent=t('如通道已失效，请导出项目。','Export the project if the link expired.')},30000);
    }catch(e){error(e)}
  });
  send.id='send-study';
  channel.onmessage=({data})=>{
    if(data==='accepted'){send.disabled=true;status.textContent=t('工件已附上研究副本','Study copy attached');channel.close()}
    else if(data==='declined')status.textContent=t('工件未修改','Workpiece unchanged');
  };
  window.addEventListener('pagehide',()=>channel.close(),{once:true});
  await render('metal',resume?undefined:{simulation:new File([photo],'SIMULATION-'+partId+'.png',{type:'image/png'})});
}
