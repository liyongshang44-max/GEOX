#!/usr/bin/env node
"use strict";
// Narrow PV02 frozen-byte applicability for one new Product-owned GET route.
// All other MCFT/B-Line authority files remain exact-byte frozen (workflow
// checks the full original path set minus one product registration document).
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const path = "docs/architecture/semantic_convergence/GEOX-BLINE-ACTIVE-RUNTIME-SURFACE-DISPOSITION-V1.json";
const base = process.argv[2];
assert(/^[0-9a-f]{40}$/.test(base || ""), "EXACT_BASE_SHA_REQUIRED");
const git = (...args) => cp.execFileSync("git", args, {encoding:"utf8"}).trimEnd();
const changeNames = git("diff","--name-only",base,"HEAD","--",path).split(/\r?\n/).filter(Boolean);
assert(changeNames.length <= 1 && changeNames.every(name => name === path), "PRODUCT_REGISTRY_EXACT_FILE_ONLY");
if(changeNames.length === 0) {
  console.log("PASS_PV02_PRODUCT_READONLY_ADMISSION_UNCHANGED_REGISTRY");
  process.exit(0);
}
assert.equal(git("rev-parse",base+":"+path),"48736923ddd90b5b0bc59f441134cc064b5e63b0","EXPECTED_FROZEN_REGISTRY_BLOB");
assert.equal(git("rev-parse","HEAD:"+path),"aafaf216303271f5d9158b12d98731a0fd2fe906","EXPECTED_ACCEPTED_ARS133_BLOB");
const previousText = git("show",base+":"+path);
const currentText = fs.readFileSync(path,"utf8").trimEnd();
const previous=JSON.parse(previousText), current=JSON.parse(currentText);
assert.equal(previous.surfaces.length,132,"PINNED_PREEXISTING_REGISTER_132");
assert.equal(current.surfaces.length,133,"ONLY_SINGLE_PRODUCT_READ_SURFACE");
for (const key of Object.keys(previous)) {
  if (key==="surfaces")continue;
  assert.deepEqual(current[key],previous[key],"FROZEN_REGISTRY_FIELD:"+key);
}
assert.deepEqual(Object.keys(current),Object.keys(previous),"FROZEN_REGISTRY_TOP_LEVEL_SHAPE");
for(let i=0;i<previous.surfaces.length;i++){
  const before=previous.surfaces[i], after=current.surfaces[i];
  if(before.source_path==="apps/server/src/modules/product/registerProductModule.ts"){
    assert.equal(before.surface_id,"ARS-131","ORIGINAL_PRODUCT_PARENT");
    assert.deepEqual(before.delegates_to,["apps/server/src/routes/product_v1.ts"]);
    assert.deepEqual(after,{...before,delegates_to:[
      "apps/server/src/routes/product_v1.ts","apps/server/src/routes/product_fop_v0.ts"
    ]},"ONLY_ADDITIVE_PRODUCT_ACTIVATION_EDGE");
  } else {
    assert.deepEqual(after,before,"HISTORICAL_DISPOSITION_UNTOUCHED:"+before.surface_id);
  }
}
assert.deepEqual(current.surfaces.at(-1),{
  surface_id:"ARS-133",
  source_path:"apps/server/src/routes/product_fop_v0.ts",
  activation_parent:["apps/server/src/modules/product/registerProductModule.ts"],
  surface_role:"READ_ONLY",
  delegates_to:[],
  replacement_path:["SELF"],
  sunset_condition:"KEEP_FOP_CASE_SOURCE_FAIL_CLOSED_UNTIL_INDEPENDENT_AUTHORITY",
  semantic_family:["presentation.read_model"],
  runtime_reachable:"PROVEN_BY_MODULE_GRAPH",
  owner:"PRODUCT"
},"ONLY_PRODUCT_READ_ONLY_ARS133");
const reg=fs.readFileSync("apps/server/src/modules/product/registerProductModule.ts","utf8");
assert.match(reg,/registerFopProductReadV0Routes\(app\)/);
const route=fs.readFileSync("apps/server/src/routes/product_fop_v0.ts","utf8");
assert.match(route,/FOP_CASE_SOURCE_AUTHORITY_UNAVAILABLE/);
assert.equal((route.match(/app\.get\(/g)||[]).length,1,"ONE_FOP_GET_ONLY");
assert.equal((route.match(/app\.(?:post|put|patch|delete)\(/g)||[]).length,0,"NO_WRITE_ROUTE");
console.log("PASS_PV02_FROZEN_AUTHORITY_EXCEPT_EXACT_PRODUCT_READ_ONLY_ARS133");
