import React from 'react';

type Transport=(path:string,init:RequestInit)=>Promise<Response>;
type Receipt={slotId:string;originalHash:string;byteLength:number;scientificUse:'NOT_GRANTED_BY_INTAKE';evidence_class:'TEST_ONLY'};
const base='/api/v1/manager/customer-adr-sources';
const maxBytes=128*1024;

export default function CustomerAdrSourcesPanelV1({transport}:{transport:Transport}){
 const [enabled,setEnabled]=React.useState(false),[slot,setSlot]=React.useState(''),[file,setFile]=React.useState<File|null>(null),[receipt,setReceipt]=React.useState<Receipt|null>(null),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState('');
 const generation=React.useRef(0);
 const clearAdmission=React.useCallback(()=>{
  generation.current++;setEnabled(false);setSlot('');setFile(null);setReceipt(null);setNotice('');setBusy(false);
 },[]);
 React.useEffect(()=>{
  const controller=new AbortController();let pending=false;
  const verify=async()=>{
   if(pending||controller.signal.aborted)return;pending=true;
   try{
    const r=await transport(base+'/admission',{method:'GET',cache:'no-store',signal:controller.signal});
    const edge=r.ok?await r.json():null;
    if(controller.signal.aborted)return;
    if(edge?.evidence_class==='TEST_ONLY'&&edge.scientificUse==='NOT_GRANTED_BY_INTAKE')setEnabled(true);
    else clearAdmission();
   }catch{if(!controller.signal.aborted)clearAdmission();}
   finally{pending=false;}
  };
  void verify();
  // Recheck only an admitted panel. A denied ordinary manager does not
  // continuously probe the administrator endpoint.
  const interval=enabled?window.setInterval(()=>void verify(),10000):null;
  const onFocus=()=>void verify();
  window.addEventListener('focus',onFocus);
  return ()=>{controller.abort();if(interval!==null)window.clearInterval(interval);window.removeEventListener('focus',onFocus);};
 },[transport,enabled,clearAdmission]);
 React.useEffect(()=>{
  if(!receipt||!enabled)return;
  const controller=new AbortController();let pending=false;
  const check=async()=>{
   if(pending||controller.signal.aborted)return;pending=true;
   try{
    const r=await transport(base+'/originals/'+encodeURIComponent(receipt.slotId),{method:'GET',cache:'no-store',signal:controller.signal});
    const v=r.ok?await r.json() as Receipt:null;
    if(!controller.signal.aborted&&(!v||v.slotId!==receipt.slotId||v.originalHash!==receipt.originalHash||v.byteLength!==receipt.byteLength||v.evidence_class!=='TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_INTAKE')){
     setReceipt(null);setNotice('原件读取授权或版本已变化，请重新核对。');
    }
   }catch{if(!controller.signal.aborted){setReceipt(null);setNotice('无法确认原件当前状态，请重新核对。');}}
   finally{pending=false;}
  };
  const interval=window.setInterval(()=>void check(),10000);
  return ()=>{controller.abort();window.clearInterval(interval);};
 },[transport,enabled,receipt]);
 if(!enabled)return null;
 const validSlot=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(slot);
 async function submit(method:'GET'|'POST'){
  if(!validSlot||method==='POST'&&(!file||file.size<1||file.size>maxBytes))return;
  const current=generation.current;
  setBusy(true);setReceipt(null);setNotice('');
  try{
   // Keep exact UTF-8 bytes. The library admission checks content digest and
   // accepts only the supported structured original, never browser claims.
   const raw=method==='POST'&&file?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer()):null;
   const init:RequestInit={method,cache:'no-store',...(raw===null?{}:{headers:{'content-type':'application/json'},body:JSON.stringify({original_utf8:raw})})};
   if(current!==generation.current)return;
   const r=await transport(base+'/originals/'+encodeURIComponent(slot),init);
   if(current!==generation.current)return;
   if(!r.ok){setNotice(r.status===403?'该资料当前没有所需授权。':r.status===404?'尚未找到已保留的原件。':r.status===409?'所选原件与准入版本不符。':r.status===413||r.status===415?'只接受 128 KiB 内的受支持 UTF-8 结构化原件。':'无法确认资料状态，请勿自动重复提交。');return;}
   const v=await r.json() as Receipt;
   if(current!==generation.current)return;
   if(v.slotId!==slot||v.evidence_class!=='TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_INTAKE'||typeof v.originalHash!=='string'||!Number.isSafeInteger(v.byteLength))throw Error();
   setReceipt(v);setNotice(method==='POST'?'已保存原件，未取得科学使用资格。':'已读回原件元数据。');
  }catch{if(current===generation.current)setNotice('无法确认资料状态，请用「读回元数据」核对，不自动重复提交。');}
  finally{if(current===generation.current)setBusy(false);}
 }
 return <section aria-label="客户农艺资料" style={{margin:16,padding:16}}>
  <details><summary>客户管理员 · 农艺资料（仅测试）</summary>
  <p>仅接受已准入的播种参数原件。上传不等于审核，也不会改写生产计划。</p>
  <label>资料编号 <input value={slot} disabled={busy} onChange={e=>{setSlot(e.target.value);setReceipt(null);setNotice('');}} autoComplete="off" maxLength={128}/></label>{' '}
  <label>结构化 UTF-8 原件 <input type="file" accept=".txt,.json,text/plain,application/json" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setReceipt(null);setNotice('');}}/></label>{' '}
  <button type="button" disabled={busy||!validSlot||!file||file.size<1||file.size>maxBytes} onClick={()=>void submit('POST')}>上传原件</button>{' '}
  <button type="button" disabled={busy||!validSlot} onClick={()=>void submit('GET')}>读回元数据</button>
  {file&&file.size>maxBytes&&<p>原件不得超过 128 KiB。</p>}
  <p role="status">{notice}</p>
  {receipt&&<dl><dt>原件 SHA-256</dt><dd style={{overflowWrap:'anywhere'}}>{receipt.originalHash}</dd><dt>文件大小</dt><dd>{receipt.byteLength} 字节</dd></dl>}
  </details>
 </section>;
}

