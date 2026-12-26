import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recordSowingAdoptionV1,readSowingAdoptionHistoryV1,sowingEffectiveDemandReaderV1} from '../src/domain/program/manager_sowing_adoption_v1.ts';

import {managerOperatingSeasonReaderV1} from '../src/domain/program/manager_operating_season_reader_v1.ts';
const modulePath=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const options={skip:!modulePath&&'Run with GEOX_TEST_SOWING_PGLITE_MODULE set to installed PGlite entry'};
const ref=(id,version='1')=>({issuer:'fixture',id,version});
const scope=field=>({tenant_id:'T',project_id:'P',group_id:'G',field_id:field,season_id:'2041'});
const actor=(field,action='WRITE_FIELD_PROGRAM')=>({...scope(field),actor_id:'manager',action});
const comparison=(field,id,qty,previous=null)=>({...scope(field),id,required_seeds:qty,expected_previous_fact_id:previous,actor_id:'manager',
 program_id:field+'-plan',program_fact_id:id+'-program-version',work_fact_id:id+'-work-version',scope_ref:ref('farm-scope'),
 season_scope_ref:ref('2041-same-operating-season'),stock_ref:ref('stock-batch'),warehouse_id:'W',lot_id:'L'});
const selection=field=>({...scope(field),program_id:field+'-plan',warehouse_id:'W',lot_id:'L'});
const audit=async db=>(await db.query("SELECT record_json#>>'{payload,field_id}' field, count(*)::int n FROM public.facts GROUP BY 1 ORDER BY 1")).rows;
const ports=value=>({async assertWriteCurrent(){},async loadAndRecheckComparison(){return value;}});
const adopt=(c,field,record,request_id=record.id,p=ports(record))=>recordSowingAdoptionV1(c,actor(field),{season_id:'2041',
 program_id:field+'-plan',comparison_id:record.id,request_id},p);
async function sandbox(t){
 const {PGlite}=await import(pathToFileURL(modulePath).href);
 const dir=await mkdtemp(join(tmpdir(),'geox-sowing-'));
 let db=new PGlite(dir);
 t.after(async()=>{await db.close();await rm(dir,{recursive:true,force:true});});
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY, occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,project_id,group_id,field_id));
 INSERT INTO public.field_index_v1 VALUES('T','P','G','A'),('T','P','G','B');`);
 return {get db(){return db;},async reopen(){await db.close();db=new PGlite(dir);await db.waitReady;return db;}};
}
test('A adopts new quantity only; B keeps original immutable confirmation after database close and reopen',options,async t=>{
 const f=await sandbox(t), b=await f.db.transaction(c=>adopt(c,'B',comparison('B','B-original',875000)));
 const a=await f.db.transaction(c=>adopt(c,'A',comparison('A','A-original',1750000)));
 const beforeB=await sowingEffectiveDemandReaderV1(f.db)(selection('B'));
 assert.equal(beforeB[0].decision_ref.id,b.fact_id);
 const next=comparison('A','A-approved',1850000,a.fact_id);
 const saved=await f.db.transaction(c=>adopt(c,'A',next));
 assert.equal(saved.action_authority,false);
 assert.deepEqual(await audit(f.db),[{field:'A',n:2},{field:'B',n:1}]);
 const db=await f.reopen(),read=sowingEffectiveDemandReaderV1(db);
 const liveA=(await read(selection('A')))[0];
 assert.equal(liveA.required_seeds,1850000);assert.equal(liveA.decision_ref.id,saved.fact_id);
 assert.deepEqual(await read(selection('B')),beforeB);
 assert.equal(liveA.required_seeds+beforeB[0].required_seeds-2500000,225000);
 const history=await readSowingAdoptionHistoryV1(db,actor('A','READ_FIELD_PROGRAM'),'2041',()=>{});
 assert.deepEqual(history.map(x=>[x.required_seeds,x.replaces_fact_id]),[[1750000,null],[1850000,a.fact_id]]);
});
test('stale confirmation and changed stock version each reject zero DB writes',options,async t=>{
 const {db}=await sandbox(t),first=await db.transaction(c=>adopt(c,'A',comparison('A','first',1750000)));
 const stale=comparison('A','stale',1850000);
 await assert.rejects(db.transaction(c=>adopt(c,'A',stale)),/RECOMPUTE_REQUIRED/);
 const fresh=comparison('A','fresh',1850000,first.fact_id);
 let attempts=0;
 await assert.rejects(db.transaction(c=>adopt(c,'A',fresh,'change-stock',{
  async assertWriteCurrent(){},
  async loadAndRecheckComparison(){return {...fresh,stock_ref:ref('stock-batch',String(++attempts))};}
 })),/RECOMPUTE_REQUIRED/);
 let seasonChecks=0;
 await assert.rejects(db.transaction(c=>adopt(c,'A',fresh,'change-season-version',{
  async assertWriteCurrent(){},
  async loadAndRecheckComparison(){return {...fresh,season_scope_ref:ref('2041-cohort',String(++seasonChecks))};}
 })),/RECOMPUTE_REQUIRED/);
 assert.deepEqual(await audit(db),[{field:'A',n:1}]);
});
test('revocation after append rolls back; repeated request is idempotent and cannot be repurposed',options,async t=>{
 const {db}=await sandbox(t),record=comparison('A','first',1750000);
 let checks=0;
 await assert.rejects(db.transaction(c=>adopt(c,'A',record,'revoked',{
  ...ports(record),async assertWriteCurrent(){if(++checks===3)throw Error('REVOKED');}
 })),/REVOKED/);
 assert.deepEqual(await audit(db),[]);
 const first=await db.transaction(c=>adopt(c,'A',record,'replayed'));
 const repeat=await db.transaction(c=>adopt(c,'A',record,'replayed'));
 assert.equal(repeat.idempotent_replay,true);assert.equal(first.fact_id,repeat.fact_id);
 await assert.rejects(db.transaction(c=>adopt(c,'A',comparison('A','different',1850000,first.fact_id),'replayed')),/REQUEST_CONFLICT/);
 assert.deepEqual(await audit(db),[{field:'A',n:1}]);
});
test('without explicit confirmation, no demand; with no matching read scope, no substitution',options,async t=>{
 const {db}=await sandbox(t);
 const read=sowingEffectiveDemandReaderV1(db);
 assert.deepEqual(await read(selection('B')),[]);
 await db.transaction(c=>adopt(c,'B',comparison('B','B-original',875000)));
 assert.deepEqual(await read({...selection('B'),season_id:'2040'}),[]);
 assert.deepEqual(await read({...selection('B'),lot_id:'other'}),[]);
 await assert.rejects(readSowingAdoptionHistoryV1(db,actor('B','WRITE_FIELD_PROGRAM'),'2041',()=>{}),/READ_DENIED/);
});
test('original indexed crop season supplies scoped date range and version from the database',options,async t=>{
 const {db}=await sandbox(t);
 await db.exec(`CREATE TABLE public.field_season_index_v1(tenant_id text, field_id text, season_id text,start_date date,end_date date,crop text,status text,updated_ts_ms bigint);
 INSERT INTO public.field_season_index_v1 VALUES
 ('T','A','A-2041','2041-04-01','2041-10-31','CORN','PLANNED',100),
 ('T','B','B-2041','2041-04-01','2041-10-31','CORN','PLANNED',102),
 ('T','B','B-2040','2040-04-01','2040-10-31','CORN','CLOSED',90);`);
 const read=managerOperatingSeasonReaderV1(db);
 assert.deepEqual(await read({...scope('A'),season_id:'A-2041'}),{...scope('A'),season_id:'A-2041',start_date:'2041-04-01',end_date:'2041-10-31',crop:'CORN',status:'PLANNED',version:'100'});
 assert.equal((await read({...scope('B'),season_id:'B-2040'})).start_date,'2040-04-01');
 assert.equal(await read({...scope('B'),project_id:'another-project',season_id:'B-2041'}),null);
});
