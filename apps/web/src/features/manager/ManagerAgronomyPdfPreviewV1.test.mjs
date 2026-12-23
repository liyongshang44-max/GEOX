import test from 'node:test';
import assert from 'node:assert/strict';
import {managerPdfCandidatePageHintsV1 as hints} from './ManagerAgronomyPdfPreviewV1.tsx';
test('local PDF candidate page hints expose label-only or unrecognized text pages without interpreting scientific values',()=>{
 const pages=[{page:1,text:'Ordinary title'}, {page:2,text:'\nMineral single phosphorus fertilizer label: sample; N: 0%; P2O5: 20%'},{page:3,text:'Unsupported or ambiguous source text'},{page:4,text:' '},{page:81,text:'Mineral single phosphorus fertilizer label:'}];
 const result=hints(pages,{findings:[{locator:{page:1}},{locator:{page:1}},{locator:{page:81}}]});
 assert.deepEqual(result,{suggestions:[1,2],phosphorus:[2],available:[1,2,3]});
 assert.deepEqual(hints(pages,{findings:[]}),{suggestions:[2],phosphorus:[2],available:[1,2,3]});
 // The browser does not assert chemical composition or permission.
 assert.equal(Object.hasOwn(result,'p2o5_mass_pct'),false);assert.equal(Object.hasOwn(result,'qualified'),false);
});
