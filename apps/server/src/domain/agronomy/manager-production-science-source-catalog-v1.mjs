import {createHash} from 'node:crypto';
import {GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1,readPinnedCbsArchiveRegionDerivativeV1,isPinnedCbsArchiveRegionCodeV1} from './manager-cbs-archive-region-reference-v1.mjs';
import {GEOX_NMIN_METHOD_PROFILES_V1,resolveGeoxNminMethodProfileV1} from './nl-maize-n-method-profiles-v1.mjs';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');
export const GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1';
export const GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V2';
const boundaryRole='independent.field_boundary',regionRole='independent.region_hint';
const CBGV=Object.freeze({id:'CBGV-MAIZE-ADVICE-BASIS',version:'2024',publisher:'Commissie Bemesting Grasland en Voedergewassen',url:'https://edepot.wur.nl/413891',last_modified:'2024-04',last_reviewed:'2024-04',rights_status:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',rights_basis:'CBGV 2024 colophon: reuse of the advice is permitted when the source is explicitly cited.',rights_locator:'Colophon, page 4',attribution:'Commissie Bemesting Grasland en Voedergewassen, Adviesbasis bemesting grasland en voedergewassen, version 2024 (last modified April 2024).',source_content_sha256:null,source_bytes_retained:false,domains:Object.freeze({nitrogen:Object.freeze({locator:'section 3.2, table 3-5 and notes',methods:[],method_profiles:[{id:'EUROFINS_NMIN_1M_KCL',lab:'Eurofins Agro, Wageningen',extractant:'1 M KCl',analytes:'NO3-N + NH4-N',output:'kg_N/ha',source_id:'WUR-RIETRA-2024-APPLSCI-4998',source_url:'https://edepot.wur.nl/670654#page=12',source_locator:'Appendix A, Table A1',license:'CC BY 4.0',evidence_scope:'NL_LAB_METHOD_REPORTED_NOT_CBGV_EQUIVALENCE'},{id:'WUR_CBLB_NMIN_0_01M_CACL2',lab:'WUR-CBLB, Wageningen',extractant:'0.01 M CaCl2',sample_condition:'FRESH_SOIL',soil_solution_ratio:'1:10 m/v',analytes:'NO3-N + NH4-N',measurement:'SFA',output:'kg_N/ha',source_id:'WUR-RIETRA-2024-APPLSCI-4998',source_url:'https://edepot.wur.nl/670654#page=12',source_locator:'Appendix A, Table A1 footnote',license:'CC BY 4.0',evidence_scope:'NL_RESEARCH_METHOD_REPORTED_NOT_CBGV_EQUIVALENCE'}],method_crosswalk_status:'NOT_ESTABLISHED',method_crosswalk_required:'NMIN_METHOD_PROFILE_TO_CBGV_NMIN',consumer_scope:{nitrogen:['GRAIN_MAIZE']}}),phosphorus_potassium:Object.freeze({locator:'section 3.3.1, table 3-6 (row P, no broadcast); table 3-7 (60 kg P2O5/ha broadcast, not consumed); section 3.4, table 3-10 (K)',methods:['P_AL','P_CACL2','K_CACL2'],consumer_scope:{phosphorus:['GRAIN_MAIZE','SILAGE_MAIZE'],potassium:['SILAGE_MAIZE'],grain_potassium:'GRAIN_SPECIFIC_K_DOSE_CALIBRATION_REQUIRED'}})})});
const KWS=Object.freeze({id:'KWS-NL-MAIZE-SOWING-REFERENCE',version:'2026-12-14.v1',url:'https://www.kws.com/nl/nl/verhalen-evenementen/verhalen/nieuws-mais/controleer-de-juiste-zaaidiepte-en-zaaiafstand-tijdens-de-zaai-van-uw-maiszaad/',rights_status:'REUSE_RIGHTS_NOT_ESTABLISHED_FOR_COMMERCIAL_USE',rights_basis:'Public page located; no explicit commercial reuse permission verified for the extracted recommendation parameters.',source_content_sha256:null,source_bytes_retained:false});
const WUR=Object.freeze({id:'WUR-HANDBOOK-MELKVEEHOUDERIJ-2023-2024',url:'https://backend.wur.nl/sites/default/files/2025-10/Handboek_Melkveehouderij-H2-NL-2023.pdf',rights_status:'PRIOR_WRITTEN_PERMISSION_REQUIRED',rights_basis:'Publisher notice requires prior written permission for reuse; excluded from the commercial source path.',source_content_sha256:null,source_bytes_retained:false});
const hashes={CBGV:digest(CBGV),KWS:digest(KWS),WUR:digest(WUR)};
const CBS_AGRICULTURAL_REGIONS=Object.freeze({
 id:'CBS-AGRICULTURAL-REGIONS-OGC',version:'2016-present',publisher:'Statistics Netherlands (CBS) via PDOK',
 url:'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/landbouwgebied_gegeneraliseerd/items',
 metadata_url:'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/landbouwgebied_gegeneraliseerd?f=json',
 source_updated_at:'2026-01-27T10:38:01.000Z',license:'CC BY 4.0',
 definition:'CBS agricultural regions: 66 groups of adjacent municipalities, classification established in 1991',
 geometry_semantics:'GENERALIZED_STATISTICAL_REGION_NOT_PARCEL_BOUNDARY',source_bytes_retained:false
});
const CBS_REGION_HASH=digest(CBS_AGRICULTURAL_REGIONS);
export const GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1=Object.freeze({...CBS_AGRICULTURAL_REGIONS,source_manifest_sha256:CBS_REGION_HASH});

const route=(status,reference,source,domain)=>({status,reference,source_id:source?.id??null,source_version:source?.version??null,source_url:source?.url??null,source_locator:domain?.locator??null,source_rights:source?.rights_status??'NOT_ESTABLISHED',source_rights_basis:source?.rights_basis??null,source_rights_locator:source?.rights_locator??null,source_attribution:source?.attribution??null,consumer_scope:domain?.consumer_scope??null,method_crosswalk_status:domain?.method_crosswalk_status??null,method_crosswalk_required:domain?.method_crosswalk_required??null,method_profiles:domain?.method_profiles??[],source_manifest_sha256:source===CBGV?hashes.CBGV:source===KWS?hashes.KWS:source===WUR?hashes.WUR:null,source_content_sha256:source?.source_content_sha256??null,source_bytes_retained:source?.source_bytes_retained??false,scientific_applicability:'NOT_ESTABLISHED',action_authority:false,production_eligible:false});
export function resolveGeoxProductionKnowledgeV1({country_code=null,crop_code=null,product_type=null}={}){const country=typeof country_code==='string'&&/^[A-Z]{2}$/.test(country_code)?country_code:null;const maize=crop_code==='CORN'&&['GRAIN_MAIZE','SILAGE_MAIZE'].includes(product_type);const nl=country==='NL'&&maize,grain=nl&&product_type==='GRAIN_MAIZE';const regionStatus=!country?'REGION_UNRESOLVED':!nl?'LOCAL_SOURCE_DISCOVERY_REQUIRED':'EXISTING_NL_MAIZE_REFERENCE_DOMAIN';const routes={sowing:route(nl?'SOURCE_RIGHTS_NOT_ESTABLISHED':regionStatus,nl?'ADR#241/d005531d924278d8358644acf776760cfacdb235':null,nl?KWS:null,null),nitrogen:route(grain?'METHOD_CROSSWALK_REQUIRED':!country?'REGION_UNRESOLVED':nl?'PRODUCT_SCOPE_NOT_SUPPORTED':'LOCAL_SOURCE_DISCOVERY_REQUIRED',grain?'ADR#243/525a5228d53ce33f34300e4fc5c7855326162298':null,grain?CBGV:null,CBGV.domains.nitrogen),phosphorus_potassium:route(nl?'EXISTING_METHOD_DOMAIN_CANDIDATE_ONLY':regionStatus,nl?'ADR#244/5c3dd09526a0c7ac74784a819241c64892e0fa8f':null,nl?CBGV:null,CBGV.domains.phosphorus_potassium),irrigation:{status:'EXACT_MCFT_STATE_FORECAST_HYDRAULIC_AND_DAILY_SUPPORT_REQUIRED',reference:'ADR#242/e143403b49929b3e2f97dfc862bc35a74b183edd',source_id:null,source_url:null,source_locator:null,source_rights:'NOT_APPLICABLE_TO_MCFT_SOURCE_PAIR',source_rights_basis:null,source_rights_locator:null,source_attribution:null,source_manifest_sha256:null,source_content_sha256:null,source_bytes_retained:false,consumer_scope:null,scientific_applicability:'NOT_ESTABLISHED',action_authority:false,production_eligible:false}};const result={catalog_version:GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,country_code:country,crop_code,product_type,routing_semantics:'COARSE_COUNTRY_HINT_SELECTS_A_NATIONAL_REFERENCE_CANDIDATE_NOT_JURISDICTION_OR_FIELD_APPLICABILITY',routes,excluded_sources:[{...WUR,source_manifest_sha256:hashes.WUR}],source_artifact_status:'SOURCE_URL_AND_EDITION_PINNED_RAW_BYTES_NOT_RETAINED',scientific_qualification:'NOT_ESTABLISHED',action_authority:false,production_eligible:false};return {...result,catalog_sha256:digest(result)};}
function siteRecord({domain,scope,season_id,country,route,applicability,boundary,issued_at}){const body={scope,season_id,region:country??'UNKNOWN',reference_applicability:applicability,source_catalog_version:GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,source_consumer_reference:route.reference,source_rights_status:route.status==='REGION_UNRESOLVED'?'REGION_UNRESOLVED':route.status==='LOCAL_SOURCE_DISCOVERY_REQUIRED'?'LOCAL_SOURCE_DISCOVERY_REQUIRED':route.source_rights,source_id:route.source_id,source_version:route.source_version,source_url:route.source_url,source_locator:route.source_locator,source_rights_basis:route.source_rights_basis,source_rights_locator:route.source_rights_locator,source_attribution:route.source_attribution,source_consumer_scope:route.consumer_scope??null,source_method_crosswalk_status:route.method_crosswalk_status??null,source_method_crosswalk_required:route.method_crosswalk_required??null,source_method_profiles:route.method_profiles??[],source_manifest_sha256:route.source_manifest_sha256,source_content_sha256:route.source_content_sha256,source_bytes_retained:route.source_bytes_retained,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,region_hint_sha256:boundary.region_hint?.source_sha256??null,routing_semantics:'COARSE_COUNTRY_HINT_NOT_FIELD_SCIENTIFIC_QUALIFICATION'};const content_sha256=digest(body),fact_id='adr_knowledge_'+domain+'_'+content_sha256.slice(0,32);return {...body,fact_id,content_sha256,issued_at};}
export function buildGeoxProductionScienceSiteContextV1({scope,season_id,crop_code,product_type,boundary,issued_at}={}){const keys=['tenant_id','project_id','group_id','field_id'];if(!scope||!keys.every(k=>typeof scope[k]==='string'&&scope[k])||!season_id||!boundary||!keys.every(k=>boundary[k]===scope[k])||!/^[a-f0-9]{64}$/.test(boundary.boundary_sha256??'')||!/^\d+$/.test(String(boundary.boundary_version??''))||typeof issued_at!=='string'||!Number.isFinite(Date.parse(issued_at))||new Date(issued_at).toISOString()!==issued_at)throw new Error('PRODUCTION_KNOWLEDGE_SITE_CONTEXT_INVALID');const hint=boundary.region_hint;if(hint!=null&&(!/^[A-Z]{2}$/.test(hint.country_code??'')||!/^[a-f0-9]{64}$/.test(hint.source_sha256??'')||hint.semantics!=='COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY'||hint.scientific_qualification!=='NOT_ESTABLISHED'||hint.action_authority!==false))throw new Error('PRODUCTION_KNOWLEDGE_REGION_HINT_INVALID');const country=hint?.country_code??null,catalog=resolveGeoxProductionKnowledgeV1({country_code:country,crop_code,product_type});const selection=[{role:boundaryRole,ref:'boundary:'+boundary.boundary_version,sha256:boundary.boundary_sha256}];if(country)selection.push({role:regionRole,ref:'country:'+country,sha256:hint.source_sha256});const inputs={};const add=(domain,rt,applicability)=>{const site=siteRecord({domain,scope,season_id,country,route:rt,applicability,boundary,issued_at});if(rt.source_id)selection.push({role:'independent.knowledge_source.'+domain,ref:rt.source_id+'@'+rt.source_version+'#'+rt.reference,sha256:rt.source_manifest_sha256});selection.push({role:domain+'.site',ref:site.fact_id,sha256:site.content_sha256});inputs[domain]={site};};add('sowing',catalog.routes.sowing,country==='NL'&&crop_code==='CORN'?'REFERENCE_DOMAIN_MATCHED':'NOT_ESTABLISHED');if(catalog.routes.nitrogen.source_id)add('nitrogen',catalog.routes.nitrogen,'MAIZE_BROADCAST_REFERENCE_CONFIRMED');if(catalog.routes.phosphorus_potassium.source_id)add('phosphorus_potassium',catalog.routes.phosphorus_potassium,'NL_MAIZE_PK_METHOD_CONFIRMED');return {inputs,selection,catalog};}
export function replayGeoxProductionScienceSiteContextV1({scope,season_id,crop_code,product_type,evidence,selection}={}){if(!Array.isArray(selection))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');const boundaryPin=selection.filter(x=>x?.role===boundaryRole),regionPin=selection.filter(x=>x?.role===regionRole);if(boundaryPin.length!==1||regionPin.length>1)throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');const version=/^boundary:(\d+)$/.exec(boundaryPin[0].ref??'')?.[1],country=regionPin.length?(/^country:([A-Z]{2})$/.exec(regionPin[0].ref??'')?.[1]??null):null;if(!version||!/^[a-f0-9]{64}$/.test(boundaryPin[0].sha256??'')||(regionPin.length&&(!country||!/^[a-f0-9]{64}$/.test(regionPin[0].sha256??''))))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');const boundary={...scope,boundary_version:version,boundary_sha256:boundaryPin[0].sha256,region_hint:country?{country_code:country,source_sha256:regionPin[0].sha256,semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}:null};const built=buildGeoxProductionScienceSiteContextV1({scope,season_id,crop_code,product_type,boundary,issued_at:evidence?.decision_cutoff});if(digest(built.selection)!==digest(selection))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_CHANGED');return built;}
export function resolveGeoxProductionKnowledgeV2({country_code=null,agricultural_region_code=null,agricultural_region_name=null,crop_code=null,product_type=null}={}){
 const legacy=resolveGeoxProductionKnowledgeV1({country_code,crop_code,product_type});
 const methodProfiles=GEOX_NMIN_METHOD_PROFILES_V1.map(x=>resolveGeoxNminMethodProfileV1(x.code));
 const routes={...legacy.routes,
  nitrogen:{...legacy.routes.nitrogen,method_profiles:methodProfiles,source_method_profiles:methodProfiles,source_method_crosswalk_status:'NOT_ESTABLISHED'},
  sowing:{...legacy.routes.sowing,source_method_profiles:[],source_method_crosswalk_status:null},
  phosphorus_potassium:{...legacy.routes.phosphorus_potassium,source_method_profiles:[],source_method_crosswalk_status:null}
 };
 const result={...legacy,catalog_version:GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2,
  agricultural_region_code,agricultural_region_name,region_source:country_code==='NL'?GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1:null,
  routing_semantics:'COUNTRY_AND_AGRICULTURAL_REGION_DERIVED_FROM_SAVED_FIELD_POLYGON_AND_CBS_2026_OVERLAY',
  routes};
 delete result.catalog_sha256;
 return {...result,catalog_sha256:digest(result)};
}
const geometryPolygons=g=>{
 if(!g||!['Polygon','MultiPolygon'].includes(g.type)||!Array.isArray(g.coordinates))return null;
 const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;if(!polys.length)return null;
 for(const poly of polys){if(!Array.isArray(poly)||!poly.length)return null;for(const ring of poly){
  if(!Array.isArray(ring)||ring.length<4||!ring.every(p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-180&&p[0]<=180&&p[1]>=-90&&p[1]<=90))return null;
  if(ring[0][0]!==ring[ring.length-1][0]||ring[0][1]!==ring[ring.length-1][1])return null;
 }}return polys;
};
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const onSegment=(a,b,p)=>Math.abs(orient(a,b,p))<1e-10&&p[0]>=Math.min(a[0],b[0])-1e-10&&p[0]<=Math.max(a[0],b[0])+1e-10&&p[1]>=Math.min(a[1],b[1])-1e-10&&p[1]<=Math.max(a[1],b[1])+1e-10;
const segmentsIntersect=(a,b,c,d)=>{const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);if(Math.abs(o1)<1e-10&&onSegment(a,b,c)||Math.abs(o2)<1e-10&&onSegment(a,b,d)||Math.abs(o3)<1e-10&&onSegment(c,d,a)||Math.abs(o4)<1e-10&&onSegment(c,d,b))return true;return (o1>0)!==(o2>0)&&(o3>0)!==(o4>0);};
const pointInRing=(p,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[j],b=ring[i];if(onSegment(a,b,p))return 0;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside?1:-1;};
const pointInPolygons=(p,polys)=>{for(const poly of polys){const outer=pointInRing(p,poly[0]);if(outer===0)return 0;if(outer!==1)continue;let hole=false;for(const ring of poly.slice(1)){const h=pointInRing(p,ring);if(h===0)return 0;if(h===1){hole=true;break;}}if(!hole)return 1;}return -1;};
const fullyContained=(fieldPolys,regionPolys)=>{const rings=regionPolys.flatMap(p=>p);for(const poly of fieldPolys)for(const ring of poly)for(let i=0;i<ring.length-1;i++){if(pointInPolygons(ring[i],regionPolys)!==1)return false;for(const rr of rings)for(let j=0;j<rr.length-1;j++)if(segmentsIntersect(ring[i],ring[i+1],rr[j],rr[j+1]))return false;}for(const poly of regionPolys)for(const hole of poly.slice(1))for(const p of hole.slice(0,-1))for(const fp of fieldPolys)if(pointInRing(p,fp[0])===1)return false;return true;};
const archiveRef=GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1;
const CBS_ARCHIVE_SOURCE=Object.freeze({id:archiveRef.source_id,version:archiveRef.source_edition,url:archiveRef.source_url,license:archiveRef.source_license,source_updated_at:archiveRef.source_updated_at,geometry_semantics:archiveRef.geometry_semantics});
const CBS_ARCHIVE_HASH=digest(archiveRef);
export const isGeoxArchiveAgriculturalRegionPeriodV1=(start,end)=>typeof start==='string'&&typeof end==='string'&&start>='2026-01-01'&&end<='2026-12-31'&&start<=end;
const canonicalUtc=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
export function resolveGeoxAgriculturalRegionV1(input={}){
 return resolveAgriculturalRegion(input,CBS_AGRICULTURAL_REGIONS,CBS_REGION_HASH);
}
export async function resolveGeoxCurrentPublicAgriculturalRegionV1({field_geometry,boundary_sha256,season_start_date,season_end_date,loadEdition}={}){
 const unresolved=reason=>({...resolveGeoxAgriculturalRegionV1({field_geometry,boundary_sha256,features:[]}),reason});
 const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 // The existing public selector is pinned to the 2026 edition; historical replays are a separate path.
 if(!validDate(season_start_date)||!validDate(season_end_date)||!isGeoxArchiveAgriculturalRegionPeriodV1(season_start_date,season_end_date))return unresolved('PUBLIC_EDITION_NOT_COVERED_FOR_SEASON');
 const edition=await loadEdition?.();
 if(!edition?.features?.length)return unresolved('PUBLIC_EDITION_UNAVAILABLE');
 if(edition.features.some(f=>String(f?.properties?.jaarcode)!=='2026'))return unresolved('PUBLIC_EDITION_MISMATCH');
 return resolveGeoxAgriculturalRegionV1({field_geometry,boundary_sha256,features:edition.features,dataset_updated_at:edition.dataset_updated_at,retrieved_at:edition.retrieved_at});
}
export function resolveGeoxArchiveAgriculturalRegionV1({field_geometry,boundary_sha256,bytes,acquired_at,decision_cutoff,season_start_date,season_end_date}={}){
 if(!isGeoxArchiveAgriculturalRegionPeriodV1(season_start_date,season_end_date))return resolveAgriculturalRegion({field_geometry,boundary_sha256,features:[]},CBS_ARCHIVE_SOURCE,CBS_ARCHIVE_HASH);
 const archive=readPinnedCbsArchiveRegionDerivativeV1({bytes,acquired_at,decision_cutoff});
 const features=archive.features.map(f=>({...f,properties:{...f.properties,jaarcode:archiveRef.source_edition,rubriek:'landbouwgebied'}}));
 return resolveAgriculturalRegion({field_geometry,boundary_sha256,features,dataset_updated_at:archiveRef.source_updated_at,retrieved_at:acquired_at},CBS_ARCHIVE_SOURCE,CBS_ARCHIVE_HASH);
}
function resolveAgriculturalRegion({field_geometry,boundary_sha256,features,dataset_updated_at,retrieved_at},source,manifestHash){
 const unresolved=reason=>({status:'NOT_RESOLVED',reason,country_code:null,agricultural_region_code:null,agricultural_region_name:null,source_id:source.id,source_version:source.version,source_url:source.url,source_license:source.license,source_manifest_sha256:manifestHash,source_content_sha256:null,boundary_sha256:boundary_sha256??null,spatial_relation:'NOT_ESTABLISHED',scientific_qualification:'NOT_ESTABLISHED',action_authority:false});
 const field=geometryPolygons(field_geometry);
 if(!field||!/^[a-f0-9]{64}$/.test(boundary_sha256??''))return unresolved('FIELD_BOUNDARY_INVALID_OR_MISSING');
 if(!Array.isArray(features)||!features.length||features.length>1000)return unresolved('CBS_AGRICULTURAL_REGION_FEATURES_UNAVAILABLE');
 if(typeof dataset_updated_at!=='string'||!Number.isFinite(Date.parse(dataset_updated_at))||new Date(dataset_updated_at).toISOString()!==dataset_updated_at||dataset_updated_at!==source.source_updated_at||typeof retrieved_at!=='string'||!Number.isFinite(Date.parse(retrieved_at))||new Date(retrieved_at).toISOString()!==retrieved_at||Date.parse(dataset_updated_at)>Date.parse(retrieved_at))return unresolved('CBS_AGRICULTURAL_REGION_SOURCE_METADATA_INVALID');
 const candidates=features.filter(f=>f?.type==='Feature'&&/^\d{4}$/.test(String(f.properties?.jaarcode??''))&&Number(f.properties.jaarcode)<=2026&&/^LB[A-Z0-9]{2,8}$/.test(f.properties?.statcode??'')&&typeof f.properties?.statnaam==='string'&&geometryPolygons(f.geometry));
 if(!candidates.length)return unresolved('CBS_AGRICULTURAL_REGION_NOT_AVAILABLE');
 const latestYear=Math.max(...candidates.map(f=>Number(f.properties.jaarcode)));
 const latestCandidates=candidates.filter(f=>Number(f.properties.jaarcode)===latestYear);
 const matches=latestCandidates.filter(f=>fullyContained(field,geometryPolygons(f.geometry)));
 if(matches.length!==1)return unresolved(matches.length?'FIELD_BOUNDARY_INTERSECTS_MULTIPLE_AGRICULTURAL_REGIONS':'NO_SINGLE_AGRICULTURAL_REGION_CONTAINS_FIELD');
 const f=matches[0],props={statcode:f.properties.statcode,statnaam:f.properties.statnaam,jaarcode:String(f.properties.jaarcode),rubriek:f.properties.rubriek};
 const source_content_sha256=digest({properties:props,geometry:f.geometry});
 const body={status:'MATCHED',country_code:'NL',agricultural_region_code:props.statcode,agricultural_region_name:props.statnaam,source_id:source.id,source_version:String(latestYear),source_url:source.url,source_license:source.license,source_updated_at:dataset_updated_at,retrieved_at,source_manifest_sha256:manifestHash,source_content_sha256,boundary_sha256,spatial_relation:'FIELD_POLYGON_FULLY_CONTAINED_IN_ONE_AGRICULTURAL_REGION',geometry_semantics:source.geometry_semantics,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 return {...body,resolution_sha256:digest(body)};
}
const regionPinRole='independent.agricultural_region';
const siteRoles=['sowing.site','nitrogen.site','phosphorus_potassium.site'];
function siteRecordV2({domain,scope,season_id,season_start_date,season_end_date,region,route,boundary,issued_at,applicability}){
 const rr=boundary.region_resolution;
 const body={scope,season_id,season_start_date,season_end_date,region:region?.country_code??'UNKNOWN',agricultural_region_code:region?.agricultural_region_code??null,agricultural_region_name:region?.agricultural_region_name??null,
  region_source_id:rr?.status==='MATCHED'?rr.source_id:null,region_source_version:rr?.status==='MATCHED'?rr.source_version:null,
  region_source_url:rr?.status==='MATCHED'?rr.source_url:null,region_source_license:rr?.status==='MATCHED'?rr.source_license:null,
  region_source_updated_at:rr?.status==='MATCHED'?rr.source_updated_at:null,region_source_retrieved_at:rr?.status==='MATCHED'?rr.retrieved_at:null,region_source_content_sha256:rr?.status==='MATCHED'?rr.source_content_sha256:null,
  region_resolution_sha256:rr?.status==='MATCHED'?rr.resolution_sha256:null,
  reference_applicability:applicability,source_catalog_version:GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2,
  source_consumer_reference:route.reference,
  source_rights_status:route.status==='REGION_UNRESOLVED'?'REGION_UNRESOLVED':route.status==='LOCAL_SOURCE_DISCOVERY_REQUIRED'?'LOCAL_SOURCE_DISCOVERY_REQUIRED':route.source_rights,
  source_id:route.source_id,source_version:route.source_version,source_url:route.source_url,source_locator:route.source_locator,
  source_rights_basis:route.source_rights_basis,source_rights_locator:route.source_rights_locator,source_attribution:route.source_attribution,
  source_consumer_scope:route.consumer_scope??null,source_method_crosswalk_status:route.source_method_crosswalk_status??null,
  source_method_profiles:route.source_method_profiles??[],source_method_crosswalk_required:route.method_crosswalk_required??null,
  source_manifest_sha256:route.source_manifest_sha256,source_content_sha256:route.source_content_sha256,source_bytes_retained:route.source_bytes_retained,
  boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,
  routing_semantics:'CBS_2026_GENERALIZED_AGRICULTURAL_REGION_OVERLAY_OF_SAVED_FIELD_POLYGON_NOT_SCIENTIFIC_QUALIFICATION'};
 const content_sha256=digest(body),fact_id='adr_knowledge_'+domain+'_'+content_sha256.slice(0,32);
 return {...body,fact_id,content_sha256,issued_at};
}
export function buildGeoxProductionScienceSiteContextV2({scope,season_id,crop_code,product_type,boundary,issued_at,season_start_date,season_end_date}={}){
 const keys=['tenant_id','project_id','group_id','field_id'];
 if(!scope||!keys.every(k=>typeof scope[k]==='string'&&scope[k])||!season_id||!boundary||!keys.every(k=>boundary[k]===scope[k])||!/^[a-f0-9]{64}$/.test(boundary.boundary_sha256??'')||!/^\d+$/.test(String(boundary.boundary_version??''))||typeof issued_at!=='string'||!Number.isFinite(Date.parse(issued_at))||new Date(issued_at).toISOString()!==issued_at||typeof season_start_date!=='string'||typeof season_end_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(season_start_date)||!/^\d{4}-\d{2}-\d{2}$/.test(season_end_date)||season_end_date<season_start_date)throw new Error('PRODUCTION_KNOWLEDGE_SITE_CONTEXT_INVALID');
 const rr=boundary.region_resolution,archive=rr?.source_id===CBS_ARCHIVE_SOURCE.id,source=archive?CBS_ARCHIVE_SOURCE:CBS_AGRICULTURAL_REGIONS,manifestHash=archive?CBS_ARCHIVE_HASH:CBS_REGION_HASH;
 if(rr?.status==='MATCHED'){
  const {resolution_sha256,...body}=rr;
  if(rr.boundary_sha256!==boundary.boundary_sha256||rr.source_id!==source.id||!/^\d{4}$/.test(rr.source_version??'')||rr.source_url!==source.url||rr.source_license!==source.license||rr.source_manifest_sha256!==manifestHash||rr.source_updated_at!==source.source_updated_at||Date.parse(rr.source_updated_at)>Date.parse(issued_at)||typeof rr.retrieved_at!=='string'||!Number.isFinite(Date.parse(rr.retrieved_at))||new Date(rr.retrieved_at).toISOString()!==rr.retrieved_at||!/^LB[A-Z0-9]{2,8}$/.test(rr.agricultural_region_code??'')||typeof rr.agricultural_region_name!=='string'||!rr.agricultural_region_name.trim()||!/^[a-f0-9]{64}$/.test(rr.source_content_sha256??'')||(archive&&(!isGeoxArchiveAgriculturalRegionPeriodV1(season_start_date,season_end_date)||rr.source_version!==archiveRef.source_edition||!isPinnedCbsArchiveRegionCodeV1(rr.agricultural_region_code)||!canonicalUtc(rr.retrieved_at)||rr.retrieved_at<archiveRef.source_updated_at||rr.retrieved_at>issued_at||rr.scientific_qualification!=='NOT_ESTABLISHED'||rr.action_authority!==false))||digest(body)!==resolution_sha256)throw new Error('PRODUCTION_KNOWLEDGE_REGION_RESOLUTION_INVALID');
 }else if(rr&&(rr.status!=='NOT_RESOLVED'||rr.boundary_sha256!==boundary.boundary_sha256||rr.source_id!==source.id||rr.source_version!==source.version||rr.source_manifest_sha256!==manifestHash||rr.scientific_qualification!=='NOT_ESTABLISHED'||rr.action_authority!==false))throw new Error('PRODUCTION_KNOWLEDGE_REGION_RESOLUTION_INVALID');
 const region=rr?.status==='MATCHED'?{country_code:'NL',agricultural_region_code:rr.agricultural_region_code,agricultural_region_name:rr.agricultural_region_name}:null;
 const catalog=resolveGeoxProductionKnowledgeV2({country_code:region?.country_code??null,agricultural_region_code:region?.agricultural_region_code??null,agricultural_region_name:region?.agricultural_region_name??null,crop_code,product_type});
 const selection=[{role:boundaryRole,ref:'boundary:'+boundary.boundary_version,sha256:boundary.boundary_sha256},{role:'independent.knowledge_catalog',ref:GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2,sha256:catalog.catalog_sha256}];
 if(rr?.status==='MATCHED')selection.push({role:regionPinRole,ref:(archive?'CBS-ARCHIVE-LB-'+rr.source_version+'@'+archiveRef.derivative_sha256:'CBS-LB-'+rr.source_version)+':'+rr.agricultural_region_code+':'+encodeURIComponent(rr.agricultural_region_name)+':'+encodeURIComponent(rr.source_updated_at)+':'+encodeURIComponent(rr.retrieved_at),sha256:rr.source_content_sha256});
 const inputs={};
 const add=(domain,rt,applicability)=>{const site=siteRecordV2({domain,scope,season_id,season_start_date,season_end_date,region,route:rt,boundary,issued_at,applicability});if(rt.source_id)selection.push({role:'independent.knowledge_source.'+domain,ref:rt.source_id+'@'+rt.source_version+'#'+rt.reference,sha256:rt.source_manifest_sha256});selection.push({role:domain+'.site',ref:site.fact_id,sha256:site.content_sha256});inputs[domain]={site};};
 add('sowing',catalog.routes.sowing,!archive&&region?.country_code==='NL'&&crop_code==='CORN'?'REFERENCE_DOMAIN_MATCHED':'NOT_ESTABLISHED');
 if(catalog.routes.nitrogen.source_id)add('nitrogen',catalog.routes.nitrogen,archive?'NOT_ESTABLISHED':'MAIZE_BROADCAST_REFERENCE_CONFIRMED');
 if(catalog.routes.phosphorus_potassium.source_id)add('phosphorus_potassium',catalog.routes.phosphorus_potassium,archive?'NOT_ESTABLISHED':'NL_MAIZE_PK_METHOD_CONFIRMED');
 return {inputs,selection,catalog};
}
export function replayGeoxProductionScienceSiteContextV2({scope,season_id,crop_code,product_type,evidence,selection,season_start_date,season_end_date}={}){
 if(!Array.isArray(selection))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');
 const boundaryPin=selection.filter(x=>x?.role===boundaryRole),regionPin=selection.filter(x=>x?.role===regionPinRole),catalogPin=selection.filter(x=>x?.role==='independent.knowledge_catalog');
 if(boundaryPin.length!==1||regionPin.length>1||catalogPin.length!==1||catalogPin[0].ref!==GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2||!/^[a-f0-9]{64}$/.test(catalogPin[0].sha256??''))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');
 const version=/^boundary:(\d+)$/.exec(boundaryPin[0].ref??'')?.[1];
 if(!version||!/^[a-f0-9]{64}$/.test(boundaryPin[0].sha256??''))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');
 let region_resolution={status:'NOT_RESOLVED',reason:'NO_MATCHED_REGION_PIN',country_code:null,agricultural_region_code:null,agricultural_region_name:null,source_id:CBS_AGRICULTURAL_REGIONS.id,source_version:CBS_AGRICULTURAL_REGIONS.version,source_url:CBS_AGRICULTURAL_REGIONS.url,source_license:CBS_AGRICULTURAL_REGIONS.license,source_manifest_sha256:CBS_REGION_HASH,source_content_sha256:null,boundary_sha256:boundaryPin[0].sha256,spatial_relation:'NOT_ESTABLISHED',scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 if(regionPin.length){
  const ref=regionPin[0].ref??'',archivePrefix='CBS-ARCHIVE-LB-'+archiveRef.source_edition+'@'+archiveRef.derivative_sha256+':';
  const archive=ref.startsWith(archivePrefix),source=archive?CBS_ARCHIVE_SOURCE:CBS_AGRICULTURAL_REGIONS,manifestHash=archive?CBS_ARCHIVE_HASH:CBS_REGION_HASH;
  const normalized=archive?'CBS-LB-'+archiveRef.source_edition+':'+ref.slice(archivePrefix.length):ref;
  const m=/^CBS-LB-(\d{4}):(LB[A-Z0-9]{2,8}):([^:]+):([^:]+):([^:]+)$/.exec(normalized);
  if(!m||!/^[a-f0-9]{64}$/.test(regionPin[0].sha256??''))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_INVALID');
  const version=m[1],updated=decodeURIComponent(m[4]),retrieved=decodeURIComponent(m[5]),name=decodeURIComponent(m[3]);
  const body={status:'MATCHED',country_code:'NL',agricultural_region_code:m[2],agricultural_region_name:name,source_id:source.id,source_version:version,source_url:source.url,source_license:source.license,source_updated_at:updated,retrieved_at:retrieved,source_manifest_sha256:manifestHash,source_content_sha256:regionPin[0].sha256,boundary_sha256:boundaryPin[0].sha256,spatial_relation:'FIELD_POLYGON_FULLY_CONTAINED_IN_ONE_AGRICULTURAL_REGION',geometry_semantics:source.geometry_semantics,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
  region_resolution={...body,resolution_sha256:digest(body)};
 }
 const boundary={...scope,boundary_version:version,boundary_sha256:boundaryPin[0].sha256,region_resolution};
 const built=buildGeoxProductionScienceSiteContextV2({scope,season_id,crop_code,product_type,boundary,issued_at:evidence?.decision_cutoff,season_start_date,season_end_date});
 if(digest(built.selection)!==digest(selection))throw new Error('PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_CHANGED');
 return built;
}

// ADR #240 e3aad26c, public edition reader shared with the existing V2 resolver.
// Acquire the pinned public edition independently of every customer.
// The existing resolver remains the only field overlay.
export async function fetchGeoxAgriculturalRegionEditionV1({fetchImpl=globalThis.fetch,clock=Date.now}={}){
 const source=GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1,edition='2026',collectionId='landbouwgebied_gegeneraliseerd';
 const itemURL=new URL(source.url),directoryURL=new URL('https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections?f=json');
 const initial=new URL(itemURL);initial.searchParams.set('f','json');initial.searchParams.set('jaarcode',edition);initial.searchParams.set('limit','100');
 const fail=code=>{throw new Error(code);},now=()=>new Date(clock()).toISOString(),signal=AbortSignal.timeout(20000);
 const originals=[];let totalBytes=0;
 const read=async(url,kind)=>{
  const response=await fetchImpl(url.href,{method:'GET',redirect:'error',headers:{Accept:'application/geo+json, application/json'},signal});
  if(!response.ok||!response.body||!/^application\/(?:geo\+)?json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))fail('CBS_SOURCE_HTTP_OR_CONTENT_TYPE_INVALID');
  const reader=response.body.getReader(),parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;totalBytes+=value.byteLength;if(size>32*1024*1024||totalBytes>64*1024*1024)fail('CBS_SOURCE_SIZE_LIMIT');parts.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=Buffer.concat(parts);let data;try{data=JSON.parse(bytes.toString('utf8'));}catch{fail('CBS_SOURCE_JSON_INVALID');}
  originals.push({kind,url:url.href,retrieved_at:now(),sha256:createHash('sha256').update(bytes).digest('hex'),bytes});return data;
 };
 const metadata=async()=>{
  const directory=await read(directoryURL,'COLLECTIONS_METADATA');
  const matches=Array.isArray(directory.collections)?directory.collections.filter(x=>x?.id===collectionId):[],c=matches[0];
  const license=directory.links?.some(x=>x?.rel==='license'&&x.title==='CC BY 4.0'&&/^https:\/\/creativecommons\.org\/licenses\/by\/4\.0(?:\/|$)/.test(x.href??''));
  if(matches.length!==1||!license||c.itemType!=='feature'||!c.crs?.includes('http://www.opengis.net/def/crs/OGC/1.3/CRS84')||!c.links?.some(x=>x.rel==='items'&&x.type==='application/geo+json'&&x.href===source.url+'?f=json'))fail('CBS_COLLECTION_IDENTITY_OR_LICENSE_INVALID');
  if(typeof c.updated!=='string'||!Number.isFinite(Date.parse(c.updated))||new Date(c.updated).toISOString()!==source.source_updated_at)fail('CBS_SOURCE_EDITION_CHANGED');
  return c;
 };
 const before=await metadata(),features=[],seen=new Set(),codes=new Set();let next=initial;
 for(let page=0;next;page++){
  if(page>=16||seen.has(next.href))fail('CBS_SOURCE_PAGINATION_INVALID');seen.add(next.href);
  const result=await read(next,'AGRICULTURAL_REGION_FEATURES');
  if(result?.type!=='FeatureCollection'||!Array.isArray(result.features)||!result.features.length||result.features.length>100||result.numberReturned!==undefined&&result.numberReturned!==result.features.length)fail('CBS_FEATURE_COLLECTION_INVALID');
  if(result.numberMatched!==undefined&&result.numberMatched!==66)fail('CBS_FEATURE_COUNT_MISMATCH');
  for(const f of result.features){const p=f?.properties;
   if(f?.type!=='Feature'||String(p?.jaarcode)!==edition||p?.rubriek!=='landbouwgebied'||!/^LB[A-Z0-9]{2,8}$/.test(p?.statcode??'')||typeof p.statnaam!=='string'||!p.statnaam.trim()||codes.has(p.statcode)||!geometryPolygons(f.geometry))fail('CBS_FEATURE_EDITION_OR_GEOMETRY_INVALID');
   codes.add(p.statcode);features.push(f);
  }
  if(features.length>66)fail('CBS_FEATURE_COUNT_MISMATCH');
  const links=(result.links??[]).filter(x=>x?.rel==='next'&&(!x.type||x.type==='application/geo+json'||x.type==='application/json'));
  if(links.length>1)fail('CBS_SOURCE_PAGINATION_INVALID');
  next=links.length?new URL(links[0].href,next):null;
  if(next&&(next.origin!==itemURL.origin||next.pathname!==itemURL.pathname||next.username||next.password||next.hash||[...next.searchParams.keys()].some(k=>!['f','jaarcode','limit','cursor'].includes(k))||next.searchParams.get('f')!=='json'||next.searchParams.get('jaarcode')!==edition))fail('CBS_SOURCE_PAGINATION_INVALID');
 }
 if(features.length!==66)fail('CBS_FEATURE_COUNT_MISMATCH');
 if(digest(before)!==digest(await metadata()))fail('CBS_SOURCE_CHANGED_DURING_FETCH');
 const retrieved_at=now();if(Date.parse(retrieved_at)<Date.parse(source.source_updated_at))fail('CBS_SOURCE_TIME_INVALID');
 return {features,dataset_updated_at:source.source_updated_at,retrieved_at,source_id:source.id,source_version:edition,source_license:source.license,attribution:'Statistics Netherlands (CBS) via PDOK, CC BY 4.0',feature_count:features.length,features_sha256:digest(features),originals,source_manifest_sha256:source.source_manifest_sha256};
}
