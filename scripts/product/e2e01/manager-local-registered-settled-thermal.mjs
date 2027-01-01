// A single independently registered source owns model chronology after the
// original generic seed placement/P settlement. No work or stage is derived.
import {isDeepStrictEqual as eq} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {prepareManagerLocalSettledThermalSourceV1} from './manager-local-settled-thermal-source.mjs';
const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const capable=p=>id(p?.generic_capability_set_approval_ref)&&id(p.generic_sowing_approval_ref)&&(id(p.generic_model_approval_ref)||id(p.generic_harvest_approval_ref));
const fn=x=>typeof x==='function';
export function createManagerLocalRegisteredSettledThermalV1({supportsIndependentPolicy,readWorldAdmission,assertWorldAdmissionCurrent,readOriginalModeledSowingDay,readCurrentTransactionContext}={}){
 if(![supportsIndependentPolicy,readWorldAdmission,assertWorldAdmissionCurrent,readOriginalModeledSowingDay,readCurrentTransactionContext].every(fn))throw Error('SETTLED_THERMAL_REGISTERED_OWNER_PORTS_REQUIRED');
 const supportsPolicy=({profile,policy})=>{try{return process.env.NODE_ENV!=='production'&&capable(policy)&&supportsIndependentPolicy({profile,policy:structuredClone(policy)})===true;}catch{return false;}};
 async function prepareSource(args){
  const {infrastructure,profile,consent,current,serviceCurrent,readAdmission,installation,service,readCurrentSowingReceipt,readCurrentSowingSettlement,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readCurrentThermalIdentity}=args??{},scope=consent?.scope;
  let source=null,closed=false;
  try{
   const admit=()=>readAdmission()?.modeled_work;
   const currentPolicy=()=>!closed&&current()===true&&supportsPolicy({profile,policy:admit()})&&Date.now()<consent.valid_until_ms;
   if(!capable(consent)||!same(scope,scope)||!currentPolicy()||!await serviceCurrent()||!fn(installation?.readDeviceBinding)||![readCurrentSowingReceipt,readModeledSowingEffectProof,readCurrentThermalIdentity].every(fn))return null;
   const ownerContext={scope,profile,consent,service,installation,infrastructure,current:currentPolicy,serviceCurrent,readCurrentThermalIdentity,readAdmission,readCurrentProgram:args.readCurrentProgram,readCurrentHarvestIdentity:args.readCurrentHarvestIdentity,readCurrentPhenologyCropIdentity:args.readCurrentPhenologyCropIdentity,readCurrentSeasonJournal:args.readCurrentSeasonJournal,readCurrentOriginalHarvestOrigin:args.readCurrentOriginalHarvestOrigin,readCurrentSowingReceipt,readCurrentSowingSettlement,readModeledSowingEffectProof,readModeledJointPEffectCurrent};
   const world=structuredClone(await readWorldAdmission(ownerContext));
   if(!world||!same(world.scope,scope)||!currentPolicy())return null;
   const sourcePin=digest(world),sourceCurrent=(w,h)=>h===sourcePin&&eq(w,world)&&assertWorldAdmissionCurrent({world:structuredClone(w),world_sha256:h,scope,consent})===true;
   const live=()=>{try{return currentPolicy()&&sourceCurrent(world,sourcePin);}catch{return false;}};
   if(!live())return null;
   const pair=fn(readCurrentSowingSettlement)?await readCurrentSowingSettlement():null;
   const settlement=fn(readCurrentSowingSettlement)?pair?.receipt:await readCurrentSowingReceipt();if(!settlement||!await serviceCurrent())return null;
   const proof=fn(readCurrentSowingSettlement)?pair?.proof:await readModeledSowingEffectProof(settlement);
   if(fn(readCurrentSowingSettlement)&&proof?.sowing_receipt_id!==settlement.receipt_id)return null;
   if(!proof||consent.generic_joint_side_band_p_approval_ref&&await readModeledJointPEffectCurrent(settlement)!==true||!live())return null;
   const modeledDay=await readOriginalModeledSowingDay({...ownerContext,receipt:settlement,proof,readCurrentSowingReceipt,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readCurrentThermalIdentity,serviceCurrent});
   if(modeledDay!==world.model_start_day||!await serviceCurrent()||!live())return null;
   source=prepareManagerLocalSettledThermalSourceV1({writerPool:infrastructure.writerPool,readerPool:infrastructure.readerPool,scope,consent,current:currentPolicy,sourceCurrent,
    worldAdmission:world,readCurrentSowingReceipt,readCurrentSowingSettlement,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readCurrentThermalIdentity,readDeviceBinding:(d,tx)=>installation.readDeviceBinding(d,tx),
    // The thermal context has just verified this exact receipt/effect against
    // original SQL facts. The independent original-date reader still rechecks
    // its own current settlement; only its input proof need not be fetched twice.
    readOriginalModeledSowingDay:async (receipt,verifiedProof)=>{
     const proof=verifiedProof===undefined?await readModeledSowingEffectProof(receipt):verifiedProof;
     if(!proof||proof.sowing_receipt_id!==receipt?.receipt_id||!live())return null;
     return readOriginalModeledSowingDay({...ownerContext,receipt,proof,readCurrentSowingReceipt,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readCurrentThermalIdentity,serviceCurrent});
    },
    readCurrentTransactionContext:(tx,request)=>readCurrentTransactionContext({tx,request,...ownerContext,weather_device_id:world.weather_device_id,world_sha256:sourcePin})});
   if(!live()){source.close();return null;}
   return Object.freeze({...flags,kind:'SETTLED_THERMAL',status:'PREPARED_READER_ONLY',scope:structuredClone(scope),approval_ref:consent.approval_ref,current:live,refresh:async()=>live()&&await serviceCurrent()?source.refresh():null,
    readCurrentSettledThermalHistory:(...a)=>live()?source.readCurrentSettledThermalHistory(...a):Promise.resolve(null),assertCurrentSettledThermalHistory:r=>live()&&source.assertCurrentSettledThermalHistory(r),close(){closed=true;source.close();}});
  }catch{closed=true;source?.close();return null;}
 }
 return Object.freeze({...flags,kind:'SETTLED_THERMAL',supportsPolicy,prepareSource});
}
