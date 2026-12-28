import test from 'node:test';import assert from 'node:assert/strict';import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {buildApprovedASettledEnvironmentModelV1 as build,sealApprovedASettledEnvironmentSourceV1 as seal,createManagerLocalApprovedASettledEnvironmentFixtureRegistryV1 as create} from './manager-local-approved-A-settled-environment-fixture.mjs';
const now=Date.now(),hour=3600000,scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pg',program_fact_id:'pf'},field=Object.fromEntries(Object.entries(scope).slice(0,4));
const model=build({actual_start_ms:now,actual_valid_until_ms:now+4*hour});
test('independent model source schedule spans actual wall availability and same logical sow date, no action output',()=>{
 assert.equal(model.model_start_day,'2027-05-10');assert.equal(model.model_end_day,'2027-10-01');assert.equal(model.daily_extrema.length,144);assert.equal(model.publication_schedule.pause_after_count,71);
 const resume=model.publication_schedule.resume_at_ms;assert.equal((resume-600000)%hour,0);assert.ok(resume>now+105*60000&&resume<now+175*60000);
 assert.equal(model.phenotype_observations.find(o=>o.model_logical_day==='2027-07-20').silks_visible_outside_husk_count,20);
 assert.equal(Object.hasOwn(model,'stage'),false);assert.equal(Object.hasOwn(model,'irrigation_dose'),false);
 assert.throws(()=>build({actual_start_ms:now,actual_valid_until_ms:now+hour}),/SCHEDULE_EXCEEDS_OWNER_LEASE/);
});
test('actual current saved identity and exact owner scopes gate independent model admission; no model/source if label or permission differs',async()=>{
 const old=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';try{
  const policy_refs={generic_capability_set_approval_ref:'cap',generic_sowing_approval_ref:'sow',generic_model_approval_ref:'water'};
  const source_refs={ambient:'amb-ref',rootzone:'soil-ref',root_installation:'root-install-ref',phenotype:'ph-ref',phenology_method:'phen-method',climate:'climate',climate_original:'climate-original',fao_review:'fao-review',science:'science'};
  const devices={weather:'weather',rootzone:'soil',phenotype:'ph',reservoir:'reservoir'},geometry={type:'Polygon',coordinates:[[[1,1],[1,2],[2,2],[1,1]]]};
  const a=seal({scope:field,actor_id:'fdw_owner',subject:'owner',owner_ref:'owner-ref',zone_id:'zone',cultivar_id:'actual-cultivar',seed_label_sha256:'a'.repeat(64),geometry,area_ha:1,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',season_start:'2027-05-01',season_end:'2027-10-31',approved_at_ms:now-1,valid_until_ms:now+4*hour,policy_refs,source_refs,devices,model});
  let owner={status:'ACTIVE',approval_ref:'owner-ref',subject:'owner',expires_at:new Date(now+4*hour).toISOString(),modeled_work:policy_refs,common_device_installation:{partitions:[{kind:'IRRIGATION',source_approval_ref:source_refs.rootzone,device_ids:[devices.rootzone,devices.weather,devices.reservoir]},{kind:'IRRIGATION_PHENOLOGY',source_approval_ref:source_refs.phenotype,device_ids:[devices.phenotype]}]}};
  const c={scope,owner_ref:a.owner_ref,actor_id:a.actor_id,valid_until_ms:now+3*hour,...policy_refs};
  let i={scope:Object.fromEntries(Object.entries(scope).slice(0,6)),program_fact_id:scope.program_fact_id,region:a.region,crop_code:a.crop_code,product_type:a.product_type,cultivar_id:a.cultivar_id,seed_fact_id:'actual-seed-fact',seed_label_sha256:a.seed_label_sha256,maturity_system:'CHU',maturity_value:'2200',boundary_version:'10000',boundary_sha256:digest({geometry,updated_ts_ms:'10000'}),season_start:a.season_start,season_end:a.season_end};
  let source=structuredClone(a),sourceReads=0,wall=now;const r=create({clock:()=>wall,readProductOwnerAdmission:()=>owner,readIndependentOwnerSource:()=>{sourceReads++;return source;},readOriginalModeledSowingDay:()=>a.model.model_start_day,readCurrentTransactionContext:()=>null,readReferenceOriginal:()=>null});
  const ctx={scope,consent:c,readCurrentThermalIdentity:()=>i};const v=await r.readEnvironmentAdmissions(ctx);assert.ok(v);assert.equal(v.science.world.cultivar_id,'actual-cultivar');assert.equal(Object.hasOwn(v.science.world,'thermal_method_id'),false);assert.equal(v.rootzone.scope.program_fact_id,'pf');
  const profile={subject:a.subject,field_id:field.field_id,scope:field},check=()=>r.supportsIndependentWaterPolicy({profile,policy:policy_refs});
  const before=sourceReads;assert.equal(check(),true);assert.equal(check(),true);assert.equal(sourceReads,before+2,'the fresh independent owner reader runs for every current proof');
  // Mutate the exact same source object returned by the external reader; the
  // original private pin must be a separate snapshot, not a reference alias.
  source.model.daily_extrema[0].min_temp_f+=1;assert.equal(check(),false);
  const {content_sha256,...body}=source;source=seal(body);assert.equal(check(),false,'even a newly signed different source is not this admitted original');
  source=structuredClone(a);assert.equal(check(),true);wall=now+4*hour;assert.equal(check(),false,'every invocation rechecks real expiry');wall=now;
  i={...i,seed_label_sha256:'b'.repeat(64)};assert.equal(await r.readEnvironmentAdmissions(ctx),null);owner={...owner,status:'REVOKED'};assert.equal(await r.readEnvironmentAdmissions(ctx),null);
 }finally{if(old===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=old;}
});
