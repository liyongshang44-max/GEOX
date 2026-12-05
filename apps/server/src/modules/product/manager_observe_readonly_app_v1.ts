// R1 Observe composition: existing Formal Identity and native read routes only.
// This is an explicitly injected server composition, not an identity provider,
// token issuer, production bootstrap, or substitute for source display rights.
import Fastify, { type FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { createManagerAuthorizerV1 } from '../../auth/manager_authority_v1.js';
import {registerManagerFieldObserveContextV1,type ManagerFieldObserveContextConfigV1} from '../../routes/manager_field_observe_context_v1.js';
import { registerManagerFieldGeometryReadV1 } from '../../routes/manager_field_commands_v1.js';
import { registerManagerSoilDocumentInventoryV1 } from '../../routes/manager_soil_documents_v1.js';
import {registerManagerRecordedFieldContextV1,type ManagerRecordedFieldContextConfigV1} from '../../routes/manager_recorded_field_context_v1.js';
import { registerManagerLandInventoryV1 } from '../../routes/manager_land_inventory_v1.js';
import { registerManagerObservationHistoryV1, type ManagerObservationHistoryConfigV1 } from '../../routes/manager_observation_history_v1.js';
import { registerManagerHistoricalForecastV1 } from '../../routes/manager_historical_forecast_v1.js';
import { registerManagerCropReviewsV1 } from '../../routes/manager_crop_reviews_v1.js';
import { registerManagerScientificResultV1 } from '../../routes/manager_scientific_result_v1.js';
import { registerManagerAdrEvidenceV1 } from '../../routes/manager_adr_evidence_v1.js';
import {registerManagerCustomerNativeTwinReadV1,type ManagerNativeTwinConfigV1} from '../../routes/manager_customer_native_twin_v1.js';
import type { HistoricalForecastConfigV1 } from '../../product_projection/customer/manager_historical_forecast_v1.js';
import type { ScientificResultDisplayResolverV1 } from '../../product_projection/customer/manager_scientific_result_v1.js';
import type { CustomerEvidenceResolverV1 } from '../../product_projection/customer/manager_adr_evidence_v1.js';

export type ManagerObserveReadOnlyCompositionV1 = Parameters<typeof createManagerAuthorizerV1>[0] & {
  fieldContext?: ManagerFieldObserveContextConfigV1;
  recordedContext?: ManagerRecordedFieldContextConfigV1;
  observationHistory?: ManagerObservationHistoryConfigV1;
  historicalForecast?: HistoricalForecastConfigV1;
  resolveScientificResultDisplay?: ScientificResultDisplayResolverV1;
  resolveAdrCustomerEvidence?: CustomerEvidenceResolverV1;
  nativeTwinRead?: Omit<ManagerNativeTwinConfigV1,'scenarioAccess'>;
};

export const MANAGER_OBSERVE_READ_PATHS_V1 = Object.freeze([
  '/api/v1/manager/fields',
  '/api/v1/manager/fields/:field_id/geometry',
  '/api/v1/manager/fields/:field_id/weather-context',
  '/api/v1/manager/fields/:field_id/current-condition',
  '/api/v1/manager/fields/:field_id/recorded-context',
  '/api/v1/fields/:field_id/soil-documents',
  '/api/v1/manager/fields/:field_id/observations',
  '/api/v1/manager/fields/:field_id/historical-forecast',
  '/api/v1/manager/fields/:field_id/crop-reviews',
  '/api/v1/manager/fields/:field_id/crop-reviews/:review_id/scientific-result',
  '/api/v1/manager/fields/:field_id/crop-reviews/:review_id/knowledge-evidence',
] as const);

// Dedicated app, not the mixed read/write Manager Pilot module. The caller must
// supply an owner-qualified SELECT-only database principal and production identity
// composition before any deployment. Neither is provisioned by this factory.
// It never creates a GEOX Client token and never registers command/scenario routes.
export function createManagerObserveReadOnlyAppV1(pool: Pool, config: ManagerObserveReadOnlyCompositionV1): FastifyInstance {
  if (!config || typeof config.resolveLandInventory !== 'function') {
    throw Error('MANAGER_OBSERVE_INVENTORY_PROVIDER_REQUIRED');
  }
  const authority = createManagerAuthorizerV1(config);
  const app = Fastify({ logger: false, exposeHeadRoutes: false });
  const allowed = new Set<string>(MANAGER_OBSERVE_READ_PATHS_V1);
  if(config.nativeTwinRead)allowed.add('/api/v1/manager/fields/:field_id/customer-native-twin');
  const registered = new Set<string>();
  app.addHook('onRoute', route => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (methods.length !== 1 || methods[0] !== 'GET' || !allowed.has(route.url) || registered.has(route.url)) {
      throw Error('MANAGER_OBSERVE_ROUTE_BOUNDARY_VIOLATION');
    }
    registered.add(route.url);
  });
  // Every native reader reauthorizes the bearer and exact land grant. Scientific
  // display resolvers stay independent; absent resolver must not expose content.
  registerManagerLandInventoryV1(app, pool, authority);
  registerManagerFieldGeometryReadV1(app, pool, authority);
  registerManagerFieldObserveContextV1(app,pool,authority,config.fieldContext);
  registerManagerRecordedFieldContextV1(app,pool,authority,config.recordedContext);
  registerManagerSoilDocumentInventoryV1(app, pool, authority);
  registerManagerObservationHistoryV1(app, pool, authority, config.observationHistory);
  registerManagerHistoricalForecastV1(app, authority, config.historicalForecast);
  registerManagerCropReviewsV1(app, pool, authority,{inventoryOnly:true});
  registerManagerScientificResultV1(app, pool, authority, config.resolveScientificResultDisplay);
  registerManagerAdrEvidenceV1(app, pool, authority, config.resolveAdrCustomerEvidence);
  if(config.nativeTwinRead)registerManagerCustomerNativeTwinReadV1(app,authority,config.nativeTwinRead);
  if (registered.size !== allowed.size) throw Error('MANAGER_OBSERVE_ROUTE_SET_INCOMPLETE');
  // TEST_ONLY customer-native twin only when independently bound; no climate journal without independent display
  // permission, crop review mutation, scenario calculation, or FOP execution.
  return app;
}
