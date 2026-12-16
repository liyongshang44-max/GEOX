// Internal read-only association. Caller must separately authorize report and sampling reads.
// Never use caller-supplied fact payloads; the reader must return persisted exact rows.
import {createHash} from 'node:crypto';

type Scope = {tenant_id:string;project_id:string;group_id:string;field_id:string};
type Fact = {fact_id:string;source:string;record_json:Record<string,unknown>};
type Ref = {sample_id:string;plan_fact_id:string;receipt_fact_id:string;lab_fact_id:string;acceptance_fact_id:string};
type Candidate = {sample_id:string;sampled_on:string;analyte:string;value:number;unit:string;method:string;latitude_deg:number;longitude_deg:number;depth_top_cm:number;depth_bottom_cm:number};
type Report = {document_id:string;revision:number;original_sha256:string;candidate_sha256:string;boundary_sha256:string;upload_fact_id:string;confirmation_fact_id:string;original_bytes:Buffer;candidates:Candidate[]};
type ReadExact = (id:string,type:string)=>Promise<Fact|null>;
const keys=['tenant_id','project_id','group_id','field_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const hex=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const stable=(x:unknown):string=>Array.isArray(x)?'['+x.map(stable).join(',')+']':obj(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const sha=(x:Buffer|string)=>createHash('sha256').update(x).digest('hex');
const same=(a:unknown,b:unknown)=>stable(a)===stable(b);
function need(ok:unknown,code:string):asserts ok{if(!ok)throw new Error(code);}
const has=(x:unknown,v:string)=>Array.isArray(x)&&x.some(r=>obj(r)&&r.kind==='fact_id'&&r.ref_id===v);
const time=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;

export async function readSamplingReportLinkV1(scope:Scope,report:Report,refs:readonly Ref[],read:ReadExact){
 need(keys.every(k=>id(scope[k])),'SAMPLING_LINK_SCOPE');
 need(id(report.document_id)&&Number.isSafeInteger(report.revision)&&report.revision>0&&[report.original_sha256,report.candidate_sha256,report.boundary_sha256].every(hex)&&Buffer.isBuffer(report.original_bytes)&&sha(report.original_bytes)===report.original_sha256&&Array.isArray(report.candidates)&&report.candidates.length>0&&report.candidates.length<=100&&sha(stable(report.candidates))===report.candidate_sha256,'SAMPLING_LINK_REPORT_INTEGRITY');
 async function exact(fid:string,type:string,source:string){
  need(id(fid),'SAMPLING_LINK_FACT_ID');const r=await read(fid,type);
  need(r&&r.fact_id===fid&&r.source===source&&r.record_json.type===type,'SAMPLING_LINK_FACT_MISSING');return r.record_json;
 }
 const upload=await exact(report.upload_fact_id,'field_soil_document_uploaded_p2_v1','control');
 const confirm=await exact(report.confirmation_fact_id,'field_soil_document_confirmed_p2_v1','control');
 for(const f of [upload,confirm]){
  need(obj(f.entity)&&keys.every(k=>scope[k]===((f.entity as Record<string,unknown>)[k])),'SAMPLING_LINK_SCOPE');
  need(obj(f.payload)&&f.payload.document_id===report.document_id&&f.payload.revision===report.revision&&f.payload.original_sha256===report.original_sha256&&f.payload.candidate_sha256===report.candidate_sha256&&f.payload.boundary_sha256===report.boundary_sha256&&f.payload.scientific_qualification==='NOT_ESTABLISHED','SAMPLING_LINK_REPORT_FACT_MISMATCH');
 }
 need(obj(confirm.payload)&&confirm.payload.upload_fact_id===report.upload_fact_id&&confirm.payload.confirmation_meaning==='MANAGER_CONFIRMED_REPORT_ASSERTION','SAMPLING_LINK_REPORT_NOT_CONFIRMED');
 const groups=new Map<string,Candidate[]>();
 for(const c of report.candidates){need(id(c.sample_id)&&id(c.analyte)&&typeof c.value==='number'&&Number.isFinite(c.value)&&typeof c.unit==='string'&&typeof c.method==='string','SAMPLING_LINK_CANDIDATE_INVALID');const g=groups.get(c.sample_id)??[];need(!g.some(r=>r.analyte===c.analyte),'SAMPLING_LINK_DUPLICATE_ANALYTE');g.push(c);groups.set(c.sample_id,g);}
 need(Array.isArray(refs)&&refs.length===groups.size,'SAMPLING_LINK_SAMPLE_COVERAGE');
 const seen=new Set<string>(),used=new Set<string>();
 const links:Array<Ref & {collector_actor_id:string;collected_at_ts:number;barcode:string;location_ref:string;depth_cm:number;lab_name:string|null}>=[];
 for(const ref of refs){
  need(ref&&Object.keys(ref).length===5&&id(ref.sample_id)&&groups.has(ref.sample_id)&&!seen.has(ref.sample_id),'SAMPLING_LINK_SAMPLE_COVERAGE');seen.add(ref.sample_id);
  for(const fid of [ref.receipt_fact_id,ref.lab_fact_id,ref.acceptance_fact_id]){need(id(fid)&&!used.has(fid),'SAMPLING_LINK_DUPLICATE_FACT');used.add(fid);}
  const p=await exact(ref.plan_fact_id,'sampling_plan_v1','api_v1_sampling'),r=await exact(ref.receipt_fact_id,'sample_receipt_v1','api_v1_sampling'),l=await exact(ref.lab_fact_id,'lab_result_import_v1','api_v1_sampling'),a=await exact(ref.acceptance_fact_id,'sampling_acceptance_v1','api_v1_sampling');
  need(keys.every(k=>p[k]===scope[k]&&r[k]===scope[k])&&keys.slice(0,3).every(k=>a[k]===scope[k]),'SAMPLING_LINK_SCOPE');
  need(id(p.plan_id)&&p.plan_fact_id===ref.plan_fact_id&&r.plan_id===p.plan_id&&a.plan_id===p.plan_id&&[r,l,a].every(x=>x.plan_fact_id===ref.plan_fact_id&&x.sample_id===ref.sample_id)&&[r,l,a].every(x=>x.receipt_fact_id===ref.receipt_fact_id)&&l.lab_fact_id===ref.lab_fact_id&&a.lab_fact_id===ref.lab_fact_id&&id(l.import_id)&&a.import_id===l.import_id&&a.acceptance_fact_id===ref.acceptance_fact_id,'SAMPLING_LINK_CHAIN_MISMATCH');
  need(p.sample_type==='SOIL'&&r.sample_type==='SOIL'&&r.sample_type_override!==true&&(p.zone_id==null||p.zone_id===r.zone_id)&&id(r.collector_actor_id)&&typeof r.location_ref==='string'&&r.location_ref.trim()&&typeof r.barcode==='string'&&r.barcode.trim()&&typeof r.depth_cm==='number'&&Number.isFinite(r.depth_cm)&&r.depth_cm>0&&Array.isArray(r.evidence_refs)&&r.evidence_refs.length>0,'SAMPLING_LINK_RECEIPT_INCOMPLETE');
  need(r.chain_of_custody_status==='RECORDED'&&l.quality_status==='PASS'&&a.verdict==='PASS','SAMPLING_LINK_QUALITY');
  need(has(l.evidence_refs,report.upload_fact_id)&&[ref.plan_fact_id,ref.receipt_fact_id,ref.lab_fact_id,report.upload_fact_id].every(f=>has(a.evidence_refs,f)),'SAMPLING_LINK_ORIGINAL_SOURCE_MISSING');
  need(time(p.created_at_ts)&&time(r.collected_at_ts)&&time(l.imported_at_ts)&&time(a.evaluated_at_ts)&&p.created_at_ts<=r.collected_at_ts&&r.collected_at_ts<=l.imported_at_ts&&l.imported_at_ts<=a.evaluated_at_ts,'SAMPLING_LINK_TIME');
  const rows=groups.get(ref.sample_id)!;
  need(obj(l.metrics)&&obj(l.units)&&rows.every(c=>c.sampled_on===new Date(r.collected_at_ts as number).toISOString().slice(0,10)&&Object.hasOwn(l.metrics as object,c.analyte)&&Object.hasOwn(l.units as object,c.analyte)&&same((l.metrics as Record<string,unknown>)[c.analyte],c.value)&&(l.units as Record<string,unknown>)[c.analyte]===c.unit),'SAMPLING_LINK_RESULT_MISMATCH');
  links.push({sample_id:ref.sample_id,plan_fact_id:ref.plan_fact_id,receipt_fact_id:ref.receipt_fact_id,lab_fact_id:ref.lab_fact_id,acceptance_fact_id:ref.acceptance_fact_id,collector_actor_id:r.collector_actor_id,collected_at_ts:r.collected_at_ts,barcode:r.barcode,location_ref:r.location_ref,depth_cm:r.depth_cm,lab_name:typeof l.lab_name==='string'?l.lab_name:null});
 }
 links.sort((a,b)=>a.sample_id.localeCompare(b.sample_id));
 return {document_id:report.document_id,revision:report.revision,original_sha256:report.original_sha256,candidate_sha256:report.candidate_sha256,boundary_sha256:report.boundary_sha256,upload_fact_id:report.upload_fact_id,confirmation_fact_id:report.confirmation_fact_id,links,status:'EXACT_SAMPLING_REPORT_ASSOCIATION',report_support:'MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY',sample_position_depth_method:'REPORT_ASSERTION_NOT_INDEPENDENTLY_VERIFIED',field_execution:'NOT_INDEPENDENTLY_VERIFIED',scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
}
