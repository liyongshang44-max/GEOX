import {builtinCropSkillV1,reviewedCropProductMethodAllowedV1} from '../../../../../packages/crop-skills/src/index.js';
import {ProgramHoldV1} from '../program/manager_field_program_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import {reviewedSowingProjectionRole} from './manager_reviewed_sowing_reader_v1.js';
import type {ProductionScienceReaderV1,ScienceSourceSelectionV1} from './manager_production_science_v1.js';

const shadow='independent.shadow.';
const reviewed=(r:string)=>r===reviewedSowingProjectionRole||r.startsWith('sowing.');
const water=(r:string)=>r.startsWith('irrigation.');
const denied=():never=>{throw new ProgramHoldV1(409,'CUSTOMER_SCIENCE_COMBINATION_SOURCE_CHANGED');};

// Retain suppressed sowing pins to replay the complete independent bundle,
// while only the independently authorized reviewed sowing reaches computation.
export function composeCustomerScienceReadersV1(base:ProductionScienceReaderV1,sowing?:ProductionScienceReaderV1,irrigation?:ProductionScienceReaderV1):ProductionScienceReaderV1{
 return async(a,p,e,trace,mode,selection)=>{
  const pins=selection??[], replay=mode==='REPLAY';
  // The reviewed private source is a grain-maize-only lane, not a
  // farm-wide requirement. Do not ask that provider for unrelated crops
  // or a plan that has not yet declared this product type. An existing
  // reviewed pin still requires exact replay (including denial on mismatch).
  // Native explicit no-selection can leave current grain-maize science unevaluated.
  // Revoked review still raises; only retained exact pins require a non-null result.
  const cropCapability=p.payload.crop_skill_snapshot??builtinCropSkillV1(p.payload.crop_code);
  const applicableSowing=cropCapability?.reviewed_sowing_adapter==="NL_GRAIN_MAIZE_REVIEWED_SOWING_V1"&&reviewedCropProductMethodAllowedV1("reviewed_sowing_adapter",cropCapability.reviewed_sowing_adapter,p.payload.crop_code,p.payload.targets?.yield_target_basis?.product_type);
  const wantsSowing=replay?pins.some(x=>x.role===reviewedSowingProjectionRole):!!sowing&&applicableSowing;
  const nativeTrace=!!(trace&&typeof trace==='object'&&'mcft' in trace&&trace.mcft);
  // Current native pair alone is not a licence to call the grain-maize
  // water reference for soybean, silage or an unknown product. Retained
  // historical pins are replayed exactly; do not rewrite old basis.
  const grainMaizeWater=p.payload.crop_code==='CORN'&&p.payload.targets?.yield_target_basis?.product_type==='GRAIN_MAIZE'&&
   cropCapability?.production_science_adapter==='EXISTING_PRODUCTION_SCIENCE_READER_V1';
  const wantsWater=replay?pins.some(x=>water(x.role)):!!irrigation&&nativeTrace&&grainMaizeWater;
  if(wantsSowing&&!sowing||wantsWater&&(!irrigation||!nativeTrace))denied();
  const restore=(x:ScienceSourceSelectionV1[number])=>x.role.startsWith(shadow)?{...x,role:x.role.slice(shadow.length)}:x;
  const basePins=pins.filter(x=>!(wantsSowing&&reviewed(x.role))&&!(wantsWater&&water(x.role))).map(restore);
  const s=want(!!wantsSowing,sowing,replay?pins.filter(x=>reviewed(x.role)):undefined);
  const i=want(!!wantsWater,irrigation,replay?pins.filter(x=>water(x.role)):undefined);
  const [b,r,w]=await Promise.all([
   !replay||basePins.length?base(a,p,e,trace,mode,replay?basePins:undefined):null,
   s,i
  ]);
  if(replay&&basePins.length&&!b||replay&&wantsSowing&&!r||replay&&wantsWater&&!w)denied();
  if(r&&(!r.inputs.sowing||Object.keys(r.inputs).length!==1||!r.selection.some(x=>x.role===reviewedSowingProjectionRole)||r.selection.some(x=>!reviewed(x.role))))denied();
  if(w&&(!w.inputs.irrigation?.context||Object.keys(w.inputs).length!==1||!w.selection.length||w.selection.some(x=>!water(x.role))))denied();
  if(b&&(b.inputs.irrigation||b.selection.some(x=>water(x.role)||x.role===reviewedSowingProjectionRole||x.role.startsWith(shadow))))denied();
  if(!b&&!r&&!w)return null;
  const combined=[...(b?.selection??[]).map(x=>r&&reviewed(x.role)?{...x,role:shadow+x.role}:x),...(r?.selection??[]),...(w?.selection??[])];
  if(new Set(combined.map(x=>x.role)).size!==combined.length||replay&&digest(pins)!==digest(combined))denied();
  const assertCurrent=()=>{b?.assertCurrent();r?.assertCurrent();w?.assertCurrent();};
  assertCurrent();
  return {inputs:{...b?.inputs,...r?.inputs,...w?.inputs},selection:combined,assertCurrent};

  function want(needed:boolean,reader:ProductionScienceReaderV1|undefined,selected:ScienceSourceSelectionV1|undefined){
   return needed?reader!(a,p,e,trace,mode,selected):null;
  }
 };
}
