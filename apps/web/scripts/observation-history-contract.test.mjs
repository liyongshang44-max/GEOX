import assert from "node:assert/strict";
import { test } from "node:test";
import { observationHistoryPath, parseObservationPage, parseManagerObservationPage, managerObservationHistoryPath, readManagerObserveFields, readManagerObservationHistory, parseManagerHistoricalForecast, managerHistoricalForecastPath, readManagerHistoricalForecast, parseManagerReviewInventory, managerReviewPath, parseManagerScientificResult, parseManagerKnowledgeEvidence } from "../src/api/observationHistoryContract.ts";
const digest = "sha256:" + "a".repeat(64);
const t = "2026-11-01T08:00:00+08:00";
const scope = {tenant_id:"t",project_id:"p",group_id:"g",field_id:"f",season_id:"s",zone_id:"z"};
function fixture() { return {schema_version:"geox.product-api.response.v1",projection:{
 schema_version:"geox.field-observation-history-projection.v1",
 envelope:{projection_type:"EVIDENCE_CASE",projection_semantics:"HISTORICAL_REPLAY",non_authoritative:true,authority_ceiling:"NON_AUTHORITATIVE_PRODUCT_PROJECTION_ONLY",subject_scope:scope},
 field_ref:"f",status:"AVAILABLE",count:1,next_cursor:"opaque.cursor",limitation_reason_codes:["HISTORICAL_OBSERVATIONS_NOT_CURRENT_STATE"],page:{order:"OBSERVED_AT_ASC_FACT_ID_ASC",as_of:"2026-11-02T00:00:00Z"},current_condition_effect:"NO_PROMOTION",
 items:[{fact_id:"fact",fact_type:"soil_moisture_observation_v1",fact_source:"mcft_cap09_external_formal_evidence_v1",fact_content_hash:digest,source_record_id:"record",source_record_hash:digest,dataset_id:"dataset",source_reference:{origin_source_id:"source",origin_source_kind:"EXTERNAL_PUBLIC_RESEARCH_DATASET",use_policy_ref:"policy",source_version:"1"},scope:{...scope},time:{observed_at:t,role:"OBSERVED_AT",precision:"INSTANT",timezone_status:"EXPLICIT_OFFSET"},measurement:{quantity_kind:"VOLUMETRIC_WATER_CONTENT",value:0,unit:"fraction",measurement_depth_mm:100,spatial_support:"NEAR_SITE_POINT_SUPPORT",direct_field_equivalence:false,direct_root_zone_equivalence:false},quality:{status:"LIMITED"},limitations:["POINT_ONLY"],data_use:{customer_visible:true,approval_ref:"approval",permission:"CANONICAL_OBSERVATION_DISPLAY",raw_evidence_exposed:false},historical:true}]}}; }
test("preserve exact observed offset, depth, zero, quality and source; no raw object pass-through",()=>{const f=fixture(); f.projection.items[0].private_raw="s3-private:never-display";const r=parseObservationPage(f,"f");assert.equal(r.rows[0].value,0);assert.equal(r.rows[0].observedAt,t);assert.equal(r.rows[0].depthMm,100);assert.equal(r.rows[0].quality,"LIMITED");assert.equal(r.rows[0].sourceRecordHash,digest);assert.equal("private_raw" in r.rows[0],false);});
test("legal empty distinct from missing permission",()=>{const f=fixture();Object.assign(f.projection,{items:[],count:0,next_cursor:null});assert.equal(parseObservationPage(f,"f").status,"AVAILABLE");f.projection.status="UNAVAILABLE";f.projection.limitation_reason_codes.push("OBSERVATION_CUSTOMER_DISPLAY_PERMISSION_NOT_ESTABLISHED");assert.deepEqual(parseObservationPage(f,"f").rows,[]);assert.equal(parseObservationPage(f,"f").status,"UNAVAILABLE");});
test("opaque pagination only; no tenant query or untrusted path",()=>{assert.equal(observationHistoryPath("f","a+b/c="),"/api/product/v1/fields/f/observations?limit=50&cursor=a%2Bb%2Fc%3D");assert.throws(()=>observationHistoryPath("../other",null));});
for(const [name,mutate] of [
 ["wrong field",p=>p.field_ref="foreign"],["cross-scope item",p=>p.items[0].scope.tenant_id="foreign"],
 ["permission revoked",p=>p.items[0].data_use.customer_visible=false],["unavailable with values",p=>p.status="UNAVAILABLE"],
 ["root-zone promotion",p=>p.items[0].measurement.direct_root_zone_equivalence=true],["promotion",p=>p.current_condition_effect="CURRENT"],
 ["unknown unit",p=>p.items[0].measurement.unit="mm"],["missing offset",p=>p.items[0].time.observed_at="2026-11-01T00:00:00"],
 ["future value",p=>p.items[0].time.observed_at="2026-11-03T00:00:00Z"],["raw locator",p=>p.items[0].limitations=["s3-private:secret"]],
 ["malformed digest",p=>p.items[0].fact_content_hash="bad"],["inconsistent count",p=>p.count=2],
 ["duplicate fact",p=>{p.items.push(p.items[0]);p.count=2;}]
])test("reject "+name,()=>{const f=fixture();mutate(f.projection);assert.throws(()=>parseObservationPage(f,"f"),/OBSERVATION_RESPONSE_CONTRACT_MISMATCH/);});

function managerFixture() { return {ok:true,...fixture().projection}; }
test("Manager uses identical native provenance and server as-of",()=>{
 const raw=managerFixture();assert.deepEqual(parseManagerObservationPage(raw,"f"),parseObservationPage(fixture(),"f"));
 assert.throws(()=>parseManagerObservationPage({...raw,ok:false},"f"));
 assert.throws(()=>parseManagerObservationPage({ok:true,items:raw.items,status:raw.status},"f"));
});
for(const [name,mutate] of [
 ["wrong field",p=>p.field_ref="other"],["cross scope",p=>p.items[0].scope.project_id="other"],
 ["promotion",p=>p.current_condition_effect="CURRENT"],["missing permission",p=>p.items[0].data_use.customer_visible=false],
 ["missing as-of",p=>delete p.page.as_of],["unavailable with values",p=>p.status="UNAVAILABLE"],
 ["source digest",p=>p.items[0].source_record_hash="bad"]
])test("Manager rejects "+name,()=>{const p=managerFixture();mutate(p);assert.throws(()=>parseManagerObservationPage(p,"f"));});
test("Manager GET-only exact paths, no Client token or browser scope",async()=>{
 const paths=[];const transport=async(path,init)=>{paths.push(path);assert.equal(init.method,"GET");assert.equal(init.cache,"no-store");assert.equal(init.redirect,"error");assert.equal(init.credentials,"same-origin");assert.equal(new Headers(init.headers).has("authorization"),false);return Response.json(path.endsWith("/fields")?{ok:true,fields:[{field_id:"f",name:"Field",area_ha:null,field_updated_ts_ms:1}]}:managerFixture());};
 const fields=await readManagerObserveFields(transport);assert.equal(fields[0].field_id,"f");assert.equal((await readManagerObservationHistory(transport,fields[0].field_id,"opaque.cursor")).rows[0].factId,"fact");
 assert.deepEqual(paths,["/api/v1/manager/fields","/api/v1/manager/fields/f/observations?limit=50&cursor=opaque.cursor"]);
 assert.throws(()=>managerObservationHistoryPath("..",null));assert.throws(()=>managerObservationHistoryPath("f?tenant=x",null));
});
test("Manager denial and malformed inventory do not return data",async()=>{
 for(const status of [401,403,503])await assert.rejects(readManagerObservationHistory(async()=>Response.json(managerFixture(),{status}),"f",null));
 await assert.rejects(readManagerObserveFields(async()=>Response.json({ok:true,fields:[{field_id:"../other"}]})));
 const row={field_id:"f",name:"Field",area_ha:null,field_updated_ts_ms:1};
 await assert.rejects(readManagerObserveFields(async()=>Response.json({ok:true,fields:[row,row]})));
});

const issued="2026-11-01T00:00:00.000Z";
const fhash="sha256:"+"b".repeat(64);
const forecastPoint=(i)=>({horizon_hour:i+1,target_time:new Date(Date.parse(issued)+(i+1)*3600000).toISOString(),storage_mean_mm:"12.345678",storage_variance_mm2:"0.000000",available_water_fraction:"0.000000",determinism_hash:fhash});
function forecastFixture(){
 const points=Array.from({length:72},(_,i)=>forecastPoint(i));
 return {ok:true,semantics:"HISTORICAL_MODEL_ESTIMATES_AND_NOT_EXECUTED_SCENARIOS",action_authority:false,current_condition_effect:"NO_PROMOTION",status:"AVAILABLE",scope:{...scope},approval_ref:"approval",
 runs:[{forecast_ref:{fact_id:"forecast-fact",object_id:"forecast",determinism_hash:fhash},issued_at:issued,status:"COMPLETED",source_posterior_ref:"posterior",source_posterior_hash:fhash,reason_codes:[],points,scenarios:{scenario_ref:{fact_id:"scenario-fact",object_id:"scenario",determinism_hash:fhash},options:[["NO_ACTION","0.000000"],["IRRIGATE_NOW_15MM","15.000000"],["IRRIGATE_NOW_25MM","25.000000"]].map(([option_id,requested_irrigation_mm])=>({option_id,requested_irrigation_mm,execution_status:"NOT_EXECUTED",points:structuredClone(points)}))}}]};
}
test("P-22 retains 72 forecast and 216 scenario points without calculation",()=>{
 const f=forecastFixture(),p=parseManagerHistoricalForecast(f,"f");
 assert.equal(p.runs[0].points.length,72);assert.equal(p.runs[0].points[0].storage_mean_mm,"12.345678");
 assert.equal(p.runs[0].scenarios.options.flatMap(o=>o.points).length,216);
 assert.equal(p.approvalRef,"approval");
});
test("P-22 distinguishes unavailable and original blocked forecast from a completed series",()=>{
 const f=forecastFixture(),{scope,approval_ref,...rest}=f;
 assert.deepEqual(parseManagerHistoricalForecast({...rest,status:"UNAVAILABLE",runs:[]},"f").runs,[]);
 Object.assign(f.runs[0],{status:"BLOCKED",points:[],scenarios:null,reason_codes:["NO_FORCING"]});
 assert.equal(parseManagerHistoricalForecast(f,"f").runs[0].status,"BLOCKED");
});
for(const [name,mutate] of [
 ["wrong field",p=>p.scope.field_id="foreign"],
 ["promotion",p=>p.current_condition_effect="CURRENT"],
 ["action authority",p=>p.action_authority=true],
 ["missing grant",p=>delete p.approval_ref],
 ["unavailable containing results",p=>p.status="UNAVAILABLE"],
 ["missing hour",p=>p.runs[0].points.pop()],
 ["reordered hours",p=>p.runs[0].points.reverse()],
 ["bad target time",p=>p.runs[0].points[0].target_time=issued],
 ["nonfinite value",p=>p.runs[0].points[0].storage_mean_mm="Infinity"],
 ["executed scenario",p=>p.runs[0].scenarios.options[0].execution_status="EXECUTED"],
 ["duplicate native reference",p=>p.runs[0].scenarios.scenario_ref=p.runs[0].forecast_ref],
 ["invalid hash",p=>p.runs[0].forecast_ref.determinism_hash="bad"]
])test("P-22 rejects "+name,()=>{const p=forecastFixture();mutate(p);assert.throws(()=>parseManagerHistoricalForecast(p,"f"));});
test("P-22 native GET path contains no scope, body or write method",async()=>{
 assert.throws(()=>managerHistoricalForecastPath("f?tenant_id=x"));
 const p=await readManagerHistoricalForecast(async(path,init)=>{assert.equal(path,"/api/v1/manager/fields/f/historical-forecast");assert.equal(init.method,"GET");assert.equal(init.cache,"no-store");assert.equal(init.body,undefined);return Response.json(forecastFixture());},"f");
 assert.equal(p.status,"AVAILABLE");
});

const reviewId="review-a",basis="a".repeat(64);
const reviewFixture=()=>({ok:true,reviews:[{review_id:reviewId,created_at:t,intent:{review_id:reviewId,question_type:"CROP_SUITABILITY_REVIEW",crop_codes:["CORN","SOYBEAN"],target_start_date:"2026-11-01",target_end_date:"2026-12-01"},status:"PENDING_NATIVE_ASSESSMENT",action_authority:false}],more_history_available:false});
test("review inventory consumes only existing recorded IDs",()=>{
 assert.equal(parseManagerReviewInventory(reviewFixture()).reviews[0].review_id,reviewId);
 assert.equal(managerReviewPath("f",reviewId,"scientific-result"),"/api/v1/manager/fields/f/crop-reviews/review-a/scientific-result");
 const r=reviewFixture();r.reviews[0].intent.review_id="foreign";assert.throws(()=>parseManagerReviewInventory(r));
 assert.throws(()=>managerReviewPath("f","../other","knowledge-evidence"));
});
const sci=()=>({ok:true,schema_version:"geox.manager-scientific-result.v1",review_id:reviewId,basis_sha256:basis,status:"NATIVE_ASSESSMENTS_RECORDED",display_status:"DISPLAY_PERMISSION_NOT_ESTABLISHED",action_authority:false,semantics:"HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_RECOMMENDATION",assessments:[]});
const adr=()=>({ok:true,schema_version:"geox.manager-adr-evidence.v1",review_id:reviewId,basis_sha256:basis,authority_class:"RETRIEVAL_EVIDENCE_NON_SCIENTIFIC",display_status:"DISPLAY_PERMISSION_NOT_ESTABLISHED",action_authority:false,applicability_authority:false,items:[],question_crops:["CORN","SOYBEAN"],coverage_crops:[],missing_crops:[]});
test("A07/A08 missing grants expose no content; wrong review and authority promotion rejected",()=>{
 assert.equal(parseManagerScientificResult(sci(),reviewId).assessments.length,0);
 assert.equal(parseManagerKnowledgeEvidence(adr(),reviewId).items.length,0);
 for(const [parser,fixture,key] of [[parseManagerScientificResult,sci,"assessments"],[parseManagerKnowledgeEvidence,adr,"items"]]){
  assert.throws(()=>parser(fixture(),"other"));
  const x=fixture();x[key]=[{}];assert.throws(()=>parser(x,reviewId));
  const y=fixture();y.action_authority=true;assert.throws(()=>parser(y,reviewId));
 }
 const x=adr();x.applicability_authority=true;assert.throws(()=>parseManagerKnowledgeEvidence(x,reviewId));
});
test("A08 authorized recorded result keeps native statuses and enforces expiry",()=>{
 const ref={kind:"ApplicabilityAssessment",logical_id:"assessment-a",version:"v1",semantic_hash:digest};
 const x={...sci(),display_status:"AUTHORIZED_RECORDED_RESULT",approval_ref:"approval-a",valid_until:new Date(Date.now()+30000).toISOString(),assessments:[{assessment_ref:ref,response_sha256:basis,transport_status:"UNRESOLVED",scientific_use_status:"QUALIFIED",decision_relevance:"MATERIAL",runtime_use:"BLOCKED",conditions:[{semantic_id:"crop.code",status:"UNKNOWN"}],missing_context_semantic_ids:["soil.depth"],required_calibration_codes:[],unsupported_constraint_codes:[]}]};
 assert.equal(parseManagerScientificResult(x,reviewId).assessments[0].conditions[0].status,"UNKNOWN");
 assert.throws(()=>parseManagerScientificResult({...x,valid_until:new Date(Date.now()-1).toISOString()},reviewId));
});

test("A07 authorized evidence preserves citation and license, rejects expiry and wrong scope",()=>{
 const ref=(kind)=>({kind,logical_id:kind+"-a",version:"v1",semantic_hash:digest});
 const source_title="Recorded agricultural research";
 const item={knowledge_ref:ref("QualifiedKnowledge"),source_ref:ref("Source"),artifact_ref:ref("SourceArtifact"),claim_ref:ref("Claim"),qualification_ref:ref("ScientificQualificationDecision"),artifact_sha256:digest,crop_code:"SOYBEAN",source_title,publication:{attribution:source_title+" https://creativecommons.org/licenses/by/4.0/",license:"CC-BY-4.0",license_url:"https://creativecommons.org/licenses/by/4.0/",modification_notice:"The displayed claim summary is a paraphrase/adaptation of the cited publication; it is not the original article or a grant of underlying data or model rights."},summary:"Recorded claim summary",allowed_use:"BOUNDED_RESEARCH",limitations:["SOURCE_ONLY"],conditions:["MATCH_REQUIRED"],inspection_ref:ref("AuthorizationDecisionAudit"),rights_policy_ref:ref("RightsPolicy"),rights_grant_refs:[ref("RightsGrant")],rights_checked_at:new Date().toISOString()};
 const x={...adr(),display_status:"AUTHORIZED_RECORDED_EVIDENCE",items:[item],coverage_crops:["SOYBEAN"],missing_crops:["CORN"],approval_ref:"approval-a",valid_until:new Date(Date.now()+30000).toISOString(),retrieval_ref:ref("KnowledgeRetrievalResult"),knowledge_release_ref:ref("KnowledgeRelease")};
 const result=parseManagerKnowledgeEvidence(x,reviewId);
 assert.equal(result.items[0].publication.license,"CC-BY-4.0");assert.equal(result.items[0].summary,item.summary);
 assert.throws(()=>parseManagerKnowledgeEvidence({...x,valid_until:new Date(Date.now()-1).toISOString()},reviewId));
 const y=structuredClone(x);y.items[0].rights_grant_refs=[];assert.throws(()=>parseManagerKnowledgeEvidence(y,reviewId));
 const z=structuredClone(x);z.items[0].crop_code="WHEAT";assert.throws(()=>parseManagerKnowledgeEvidence(z,reviewId));
});

test('Cook views require explicit matching response mode and unique latest depths',()=>{const field='field_test_cook_station_context';const raw=managerFixture();raw.field_ref=field;raw.envelope.subject_scope.field_id=field;const row=raw.items[0];row.scope.field_id=field;row.dataset_id='usda_awdb_scan_2198_hourly_v1';row.measurement.measurement_depth_mm=50.8;raw.page.view='latest';raw.next_cursor=null;assert.equal(parseManagerObservationPage(raw,field,'latest').rows[0].depthMm,50.8);assert.throws(()=>parseManagerObservationPage(raw,field));assert.throws(()=>parseManagerObservationPage(raw,field,'recent'));const duplicate=structuredClone(row);duplicate.fact_id='other';raw.items.push(duplicate);raw.count=2;assert.throws(()=>parseManagerObservationPage(raw,field,'latest'));assert.equal(managerObservationHistoryPath(field,null,'latest'),'/api/v1/manager/fields/'+field+'/observations?limit=50&view=latest');assert.throws(()=>managerObservationHistoryPath('f',null,'latest'));assert.throws(()=>managerObservationHistoryPath(field,'cursor','latest'));});
