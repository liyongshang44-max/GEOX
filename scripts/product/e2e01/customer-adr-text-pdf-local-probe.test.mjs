import test from "node:test";
import assert from "node:assert/strict";
import {probeLocalAdrTextPdfV1} from "./customer-adr-text-pdf-local-probe.mjs";
import {draftSowingPdfTextReviewV1,sourceCountryTitleHintV1} from "../../../packages/agronomy-skills/src/manager-text-pdf-sowing-review-v1.mjs";
const original="5e9e64e89b304bd2a6311f148172352652870e1d860febcbf8b656606f1ee512";
test("draft preserves range, type and page without granting adoption",()=>{
 const result=draftSowingPdfTextReviewV1({sourceSha256:original,declaredSourceCountry:"KH",targetCountry:"KH",pages:[
  {page:4,text:"Depth of 2–5 cm. Plant population estimated at 53,000 to 66,000 plants/ha. Sowing rate 99,000 seeds/ha."},
  {page:5,text:"depth of 9 to 2 cm."}]});
 assert.equal(result.disposition,"NEEDS_HUMAN_REVIEW");
 assert.deepEqual(result.findings.map(x=>[x.kind,x.min,x.max,x.locator.page]),[["SOWING_DEPTH",2,5,4],["ESTABLISHED_PLANT_DENSITY",53000,66000,4]]);
 assert.equal(result.action_authority,false);
 assert.equal(result.qualified,false);
 assert.equal(result.production_eligible,false);
});
test("title country hints are not fixed to a field; explicit seeds differ from plants",()=>{
 const pages=[{page:1,text:"Maize production in Kenya. Seed rate 80,000 to 90,000 seeds/ha. Plant population 53,000 to 66,000 plants/ha."}];
 assert.equal(sourceCountryTitleHintV1(pages).country,"KE");
 assert.equal(sourceCountryTitleHintV1([{page:1,text:"Maize production in Kenya and farming in Cambodia"}]),null);
 const reviewed=draftSowingPdfTextReviewV1({sourceSha256:original,pages,declaredSourceCountry:"KE"});
 assert.deepEqual(reviewed.findings.map(x=>[x.kind,x.min,x.max]),[["SOWING_SEED_DENSITY",80000,90000],["ESTABLISHED_PLANT_DENSITY",53000,66000]]);
 assert.equal(reviewed.qualified,false);
});
test("blank and unrelated content stay unresolved; duplicate page numbers fail closed",()=>{
 assert.equal(draftSowingPdfTextReviewV1({sourceSha256:original,pages:[{page:1,text:""}]}).disposition,"NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED");
 assert.throws(()=>draftSowingPdfTextReviewV1({sourceSha256:original,pages:[{page:2,text:""},{page:2,text:""}]}),/PDF_PAGE_INPUT_INVALID/);
});
const pdfPath=process.env.GEOX_TEST_ACIAR_MAIZE_PDF;
test("publisher’s exact local Cambodia PDF: physical page 22 ranges; wrong country rejected",{skip:!pdfPath},async()=>{
 const options={testOnly:true,pdfPath,expectedSha256:original,firstPage:21,lastPage:23,declaredSourceCountry:"KH",targetCountry:"NL"};
 const result=await probeLocalAdrTextPdfV1(options);
 assert.equal(result.source_sha256,original);
 assert.equal(result.text_pages_with_content,3);
 assert.equal(result.disposition,"OUTSIDE_DECLARED_SOURCE_COUNTRY");
 assert.deepEqual(result.findings.map(x=>[x.kind,x.min,x.max,x.locator.page]),[["SOWING_DEPTH",2,5,22],["ESTABLISHED_PLANT_DENSITY",53000,66000,22]]);
 assert.match(result.findings[1].locator.excerpt,/plant population across the whole field/i);
 assert.equal(result.qualified,false);
 await assert.rejects(probeLocalAdrTextPdfV1({...options,testOnly:false}),/PDF_TEST_PROBE_INPUT_INVALID/);
 await assert.rejects(probeLocalAdrTextPdfV1({...options,expectedSha256:"0".repeat(64)}),/PDF_TEST_PROBE_IDENTITY_MISMATCH/);
});
