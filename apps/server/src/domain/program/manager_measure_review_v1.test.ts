import assert from "node:assert/strict";
import {test} from "node:test";
import {reduceMeasureReviewV1,selectableRecheckInspectionsV1,type MeasureReviewEventV1} from "./manager_measure_review_v1.js";

function event(n:number,action:MeasureReviewEventV1["input"]["action"],args:Record<string,unknown>={},inspection:MeasureReviewEventV1["inspection"]=null):MeasureReviewEventV1{
 return {id:"e"+n,work_id:"one",season_id:"season",program_fact_id:"plan",basis_fact_id:"basis",
  at:`2041-05-08T00:${String(n*2).padStart(2,"0")}:00.000Z`,
  input:{action,request_id:"req"+n,expected_event_id:n===1?null:"e"+(n-1),note:"test",...args} as MeasureReviewEventV1["input"],inspection};
}
const obs=event(1,"OBSERVE",{inspection_id:null,actual_on:"2041-05-08"});
const pause=event(2,"DEFER");
const first={id:"inspection-1",actual_on:"2041-05-09",recorded_at:"2041-05-08T00:05:00.000Z"};
const inspect=event(3,"RECHECK",{pause_id:"e2",inspection_id:first.id},first);
const resume=event(4,"RESUME",{pause_id:"e2",recheck_id:"e3"},first);
const nextObs=event(5,"OBSERVE",{inspection_id:null,actual_on:"2041-05-10"});
const nextPause=event(6,"DEFER");
test("facts precede review; each pause requires its own later inspection and recheck",()=>{
 assert.equal(reduceMeasureReviewV1([obs]).status,"REVIEW_REQUIRED");
 assert.equal(reduceMeasureReviewV1([obs,pause,inspect,resume]).status,"OPEN");
 assert.throws(()=>reduceMeasureReviewV1([obs,pause,event(3,"RESUME",{pause_id:"e2",recheck_id:"e1"},first)]),/MEASURE_RECHECK_REQUIRED/);
 const run=[obs,pause,inspect,resume,nextObs,nextPause];
 assert.throws(()=>reduceMeasureReviewV1([...run,event(7,"RECHECK",{pause_id:"e6",inspection_id:first.id},first)]),/MEASURE_RECHECK_NOT_FOR_THIS_PAUSE/);
 const second={id:"inspection-2",actual_on:"2041-05-11",recorded_at:"2041-05-08T00:13:00.000Z"};
 assert.throws(()=>reduceMeasureReviewV1([...run,event(7,"RECHECK",{pause_id:"e2",inspection_id:second.id},second)]),/MEASURE_RECHECK_NOT_FOR_THIS_PAUSE/);
 const priorDay={...second,actual_on:"2041-05-09"};
 assert.throws(()=>reduceMeasureReviewV1([...run,event(7,"RECHECK",{pause_id:"e6",inspection_id:second.id},priorDay)]),/MEASURE_RECHECK_NOT_FOR_THIS_PAUSE/);
 const sameDay={...second,actual_on:"2041-05-10"};
 assert.equal(reduceMeasureReviewV1([...run,event(7,"RECHECK",{pause_id:"e6",inspection_id:sameDay.id},sameDay)]).recheck_id,"e7");
 const good=[...run,event(7,"RECHECK",{pause_id:"e6",inspection_id:second.id},second)];
 assert.throws(()=>reduceMeasureReviewV1([...good,event(8,"RESUME",{pause_id:"e6",recheck_id:"e7"},first)]),/MEASURE_RECHECK_REQUIRED/);
 assert.equal(reduceMeasureReviewV1([...good,event(8,"RESUME",{pause_id:"e6",recheck_id:"e7"},second)]).status,"OPEN");
 assert.throws(()=>reduceMeasureReviewV1([...run,event(7,"REVISE",{successor_id:"new",pause_id:"e6",recheck_id:"e3"},first)]),/MEASURE_RECHECK_REQUIRED/);
 assert.equal(reduceMeasureReviewV1([...good,event(8,"REVISE",{successor_id:"new",pause_id:"e6",recheck_id:"e7"},second)]).status,"SUPERSEDED");
});
test("the selectable recheck list uses the same current-pause rules as a save",()=>{
 const run=[obs,pause,inspect,resume,nextObs,nextPause];
 const state=reduceMeasureReviewV1(run);
 const sameDay={id:"fresh",actual_on:"2041-05-10",recorded_at:"2041-05-08T00:13:00.000Z",title:"same day"};
 const tooEarly={...sameDay,id:"before-observation",actual_on:"2041-05-09"};
 const equalTime={...sameDay,id:"equal-time",recorded_at:nextPause.at};
 const reused={...sameDay,id:first.id};
 assert.deepEqual(selectableRecheckInspectionsV1(state,run,[sameDay,tooEarly,equalTime,reused]),[sameDay]);
 const checked=event(7,"RECHECK",{pause_id:nextPause.id,inspection_id:sameDay.id},sameDay);
 const after=[...run,checked];
 assert.deepEqual(selectableRecheckInspectionsV1(reduceMeasureReviewV1(after),after,[sameDay]),[]);
 assert.deepEqual(selectableRecheckInspectionsV1(reduceMeasureReviewV1([obs]),[obs],[sameDay]),[]);
});
test("completion and succession close only their original stream; concurrent stale events do not overwrite",()=>{
 const completed=event(1,"COMPLETE",{actual_on:"2041-05-08"});
 assert.equal(reduceMeasureReviewV1([completed]).status,"COMPLETED_REPORTED");
 assert.throws(()=>reduceMeasureReviewV1([completed,event(2,"DEFER")]),/MEASURE_REVIEW_CLOSED/);
 const revised=event(2,"REVISE",{successor_id:"new"});
 assert.equal(reduceMeasureReviewV1([obs,revised]).status,"SUPERSEDED");
 assert.throws(()=>reduceMeasureReviewV1([obs,event(2,"DEFER",{expected_event_id:null})]),/MEASURE_REVIEW_VERSION_CHANGED/);
});
