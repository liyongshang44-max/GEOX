// Opt-in adapter for the existing Manager MCFT display routes. The caller
// must supply separately admitted read ports with current source grants; JSON
// config, native-cycle availability and land grants alone never admit them.
export function admitCustomerMcftDisplayV1(display){
 if(display===undefined)return {};
 const fn=x=>typeof x==='function';
 const require=(ok)=>{if(!ok)throw Error('MCFT_CUSTOMER_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');};
 require(display?.mode==='TEST_ONLY'&&Object.keys(display).every(k=>['mode','observationHistory','historicalForecast','customerNativeTwin'].includes(k)));
 const {observationHistory:o,historicalForecast:f,customerNativeTwin:n}=display;
 const result={};
 if(o!==undefined){
  require(typeof o?.cursorSecret==='string'&&o.cursorSecret.length>=32&&fn(o.resolveDisplayGrants));
  // Existing observation projection is field-wide. A customer host requires
  // explicit season-and-zone scoped grants as well, or returns no data.
  result.observationHistory={cursorSecret:o.cursorSecret,async resolveDisplayGrants(a){
   const grants=await o.resolveDisplayGrants(a);
   require(Array.isArray(grants)&&grants.length<=100);
   return grants.filter(g=>typeof g?.season_id==='string'&&g.season_id.length>0&&typeof g.zone_id==='string'&&g.zone_id.length>0);
  }};
 }
 if(f!==undefined){
  require(typeof f?.sourceId==='string'&&typeof f?.expectedDatabase==='string'&&typeof f?.expectedRole==='string'&&fn(f?.sourcePool?.connect)&&fn(f.resolveGrant));
  require(f.resolveResidualGrant===undefined||fn(f.resolveResidualGrant));
  result.historicalForecast=f;
 }
 if(n!==undefined){
  require(fn(n?.readApi?.readCustomerNative)&&fn(n.resolveGrant)&&fn(n.isCurrent)&&n.scenarioAccess===undefined);
  // Display only. Do not forward scenario calculation or a write capability.
  result.customerNativeTwin={readApi:{readCustomerNative:r=>n.readApi.readCustomerNative(r)},resolveGrant:r=>n.resolveGrant(r),isCurrent:g=>n.isCurrent(g)};
 }
 return result;
}
