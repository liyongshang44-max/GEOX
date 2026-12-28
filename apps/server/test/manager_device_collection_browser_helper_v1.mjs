// Browser acceptance driver only. It observes the actual current native
// directory and manager click; no source, registration, field binding or
// authority is injected. Old native test configurations remain usable.
import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
// Acceptance diagnostics only: expose counts, known issue classes and schema
// comparisons, never response bytes, device IDs/names, URLs or credential data.
export function summarizeDeviceDirectoryForAcceptanceV1(body,status=200){
 const d=Array.isArray(body?.devices)?body.devices:[],p=body?.connection_proposal,ps=Array.isArray(p?.devices)?p.devices:[],issues=Array.isArray(body?.connection_issues)?body.connection_issues:[];
 const knownIssues=['IDENTITY_OR_SCOPE_UNRESOLVED','ROLE_UNRESOLVED','ROLE_CONFLICT'];
 const shape=(x)=>Array.isArray(x?.metrics)?x.metrics.map(m=>({metric:m?.metric,label:m?.label,unit:m?.unit,group:m?.group})):null;
 return {status,directory_count:d.length,available_count:d.filter(x=>x?.status==='AVAILABLE_TO_CONNECT').length,connected_count:d.filter(x=>x?.status==='CONNECTED').length,
  directory_flags:{ok:body?.ok===true,test_only:body?.test_only===true,production_eligible:body?.production_eligible===true,action_authority:body?.action_authority===true},
  proposal_present:!!body&&Object.hasOwn(body,'connection_proposal'),issues_present:!!body&&Object.hasOwn(body,'connection_issues'),
  proposal_count:Array.isArray(p?.device_ids)?p.device_ids.length:0,proposal_devices_count:ps.length,proposal_read_only:p?.purpose==='READ_ONLY_SIMULATED_DEVICE_CONNECTION'&&p?.action_authority===false,
  field_matches:!!p&&p.field_id===body?.field_id,issue_reasons:issues.map(x=>knownIssues.includes(x?.reason)?x.reason:'UNKNOWN_ISSUE'),
  role_duplicates:ps.length-new Set(ps.map(x=>x?.role)).size,proposal_metric_shape_matches:ps.map(x=>{const native=d.find(y=>y?.device_id===x?.device_id);return {directory_metrics:Array.isArray(native?.metrics)?native.metrics.length:0,proposal_metrics:Array.isArray(x?.metrics)?x.metrics.length:0,exact_native_match:!!native&&JSON.stringify(shape(native))===JSON.stringify(shape(x))};})};
}
export async function connectNativeManagerDeviceSetThroughUiV1({page,card,prefix,deviceIds,read,input,requireCollection=false,loseResponse=false}){
 const endpoint=prefix+'/resources/device-connections',expected=[...deviceIds].sort(),initial=await read(endpoint);
 console.log('D29_INDEPENDENT_NATIVE_DIRECTORY',JSON.stringify(summarizeDeviceDirectoryForAcceptanceV1(initial)));
 assert.equal(initial.action_authority,false);assert.equal(initial.test_only,true);
 assert.equal(initial.devices.filter(d=>d.status==='CONNECTED').length,0,'NO_PREBOUND_SIMULATOR_REQUIRED_FOR_THIS_ACCEPTANCE');
 if(initial.connection_proposal){
  const proposal=initial.connection_proposal;
  assert.deepEqual(proposal.device_ids,expected);assert.deepEqual(proposal.devices.map(d=>d.device_id),expected);assert.equal(proposal.purpose,'READ_ONLY_SIMULATED_DEVICE_CONNECTION');assert.equal(proposal.action_authority,false);
  assert.deepEqual(initial.connection_issues,[]);
  const group=card.getByRole('region',{name:'系统自动匹配的设备集合'});
  try{await expect(group.getByText('已匹配 '+expected.length+' 台设备',{exact:true})).toBeVisible({timeout:30000});}
  catch(e){
   const knownStatus=['正在核对获准连接的设备','连接资料范围或能力无法核实；不会要求补填设备技术参数。','系统已识别可安全关联本田的设备；请一次核对并授权集合。','部分设备仍需核实；不自动绑定不明确的设备。','已读取当前关联设备；无需重复连接。','没有获准连接的设备；无设备仍可继续基础管理。','选择已获准且已适配的设备，确认一次即可连接。','尚无获准连接入口或当前无连接权限；不影响基础生产管理。','登录已失效，请重新登录。','连接资料暂不可读取，系统会自动重新核对。'];
   const statuses=await card.getByRole('status').allTextContents().catch(()=>[]);
   console.log('D29_COLLECTION_DOM_DIAGNOSTIC',JSON.stringify({card_count:await card.count(),collection_count:await group.count(),collection_button_count:await card.getByRole('button',{name:'一次确认全部已匹配设备',exact:true}).count(),legacy_select_count:await card.getByLabel('可连接设备',{exact:true}).count(),known_statuses:statuses.map(s=>knownStatus.includes(s)?s:'OTHER_STATUS_REDACTED')}));
   throw e;
  }
  await expect(group.getByRole('listitem')).toHaveCount(expected.length);
  for(const d of proposal.devices)await expect(group.getByText(d.display_name,{exact:true})).toBeVisible();
  await expect(card.getByText(/不授予设备执行或生产控制权限/)).toBeVisible();await expect(card.locator('input,textarea,select')).toHaveCount(0);
  const batch=endpoint+'/batch',button=group.getByRole('button',{name:'一次确认全部已匹配设备',exact:true}),pattern='**'+batch;
  let nativeReceipt=null,posts=0;
  const observe=request=>{if(request.method()==='POST'&&new URL(request.url()).pathname.startsWith(endpoint+'/'))posts++;};
  page.on('request',observe);
  const lose=async route=>{
   if(route.request().method()!=='POST')return route.continue();
   const original=await route.fetch();assert.equal(original.status(),200);nativeReceipt=await original.json();
   await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:'TEST_ONLY_COLLECTION_RESPONSE_UNAVAILABLE'})});
  };
  if(loseResponse)await page.route(pattern,lose);
  try{
   const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===batch,{timeout:60000});await button.click();input('DEVICE_CONNECTION_COLLECTION_CONFIRMATION',{device_count:expected.length});
   const response=await posted;const sent=response.request().postDataJSON();
   assert.deepEqual(sent,{proposal_sha256:proposal.proposal_sha256,device_ids:expected});assert.equal(response.status(),loseResponse?503:200);
   if(!loseResponse)nativeReceipt=await response.json();
   assert(nativeReceipt&&nativeReceipt.ok===true&&nativeReceipt.status==='CONNECTED'&&nativeReceipt.field_id===initial.field_id&&nativeReceipt.action_authority===false&&nativeReceipt.test_only===true&&nativeReceipt.production_eligible===false);assert.deepEqual(nativeReceipt.device_ids,expected);
   await expect(card.getByText('已核验 '+expected.length+' 台设备关联本田，系统正在重新读取设备能力和观测。',{exact:true})).toBeVisible({timeout:90000});
   await expect(button).toHaveCount(0);assert.equal(posts,1,'EXACT_ONE_MANAGER_COLLECTION_POST_NO_AUTOMATIC_RETRY');
   const directory=await read(endpoint),resources=await read(prefix+'/resources');
   assert.equal(directory.connection_proposal,null);assert.equal(directory.action_authority,false);assert.deepEqual(directory.devices.filter(d=>d.status==='CONNECTED').map(d=>d.device_id).sort(),expected);
   assert.equal(resources.action_authority,false);
   for(const d of expected){const matches=resources.devices.filter(x=>x.device_id===d);assert.equal(matches.length,1);assert.equal(matches[0].source,'CURRENT_DEVICE_BINDING_PROJECTION');assert(Number.isSafeInteger(matches[0].bound_ts_ms)&&matches[0].bound_ts_ms>0);assert.equal(matches[0].availability,null);assert.equal(matches[0].installation,null);}
   return {mode:'COLLECTION',device_count:expected.length,manager_connection_inputs:1,manager_connection_posts:posts,browser_response_status:response.status(),native_transaction_status:200,lost_response_reconciled:loseResponse,automatic_post_retries:0,actual_network_discovery:false,physical_execution:false};
  }finally{page.off('request',observe);if(loseResponse)await page.unroute(pattern,lose);}
 }
 assert(!requireCollection&&!loseResponse,'EXACT_SERVER_COLLECTION_PROPOSAL_REQUIRED');
 // Historical role-less test configuration: original single route compatibility.
 for(const device of deviceIds){
  const select=card.getByLabel('可连接设备',{exact:true});await expect(select).toBeVisible();await select.selectOption(device);
  await expect(card.getByText(/系统已识别能力/)).toBeVisible();assert.equal(await card.locator('input,textarea').count(),0);
  const post=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===endpoint+'/'+device);
  await card.getByRole('button',{name:'确认连接到本田',exact:true}).click();const ack=await post;assert.equal(ack.status(),200,await ack.text());const body=await ack.json();assert.equal(body.field_id,initial.field_id);assert.equal(body.device_id,device);assert.equal(body.action_authority,false);input('DEVICE_CONNECTION_CONFIRMATION');
  await expect(card.getByText('已确认连接到本田，系统正在重新读取设备能力和观测。',{exact:true})).toBeVisible({timeout:15000});
 }
 const directory=await read(endpoint);assert.equal(directory.devices.filter(d=>d.status==='CONNECTED').length,expected.length);
 return {mode:'LEGACY_SINGLE_CONNECTIONS',device_count:expected.length,manager_connection_inputs:expected.length,manager_connection_posts:expected.length,actual_network_discovery:false,physical_execution:false};
}
