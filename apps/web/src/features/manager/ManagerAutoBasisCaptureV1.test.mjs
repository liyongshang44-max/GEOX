// Execute the actual workbench capture callback with only the transport and
// state boundary isolated; no browser, new API, or duplicate business logic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const source=ts.createSourceFile('ManagerDecisionWorkbenchV1.tsx',readFileSync(new URL('./ManagerDecisionWorkbenchV1.tsx',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const nodes=[];
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='captureFor')nodes.push(n);ts.forEachChild(n,visit);}
visit(source);assert.equal(nodes.length,1);
const callback=ts.transpileModule('const '+nodes[0].getText(source)+';',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const program={fact_id:'version-1',payload:{program_id:'plan-1'}},retained={fact_id:'basis-1',basis:{}};
class ReadError extends Error{constructor(status){super('request rejected');this.status=status;}}
function scenario(availability,{existing=null,deny=false,version=program.fact_id}={}){
 const events=[],states=[],errors=[];let retainedAfterPost=existing;
 const p=availability===undefined?undefined:{basis_capture_available:availability};
 const capture=new Function('alive','call','part','lookupBasis','reportKey','verifyBasis','setBasisState','ReadError','setBasis','clear','setError','planErrorText','inputs',callback+'\nreturn captureFor;')(
  {current:true},async(method,path,body)=>{
   events.push([method,path,body??null]);
   if(method==='GET')return {...program,fact_id:version};
   if(deny)throw new ReadError(403);
   retainedAfterPost=retained;return retained;
  },encodeURIComponent,async()=>{
   events.push(['READ_RETAINED_BASIS']);states.push(retainedAfterPost?'saved':'missing');return retainedAfterPost;
  },JSON.stringify,(_p,x)=>assert.equal(x,retained),x=>states.push(x),ReadError,()=>{},()=>events.push(['CLEAR']),x=>errors.push(x),e=>e.message,p);
 return {capture,events,states,errors};
}
test('known denied capture reads retained evidence but does not issue a redundant write or error',async()=>{
 const s=scenario(false);await s.capture(program);
 assert.deepEqual(s.events,[['GET','/programs/plan-1',null],['READ_RETAINED_BASIS']]);
 assert.equal(s.states.at(-1),'missing');assert.deepEqual(s.errors,[]);
});
test('known denied capture preserves original retained basis and checks report correspondence',async()=>{
 const s=scenario(false,{existing:retained});await s.capture(program);
 assert.deepEqual(s.events,[['GET','/programs/plan-1',null],['READ_RETAINED_BASIS']]);assert.equal(s.states.at(-1),'saved');assert.deepEqual(s.errors,[]);
 const changed=scenario(false,{existing:retained});await changed.capture(program,{document_id:'another'});
 assert.equal(changed.events.some(e=>e[0]==='POST'),false);assert.match(changed.errors[0],/当前版本已有不同报告依据/);
});
for(const available of [true,undefined])test('available/unknown case still uses actual POST then exact retained readback: '+available,async()=>{
 const s=scenario(available);await s.capture(program);
 assert.deepEqual(s.events,[['GET','/programs/plan-1',null],['READ_RETAINED_BASIS'],['POST','/decision-bases',{program_id:'plan-1',program_fact_id:'version-1',request_id:'auto-version-1'}],['READ_RETAINED_BASIS']]);
 assert.equal(s.states.at(-1),'saved');assert.deepEqual(s.errors,[]);
});
test('server can still refuse a write and version mismatch cannot be written',async()=>{
 const s=scenario(true,{deny:true});await s.capture(program);
 assert.equal(s.events.filter(e=>e[0]==='POST').length,1);assert.equal(s.states.at(-1),'unavailable');assert.match(s.errors[0],/经营计划已保存/);
 const mismatch=scenario(true,{version:'version-2'});await mismatch.capture(program);
 assert.equal(mismatch.events.some(e=>e[0]==='POST'),false);assert.match(mismatch.errors[0],/计划已变化/);
});
