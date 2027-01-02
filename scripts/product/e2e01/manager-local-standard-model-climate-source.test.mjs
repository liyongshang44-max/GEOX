import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validateIndependentStandardClimateOriginalV1 as validateModel,validateStandardClimateReferenceOriginalsV1 as validateReference,standardClimateSupportWindowV1 as window,prepareManagerLocalStandardModelClimateSourceV1 as prepare} from './manager-local-standard-model-climate-source.mjs';
const now=Date.now(),hour=3600000,H=Math.floor(now/hour)*hour+hour;
const scope={tenant_id:'T',project_id:'P',group_id:'G',field_id:'F',season_id:'S',program_id:'program',program_fact_id:'program-fact',zone_id:'zone'};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const semantics='INDEPENDENT_TEST_ONLY_FAO56_STANDARD_MODEL_CLIMATE_NOT_ACTUAL_WEATHER',sha=b=>createHash('sha256').update(b).digest('hex'),seal=b=>({...b,content_sha256:digest(b)});
const raw={schema:'geox.independent-model-climate-assumption.v1',scope,source_approval_ref:'climate-owner',original_ref:'independent-model-climate-original',semantics,rh_min_pct:45,rh_semantics:'MODELED_MEAN_DAILY_MINIMUM_RELATIVE_HUMIDITY_PCT',wind_speed_m_s:2,wind_semantics:'MODELED_MEAN_DAILY_WIND_2M_OVER_GRASS_M_S',standard_model_support_from_ms:now-1000,standard_model_support_until_ms:H+74*hour,actual_weather_observed:false,...flags};
const bytes=Buffer.from(JSON.stringify(raw)),world={scope,approval_ref:raw.source_approval_ref,approved_at_ms:now-1000,valid_until_ms:H+2*hour,mode:'TEST_ONLY',semantics,original_ref:raw.original_ref,original_sha256:sha(bytes),rh_min_pct:raw.rh_min_pct,wind_speed_m_s:raw.wind_speed_m_s,standard_model_support_from_ms:raw.standard_model_support_from_ms,standard_model_support_until_ms:raw.standard_model_support_until_ms,...flags};
test('independent original standard climate assumptions are exact model-only bytes; no point humidity/wind default or stage supplied',()=>{
 assert.deepEqual(validateModel({world,bytes}),raw);
 assert.equal(validateModel({world,bytes:Buffer.from(JSON.stringify({...raw,actual_weather_observed:true}))}),null);
 assert.equal(validateModel({world:{...world,rh_min_pct:60},bytes}),null);
 assert.equal(validateModel({world:{...world,original_sha256:'a'.repeat(64)},bytes}),null);
 const adverse={...raw,rh_min_pct:75,wind_speed_m_s:6},b=Buffer.from(JSON.stringify(adverse));
 assert.deepEqual(validateModel({world:{...world,rh_min_pct:75,wind_speed_m_s:6,original_sha256:sha(b)},bytes:b}),adverse,'source does not substitute FAO standard values for a different independent modeled condition');
});
test('same fixed independent model span may cover 72h conditional reference without extending current consent or revision clock',()=>{
 const args={world,logical_time:new Date(H).toISOString(),wall_now_ms:now,source_retained_at_ms:now,consent_until_ms:H+10000,reference_until_ms:H+20000,phenotype_until_ms:H+30000,settled_until_ms:H+40000};
 assert.deepEqual(window(args),{valid_until_ms:H+10000,standard_model_support_until_ms:H+74*hour});
 for(const bad of [{source_retained_at_ms:H},{source_retained_at_ms:now+1},{world:{...world,standard_model_support_until_ms:H+71*hour}},{phenotype_until_ms:H},{wall_now_ms:H+10000}])assert.equal(window({...args,...bad}),null);
});
const chapter=process.env.GEOX_FAO56_CHAPTER6_ORIGINAL,front=process.env.GEOX_FAO56_FRONT_ORIGINAL;
test('exact real first-party reviewed FAO source bytes alone never confer source rights; reference current callback required', {skip:!chapter||!front},()=>{
 // Authorized structural test callback only, not a commercial or real source
 // permission. Public original content is not included in source facts.
 const originals={chapter:readFileSync(chapter),front:readFileSync(front)},r=seal({scope,...flags,source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',rights_status:'EXISTING_TEST_ONLY_REFERENCE_NOT_COMMERCIAL_CLEARANCE',publisher:'FAO',chapter_url:'https://www.fao.org/4/X0490E/x0490e0b.htm',rights_url:'https://www.fao.org/4/X0490E/x0490e00.htm',chapter_original_sha256:sha(originals.chapter),rights_original_sha256:sha(originals.front),approval_ref:'independent-reference-fixture',rights_evidence_ref:'non-reproduction-reference-fixture',rights_evidence_sha256:'a'.repeat(64),source_ref:'fao56-reviewed-reference-fixture',source_evidence_sha256:'b'.repeat(64),reference_use:'AUTHORIZED_NON_REPRODUCING_TEST_ONLY_REFERENCE',approved_at_ms:now-1000,valid_until_ms:H+60000,kc_mid:1.2});
 const input={reference:r,originals,scope,now};
 assert.deepEqual(validateReference({...input,assertCurrent:()=>true}),r);
 assert.equal(validateReference({...input,assertCurrent:()=>false}),null);
 assert.equal(validateReference({...input,originals:{...originals,front:Buffer.from('changed')},assertCurrent:()=>true}),null);
 assert.equal(validateReference({...input,scope:{...scope,zone_id:'wrong'},assertCurrent:()=>true}),null);
});
test('no independent water grant or revoked owner cannot read original or produce reference',async()=>{
 const {zone_id,...field}=scope,consent={scope:field,approval_ref:'consent',owner_ref:'owner',generic_capability_set_approval_ref:'combined',generic_sowing_approval_ref:'sowing',generic_model_approval_ref:'water',test_only:true,production_hold:true,physical_execution:false,valid_until_ms:H+10000};
 let reads=0;const never=()=>{reads++;return null;},p={writerPool:{},readerPool:{},scope,consent,current:()=>false,sourceCurrent:()=>false,readIndependentModelClimateOriginal:never,readReviewedFAOReferenceAdmission:never,readFAOReferenceOriginals:never,assertFAOReferenceAdmissionCurrent:()=>false,settledThermalSource:{readCurrentSettledThermalHistory:never,assertCurrentSettledThermalHistory:()=>false},phenotypeSource:{readCurrentPhenotype:never,assertPhenotypeCurrent:()=>false},readCurrentCropIdentity:never,assertCurrentCropIdentity:()=>false,assertWaterUseSourceCurrent:()=>false,worldAdmission:world};
 assert.throws(()=>prepare({...p,consent:{...consent,generic_model_approval_ref:undefined}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>prepare({...p,worldAdmission:{...world,approval_ref:'water'}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>prepare({...p,worldAdmission:{...world,stage:'R1'}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 const s=prepare(p);assert.equal(await s.prepareCurrentStandardReference({}),null);assert.equal(await s.readCurrentStandardReference({}),null);assert.equal(reads,0);s.close();
});
test('actual official 2025 original is a separate attributed CC-BY reference, p .50 not old .55; tamper and revocation fail closed',{skip:!process.env.GEOX_FAO56_REV2025_ORIGINAL},async()=>{
 const {fao56Rev2025StandardMaizeReferenceV1:d,fao56Rev2025PublisherDocumentV1:publisher}=await import('./manager-local-standard-model-climate-source.mjs');
 const document=readFileSync(process.env.GEOX_FAO56_REV2025_ORIGINAL),r=seal({scope,...flags,...d,...publisher,source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',publisher:'FAO',approval_ref:'independent-reviewed-2025-source-test',rights_evidence_ref:'FAO-CD6621EN-rights-page',rights_evidence_sha256:sha(document),source_ref:'FAO-CD6621EN-original',source_evidence_sha256:sha(document),approved_at_ms:now-1000,valid_until_ms:H+60000});
 const input={reference:r,originals:{document},scope,now,assertCurrent:()=>true};assert.equal(sha(document),d.source_original_sha256);assert.deepEqual(validateReference(input),r);
 const {content_sha256,...body}=r;
 for(const delta of [{table_p_at_5_mm_day:.55},{kc_mid:1.15},{rights_status:'EXISTING_TEST_ONLY_REFERENCE_NOT_COMMERCIAL_CLEARANCE'},{source_attribution:'FAO'},{third_party_material_reproduced:true},{fao_endorsement_claimed:true},{source_version:'unknown'},{document_url:'https://example.invalid/elsewhere'}])assert.equal(validateReference({...input,reference:seal({...body,...delta})}),null);
 assert.equal(validateReference({...input,assertCurrent:()=>false}),null);assert.equal(validateReference({...input,originals:{document:Buffer.from('changed')}}),null);assert.equal(validateReference({...input,scope:{...scope,field_id:'foreign'}}),null);
});

// The normal registered phenotype service returns the exact thermal snapshot
// it validated after its asynchronous native role and observation checks.
// Exercise that composition against the original climate persistence, not a
// replacement climate decision, with disposable native SQL and fixture ports.
for(const mode of process.env.GEOX_I1_REAL_CONNECTION_FILE?['PGlite','changed-after-SQL','native-PG']:['PGlite','changed-after-SQL'])test('standard climate consumes the exact phenotype thermal pair when independent reads split across snapshots '+mode,{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE||!process.env.GEOX_FAO56_REV2025_ORIGINAL},async tt=>{
 let db,infrastructure;
 if(mode==='native-PG'){
  const {openManagerLocalIsolatedI1DatabaseV1}=await import('./manager-local-isolated-i1-database.mjs');
  infrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});tt.after(()=>infrastructure.close());db=infrastructure.readerPool;
 }else{
  const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE);db=new PGlite();tt.after(()=>db.close());
  await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 }
 const {fao56Rev2025StandardMaizeReferenceV1:d,fao56Rev2025PublisherDocumentV1:publisher}=await import('./manager-local-standard-model-climate-source.mjs');
 const document=readFileSync(process.env.GEOX_FAO56_REV2025_ORIGINAL),reference=seal({scope,...flags,...d,...publisher,source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',publisher:'FAO',approval_ref:'independent-reviewed-reference',rights_evidence_ref:'FAO-CD6621EN-rights-page',rights_evidence_sha256:sha(document),source_ref:'FAO-CD6621EN-original',source_evidence_sha256:sha(document),approved_at_ms:now-1000,valid_until_ms:H+60000});
 assert.equal(sha(document),d.source_original_sha256);
 const {zone_id,...field}=scope,consent={scope:field,approval_ref:'consent',owner_ref:'owner',generic_capability_set_approval_ref:'combined',generic_sowing_approval_ref:'sowing',generic_model_approval_ref:'water',test_only:true,production_hold:true,physical_execution:false,valid_until_ms:H+10000};
 const identity={scope:field,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'cultivar',seed_fact_id:'seed-fact',seed_label_sha256:'1'.repeat(64),maturity_system:'CHU',maturity_value:'2500'};
 const currentSnapshot=seal({anchor:{scope:field,consent_ref:consent.approval_ref,source_approval_ref:'weather-owner'},identity:{cultivar_id:identity.cultivar_id},valid_until_ms:H+50000,days:[71],...flags});
 const earlier=seal({...Object.fromEntries(Object.entries(currentSnapshot).filter(([k])=>k!=='content_sha256')),days:[70]});
 const ph=seal({...identity,scope,source_approval_ref:'phenotype-owner',settled_source_snapshot_sha256:currentSnapshot.content_sha256,actual_retained_at_ms:now-500,valid_until_ms:H+30000,...flags});
 const waterUse={scope,ref:{ref:'water-use',hash:'sha256:'+'2'.repeat(64)},available_at:new Date(now-500).toISOString(),valid_until:new Date(H+73*hour).toISOString()};
 const request={scope,logical_time:new Date(H).toISOString(),waterUse,phenotype:ph,cropIdentity:identity};
 let allowed=true,thermals=0,pairs=0,plainPh=0,current=null,pairedSnapshot=currentSnapshot,activeReference=true;
 const role=writing=>({rows:[{db:'geox_pv02_i1_test',sr:writing?'geox_runtime_v1':'geox_i1_isolated_reader_v1',cr:writing?'geox_runtime_v1':'geox_i1_isolated_reader_v1',rolsuper:false,ddl:false,writing}]});
 const pool=writing=>infrastructure?(writing?infrastructure.writerPool:infrastructure.readerPool):({async query(sql,args){if(sql.includes('FROM pg_roles'))return role(writing);if(!writing)assert.match(sql,/^SELECT /i);const r=await db.query(sql,args);return {...r,rowCount:r.affectedRows??r.rows.length};}});
 const source=prepare({writerPool:pool(true),readerPool:pool(false),scope,consent,current:()=>allowed,sourceCurrent:()=>allowed,worldAdmission:world,
  settledThermalSource:{async readCurrentSettledThermalHistory(){thermals++;current=earlier;return structuredClone(earlier);},assertCurrentSettledThermalHistory:r=>allowed&&current!==null&&digest(r)===digest(current)},
  phenotypeSource:{async readCurrentPhenotype(){plainPh++;await new Promise(r=>setImmediate(r));current=currentSnapshot;return structuredClone(ph);},async readCurrentPhenotypeWithSnapshot(){pairs++;await new Promise(r=>setImmediate(r));current=pairedSnapshot;return {phenotype:structuredClone(ph),settledSnapshot:structuredClone(pairedSnapshot)};},assertPhenotypeCurrent:(p,s)=>allowed&&digest(p)===digest(ph)&&p.settled_source_snapshot_sha256===s.content_sha256&&digest(s)===digest(current)},
  readCurrentCropIdentity:()=>structuredClone(identity),assertCurrentCropIdentity:i=>allowed&&digest(i)===digest(identity),
  readIndependentModelClimateOriginal:()=>bytes,readReviewedFAOReferenceAdmission:()=>reference,readFAOReferenceOriginals:()=>({document}),assertFAOReferenceAdmissionCurrent:r=>allowed&&activeReference&&digest(r)===digest(reference),assertWaterUseSourceCurrent:u=>allowed&&digest(u)===digest(waterUse)});
 const count=async()=>Number((await db.query('SELECT count(*) n FROM facts')).rows[0].n);
 const oldEnv=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';tt.after(()=>{if(oldEnv===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=oldEnv;source.close();});
 // The directly preceding ADR read already delivered this exact
 // independently current pair. The standard reference must still obtain
 // its full fresh after-SQL pair; do not repeat the initial pair read.
 current=currentSnapshot;
 if(mode==='changed-after-SQL')pairedSnapshot=earlier;
 const p=await source.prepareCurrentStandardReference({...request,settledSnapshot:currentSnapshot});
 if(mode==='changed-after-SQL'){
  assert.equal(p,null,'a newer or foreign final pair may not be replaced with the offered earlier pair');
  assert.equal(source.assertStandardModelClimateCurrent(p,waterUse),false);assert.equal(pairs,1);
  console.log('TEST_ONLY_CLIMATE_AFTER_SQL_CHANGED_HOLD',JSON.stringify({paired_reads:pairs,returned_current:false,facts:await count()}));
  return;
 }
 console.log('TEST_ONLY_CLIMATE_EXACT_PAIR',JSON.stringify({retained:!!p,paired_reads:pairs,independent_thermal_reads:thermals,plain_phenotype_reads:plainPh,facts:await count()}));
 assert.ok(p,'exact paired provider must not reject the current correct plan/phenotype just because an independently started read saw the older snapshot');
 assert.equal(p.settled_source_snapshot_sha256,currentSnapshot.content_sha256);assert.equal(p.phenotype_sha256,ph.content_sha256);assert.equal(await count(),2);
 assert.equal(thermals,0);assert.equal(plainPh,0);assert.equal(pairs,1,'same-call current pair still needs one complete after-SQL independent read, not two');assert.equal(source.assertStandardModelClimateCurrent(p,waterUse),true);
 const beforeRetained=pairs;assert.deepEqual(await source.readCurrentStandardReference({...request,settledSnapshot:currentSnapshot}),p);assert.equal(pairs,beforeRetained+1,'retained reference still reads exact fresh pair after SQL');assert.equal(await count(),2);
 pairedSnapshot=earlier;assert.equal(await source.readCurrentStandardReference(request),null);assert.equal(source.assertStandardModelClimateCurrent(p,waterUse),false);assert.equal(await count(),2);
 pairedSnapshot=currentSnapshot;assert.deepEqual(await source.readCurrentStandardReference(request),p);
 activeReference=false;assert.equal(await source.readCurrentStandardReference(request),null);assert.equal(await count(),2);activeReference=true;
 allowed=false;assert.equal(await source.prepareCurrentStandardReference(request),null);assert.equal(source.assertStandardModelClimateCurrent(p,waterUse),false);assert.equal(await count(),2);
});
