const assert=require('node:assert/strict');
const {classify,GROUPS,CONTROL_PATHS}=require('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs');
for(const [key,paths] of Object.entries(GROUPS)){
 const r=classify(paths);assert.equal(r.mode,'product-shared-regression');assert.equal(r.unknown.length,0);
 assert(r.required_regressions.includes('MAIN_CI'));assert(r.required_regressions.includes('BLINE_AUTHORITY_UNCHANGED'));
 if(key!=='math')assert(r.required_regressions.includes('S2_REAL_PG_SHARED_INGRESS'));
 if(key==='math'||key==='composer')assert(r.required_regressions.includes('CAP02_03_04_FROZEN_SCIENCE'));
}
for(const [key,obligation] of [["parameter_sources","I2E_PARAMETER_SOURCE_RESOLUTION"],["persistence","I2E_FACT_PERSISTENCE_VISIBILITY"],["read_api","CAP07_S4_CUSTOMER_NATIVE_READ_API"]]){
 const r=classify(GROUPS[key]);assert.equal(r.mode,'product-shared-regression');assert(r.required_regressions.includes("I2E_NATIVE_COMPOSITION"));assert(r.required_regressions.includes(obligation));
}
assert(classify(GROUPS.read_api).required_regressions.includes("EXACT_SCOPE_AUTHORIZATION"));
assert(classify(GROUPS.persistence).required_regressions.includes("STATE_PREDECESSOR_AND_IDEMPOTENCY"));
assert.equal(classify([...GROUPS.ingress,...GROUPS.math,...GROUPS.composer,...GROUPS.parameter_sources,...GROUPS.persistence,...GROUPS.read_api]).mode,'product-shared-regression');
for(const p of ['unknown.ts','apps/server/src/runtime/twin_runtime/unregistered.ts','docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-QUALIFICATION-CONTROL-PLANE-V1.json','docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json','scripts/governance_acceptance/MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs','.github/workflows/mcft-cap-09-s2-registry-registration.yml']){
 const r=classify([...GROUPS.ingress,p]);assert.equal(r.mode,'historical');assert.deepEqual(r.unknown,[p]);
}
for(const p of ['.github/workflows/mcft-pv02-i1-native-mqtt.yml','.github/workflows/mcft-pv02-i2-customer-scalar.yml',
 '.github/workflows/mcft-pv02-i2e-native-composition.yml','.github/workflows/mcft-pv02-product-ci-applicability.yml',
 'scripts/governance_acceptance/MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs',
 'docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-QUALIFICATION-CONTROL-PLANE-V1.json',
 'docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json'])assert(CONTROL_PATHS.includes(p),p);
assert.equal(classify([]).mode,'historical');

// PV03 bounded exact paths: preserve native obligations and test-change review.
const pv03Manager=[
  "apps/server/src/routes/manager_customer_native_twin_v1.ts",
  "apps/server/test/manager_customer_native_twin_v1.test.ts",
  "apps/web/src/api/managerWorkspaceV1.test.ts",
  "apps/web/src/api/managerWorkspaceV1.ts",
  "apps/web/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx",
  "apps/web/src/features/manager/CustomerNativeScenarioPanelV1.test.tsx",
  "apps/web/src/features/manager/CustomerNativeScenarioPanelV1.tsx",
  "apps/web/src/features/manager/CustomerNativeTwinBrowserV1.fixture.tsx",
  "apps/web/src/features/manager/ManagerWorkspaceV1.tsx",
  "scripts/product/t14/native-joint.ts"
];
const pv03Math=[
  "apps/server/src/domain/twin_runtime/pv03_measured_layer_support_v1.ts",
  "apps/server/test/pv03_measured_layer_support_v1.test.ts"
];
for(const p of pv03Manager){const r=classify([p]);assert.equal(r.mode,'product-shared-regression',p);for(const k of ['I1_NATIVE_MQTT','I2E_NATIVE_COMPOSITION','CAP07_CAP04_FORECAST_PAYLOAD_DB','EXACT_SCOPE_AUTHORIZATION','FACT_VISIBILITY_SNAPSHOT','BLINE_AUTHORITY_UNCHANGED'])assert(r.required_regressions.includes(k),p+':'+k);}
for(const p of pv03Math){const r=classify([p]);assert.equal(r.mode,'product-shared-regression',p);assert(r.required_regressions.includes('I2_NATIVE_MATH'));assert(r.required_regressions.includes('CAP02_03_04_FROZEN_SCIENCE'));}
for(const p of ["apps/server/test/manager_customer_native_twin_v1.test.ts","apps/web/src/api/managerWorkspaceV1.test.ts","apps/web/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx","apps/web/src/features/manager/CustomerNativeScenarioPanelV1.test.tsx","apps/web/src/features/manager/CustomerNativeTwinBrowserV1.fixture.tsx","scripts/product/t14/native-joint.ts","apps/server/test/pv03_measured_layer_support_v1.test.ts"])assert.equal(classify([p]).independent_review_required,true,p);
for(const p of ['apps/web/src/features/manager/UnmappedComponent.tsx','apps/server/src/domain/twin_runtime/unmapped_science.ts','scripts/product/t14/unmapped.ts','apps/server/src/auth/unknown.ts'])assert.equal(classify([...pv03Manager,...pv03Math,p]).mode,'historical',p);
console.log('PASS_PV03_EXACT_12_PATHS_AND_NEGATIVE_BOUNDARY');
console.log('PASS: exact I1/I2/I2E/E2/E7/E8 product groups, source resolution, fact visibility, predecessor/idempotency, S4 read auth, unknown/authority/mixed change fail-closed. No historical qualification claimed.');

/* Execute the real CLI in disposable Git repositories. The initial-control
 * introduction remains historical; this suite does not authorize bootstrap,
 * nor does it certify that the declared regressions have actually run. */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const classifier='scripts/governance_acceptance/MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs';
const classifierBytes=fs.readFileSync(require.resolve('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs'));
const productPath=GROUPS.ingress.find(p=>p.endsWith('/customer_soil_evidence_ingress_v1.ts'));
const productWorkflow='.github/workflows/mcft-pv02-i1-native-mqtt.yml';
const authority='docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-QUALIFICATION-CONTROL-PLANE-V1.json';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'pv02-ci-git-'));
let cases=0;
try {
  const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const put=(p,s)=>{const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);};
  const commit=(msg)=>{git('add','-A');git('commit','-m',msg);return git('rev-parse','HEAD');};
  const reset=(sha)=>git('reset','--hard',sha);
  const route=(base,mode,controlExact,label,baseRef='refs/heads/main')=>{
    const output=path.join(root,'acceptance-output');
    fs.rmSync(output,{recursive:true,force:true});
    const env={...process.env,MCFT_BASE_SHA:base,MCFT_BASE_REF:baseRef};delete env.GITHUB_OUTPUT;
    cp.execFileSync(process.execPath,[classifier],{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
    const r=JSON.parse(fs.readFileSync(path.join(output,'MCFT_PV02_PRODUCT_CI_ROUTE.json'),'utf8'));
    assert.equal(r.mode,mode,label);
    assert.equal(r.control_exact,controlExact,label);
    assert.equal(r.base_sha,base,label);
    assert.equal(r.base_ref,baseRef,label);
    assert.equal(r.main_target,baseRef==='main'||baseRef==='refs/heads/main',label);
    assert.equal(r.head_sha,git('rev-parse','HEAD'),label);
    assert.equal(r.production_authorized,false,label);
    assert.equal(r.historical_qualification_claimed,false,label);
    fs.rmSync(output,{recursive:true,force:true});
    cases++;
    console.log('PASS_GIT_ROUTE_FIXTURE '+label);
    return r;
  };
  git('init','-b','main');git('config','user.name','PV02 fixture');git('config','user.email','pv02-fixture@example.invalid');git('config','commit.gpgsign','false');
  put('README.md','base\n');put(classifier,classifierBytes);
  const initial=commit('initial without controls');
  put(productPath,'first product\n');commit('product before controls');
  route(initial,'historical',false,'missing-controls-at-base-and-head');
  reset(initial);
  for(const p of CONTROL_PATHS)if(p!==classifier)put(p,'fixture control\n');
  const approved=commit('synthetic preinstalled controls');
  route(initial,'historical',false,'first-control-introduction-not-self-authorized');
  put(productPath,'first product\n');const product=commit('bounded product');
  const positive=route(approved,'product-shared-regression',true,'ordinary-product-with-preinstalled-controls');
  assert(positive.required_regressions.includes('I1_NATIVE_MQTT'));
  assert(positive.required_regressions.includes('S2_REAL_PG_SHARED_INGRESS'));
  put(productWorkflow,'changed workflow\n');commit('control mutation');
  route(approved,'historical',false,'changed-product-workflow');
  reset(product);
  put(authority,'changed authority\n');commit('authority mutation');
  route(approved,'historical',false,'changed-authority');
  reset(product);
  put('unknown.ts','unclassified\n');commit('unknown file');
  route(approved,'historical',true,'unknown-path');
  reset(product);
  fs.unlinkSync(path.join(root,productPath));commit('delete product file');
  route(product,'historical',true,'deletion');
  reset(approved);put('README.md','divergent base\n');const divergent=commit('divergent base');
  reset(product);
  route(divergent,'historical',true,'base-not-ancestor');
  put(productPath,'stacked candidate\n');commit('stacked product');
  route(product,'historical',true,'stacked-base-rejected','mcft/stacked');
  route(product,'historical',true,'missing-base-target-rejected','');
  route(approved,'product-shared-regression',true,'main-pr-event-ref','main');
  console.log(JSON.stringify({status:'PASS_GIT_ROUTE_FIXTURES_ONLY',cases,bootstrap_authorized:false,regression_execution_proven:false,protected_base_proven:false,base_target_guard_tested:true}));
} finally { fs.rmSync(root,{recursive:true,force:true}); }
