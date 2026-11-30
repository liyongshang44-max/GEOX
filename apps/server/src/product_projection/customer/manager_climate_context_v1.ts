// Read-only bounded projection of the existing scope-bound P3/P3P journal.
// No second source store, no scientific recommendation and no raw licensed knowledge.
import {digest} from '../../domain/field/soil_csv_p2_v1.js';
type Obj=Record<string,any>;
const obj=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
function need(v:unknown):asserts v{if(!v)throw Error('CLIMATE_CONTEXT_INTEGRITY');}
const hash=(v:unknown)=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const variables=['TG','TN','TX','RH'] as const;
function centroid(g:Obj){
 need(g?.type==='Polygon'&&Array.isArray(g.coordinates)&&g.coordinates.length===1);
 const ring=g.coordinates[0];need(Array.isArray(ring)&&ring.length>=4&&ring.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(finite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90)&&digest(ring[0])===digest(ring.at(-1)));
 const [x0,y0]=ring[0];let area=0,x=0,y=0;
 for(let i=1;i<ring.length;i++){const a=ring[i-1][0]-x0,b=ring[i-1][1]-y0,c=ring[i][0]-x0,d=ring[i][1]-y0,k=a*d-c*b;area+=k;x+=(a+c)*k;y+=(b+d)*k;}
 need(Math.abs(area)>1e-15);return [x0+x/(3*area),y0+y/(3*area)];
}
function distance(a:number[],b:number[]){const [x,y,u,v]=[...a,...b].map(n=>n*Math.PI/180);const q=Math.sin((v-y)/2)**2+Math.cos(y)*Math.cos(v)*Math.sin((u-x)/2)**2;return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,q))));}
export function projectManagerClimateContextV1(j:{attempt:string;events:Obj[];prev:string|null},review_id:string,basis_sha256:string,geometry:Obj|null){
 const base={schema_version:'geox.manager-climate-context.v1',review_id,basis_sha256,attempt_id:j.attempt,action_authority:false as const,scientific_qualification:'NOT_ESTABLISHED' as const,spatial_transfer:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED' as const};
 // For per-crop journals use the completed CORN chain for the shared historical
 // climate projection only. Do not merge manifests or infer scientific results.
 const root=j.events[0]?.details;
 const dual=Array.isArray(root?.plans);
 if(dual){need(digest(root.plans)===root.plans_sha256&&root.plans.length===2&&root.plans[0].crop_code==='CORN'&&root.plans[1].crop_code==='SOYBEAN');}
 const receipts=j.events.filter(e=>e.event==='WRITE_RECEIPT'&&(!dual||e.details.crop_code==='CORN')).map(e=>e.details);
 const candidates=receipts.filter(e=>e.operation==='createContextDatum'&&e.receipt?.resource?.semantic_id==='weather.station.historical_daily_series_source_snapshot');
 if(!candidates.length)return {...base,status:'NOT_RECORDED',manifest_ref:null,stations:[]};
 const manifests=receipts.filter(e=>e.operation==='createContextManifest');if(!manifests.length)return {...base,status:'CONTEXT_INCOMPLETE',manifest_ref:null,stations:[]};
 need(manifests.length===1&&candidates.length<=3);
 const manifest=manifests[0].receipt;need(manifest.ref?.kind==='ContextManifest'&&hash(manifest.ref.semantic_hash)&&Array.isArray(manifest.resource?.datum_refs)&&Array.isArray(manifest.resource?.resolved_reference_receipts));
 const start=dual?{plan:root.plans[0],plan_sha256:digest(root.plans[0])}:root;need(obj(start?.plan)&&digest(start.plan)===start.plan_sha256&&start.plan.basis_sha256===basis_sha256&&start.plan.attempt_id===(dual?j.attempt+':corn':j.attempt)&&digest(start.plan.target)===digest(manifest.resource.target_ref));
 const point=geometry?centroid(geometry):null;
 const stations=candidates.map(e=>{
  const r=e.receipt,v=r.resource;need(r.ref?.kind==='ContextDatum'&&hash(r.ref.semantic_hash)&&v.epistemic_class==='DERIVED'&&v.provenance_class==='EXTERNAL_PROVIDER'&&v.source?.provider_id==='KNMI_DAILY_STATION'&&hash(v.source.content_hash)&&v.value?.type==='STRING'&&v.uncertainty?.reason_code==='STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED');
  const planned=start.plan.datums.filter((d:Obj)=>d.logical_id===r.ref.logical_id);need(planned.length===1&&digest(planned[0].resource.value)===digest(v.value)&&digest(planned[0].resource.source)===digest(v.source));
  need(manifest.resource.datum_refs.some((d:Obj)=>d.datum_id===r.ref.logical_id&&d.semantic_hash===r.ref.semantic_hash));
  const resolutions=receipts.filter(e=>e.operation==='resolveContextReference'&&e.receipt?.resource?.normalized_context_datum_hash===r.ref.semantic_hash);
  need(resolutions.length===1);const rr=resolutions[0].receipt;need(rr.ref?.kind==='ResolvedContextDatumReceipt'&&hash(rr.ref.semantic_hash)&&rr.resource.provider_response_hash===v.source.content_hash&&rr.resource.replay_class==='EXACT'&&rr.resource.retention?.mode==='SNAPSHOT_RETAINED'&&manifest.resource.resolved_reference_receipts.some((x:Obj)=>x.receipt_id===rr.ref.logical_id&&x.semantic_hash===rr.ref.semantic_hash));
  const s=JSON.parse(v.value.string),st=s.station;need(obj(st)&&/^\d{3}$/.test(st.station_id)&&typeof st.name==='string'&&finite(st.longitude)&&finite(st.latitude)&&Math.abs(st.longitude)<=180&&Math.abs(st.latitude)<=90&&v.spatial_support?.geometry_ref==='knmi:station:'+st.station_id&&s.source_sha256===v.source.content_hash&&s.representativeness===base.spatial_transfer&&s.future_weather_prediction===false&&Array.isArray(s.years)&&s.years.length>0&&s.years.length<=11);
  const years=s.years.map((y:Obj)=>{
   need(/^\d{4}$/.test(y.year)&&Number.isInteger(y.expected_days)&&y.expected_days>0&&y.expected_days<=366&&obj(y.missing_by_variable));
   const observed=Object.fromEntries(variables.map(k=>{const n=y.missing_by_variable[k];need(Number.isInteger(n)&&n>=0&&n<=y.expected_days);return [k,y.expected_days-n];}));
   for(const k of ['mean_daily_temperature_c','minimum_daily_temperature_c','maximum_daily_temperature_c','observed_precipitation_lower_bound_mm'])need(y[k]===null||finite(y[k]));
   need(Number.isInteger(y.observed_air_frost_days)&&y.observed_air_frost_days>=0&&y.observed_air_frost_days<=observed.TN&&Number.isInteger(y.trace_precipitation_days)&&y.trace_precipitation_days>=0&&y.trace_precipitation_days<=observed.RH);
   return {year:y.year,expected_days:y.expected_days,observed_days:observed,missing_by_variable:Object.fromEntries(variables.map(k=>[k,y.missing_by_variable[k]])),mean_daily_temperature_c:observed.TG?y.mean_daily_temperature_c:null,minimum_daily_temperature_c:observed.TN?y.minimum_daily_temperature_c:null,maximum_daily_temperature_c:observed.TX?y.maximum_daily_temperature_c:null,observed_air_frost_days:observed.TN?y.observed_air_frost_days:null,trace_precipitation_days:observed.RH?y.trace_precipitation_days:null,observed_precipitation_lower_bound_mm:observed.RH?y.observed_precipitation_lower_bound_mm:null};
  });
  return {station_id:st.station_id,name:st.name,longitude:st.longitude,latitude:st.latitude,distance_km:point?distance(point,[st.longitude,st.latitude]):null,period:{start:s.period.start,end:s.period.end},years,datum_ref:r.ref,resolution_ref:rr.ref,source_sha256:v.source.content_hash,source_ref:v.source.source_ref};
 });
 need(new Set(stations.map(s=>s.station_id)).size===stations.length);
 return {...base,status:'RECORDED',manifest_ref:manifest.ref,stations:stations.sort((a,b)=>a.station_id.localeCompare(b.station_id)),distance_basis:'RECORDED_REVIEW_BOUNDARY_CENTROID'};
}
