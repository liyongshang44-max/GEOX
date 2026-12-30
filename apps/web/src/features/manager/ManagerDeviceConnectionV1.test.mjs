import {test} from 'node:test';
import assert from 'node:assert/strict';
import {managerApi} from '../../api/managerWorkspaceV1.ts';
import {checkedDeviceConnectionsV1,checkedDeviceConnectionReceiptV1,confirmedDeviceBindingV1,usesDeviceConnectionProposalV1,checkedDeviceConnectionBatchReceiptV1,confirmedDeviceConnectionSetV1,parsePendingDeviceConnectionV1} from './ManagerDeviceConnectionV1.tsx';
const field='field-a',device='device-a',metric={metric:'water_pressure',label:'水压',unit:'kPa',group:'water'};
const candidate={device_id:device,display_name:'TEST_ONLY 压力计',template_code:'pressure_gauge',metrics:[metric],source_lane:'SIMULATED_DEV_ONLY',observations:[],status:'AVAILABLE_TO_CONNECT'};
const list={ok:true,field_id:field,devices:[candidate],test_only:true,production_eligible:false,action_authority:false};
const connected={...list,devices:[{...candidate,status:'CONNECTED',observations:[{metric:'water_pressure',label:'水压',unit:'kPa',value:320,observed_at:'2026-01-01T00:00:00Z'}]}]};
const receipt={ok:true,field_id:field,device_id:device,status:'CONNECTED',test_only:true,production_eligible:false,action_authority:false};
test('adapted and explicitly scoped isolated candidate only',()=>{
 assert.equal(checkedDeviceConnectionsV1(list,field),list);
 for(const bad of [{...list,field_id:'another'},{...list,test_only:false},{...list,production_eligible:true},{...list,action_authority:true},{...list,devices:[candidate,candidate]},{...list,devices:[{...candidate,metrics:[]}]},{...list,devices:[{...candidate,source_lane:'FORMAL_OPERATION'}]}])assert.equal(checkedDeviceConnectionsV1(bad,field),null);
});
test('connected simulation observations must match their registered descriptor with known time and value',()=>{
 assert.equal(checkedDeviceConnectionsV1(connected,field),connected);
 for(const change of [{unit:'mm'},{metric:'unadapted_metric'},{value:NaN},{observed_at:'invalid'}])assert.equal(checkedDeviceConnectionsV1({...connected,devices:[{...connected.devices[0],observations:[{...connected.devices[0].observations[0],...change}]}]},field),null);
 assert.equal(checkedDeviceConnectionsV1({...connected,devices:[{...connected.devices[0],status:'AVAILABLE_TO_CONNECT'}]},field),null);
});
test('write receipt alone is insufficient; current same-field resource binding independently confirms',()=>{
 assert.equal(checkedDeviceConnectionReceiptV1(receipt,field,device),true);
 assert.equal(checkedDeviceConnectionReceiptV1({...receipt,device_id:'other'},field,device),false);
 const bound={device_id:device,source:'CURRENT_DEVICE_BINDING_PROJECTION',bound_ts_ms:10,availability:null,installation:null};
 const resources={field_id:field,action_authority:false,devices:[bound]};
 assert.equal(confirmedDeviceBindingV1(connected,resources,field,device),true);
 for(const x of [{...resources,field_id:'other'},{...resources,action_authority:true},{...resources,devices:[]},{...resources,devices:[bound,bound]},{...resources,devices:[{...bound,availability:'READY'}]}])assert.equal(confirmedDeviceBindingV1(connected,x,field,device),false);
 assert.equal(confirmedDeviceBindingV1(list,resources,field,device),false);
});

const batch=(n)=>{
 const devices=Array.from({length:n},(_,i)=>({...candidate,device_id:'device-'+String(i).padStart(2,'0'),display_name:'TEST_ONLY 模拟设备 '+i}));
 const device_ids=devices.map(d=>d.device_id);
 return {...list,devices,connection_issues:[],connection_proposal:{field_id:field,proposal_sha256:'a'.repeat(64),device_ids,devices:devices.map((d,i)=>({device_id:d.device_id,display_name:d.display_name,template_code:d.template_code,role:'ROLE_'+i,metrics:d.metrics,status:d.status})),purpose:'READ_ONLY_SIMULATED_DEVICE_CONNECTION',test_only:true,production_eligible:false,action_authority:false}};
};
test('native exact candidate proposals for 6 and 15 devices permit one same transport write each',async()=>{
 for(const n of [6,15]){
  const x=batch(n),p=x.connection_proposal;assert.equal(checkedDeviceConnectionsV1(x,field),x);assert(usesDeviceConnectionProposalV1(x));assert(!usesDeviceConnectionProposalV1(list));
  const calls=[];const api=managerApi(async(path,init)=>{calls.push({path,method:init.method,body:JSON.parse(init.body)});return new Response(JSON.stringify({ok:true,field_id:field,device_ids:p.device_ids,status:'CONNECTED',action_authority:false,test_only:true,production_eligible:false}),{status:200});});
  const receipt=await api.connectDeviceBatch(field,p);
  assert.deepEqual(calls,[{path:'/api/v1/manager/fields/'+field+'/resources/device-connections/batch',method:'POST',body:{proposal_sha256:p.proposal_sha256,device_ids:p.device_ids}}]);
  assert.equal(checkedDeviceConnectionBatchReceiptV1(receipt,field,p.device_ids),true);
  assert.equal(checkedDeviceConnectionBatchReceiptV1({...receipt,device_ids:p.device_ids.slice(0,-1)},field,p.device_ids),false);
 }
});
test('unknown/conflict candidates never enter the exact proposed set; malformed proposal cannot fall back to single device',()=>{
 const x=batch(6),unsafe=x.devices[0],safeProposal={...x.connection_proposal,device_ids:x.connection_proposal.device_ids.slice(1),devices:x.connection_proposal.devices.slice(1)},excluded={...x,connection_issues:[{device_id:unsafe.device_id,reason:'ROLE_CONFLICT'}],connection_proposal:safeProposal};
 assert.equal(checkedDeviceConnectionsV1(excluded,field),excluded);
 assert.equal(checkedDeviceConnectionsV1({...excluded,connection_proposal:x.connection_proposal},field),null);
 const noDevices={...x,devices:[],connection_issues:[{device_id:'unverified',reason:'IDENTITY_OR_SCOPE_UNRESOLVED'}],connection_proposal:null};assert.equal(checkedDeviceConnectionsV1(noDevices,field),noDevices);
 for(const mutate of [
  q=>q.connection_proposal.device_ids.reverse(),q=>q.connection_proposal.device_ids.pop(),q=>q.connection_proposal.action_authority=true,
  q=>q.connection_proposal.field_id='foreign',q=>q.connection_proposal.purpose='DEVICE_EXECUTION',q=>q.connection_proposal.proposal_sha256='unverified',
  q=>q.connection_proposal.devices[1].role=q.connection_proposal.devices[0].role,q=>q.connection_proposal.devices[0].metrics=[{...q.connection_proposal.devices[0].metrics[0],unit:'mm'}],
  q=>delete q.connection_issues,q=>q.connection_proposal=null,q=>q.connection_issues.push({device_id:'unknown',reason:'UNREGISTERED_ISSUE'})
 ]){const bad=structuredClone(x);mutate(bad);assert.equal(checkedDeviceConnectionsV1(bad,field),null);}
});
test('lost collective receipt can only be resolved with EVERY exact native binding and no conflicted member; pending state never replays a write',()=>{
 const x=batch(6),p=x.connection_proposal,request={kind:'BATCH',device_ids:p.device_ids,proposal_sha256:p.proposal_sha256};
 assert.deepEqual(parsePendingDeviceConnectionV1(JSON.stringify(request)),request);assert.deepEqual(parsePendingDeviceConnectionV1(device),{kind:'SINGLE',device_ids:[device]});
 assert.equal(parsePendingDeviceConnectionV1(JSON.stringify({...request,device_ids:[p.device_ids[0],p.device_ids[0]]})),null);
 assert.equal(parsePendingDeviceConnectionV1(JSON.stringify({...request,device_ids:[...p.device_ids].reverse()})),null);
 const readback={...x,devices:x.devices.map(d=>({...d,status:'CONNECTED'})),connection_proposal:null};
 const resources={field_id:field,action_authority:false,devices:p.device_ids.map(device_id=>({device_id,source:'CURRENT_DEVICE_BINDING_PROJECTION',bound_ts_ms:20,availability:null,installation:null}))};
 assert.equal(confirmedDeviceConnectionSetV1(readback,resources,field,p.device_ids),true);
 assert.equal(confirmedDeviceConnectionSetV1(readback,{...resources,devices:resources.devices.slice(1)},field,p.device_ids),false);
 assert.equal(confirmedDeviceConnectionSetV1({...readback,connection_issues:[{device_id:p.device_ids[0],reason:'ROLE_CONFLICT'}]},resources,field,p.device_ids),false);
});
