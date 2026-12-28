import {registerManagerAutonomousProductTrialV1} from '../../routes/manager_autonomous_product_trial_v1.js';
import type {ManagerAutonomousProductTrialCompositionV1} from '../../services/manager_autonomous_product_trial_v1.js';
import type {ManagerBasisSourcesV1} from "../../domain/decision/manager_decision_time_basis_v1.js";
import {registerManagerDecisionWorkbenchV1,type ManagerFarmSowingSourcesV1} from "../../routes/manager_decision_workbench_v1.js";
import {registerManagerResearchScenarioV1,type ManagerResearchConfigV1} from '../../routes/manager_research_scenario_v1.js';
import {registerManagerCustomerNativeTwinV1,type ManagerNativeTwinConfigV1} from '../../routes/manager_customer_native_twin_v1.js';
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";

import { createManagerAuthorizerV1 } from "../../auth/manager_authority_v1.js";
import {registerManagerCustomerAdrSourcesV1,type ManagerCustomerAdrSourcesConfigV1} from "../../routes/manager_customer_adr_sources_v1.js";
import { registerManagerFieldCommandsV1,type ManagerFieldImportResolverV1 } from "../../routes/manager_field_commands_v1.js";
import { registerManagerSoilDocumentsV1 } from "../../routes/manager_soil_documents_v1.js";

import {registerManagerClimateContextV1} from '../../routes/manager_climate_context_v1.js';
import { registerManagerCropReviewsV1 } from "../../routes/manager_crop_reviews_v1.js";

import { registerManagerNativeReviewV1, type ManagerNativeReviewConfigV1,type CustomerNativeReviewAvailabilityV1 } from "../../routes/manager_native_review_v1.js";

import { registerManagerContextFollowupV1 } from '../../routes/manager_context_followup_v1.js';

import {registerManagerFieldObserveContextV1,type ManagerFieldObserveContextConfigV1} from '../../routes/manager_field_observe_context_v1.js';
import {registerManagerRecordedFieldContextV1,type ManagerRecordedFieldContextConfigV1} from '../../routes/manager_recorded_field_context_v1.js';
import {registerManagerFieldWorkRecordsV1} from '../../routes/manager_field_work_records_v1.js';
import {registerManagerProductionInputsV1} from '../../routes/manager_production_inputs_v1.js';
import type {ManagerRegisteredDeviceDiscoveryV1} from '../../routes/manager_registered_device_discovery_v1.js';
import type {DeereEquipmentFieldDirectoryV1} from '../../adapters/external_operations/john_deere/deere_equipment_field_projection_v1.js';
import {registerManagerFieldResourcesV1} from '../../routes/manager_field_resources_v1.js';
import {registerManagerSimulatedDeviceConnectionV1} from '../../routes/fields_v1.js';
import type {ManagerSimulatedDeviceConnectionV1} from '../../routes/manager_simulated_device_connection_v1.js';
import {registerManagerIndependentFarmSetupV1,type ManagerIndependentFarmSetupV1} from "../../routes/manager_independent_farm_setup_v1.js";
import { registerManagerLandInventoryV1 } from '../../routes/manager_land_inventory_v1.js';

import { registerManagerScientificResultV1 } from '../../routes/manager_scientific_result_v1.js';
import type { ScientificResultDisplayResolverV1,OwnerNativeScientificConfigV1 } from '../../product_projection/customer/manager_scientific_result_v1.js';
import { registerManagerObservationHistoryV1, type ManagerObservationHistoryConfigV1 } from '../../routes/manager_observation_history_v1.js';

import { registerManagerHistoricalForecastV1 } from '../../routes/manager_historical_forecast_v1.js';
import type { HistoricalForecastConfigV1 } from '../../product_projection/customer/manager_historical_forecast_v1.js';

import {registerManagerAdrEvidenceV1} from '../../routes/manager_adr_evidence_v1.js';
import type {CustomerEvidenceResolverV1} from '../../product_projection/customer/manager_adr_evidence_v1.js';

export type ManagerPilotCompositionV1 = Omit<Parameters<typeof createManagerAuthorizerV1>[0],"resolveCustomerAdrAdminGrant"> & { customerAdrSources?:ManagerCustomerAdrSourcesConfigV1; adrNativeReview?: ManagerNativeReviewConfigV1; customerNativeReviewAvailable?:CustomerNativeReviewAvailabilityV1; customerNativeReviewScope?:'A01_A08_APPLICABILITY'; resolveAdrCustomerEvidence?: CustomerEvidenceResolverV1; resolveScientificResultDisplay?: ScientificResultDisplayResolverV1; ownerNativeScientific?: OwnerNativeScientificConfigV1; observationHistory?: ManagerObservationHistoryConfigV1; customerNativeTwin?: ManagerNativeTwinConfigV1; historicalForecast?: HistoricalForecastConfigV1; researchScenario?: ManagerResearchConfigV1; r2DecisionWorkbench?: "TEST_ONLY"; r2ActiveSeasonIntakeAllowed?: Parameters<typeof registerManagerDecisionWorkbenchV1>[9]; r2AdditionalFieldDraft?: Parameters<typeof registerManagerDecisionWorkbenchV1>[10]; r2AutonomousProductTrial?: ManagerAutonomousProductTrialCompositionV1; r2IsolatedAutonomousModelStatus?: Parameters<typeof registerManagerDecisionWorkbenchV1>[13]; r2BasisSources?: ManagerBasisSourcesV1; r2RecordedContext?: ManagerRecordedFieldContextConfigV1; r2FieldImport?: ManagerFieldImportResolverV1; r2AdditionalRegistration?: Parameters<typeof registerManagerLandInventoryV1>[4]; r2AdditionalInitialBoundary?: NonNullable<Parameters<typeof registerManagerFieldCommandsV1>[3]>['additionalInitialBoundary']; r2FieldWeather?: Pick<ManagerFieldObserveContextConfigV1,'boundWeatherGrid'>; r2PassiveFieldWork?: 'TEST_ONLY'; r2ObservationWorkCurrent?: Parameters<typeof registerManagerFieldWorkRecordsV1>[3]; customerWorkspaceName?: string; farmSowing?:ManagerFarmSowingSourcesV1; independentFarmSetup?:ManagerIndependentFarmSetupV1; deereEquipmentDirectory?:DeereEquipmentFieldDirectoryV1; registeredDeviceDiscovery?:ManagerRegisteredDeviceDiscoveryV1; localDeviceDisplay?:Parameters<typeof registerManagerFieldResourcesV1>[4]; simulatedDeviceConnection?:ManagerSimulatedDeviceConnectionV1 };

// Trusted composition only. No environment switch or legacy credential fallback.
export function registerManagerPilotModuleV1(app: FastifyInstance, pool: Pool, config: ManagerPilotCompositionV1) {
  const customerAdrSources=config.r2DecisionWorkbench==="TEST_ONLY"&&config.customerAdrSources?.mode==="TEST_ONLY"?config.customerAdrSources:undefined;
  const authority = createManagerAuthorizerV1({...config,
    resolveCustomerAdrAdminGrant:customerAdrSources?.resolveGrant,
    farmOperationSources:config.r2DecisionWorkbench==="TEST_ONLY"?config.farmOperationSources:undefined
  });
  if(customerAdrSources)registerManagerCustomerAdrSourcesV1(app,authority,customerAdrSources);
  registerManagerFieldCommandsV1(app, pool, authority, config.r2DecisionWorkbench==='TEST_ONLY'?{includeDerivedBoundaryArea:true,resolveImportSource:config.r2FieldImport,additionalRegistration:config.r2AdditionalRegistration,additionalInitialBoundary:config.r2AdditionalInitialBoundary}:{});
  registerManagerLandInventoryV1(app, pool, authority,config.customerWorkspaceName,config.r2DecisionWorkbench==='TEST_ONLY'?config.r2AdditionalRegistration:undefined);
  registerManagerSoilDocumentsV1(app, pool, authority);
  registerManagerCropReviewsV1(app, pool, authority);
  registerManagerClimateContextV1(app,pool,authority);
  registerManagerNativeReviewV1(app, pool, authority, config.adrNativeReview,config.customerNativeReviewAvailable,config.customerNativeReviewScope);
  registerManagerContextFollowupV1(app, pool, authority);
  registerManagerScientificResultV1(app, pool, authority, config.resolveScientificResultDisplay,config.r2DecisionWorkbench==='TEST_ONLY'?config.ownerNativeScientific:undefined);
  registerManagerAdrEvidenceV1(app,pool,authority,config.resolveAdrCustomerEvidence);
  registerManagerObservationHistoryV1(app, pool, authority, config.observationHistory);
  registerManagerHistoricalForecastV1(app, authority, config.historicalForecast);
  registerManagerCustomerNativeTwinV1(app, authority, config.customerNativeTwin);
  registerManagerResearchScenarioV1(app,pool,authority,config.researchScenario);
  // Explicit trusted TEST_ONLY composition. Existing Observe profiles remain unchanged.
  if(config.r2DecisionWorkbench==="TEST_ONLY"){
    const readConfirmedFarmPlanGap=config.independentFarmSetup?registerManagerIndependentFarmSetupV1(app,pool,authority,config.independentFarmSetup):undefined;
    registerManagerFieldResourcesV1(app,pool,authority,config.deereEquipmentDirectory?.mode==="TEST_ONLY"?config.deereEquipmentDirectory:undefined,config.localDeviceDisplay,config.registeredDeviceDiscovery?.mode==='TEST_ONLY'?config.registeredDeviceDiscovery:undefined);
    if(config.simulatedDeviceConnection)registerManagerSimulatedDeviceConnectionV1(app,pool,authority,config.simulatedDeviceConnection);
    registerManagerProductionInputsV1(app,pool,authority);
    if(config.r2AutonomousProductTrial||config.customerWorkspaceName!==undefined)registerManagerAutonomousProductTrialV1(app,pool,authority,config.r2AutonomousProductTrial);
    if(config.r2PassiveFieldWork==='TEST_ONLY')registerManagerFieldWorkRecordsV1(app,pool,authority,config.r2ObservationWorkCurrent);
    registerManagerDecisionWorkbenchV1(app,pool,authority,config.r2BasisSources,config.customerNativeTwin,config.r2FieldWeather,config.farmSowing,config.independentFarmSetup?.anchor,config.r2RecordedContext,config.r2ActiveSeasonIntakeAllowed,config.r2AdditionalFieldDraft,readConfirmedFarmPlanGap,config.r2PassiveFieldWork==='TEST_ONLY'&&config.customerWorkspaceName!==undefined,config.r2IsolatedAutonomousModelStatus);
    registerManagerRecordedFieldContextV1(app,pool,authority,config.r2RecordedContext);
    if(config.r2FieldWeather?.boundWeatherGrid)registerManagerFieldObserveContextV1(app,pool,authority,config.r2FieldWeather);
  }
  return authority;
}


