// Separate native result trace rights, using the existing Decision Basis
// selection/retained/authorizeAdrTrace contract. Never derive these from
// A08 execution or display permission. No new grant, facts or dosage.
import {isDeepStrictEqual as same} from 'node:util';
import {ProgramHoldV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const fail=()=>{throw new ProgramHoldV1(409,'CUSTOMER_ADR_PLAN_TRACE_NOT_CURRENT');};
const scopeKeys=['tenant_id','project_id','group_id','field_id'];
const unique=(xs)=>new Set(xs.map(digest)).size===xs.length;
export function createCustomerAdrBasisTraceV1({source,local,liveLocal,expected,clock=Date.now}={}){
 if(source.readBasisAdmissions===undefined&&source.authorizeAdrTrace===undefined)return undefined;
 if(typeof source.readBasisAdmissions!=='function'||typeof source.authorizeAdrTrace!=='function')fail();
 const auth=(a)=>['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(a.action)?local(a,a.action):null;
 const validate=(a,p,row)=>{
  const g=row?.selection,land=auth(a);
  if(!land||!p||p.source!=='manager/field-program/v1'||row?.program_fact_id!==p.fact_id||
   !['CURRENT','RETAINED'].includes(row.mode)||g?.purpose!=='TEST_ONLY_TRACE_CAPTURE_AND_READ'||!g.adr||
   !scopeKeys.every(k=>g.scope?.[k]===a[k]&&p.payload?.[k]===a[k])||g.scope.season_id!==p.payload.season_id||g.actor_id!==a.actor_id||g.mapping_version!==a.mapping_version||
   !Number.isFinite(Date.parse(g.valid_from))||Date.parse(g.valid_from)>clock()||Date.parse(g.valid_until)<=clock()||Date.parse(g.valid_until)>Date.parse(land.p.expires_at)||
   typeof g.approval_ref!=='string'||[land.p.approval_ref,land.c.r2CustomerAdrSourceGateway?.route_approval_ref].includes(g.approval_ref))fail();
  return structuredClone(g);
 };
 const rows=async(a,p)=>{
  const land=auth(a);if(!land)return [];
  const all=await source.readBasisAdmissions(a,p);if(!liveLocal(a,a.action,land)||!Array.isArray(all)||all.length>32)fail();
  const filtered=all.filter(r=>r?.program_fact_id===p.fact_id);
  if(filtered.filter(x=>x.mode==='CURRENT').length>1||!unique(filtered.map(x=>x.selection)))fail();
  return filtered.map(r=>({mode:r.mode,selection:validate(a,p,r)}));
 };
 return Object.freeze({
  select:async(a,p)=>(await rows(a,p)).find(r=>r.mode==='CURRENT')?.selection??null,
  retained:async(a,p)=>(await rows(a,p)).filter(r=>r.mode==='RETAINED').map(r=>r.selection),
  authorizeAdrTrace:async(a,g)=>{
   const land=auth(a);if(!land||!g?.adr||!scopeKeys.every(k=>g.scope?.[k]===expected[k])||g.actor_id!==a.actor_id||g.mapping_version!==a.mapping_version)return null;
   const proof=await source.authorizeAdrTrace(a,g);
   return liveLocal(a,a.action,land)?proof:null;
  }
 });
}

// Existing single-selection contract can carry both parts only when BOTH
// trusted sources independently provide the exact same combined selection.
// Never choose one silently or invent a joint approval by concatenating IDs.
export function composeCustomerAdrBasisSelectionV1({irrigation,adr}={}){
 if(!adr)return {select:irrigation?.select??(()=>null),retained:irrigation?.retained};
 return {
  requireAdrPlanLink:true,authorizeAdrTrace:adr.authorizeAdrTrace,
  async select(a,p){
   const [mcft,review]=await Promise.all([irrigation?.select(a,p)??null,adr.select(a,p)]);
   if(mcft&&review&&!same(mcft,review))fail();
   if(review?.mcft&&!mcft||mcft?.adr&&!review)fail();
   return review??mcft??null;
  },
  async retained(a,p){
   const [mcft,review]=await Promise.all([irrigation?.retained?.(a,p)??[],adr.retained(a,p)]);
   if(!Array.isArray(mcft)||!Array.isArray(review))fail();
   if(mcft.some(x=>x.adr&&!review.some(y=>same(x,y)))||review.some(x=>x.mcft&&!mcft.some(y=>same(x,y))))fail();
   return [...mcft,...review.filter(x=>!mcft.some(y=>same(x,y)))];
  }
 };
}
