// Single invocation for the existing owner-operated local collection environment.
// No scheduler registration, service startup, permission issuance, policy edit,
// display publication or production activation. Independent acquisition selection
// is required; a Manager READ_FIELD_GEOMETRY grant alone never enables I/O.
import {readFileSync,lstatSync} from 'node:fs';
import {resolve,join,isAbsolute} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {customerWorkspaceProfile} from './contract.mjs';
import {createDatabasePool} from '../../../apps/server/src/infra/database.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validManagerPolygonV1} from '../../../apps/server/src/domain/field/manager_polygon_v1.ts';
import {runKnmiLocalForecastCycleV1,createKnmiNetcdfPairDecoderV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
const must=(v,c)=>{if(!v)throw Error(c);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const localRoot=join(homedir(),'GEOX-E2E01-LOCAL');
const read=(f,max)=>{const st=lstatSync(f);must(st.isFile()&&st.size>0&&st.size<=max,'KNMI_LOCAL_INPUT_INVALID');const b=readFileSync(f);must(b.length===st.size,'KNMI_LOCAL_INPUT_CHANGED');return b;};
const json=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function validateKnmiLocalSelectionV1(s,profile,policy,now){
 const keys=['status','test_only','production_hold','provider','subject','scope','boundary_sha256','boundary_version','approval_ref','expires_at'];
 must(s&&Object.keys(s).length===keys.length&&keys.every(k=>Object.hasOwn(s,k))&&s.status==='ACTIVE'&&s.test_only===true&&s.production_hold===true&&s.provider==='KNMI_UWCW_HA43'&&s.subject===profile.subject&&s.scope&&Object.keys(s.scope).length===4&&Object.entries({...profile.scope,field_id:profile.field_id}).every(([k,v])=>s.scope[k]===v)&&hex(s.boundary_sha256)&&typeof s.boundary_version==='string'&&/^\d+$/.test(s.boundary_version)&&typeof s.approval_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s.approval_ref)&&s.approval_ref!==policy.approval_ref&&typeof s.expires_at==='string'&&Number.isFinite(Date.parse(s.expires_at))&&Date.parse(s.expires_at)>now&&Date.parse(s.expires_at)<=Date.parse(policy.expires_at)&&policy.status==='ACTIVE'&&policy.field_grants.includes('READ_FIELD_GEOMETRY'),'KNMI_ACQUISITION_SELECTION_NOT_CURRENT');
 return s;
}
async function main(){
 must(process.platform==='win32','KNMI_WINDOWS_LOCAL_ONLY');
 must(process.argv.length===4&&process.argv[2]==='--run'&&isAbsolute(process.argv[3]),'KNMI_USE_RUN_ABSOLUTE_EXISTING_CONFIG');
 const cfgPath=resolve(process.argv[3]),cfgBytes=read(cfgPath,65536),cfg=json(cfgBytes);
 must(cfg.customerWorkspace==='TEST_ONLY'&&cfg.r2DecisionWorkbench==='TEST_ONLY'&&typeof cfg.ownerPolicy==='string'&&isAbsolute(cfg.ownerPolicy)&&typeof cfg.subject==='string','KNMI_INDEPENDENT_CUSTOMER_CONFIG_REQUIRED');
 // This separate existing-owner acquisition selection is not the display grant.
 // Neither this program nor a client request creates or renews it.
 const acquisitionPath=join(resolve(cfgPath,'..'),'knmi-acquisition-selection.json');
 const selectionBytes=read(acquisitionPath,16384),selection=json(selectionBytes);
 const policyBytes=read(cfg.ownerPolicy,65536),policy=json(policyBytes),profile=customerWorkspaceProfile(policy,cfg.subject);
 validateKnmiLocalSelectionV1(selection,profile,policy,Date.now());
 const retention=join(localRoot,'knmi-acquisition-test-only-v1');
 const python=join(localRoot,'mcft-knmi-python','Scripts','python.exe');
 const driver=fileURLToPath(new URL('../../../apps/server/src/external_evidence/provider/python/mcft_knmi_netcdf_pair_decoder_v1.py',import.meta.url));
 must(lstatSync(retention).isDirectory()&&lstatSync(python).isFile(),'KNMI_EXISTING_LOCAL_ASSETS_REQUIRED');
 const url=new URL(process.env.GEOX_E2E01_DATABASE_URL??'');
 must(['postgres:','postgresql:'].includes(url.protocol)&&url.hostname==='127.0.0.1'&&url.port==='15435'&&url.pathname==='/landos'&&url.username==='geox_runtime_v1'&&url.password&&!url.search&&!url.hash,'KNMI_DATABASE_BINDING');
 const pool=createDatabasePool(url.toString());
 try{
  const boundary=async()=>{
   const c=await pool.connect();try{
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
    const role=await c.query("SELECT current_database() db,session_user::text actor,current_user::text current_actor,NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) safe FROM pg_roles WHERE rolname=current_user");
    must(role.rowCount===1&&role.rows[0].db==='landos'&&role.rows[0].actor==='geox_runtime_v1'&&role.rows[0].current_actor===role.rows[0].actor&&role.rows[0].safe,'KNMI_DATABASE_ROLE');
    const s=selection.scope;
    const rows=(await c.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[s.tenant_id,s.project_id,s.group_id,s.field_id])).rows;
    must(rows.length===1,'KNMI_CURRENT_FIELD_BOUNDARY_REQUIRED');
    const geometry=typeof rows[0].polygon_geojson_json==='string'?JSON.parse(rows[0].polygon_geojson_json):rows[0].polygon_geojson_json,updated_ts_ms=String(rows[0].updated_ts_ms);
    const boundary_sha256=digest({geometry,updated_ts_ms});
    must(validManagerPolygonV1(geometry)&&updated_ts_ms===selection.boundary_version&&boundary_sha256===selection.boundary_sha256,'KNMI_CURRENT_FIELD_BOUNDARY_CHANGED');
    // Reject unsupported region before key loading or provider calls.
    must(geometry.type==='Polygon'&&geometry.coordinates.length===1&&geometry.coordinates[0].every(([x,y])=>x>=0&&x<=11.281&&y>=49&&y<=56.002),'KNMI_FIELD_OUTSIDE_SUPPORTED_REGION');
    await c.query('COMMIT');return {...s,geometry,updated_ts_ms,boundary_sha256};
   }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  };
  const currentPolicy=()=>{
   must(sha(read(cfgPath,65536))===sha(cfgBytes)&&sha(read(acquisitionPath,16384))===sha(selectionBytes)&&sha(read(cfg.ownerPolicy,65536))===sha(policyBytes),'KNMI_LOCAL_SELECTION_CHANGED');
   validateKnmiLocalSelectionV1(selection,profile,policy,Date.now());
  };
  const assertCurrent=async()=>{currentPolicy();await boundary();currentPolicy();};
  currentPolicy();const binding=await boundary();currentPolicy();
  const loadApiKey=()=>{
   const secret=read(join(retention,'knmi-key.dpapi'),65536);
   const ps="$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString ([Console]::In.ReadToEnd()); $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try {[Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($b))} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)}";
   const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{input:secret,encoding:'utf8',windowsHide:true,maxBuffer:4096,timeout:10000});
   must(r.status===0&&typeof r.stdout==='string'&&r.stdout.length>=21&&r.stdout.length<=1024&&!/\s/.test(r.stdout),'KNMI_DPAPI_KEY_UNAVAILABLE');return r.stdout;
  };
  const result=await runKnmiLocalForecastCycleV1({binding,retention_directory:retention},{clock:Date.now,assertCurrent,loadApiKey,fetcher:fetch,decodePair:createKnmiNetcdfPairDecoderV1({python_executable:python,decoder_path:driver})});
  await assertCurrent();
  console.log(JSON.stringify({status:result.status,test_only:true,production_hold:true,scope:selection.scope,boundary_sha256:binding.boundary_sha256,boundary_version:binding.updated_ts_ms,checked_at_ms:result.checked_at_ms,issue_ms:result.issue_ms??null,source_sha256:result.sha256??null,retained_candidate_path:result.retained_candidate_path??null,display_published:false}));
 }finally{await pool.end();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{await main();}catch(e){const m=String(e?.message??'');console.error(/^(?:KNMI_[A-Z0-9_]+|CUSTOMER_WORKSPACE_POLICY_INVALID)$/.test(m)?m:'KNMI_LOCAL_CYCLE_FAILED');process.exitCode=2;}
}
