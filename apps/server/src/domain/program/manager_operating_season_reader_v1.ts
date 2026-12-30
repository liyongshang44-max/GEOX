import type {OperatingSeasonReaderV1} from './farm_confirmed_sowing_demand_v1.js';
type ReadSession = {query(sql:string,params:unknown[]):Promise<{rows:any[]}>};
// Reuse the Manager season index. Local IDs need not match across fields.
export function managerOperatingSeasonReaderV1(c:ReadSession):OperatingSeasonReaderV1{
 return async q=>{
  const r=await c.query(`SELECT s.season_id, s.start_date::text AS start_date, s.end_date::text AS end_date,
    s.crop,s.status,s.updated_ts_ms::text AS version
   FROM public.field_season_index_v1 s
   JOIN public.field_index_v1 f ON f.tenant_id=s.tenant_id AND f.field_id=s.field_id
   WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND s.season_id=$5 LIMIT 2`,
   [q.tenant_id,q.project_id,q.group_id,q.field_id,q.season_id]);
  if(r.rows.length!==1)return null;
  const s=r.rows[0];
  return {tenant_id:q.tenant_id,project_id:q.project_id,group_id:q.group_id,field_id:q.field_id,
   season_id:s.season_id,start_date:s.start_date,end_date:s.end_date,crop:s.crop,status:s.status,version:s.version};
 };
}
