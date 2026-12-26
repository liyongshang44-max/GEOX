import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
// Test input is reviewed density and seed label, never a precomputed demand.
export function reviewedSowingFarmSourcesFixture({fields,fieldScope,generation,seasonPeriod=()=>({start:'2041-04-01',end:'2041-10-31'})}){
 const snapshots=new Map();
 return {select:()=>null,async readProductionScienceInputs(a,program,_evidence,_trace,mode,selected){
  const sourceGeneration=generation();

   if(!fields.includes(a.field_id)||a.field_id!==program.payload.field_id)return null;
   const key=rows=>JSON.stringify(rows.map(x=>[x.role,x.ref,x.sha256]));
   if(mode==='REPLAY')return selected?snapshots.get(key(selected))??null:null;
   const scope={...fieldScope,field_id:a.field_id},season_id=program.payload.season_id;
   const period=seasonPeriod(program);
   const common={scope,season_id,issued_at:program.occurred_at,region:'NL',season_start_date:period.start,season_end_date:period.end};
   const siteRaw={...common,fact_id:'site-'+season_id,reference_applicability:'REFERENCE_DOMAIN_MATCHED',texture:'HEAVY_CLAY_LOAM'};
   const site={...siteRaw,content_sha256:digest(siteRaw)};
   const span=sourceGeneration===1?[87000,88000]:[92000,93000];
   const raw={...common,schema:'GEOX_REVIEWED_CUSTOMER_SOWING_V1',fact_id:'reviewed-'+season_id+'-'+sourceGeneration,
    review_ref:'test-review-'+sourceGeneration,original_sha256:digest(['fixture-maker-manual',sourceGeneration]),source_id:'fixture-maker-manual',
    source_version:String(sourceGeneration),source_locator:'page 1',crop_code:'CORN',product_type:'GRAIN_MAIZE',variety_name:'TEST_ONLY_CULTIVAR',
    soil_texture:'HEAVY_CLAY_LOAM',high_drying_and_anchorage_risk:null,density:{basis:'SOWN_SEEDS_PER_HA',range:span},depth_cm:[3,4]};
   const reviewed_reference={...raw,content_sha256:digest(raw)};
   const bundle=digest({reference:reviewed_reference.content_sha256});
   const selection=[{role:'independent.source_bundle',ref:'sha256:'+bundle,sha256:bundle},
    {role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},
    {role:'sowing.reviewed_reference',ref:reviewed_reference.fact_id,sha256:reviewed_reference.content_sha256}];
   const resolved={inputs:{sowing:{site,reviewed_reference,conditions:[]}},selection,assertCurrent(){}};
   if(mode==='CAPTURE')snapshots.set(key(selection),resolved);
   return resolved;

 }};
}
