// The owner-approved native launcher calls this module with explicit trusted
// source readers. This is a static composition of existing read contracts;
// no dynamic code loading, grant creation, source fetch, or data mutation.
import {createCustomerAdmittedIrrigationV1} from './customer-admitted-irrigation.mjs';
import {createCustomerDeereEquipmentDirectoryV1} from './customer-deere-equipment-directory.mjs';
import {createCustomerExecutionEvidenceReaderV1} from './customer-execution-evidence-reader.mjs';

export function composeCustomerNativeReadPortsV1({testOnly,config,profile,readConfig,readPolicy,sourceBindings,clock=Date.now}={}){
 if(testOnly!==true||config?.customerWorkspace!=='TEST_ONLY'||config?.r2DecisionWorkbench!=='TEST_ONLY'||
    config?.subject!==profile?.subject||typeof readConfig!=='function'||typeof readPolicy!=='function'||typeof clock!=='function')
  throw Error('CUSTOMER_NATIVE_READ_PORTS_SCOPE_REQUIRED');
 const sources=sourceBindings??{};
 if(typeof sources!=='object'||Array.isArray(sources)||Object.keys(sources).some(k=>!['irrigation','deere','execution','thermal'].includes(k)))
  throw Error('CUSTOMER_NATIVE_READ_PORTS_SCOPE_REQUIRED');
 const admittedIrrigation=sources.irrigation===undefined?undefined:createCustomerAdmittedIrrigationV1({
  testOnly:true,subject:profile.subject,readPolicy,readAdmissions:sources.irrigation.readAdmissions,
  readContext:sources.irrigation.readContext,assertAuthority:sources.irrigation.assertAuthority,assertCurrentAdmission:sources.irrigation.assertCurrentAdmission,clock});
 if(sources.irrigation!==undefined&&!admittedIrrigation)throw Error('CUSTOMER_NATIVE_IRRIGATION_SOURCE_REQUIRED');
 const configDeere=config.r2DeereEquipmentDirectory;
 const deereEquipmentDirectory=createCustomerDeereEquipmentDirectoryV1({config:configDeere,
  readConfig:()=>readConfig()?.r2DeereEquipmentDirectory,resolveCurrentAuthority:sources.deere?.resolveCurrentAuthority,clock});
 if((configDeere!==undefined||sources.deere!==undefined)&&!deereEquipmentDirectory)
  throw Error('CUSTOMER_NATIVE_DEERE_SOURCE_REQUIRED');
 const executionEvidenceReader=createCustomerExecutionEvidenceReaderV1({testOnly:true,config,profile,readConfig,readPolicy,source:sources.execution,clock});
 const seasonThermalHistory=sources.thermal;
 if(seasonThermalHistory!==undefined&&(seasonThermalHistory?.mode!=='TEST_ONLY'||typeof seasonThermalHistory.read!=='function'||typeof seasonThermalHistory.assertCurrent!=='function'))
  throw Error('CUSTOMER_NATIVE_THERMAL_SOURCE_REQUIRED');
 // Omitted fields cannot inadvertently activate an optional interface.
 return Object.freeze({...(admittedIrrigation===undefined?{}:{admittedIrrigation}),
  ...(deereEquipmentDirectory===undefined?{}:{deereEquipmentDirectory}),
  ...(executionEvidenceReader===undefined?{}:{executionEvidenceReader}),
  ...(seasonThermalHistory===undefined?{}:{seasonThermalHistory})});
}
