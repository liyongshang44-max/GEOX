import {createHash} from 'node:crypto';
import type {ExternalRefV1,ManagerAuthorizerV1,ManagerFarmOperationReadV1} from '../../auth/manager_authority_v1.js';

type FieldScope = ManagerFarmOperationReadV1['fields'][number];
type FieldPlan = {field_id:string;season_id:string;program_id:string};
type StockKey = {warehouse_id:string;lot_id:string};
export type OperatingSeasonV1=FieldScope & {season_id:string;start_date:string;end_date:string;crop:string;status:string;version:string};
export type OperatingSeasonReaderV1=(key:Readonly<FieldScope & Pick<FieldPlan,'season_id'>>)=>Promise<OperatingSeasonV1|null>;
export type EffectiveSowingDemandV1 = FieldScope & FieldPlan & StockKey & {
 state:'EFFECTIVE';decision:'MANAGER_ADOPTED_SOWING';unit:'SEED';required_seeds:number;
 // The controlled FOP source resolves a unique effective decision, not a latest draft.
 program_fact_id:string;work_fact_id?:string;decision_ref:ExternalRefV1;
};
// Trusted server code only. No DB scan or client-supplied fact as a fallback.
// If it cannot prove a unique current value, the source returns no evidence.
export type EffectiveSowingDemandReaderV1 = (query:Readonly<FieldScope & FieldPlan & StockKey>)=>Promise<readonly EffectiveSowingDemandV1[]>;
type KnownDemand = {field_id:string;required_seeds:number;program_fact_id:string;work_fact_id?:string;decision_ref:ExternalRefV1};
export type FarmConfirmedSowingDemandV1 = {
 state:'COMPLETE'|'PARTIAL';scope_ref:Readonly<ExternalRefV1>;valid_until_ms:number;
 operating_season:Readonly<{start_date:string;end_date:string;crop:string}>|null;
 season_pins:readonly Readonly<OperatingSeasonV1>[];season_scope_ref:Readonly<ExternalRefV1>|null;
 known:readonly KnownDemand[];known_subtotal_seeds:number;
 farm_confirmed_total_seeds:number|null;verified_stock_seeds:number|null;verified_stock_ref:Readonly<ExternalRefV1>|null;current_gap_seeds:number|null;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const version=(s:unknown)=>typeof s==='string'&&s.length>0&&s.length<=512&&s.trim()===s;
const ref=(r?:Readonly<ExternalRefV1>|null):r is ExternalRefV1=>!!r&&version(r.issuer)&&version(r.id)&&version(r.version);
const sameRef=(a?:Readonly<ExternalRefV1>|null,b?:Readonly<ExternalRefV1>|null)=>ref(a)&&ref(b)&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
const amount=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
// Reused by both the plan comparison and the keeper's batch coverage view.
 // The caller proves complete scope; these numbers do not represent actual consumption.
export function confirmedSeedBalanceV1(total:unknown,stock:unknown){
 if(!amount(total)||!amount(stock))return null;
 return {confirmed_required_seeds:total,net_available_seeds:stock,gap_seeds:Math.max(0,total-stock)};
}
const fieldsEqual=(a:FieldScope,b:FieldScope)=>a.tenant_id===b.tenant_id&&a.project_id===b.project_id&&a.group_id===b.group_id&&a.field_id===b.field_id;
function sameScope(a:ManagerFarmOperationReadV1,b:ManagerFarmOperationReadV1){
 return a.farm_id===b.farm_id&&sameRef(a.scope_ref,b.scope_ref)&&a.coverage===b.coverage&&a.fields.length===b.fields.length&&
  a.fields.every((f,i)=>fieldsEqual(f,b.fields[i]))&&
  (a.stock===null&&b.stock===null||!!a.stock&&!!b.stock&&a.stock.warehouse_id===b.stock.warehouse_id&&a.stock.lot_id===b.stock.lot_id&&
   a.stock.net_available_seeds===b.stock.net_available_seeds&&sameRef(a.stock.source_ref,b.stock.source_ref));
}
const date=(d:unknown):d is string=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&
 Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const cropKey=(crop:string)=>crop.toUpperCase()==='MAIZE'?'CORN':crop.toUpperCase();
const periodMatch=(a:OperatingSeasonV1,b:OperatingSeasonV1)=>a.start_date===b.start_date&&a.end_date===b.end_date&&cropKey(a.crop)===cropKey(b.crop);
const periodPin=(x:OperatingSeasonV1)=>[x.tenant_id,x.project_id,x.group_id,x.field_id,x.season_id,x.start_date,x.end_date,x.crop,x.status,x.version];
const changed=()=>new Error('FOP_FARM_DEMAND_REEVALUATION_REQUIRED');
// Use the same scoped program-read authority already enforced by the Manager
// port. This does not authorize access to raw Basis, works or production input.
// selections are server-selected plans for this comparison, not browser proof.
export async function readFarmConfirmedSowingDemandV1(
 authority:ManagerAuthorizerV1, credential:string, anchor:string,
 selections:readonly FieldPlan[], lot:StockKey, readEffective:EffectiveSowingDemandReaderV1|undefined, clock=Date.now, readSeason?:OperatingSeasonReaderV1,
):Promise<FarmConfirmedSowingDemandV1>{
 if(!authority.readFarmOperationSources)throw Error('FOP_FARM_SCOPE_NOT_CONFIGURED');
 if(!id(lot.warehouse_id)||!id(lot.lot_id)||selections.length>100||
    !selections.every(p=>id(p.field_id)&&id(p.season_id)&&id(p.program_id))||
    new Set(selections.map(p=>p.field_id)).size!==selections.length)throw Error('FOP_FARM_SELECTION_INVALID');
 const wanted=new Map(selections.map(p=>[p.field_id,{field_id:p.field_id,season_id:p.season_id,program_id:p.program_id}]));
 const stockKey={warehouse_id:lot.warehouse_id,lot_id:lot.lot_id};
 const scope=await authority.readFarmOperationSources(credential,anchor);
 const fieldPeriods=async()=>{
  const rows=new Map<string,OperatingSeasonV1>();
  if(!readSeason)return rows;
  for(const f of scope.fields){
   const p=wanted.get(f.field_id);if(!p)continue;
   const x=await readSeason(Object.freeze({...f,season_id:p.season_id}));
   if(!x||!fieldsEqual(x,f)||x.season_id!==p.season_id||!date(x.start_date)||!date(x.end_date)||x.start_date>x.end_date||
      !id(x.crop)||!['ACTIVE','PLANNED'].includes(x.status)||!version(x.version))continue;
   rows.set(f.field_id,{...x});
  }
  return rows;
 };
 const periods=await fieldPeriods(), anchorPeriod=periods.get(anchor);
 const inSeason=(field:string)=>{
  const other=periods.get(field);
  return !!anchorPeriod&&!!other&&periodMatch(anchorPeriod,other);
 };
 const completePeriods=scope.coverage==='COMPLETE'&&scope.fields.length>0&&scope.fields.every(f=>inSeason(f.field_id));
 const readKnown=async()=>{
  const known:KnownDemand[]=[];
  if(!readEffective)return known;
  for(const f of scope.fields){
   const p=wanted.get(f.field_id);if(!p||!inSeason(f.field_id))continue;
   const ask={...f,...p,...stockKey};
   const rows=await readEffective(Object.freeze(ask));
   if(!Array.isArray(rows)||rows.length!==1)continue;
   const row=rows[0];
   if(!row||!fieldsEqual(row,f)||row.season_id!==p.season_id||row.program_id!==p.program_id||
      row.warehouse_id!==stockKey.warehouse_id||row.lot_id!==stockKey.lot_id||
      row.state!=='EFFECTIVE'||row.decision!=='MANAGER_ADOPTED_SOWING'||row.unit!=='SEED'||
      !id(row.program_fact_id)||!ref(row.decision_ref)||!amount(row.required_seeds))continue;
   known.push({field_id:f.field_id,required_seeds:row.required_seeds,program_fact_id:row.program_fact_id,...(id(row.work_fact_id)?{work_fact_id:row.work_fact_id}:{}),decision_ref:{...row.decision_ref}});
  }
  return known;
 };
 const before=await readKnown(), known=await readKnown();
 if(before.length!==known.length||!before.every((a,i)=>a.field_id===known[i].field_id&&a.required_seeds===known[i].required_seeds&&
    a.program_fact_id===known[i].program_fact_id&&a.work_fact_id===known[i].work_fact_id&&sameRef(a.decision_ref,known[i].decision_ref)))throw changed();
 const live=await authority.readFarmOperationSources(credential,anchor,completePeriods&&known.length===scope.fields.length?stockKey:undefined);
 const freshPeriods=await fieldPeriods();
 const periodSnapshot=(xs:Map<string,OperatingSeasonV1>)=>JSON.stringify([...xs.values()].map(periodPin));
 if(periodSnapshot(periods)!==periodSnapshot(freshPeriods))throw changed();
 const valid_until_ms=Math.min(scope.valid_until_ms,live.valid_until_ms);
 if(!sameScope(scope,{...live,stock:null})||!Number.isFinite(valid_until_ms)||valid_until_ms<=clock())throw changed();
 const subtotal=known.reduce((n,row)=>n+row.required_seeds,0);
 if(!amount(subtotal))throw Error('FOP_FARM_DEMAND_TOTAL_INVALID');
 const all=scope.coverage==='COMPLETE'&&scope.fields.length>0&&known.length===scope.fields.length;
 const stock=all&&live.stock&&amount(live.stock.net_available_seeds)?live.stock.net_available_seeds:null;
 return {state:all?'COMPLETE':'PARTIAL',scope_ref:{...scope.scope_ref},valid_until_ms,known,known_subtotal_seeds:subtotal,
  operating_season:anchorPeriod?{start_date:anchorPeriod.start_date,end_date:anchorPeriod.end_date,crop:anchorPeriod.crop}:null,
  season_pins:[...periods.values()].filter(x=>inSeason(x.field_id)),
  season_scope_ref:completePeriods?{issuer:'urn:geox:fop:operating-season',id:scope.farm_id,version:createHash('sha256').update(JSON.stringify([scope.scope_ref,periodSnapshot(periods)])).digest('hex')}:null,
  farm_confirmed_total_seeds:all?subtotal:null,verified_stock_seeds:stock,verified_stock_ref:stock!==null&&live.stock?{...live.stock.source_ref}:null,current_gap_seeds:confirmedSeedBalanceV1(subtotal,stock)?.gap_seeds??null};
}
