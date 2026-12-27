import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkedDeviceConnectionsV1,checkedDeviceConnectionReceiptV1,confirmedDeviceBindingV1} from './ManagerDeviceConnectionV1.tsx';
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
