import assert from "node:assert/strict";
import { test } from "node:test";
import { observationHistoryPath, parseObservationPage } from "../src/api/observationHistoryContract.ts";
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
