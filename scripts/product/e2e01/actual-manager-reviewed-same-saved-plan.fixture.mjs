// Dormant private TEST_ONLY composition: bind after genuine Manager plan save.
import {isDeepStrictEqual} from 'node:util';

const SCOPE = ['tenant_id','project_id','group_id','field_id'];
const USE = 'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE';
const sha = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const exactScope = (a,b) => !!a && !!b && SCOPE.every(k=>typeof b[k]==='string' && b[k].length>0 && a[k]===b[k]);

export function bindTestOnlyExistingPlanReviewedSource({
  testOnly,savedProgram,managerActorId,organizationId,readCurrentSavedProgram,readNativeSelection
}={}){
  if(testOnly!==true || typeof savedProgram?.fact_id!=='string' || !savedProgram.fact_id ||
    !exactScope(savedProgram.payload,savedProgram.payload) || !savedProgram.payload.season_id ||
    typeof managerActorId!=='string' || !managerActorId || typeof organizationId!=='string' || !organizationId ||
    typeof readCurrentSavedProgram!=='function' || typeof readNativeSelection!=='function'){
    throw Error('TEST_ONLY_EXACT_SAVED_PROGRAM_REQUIRED');
  }
  const original=structuredClone(savedProgram);
  const scope=Object.freeze(Object.fromEntries(SCOPE.map(k=>[k,original.payload[k]])));
  const season=original.payload.season_id;
  return ({authority,program,mode,retainedProjectionSha256}={})=>{
    if(!isDeepStrictEqual(program,original) || !exactScope(authority,scope) ||
      authority.actor_id!==managerActorId || typeof authority.credential_ref!=='string' || !authority.credential_ref ||
      !['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(authority.action) ||
      !['CAPTURE','CURRENT','REPLAY'].includes(mode) ||
      (mode==='REPLAY'?!sha(retainedProjectionSha256):retainedProjectionSha256!==null))return null;
    const target=Object.freeze({...scope,season_id:season,program_fact_id:original.fact_id});
    // Re-read the exact persisted row. Callers must not supply a saved-response cache.
    if(!isDeepStrictEqual(readCurrentSavedProgram(target),original))return null;
    const row=readNativeSelection({target,authority,mode,retainedProjectionSha256});
    const v=row?.projection,r=v?.reviewed_reference;
    if(!row || !isDeepStrictEqual(row.target,target) || row.usage!==USE ||
      row.organization_id!==organizationId || row.tenant_id!==scope.tenant_id ||
      row.actor_id!==authority.actor_id || row.credential_ref!==authority.credential_ref ||
      !authority.grant_source_ref?.id || row.field_grant_ref!==authority.grant_source_ref.id ||
      row.field_grant_ref!==v?.field_grant_ref || !sha(row.boundary_sha256) ||
      row.boundary_sha256!==v?.boundary_sha256 || !exactScope(r?.scope,scope) ||
      r.season_id!==season || (mode==='REPLAY'&&row.projectionSha256!==retainedProjectionSha256))return null;
    return row; // Trusted Manager reader independently validates native pin/lineage.
  };
}
