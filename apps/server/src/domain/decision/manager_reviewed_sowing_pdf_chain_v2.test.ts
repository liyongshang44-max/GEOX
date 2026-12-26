import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../field/soil_csv_p2_v1.js';
import {createManagerReviewedSowingReaderV1,isIssuedReviewedSowingProjectionV1,reviewedSowingProjectionRole} from './manager_reviewed_sowing_reader_v1.js';
const scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group',field_id:'test-field'};
const p={fact_id:'test-program-fact',payload:{...scope,program_id:'test-program',season_id:'test-season',crop_code:'CORN',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}}} as any;
const a={...scope,actor_id:'test-manager',credential_ref:'test-credential',grant_source_ref:{id:'test-field-grant'},action:'READ_DECISION_BASIS'} as any;
const e={scope,program_fact_id:p.fact_id,season_id:p.payload.season_id,crop_code:'CORN',product_type:'GRAIN_MAIZE',decision_cutoff:'2026-12-23T00:00:00.000Z'} as any;
const ref=(kind:string,id:string)=>({kind,logicalId:id,version:'1',semanticHash:'sha256:'+digest(id)});
const proof=(name:string)=>({qualifiedKnowledgeRef:ref('QualifiedKnowledge',name+'-qualified'),reviewRef:ref('SourceFaithfulReviewDecision',name+'-review'),claimRef:ref('Claim',name+'-claim'),locator_sha256:digest(name+'-locator')});
const pdf={schema:'GEOX_REVIEWED_PDF_SOWING_CHAIN_V2',originalRef:ref('SourceArtifact','test-pdf'),fields:{density:proof('density'),depth_cm:proof('depth')}};
const legacy={originalRef:ref('SourceArtifact','legacy-byte-row'),qualifiedKnowledgeRef:ref('QualifiedKnowledge','legacy-qualification'),reviewRef:ref('SourceFaithfulReviewDecision','legacy-review')};
function projected(common:any,source_locator='pdf-page:2:3'){
 const body={schema:'GEOX_REVIEWED_CUSTOMER_SOWING_V1',scope,season_id:p.payload.season_id,fact_id:'isolated-reviewed-reference',issued_at:'2026-12-22T00:00:00.000Z',review_ref:common.schema==='GEOX_REVIEWED_PDF_SOWING_CHAIN_V2'?'adr-k03-pdf-pair:'+digest(common.fields):'adr-k03:'+digest(common.reviewRef),source_locator,region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',variety_name:'ISOLATED ONLY',season_start_date:'2027-04-01',season_end_date:'2027-10-31',soil_texture:'HEAVY_CLAY_LOAM',high_drying_and_anchorage_risk:null,density:{basis:'SOWN_SEEDS_PER_HA',range:[80000,90000]},depth_cm:[3,4],original_sha256:'a'.repeat(64),source_id:'isolated-source',source_version:'1'};
 const reviewed_reference={...body,content_sha256:digest(body)};
 return {common,reviewed_reference,reviewed_reference_pin:{role:'sowing.reviewed_reference',ref:body.fact_id,sha256:reviewed_reference.content_sha256},field_grant_ref:a.grant_source_ref.id,boundary_sha256:'b'.repeat(64)};
}
test('trusted PDF field-pair proof pins full independent chain, retains legacy path, denies mismatched or changed pair',async()=>{
 let projection:any=projected(pdf),allowed=true;const reader=createManagerReviewedSowingReaderV1({testOnly:true,assertFieldAuthority(){if(!allowed)throw Error('FIELD_REVOKED');},resolveVerified(){return {usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:'test-org',tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,boundary_sha256:projection.boundary_sha256,projection};}});
 const read=(mode:'CAPTURE'|'CURRENT'|'REPLAY'='CAPTURE',retained?:any)=>reader(a,p,e,{} as any,mode,retained);
 const r=await read();assert.ok(r);const pin=r.selection.find(x=>x.role===reviewedSowingProjectionRole);assert.ok(pin);assert.equal(isIssuedReviewedSowingProjectionV1(r.inputs.sowing?.reviewed_reference,pin.sha256),true);
 const replay=await read('REPLAY',r.selection);assert.deepEqual(replay?.selection,r.selection);
 projection=projected({...pdf,fields:{...pdf.fields,depth_cm:proof('replacement-depth')}});assert.throws(()=>r.assertCurrent(),/SOURCE_DENIED/);await assert.rejects(read('REPLAY',r.selection),/SOURCE_DENIED/);
 for(const bad of [{...pdf,fields:{density:pdf.fields.density,depth_cm:pdf.fields.density}},{...pdf,fields:{density:pdf.fields.density}},{...pdf,fields:{...pdf.fields,depth_cm:{...pdf.fields.depth_cm,locator_sha256:'broken'}}}]){projection=projected(bad);await assert.rejects(read(),/SOURCE_DENIED/);}
 projection=projected(pdf,'pdf-page:2:81');await assert.rejects(read(),/SOURCE_DENIED/);
 projection=projected(legacy,'byte-range:0:220');const old=await read();assert.ok(old);assert.ok(old.selection.find(x=>x.role===reviewedSowingProjectionRole));
 allowed=false;await assert.rejects(read(),/FIELD_REVOKED/);
});

test('unselected private PDF does not block ordinary maize plan; revoked or retained source still denies',async()=>{
 const {composeCustomerScienceReadersV1}=await import('./manager_customer_science_composition_v1.js');
 const absence={status:'NO_REVIEWED_SOURCE_SELECTED',organization_id:'test-org',tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,program_fact_id:p.fact_id} as const;
 const v=projected(pdf);
 const selected={usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:'test-org',tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,boundary_sha256:v.boundary_sha256,projection:v} as const;
 let source:any=absence,live=true;
 const reviewed=createManagerReviewedSowingReaderV1({testOnly:true,assertFieldAuthority(){if(!live)throw Error('FIELD_REVOKED');},resolveVerified:()=>source});
 const base=async()=>({inputs:{nitrogen:{site:{name:'independent-existing'}}},selection:[{role:'nitrogen.site',ref:'prior-source',sha256:digest('prior-source')}],assertCurrent(){}});
 const composed=composeCustomerScienceReadersV1(base,reviewed);
 const read=(mode:'CAPTURE'|'CURRENT'|'REPLAY'='CAPTURE',pins?:any)=>composed(a,p,e,{},mode,pins);
 const initial=await read();
 assert.deepEqual(initial?.inputs,{nitrogen:{site:{name:'independent-existing'}}});
 assert.equal(initial?.selection.some(x=>x.role===reviewedSowingProjectionRole),false);
 assert.equal(await composeCustomerScienceReadersV1(async()=>null,reviewed)(a,p,e,{},'CAPTURE'),null);
 assert.deepEqual((await read('CURRENT'))?.selection,initial?.selection);
 source=selected;
 const adopted=await read();assert.ok(adopted?.selection.some(x=>x.role===reviewedSowingProjectionRole));
 assert.deepEqual((await read('REPLAY',initial?.selection))?.inputs,initial?.inputs); // no historical substitution
 source=absence;await assert.rejects(read('REPLAY',adopted?.selection),/SOURCE_DENIED/);assert.throws(()=>adopted!.assertCurrent(),/SOURCE_DENIED/);
 source=null;await assert.rejects(read(),/SOURCE_DENIED/);
 source={...absence,program_fact_id:'different-plan'};await assert.rejects(read(),/SOURCE_DENIED/);
 source=absence;live=false;await assert.rejects(read(),/FIELD_REVOKED/);
});

// Optional exact external ADR source checkout, source authorization and full
// PDF review/qualification are isolated fixtures only, not customer evidence.
const nativeRoot=process.env.GEOX_TEST_ADR_PDF_PROJECTION_SOURCE;
test('exact native separately qualified PDF projection enters existing same-plan production science and preserves plant-count rejection',{skip:!nativeRoot},async()=>{
 const {execFileSync}=await import('node:child_process'),{join}=await import('node:path'),{pathToFileURL}=await import('node:url');
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:nativeRoot,encoding:'utf8'}).trim(),'1e9cdbdb4cdf66f497d7ff8e2777331abda3e26e');
 const {createReviewedPdfSowingProjectionFixtureV2}=await import(pathToFileURL(join(nativeRoot!,'acceptance/source-materialization/reviewed-pdf-sowing-field-projection-v2.fixture.mjs')).href);
 const {evaluateProductionScienceV1}=await import('./manager_production_science_v1.js');
 for(const densityKind of ['SOWN_SEEDS_PER_HA','ESTABLISHED_PLANTS_PER_HA']){
  const actor={type:'USER',principalId:a.actor_id,organizationId:'test-org',tenantId:a.tenant_id};
  const fixture=await createReviewedPdfSowingProjectionFixtureV2(undefined,{scope,seasonId:p.payload.season_id,actor,fieldGrantRef:a.grant_source_ref.id,boundarySha256:'b'.repeat(64),densityKind,automatic:true});
  try{
   const fields=await fixture.publishAutomaticTestChains();fixture.grantRights();const program={...p,source:'manager/field-program/v1',occurred_at:'2026-08-18T02:00:00.000Z',payload:{...p.payload,status:'DRAFT',targets:{...p.payload.targets,planned_area_ha:20}}} as any;
   const ebody={...e,program_id:p.payload.program_id,decision_cutoff:'2026-08-18T03:00:00.000Z',semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,seed:{crop_code:'CORN',variety_name:'AUTHORED-TEST-VARIETY',lot_code:'TEST-LOT',supplier:'isolated supplier',source_kind:'RETAINED_ORIGINAL',original_sha256:'e'.repeat(64)},seasonal_ref:{fact_id:'isolated-seed-original',original_sha256:'e'.repeat(64)}};
   const ev={...ebody,input_sha256:digest(ebody)};
   const reader=createManagerReviewedSowingReaderV1({testOnly:true,assertFieldAuthority(){},resolveVerified(){try{return {usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:actor.organizationId,tenant_id:actor.tenantId,actor_id:actor.principalId,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,boundary_sha256:'b'.repeat(64),projection:fixture.project({fields})};}catch{return null;}}});
   const result=await evaluateProductionScienceV1(a,program,ev,{},reader);
   assert.equal(result.result.program_fact_id,p.fact_id);assert.equal(result.result.season_id,p.payload.season_id);
   const sow=result.result.results.sowing;
   if(densityKind==='SOWN_SEEDS_PER_HA'){
    assert.equal(sow.measure.seed_rate_seeds_per_ha,82000);assert.equal(sow.measure.depth_cm,4);assert.equal(sow.action_authority,false);
    const candidate=result.result.candidates.find((x:any)=>x.candidate_id==='SOWING_REFERENCE');assert.equal(candidate.measure.seed_rate_seeds_per_ha,82000);assert.equal(candidate.action_authority,false);
    const replay=await evaluateProductionScienceV1(a,program,ev,{},reader,{selection:result.selection,input_sha256:result.input_sha256,result_sha256:result.result_sha256});assert.deepEqual(replay.result,result.result);
   }else {assert.equal(sow.measure,null);assert.ok(sow.reasons.includes('REVIEWED_REFERENCE_NOT_A_SOWN_SEED_RATE'));assert.equal(result.result.candidates.some((x:any)=>x.candidate_id==='SOWING_REFERENCE'),false);}
   fixture.fx.revokeSourceProof();await assert.rejects(evaluateProductionScienceV1(a,program,ev,{},reader),/SOURCE_DENIED/);
  }finally{fixture.fx.close();}
 }
 console.log('PASS TEST_ONLY_EXACT_DUAL_K04_PDF_TO_SAME_PLAN_REFERENCE_NO_PLANT_COUNT_AS_SEED_RATE');
});
