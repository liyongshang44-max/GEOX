import {createHash,randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {ManagerAuthorityV1,ManagerAuthorizerV1} from '../../auth/manager_authority_v1.js';
import type {ManagerFarmSowingSourcesV1} from '../../routes/manager_decision_workbench_v1.js';
import {ProgramHoldV1,listManagerProgramInputsV1,type ProgramFactV1} from './manager_field_program_v1.js';
import {readFarmConfirmedSowingDemandV1} from './farm_confirmed_sowing_demand_v1.js';
import {managerOperatingSeasonReaderV1} from './manager_operating_season_reader_v1.js';
import {readCurrentConfirmedFieldSowingV1,sowingEffectiveDemandReaderV1,type StoredSowingComparisonV1,type SowingExplanationV1} from './manager_sowing_adoption_v1.js';

type Context=Parameters<ManagerFarmSowingSourcesV1['readView']>[0];
type Registry={stock(a:ManagerAuthorityV1):Promise<{value:{warehouse_id:string;lot_id:string};ref:{issuer:string;id:string;version:string}}|null>};
const source='manager/independent-test-farm/sowing-input/v1';
const ids=(p:Context)=>[p.authorization.tenant_id,p.authorization.project_id,p.authorization.group_id,p.field,p.season_id,p.program_id];
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sameRef=(a:{issuer:string;id:string;version:string}|null|undefined,b:{issuer:string;id:string;version:string}|null|undefined)=>!!a&&!!b&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
const paused=()=>new ProgramHoldV1(409,'FARM_SOWING_REFRESH_REQUIRED');

export function managerIndependentFarmSowingBrokerV1(config:{mode:'TEST_ONLY';workspaceName:string;anchor:string;second:string;registry:Registry;
 authority:()=>ManagerAuthorizerV1;assertWorkspaceCurrent(input:{authorization:ManagerAuthorityV1;field:string;program_id:string}):Promise<void>}):ManagerFarmSowingSourcesV1{
 if(config.mode!=='TEST_ONLY'||typeof config.workspaceName!=='string'||!config.workspaceName.trim()||config.workspaceName.trim()!==config.workspaceName||config.workspaceName.length>128||/[\x00-\x1f]/.test(config.workspaceName)||config.anchor===config.second)throw Error('FARM_SOWING_TEST_WORKSPACE_REQUIRED');
 const workspace=async(p:{authorization:ManagerAuthorityV1;field:string;program_id:string})=>{
  if(![config.anchor,config.second].includes(p.field)||p.field!==p.authorization.field_id)throw paused();
  await config.assertWorkspaceCurrent(p);
 };
 const guard=async(p:Context,field:string)=>{
  const a=await config.authority().authorize(p.bearer,field,'READ_FIELD_PROGRAM');
  if(a.actor_id!==p.authorization.actor_id||a.credential_ref!==p.authorization.credential_ref||
    a.tenant_id!==p.authorization.tenant_id||a.project_id!==p.authorization.project_id||a.group_id!==p.authorization.group_id)throw paused();
  config.authority().assertCurrent(a,field,'READ_FIELD_PROGRAM');
  return a;
 };
 const fetchRow=async(p:Context,kind:string,id?:string)=>{
  const rows=(await p.c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='manager_test_sowing_input_v1'
    AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4
    AND record_json#>>'{payload,field_id}'=$5 AND record_json#>>'{payload,season_id}'=$6 AND record_json#>>'{payload,program_id}'=$7
    AND record_json#>>'{payload,kind}'=$8 AND ($9::text IS NULL OR fact_id=$9) ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,
    [source,...ids(p),kind,id??null])).rows;
  if(rows.length>1&&String(rows[0].occurred_at)===String(rows[1].occurred_at))throw paused();
  const row=rows[0];if(!row)return null;
  const x=row.record_json?.payload;
  if(!x||x.fact_id!==row.fact_id||typeof x.actor_id!=='string'||typeof x.program_fact_id!=='string')throw paused();
  return x as {fact_id:string;actor_id:string;program_fact_id:string;required_seeds?:number;warehouse_id?:string;lot_id?:string;binding?:string;comparison?:StoredSowingComparisonV1;valid_until_ms?:number};
 };
 const append=async(p:Context,kind:string,extra:{required_seeds?:number;warehouse_id?:string;lot_id?:string;binding?:string;comparison?:StoredSowingComparisonV1;valid_until_ms?:number})=>{
  const [tenant_id,project_id,group_id,field_id,season_id,program_id]=ids(p);
  const fact_id=extra.comparison?.id??'test_sowing_'+randomUUID();
  const row=await p.c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) RETURNING fact_id',
   [fact_id,source,JSON.stringify({type:'manager_test_sowing_input_v1',payload:{tenant_id,project_id,group_id,field_id,season_id,program_id,
    actor_id:p.authorization.actor_id,program_fact_id:p.program_fact_id,kind,fact_id,...extra}})]);
  if(row.rows.length!==1)throw paused();
  return fact_id;
 };
 const summarize=async(p:Context)=>{
  await workspace(p);
  const auth=config.authority();
  if(!auth.readFarmOperationSources)throw paused();
  const now=Date.now(),scope=await auth.readFarmOperationSources(p.bearer,p.field);
  const local=scope.fields.find(f=>f.field_id===p.field), readSeason=managerOperatingSeasonReaderV1(p.c);
  if(!local)throw paused();
  const currentPeriod=await readSeason({...local,season_id:p.season_id});
  const selections=[{field_id:p.field,season_id:p.season_id,program_id:p.program_id}];
  const contexts:Context[]=[p];
  if(currentPeriod){
   for(const f of scope.fields){
    if(f.field_id===p.field)continue;
    const a=await guard(p,f.field_id);
    const programs=(await listManagerProgramInputsV1(p.c,a)).programs;
    const matching:ProgramFactV1[]=[];
    for(const program of programs){
     const season_id=program.payload.season_id,period=await readSeason({...f,season_id});
     if(period&&currentPeriod.start_date===period.start_date&&currentPeriod.end_date===period.end_date&&currentPeriod.crop===period.crop&&
        ['ACTIVE','PLANNED'].includes(period.status))matching.push(program);
    }
    if(matching.length!==1)continue;
    const program=matching[0];
    selections.push({field_id:f.field_id,season_id:program.payload.season_id,program_id:program.payload.program_id});
    contexts.push({...p,authorization:a,field:f.field_id,season_id:program.payload.season_id,program_id:program.payload.program_id,program_fact_id:program.fact_id});
   }
  }
  const stock=await config.registry.stock(p.authorization);
  const key=stock?.value??{warehouse_id:'unregistered-warehouse',lot_id:'unregistered-lot'};
  const openSeason=!!currentPeriod&&['ACTIVE','PLANNED'].includes(currentPeriod.status);
  const fieldActive=openSeason?await readCurrentConfirmedFieldSowingV1(p.c,p.authorization,p.season_id,p.program_id):null;
  const batchMismatch=!!fieldActive&&!!stock&&(fieldActive.warehouse_id!==key.warehouse_id||fieldActive.lot_id!==key.lot_id);
  const demand=await readFarmConfirmedSowingDemandV1(auth,p.bearer,p.field,selections,key,sowingEffectiveDemandReaderV1(p.c),Date.now,readSeason).catch(e=>{
   if(e instanceof Error&&e.message==='FOP_FARM_DEMAND_REEVALUATION_REQUIRED')throw paused();
   throw e;
  });
  const live=await auth.readFarmOperationSources(p.bearer,p.field,demand.verified_stock_seeds!==null?key:undefined);
  if(!sameRef(live.scope_ref,demand.scope_ref)||
    demand.verified_stock_seeds!==null&&(live.stock?.net_available_seeds!==demand.verified_stock_seeds||!sameRef(live.stock?.source_ref,demand.verified_stock_ref)))throw paused();
  const proposals=await Promise.all(contexts.map(async c=>{
   // Qualified existing ADR/FOP output takes priority; no second amount entry.
   const science=stock&&p.readScientificSowing?await p.readScientificSowing(c,key.lot_id):null;
   if(science)return {field:c.field,ref:science.ref,seeds:science.seeds,kind:'SCIENCE' as const,explanation:science.explanation??null};
   const x=await fetchRow(c,'CANDIDATE');
   return stock&&x&&x.warehouse_id===key.warehouse_id&&x.lot_id===key.lot_id&&x.program_fact_id===c.program_fact_id&&Number.isSafeInteger(x.required_seeds)&&x.required_seeds!>=0?{field:c.field,ref:x.fact_id,seeds:x.required_seeds!,kind:'MANAGER_DECLARED' as const}:null;
  }));
  const selected=proposals.find(x=>x?.field===p.field)??null;
  const base=demand.known.find(x=>x.field_id===p.field);
  const already=!!base&&!!selected&&base.work_fact_id===selected.ref&&base.program_fact_id===p.program_fact_id&&base.required_seeds===selected.seeds;
  const complete=demand.current_gap_seeds!==null&&live.stock!==null&&demand.season_scope_ref!==null;
  const all=complete&&proposals.length===demand.known.length&&proposals.every(x=>x!==null)?proposals.reduce((n,x)=>n+x!.seeds,0):null;
  const one=complete&&base&&selected?demand.known_subtotal_seeds-base.required_seeds+selected.seeds:null;
  if(all!==null&&!Number.isSafeInteger(all)||one!==null&&!Number.isSafeInteger(one))throw paused();
  let canWrite=false;
  try { const w=await auth.authorize(p.bearer,p.field,'WRITE_FIELD_PROGRAM');
   canWrite=w.actor_id===p.authorization.actor_id&&w.credential_ref===p.authorization.credential_ref;
  }catch{}
  const canCompare=p.field===config.anchor&&canWrite&&one!==null;
  const view={active_field_seeds:fieldActive?.required_seeds??null,stock_scope_status:batchMismatch?'DIFFERENT_BATCH':complete?'VERIFIED':'INCOMPLETE',
   may_compare:canCompare,known_subtotal_seeds:demand.known_subtotal_seeds,current_gap_seeds:demand.current_gap_seeds,stock_seeds:demand.verified_stock_seeds,
   all_candidate_gap_seeds:all===null?null:Math.max(0,all-live.stock!.net_available_seeds),
   only_this_field_gap_seeds:one===null?null:Math.max(0,one-live.stock!.net_available_seeds),comparison_id:null as string|null,
   display_valid_until_ms:Math.min(now+10000,demand.valid_until_ms,live.valid_until_ms),may_register_initial:canWrite&&!fieldActive&&!!stock&&openSeason&&scope.coverage==='COMPLETE',
   may_save_candidate:canWrite&&!!stock&&openSeason&&scope.coverage==='COMPLETE'&&!batchMismatch,already_adopted:already&&complete,scientific_seeds:selected?.kind==='SCIENCE'?selected.seeds:null,candidate_source:selected?.kind??null,science_explanation:selected?.kind==='SCIENCE'?selected.explanation:null};
  const binding=digest([p.program_fact_id,demand.scope_ref,demand.season_scope_ref,live.stock?.source_ref??null,
   demand.known,proposals.map(p=>p&&[p.field,p.ref,p.seeds,p.kind])]);
  return {view,demand,live,selected,base,binding};
 };
 const draft=(p:Context,value:{id:string;work:string;seeds:number;previous:string|null;scope:{issuer:string;id:string;version:string};season:{issuer:string;id:string;version:string};stock:{issuer:string;id:string;version:string};stockNet:number;explanation?:SowingExplanationV1|null;lot:{warehouse_id:string;lot_id:string}}):StoredSowingComparisonV1=>{
  const [tenant_id,project_id,group_id,field_id,season_id,program_id]=ids(p);
  return {tenant_id,project_id,group_id,field_id,season_id,program_id,id:value.id,actor_id:p.authorization.actor_id,
   program_fact_id:p.program_fact_id,work_fact_id:value.work,required_seeds:value.seeds,expected_previous_fact_id:value.previous,
   scope_ref:value.scope,season_scope_ref:value.season,stock_ref:value.stock,stock_net_at_decision:value.stockNet,...value.lot,
   ...(value.explanation?{science_explanation:value.explanation}:{})};
 };
 return {
  mode:'TEST_ONLY',assertWorkspaceCurrent:workspace,
  readView:async p=>(await summarize(p)).view,
  async prepareComparison(p){
   if(p.field!==config.anchor)throw paused();
   const {view,selected,base,live,demand,binding}=await summarize(p);
   if(!selected||!base||!live.stock||!demand.season_scope_ref||view.only_this_field_gap_seeds===null)throw paused();
   if(view.already_adopted)return view;
   const id='farm_sowing_compare_'+randomUUID();
   const comparison=draft(p,{id,work:selected.ref,seeds:selected.seeds,explanation:selected.kind==='SCIENCE'?selected.explanation:null,previous:base.decision_ref.id,scope:demand.scope_ref,
    season:demand.season_scope_ref,stock:live.stock.source_ref,stockNet:live.stock.net_available_seeds,lot:{warehouse_id:live.stock.warehouse_id,lot_id:live.stock.lot_id}});
   await append(p,'COMPARISON',{binding,comparison});
   return {...view,comparison_id:id};
  },
  async revalidateComparison(p,id){
   if(p.field!==config.anchor)return null;
   const x=await fetchRow(p,'COMPARISON',id);
   if(!x?.comparison||x.actor_id!==p.authorization.actor_id)return null;
   const live=await summarize(p);
   if(live.binding!==x.binding||live.view.only_this_field_gap_seeds===null||live.view.already_adopted)return null;
   return {...live.view,comparison_id:id};
  },
  async loadAndRecheckComparison(p,id){
   if(p.field!==config.anchor)return null;
   const x=await fetchRow(p,'COMPARISON',id);
   if(!x?.comparison||x.actor_id!==p.authorization.actor_id)return null;
   const live=await summarize(p);
   return x.binding===live.binding&&live.view.only_this_field_gap_seeds!==null?x.comparison:null;
  },
  async saveCandidate(p,seeds){
   await workspace(p);
   const registered=await config.registry.stock(p.authorization);
   const live=registered&&await config.authority().readFarmOperationSources!(p.bearer,p.field,registered.value);
   if(!live?.stock)throw paused();
   const field=live.fields.find(f=>f.field_id===p.field);
   const season=field&&await managerOperatingSeasonReaderV1(p.c)({...field,season_id:p.season_id});
   if(!season||!['ACTIVE','PLANNED'].includes(season.status))throw paused();
   const {warehouse_id,lot_id}=live.stock;
   const active=await readCurrentConfirmedFieldSowingV1(p.c,p.authorization,p.season_id,p.program_id);
   if(active&&(active.warehouse_id!==warehouse_id||active.lot_id!==lot_id))throw paused();
   const existing=await fetchRow(p,'CANDIDATE');
   if(existing?.program_fact_id===p.program_fact_id&&existing.required_seeds===seeds&&existing.warehouse_id===warehouse_id&&existing.lot_id===lot_id)return {fact_id:existing.fact_id};
   return {fact_id:await append(p,'CANDIDATE',{required_seeds:seeds,warehouse_id,lot_id})};
  },
  async resolveInitial(p,requestId,seeds){
   await workspace(p);
   const lot=await config.registry.stock(p.authorization);
   if(!lot)return null;
   const scope=await config.authority().readFarmOperationSources!(p.bearer,p.field,lot.value);
   const f=scope.fields.find(x=>x.field_id===p.field);
   if(!f||!scope.stock)return null;
   const season=await managerOperatingSeasonReaderV1(p.c)({...f,season_id:p.season_id});
   if(!season||!season.start_date||!season.end_date||!['PLANNED','ACTIVE'].includes(season.status))return null;
   const science=seeds==='SCIENCE'?await p.readScientificSowing?.(p,lot.value.lot_id):null;
   if(seeds==='SCIENCE'&&!science)return null;
   const count=typeof seeds==='number'?seeds:science!.seeds;
   // Initial confirmation is not a whole-farm comparison. Persist the exact scientific pin if selected.
   const id='initial_sowing_'+digest([ids(p),requestId,p.authorization.actor_id,count,science?.ref??null]);
   const version=digest(season);
   return draft(p,{id,work:science?.ref??id,seeds:count,explanation:science?.explanation,previous:null,scope:scope.scope_ref,season:{issuer:source,id:season.season_id,version},
     stock:scope.stock.source_ref,stockNet:scope.stock.net_available_seeds,lot:{warehouse_id:lot.value.warehouse_id,lot_id:lot.value.lot_id}});
  }
 };
}
