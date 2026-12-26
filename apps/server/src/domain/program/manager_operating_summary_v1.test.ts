import assert from "node:assert/strict";
import test from "node:test";
import {recordedOperations,summarizeOperatingYearsV1,summarizePriorOperatingV1} from "./manager_operating_summary_v1.js";

const fields={item:"TEST_ONLY input",source_ref:"TEST_ONLY invoice",line_ref:"1"};
const create=(lines:unknown[])=>recordedOperations.parse({program_id:"test-program",program_fact_id:"test-exact-version",lines});
const cost={...fields,kind:"COST",occurred_on:"2024-08-12",amount_minor:12025,currency:"CNY"};
const money={...fields,source_ref:"TEST_ONLY sale",kind:"SALE",occurred_on:"2025-01-05",quantity:150,unit:"kg",amount_minor:32825,currency:"CNY"};

test("years, quantities and exact minor-unit amounts are deterministic; missing sides are null",()=>{
 const data=create([cost,money,{...fields,kind:"CONSUMPTION",occurred_on:"2024-09-05",quantity:200,unit:"kg"}]);
 const out=summarizeOperatingYearsV1(data,"2024-10-17");
 assert.deepEqual(out.map(r=>r.year),["2024","2025"]);
 assert.deepEqual(out[0].totals,[{currency:"CNY",recorded_cost_minor:12025,recorded_sales_minor:null,recorded_difference_minor:null}]);
 assert.deepEqual(out[1].totals,[{currency:"CNY",recorded_cost_minor:null,recorded_sales_minor:32825,recorded_difference_minor:null}]);
 assert.equal(out[0].consumption[0].quantity,200);
 assert.equal(out[0].harvest_in_year,true);assert.equal(out[1].harvest_in_year,false);
 assert.equal(out[1].sales[0].source_ref,money.source_ref);
});
test("known zero is different from unknown; separate currencies never combine",()=>{
 const out=summarizeOperatingYearsV1(create([cost,{...money,occurred_on:"2024-11-02",amount_minor:0},{...cost,currency:"EUR",line_ref:"2"}]),null);
 assert.deepEqual(out[0].totals,[{currency:"CNY",recorded_cost_minor:12025,recorded_sales_minor:0,recorded_difference_minor:-12025},
  {currency:"EUR",recorded_cost_minor:12025,recorded_sales_minor:null,recorded_difference_minor:null}]);
});
test("duplicate invoice line and unsupported/estimated/ambiguous input are rejected",()=>{
 for(const lines of [[cost,{...cost,amount_minor:15}], [{...cost,currency:"JPY"}], [{...money,amount_minor:12.5}],
  [{...cost,occured_on:"2024-06-05"}],[{...cost,occurred_on:"2024-02-30"}],[{...cost,kind:"ESTIMATE"}],
  [{...money,unit:"L"}],[{...money,quantity:0}]])assert.throws(()=>create(lines));
});

test("a withdrawal lower bound and unknown flow do not establish consumption or a water bill",()=>{
 const source_ref="TEST_ONLY incomplete meter report";
 const meter={...fields,source_ref,item:"TEST_ONLY water",kind:"CONSUMPTION",occurred_on:"2025-01-03",quantity:125,unit:"m3"};
 for(const partial of [{...meter,qualifier:"LOWER_BOUND"},{...meter,quantity:null},{...cost,source_ref,item:"TEST_ONLY water bill",amount_minor:null}]){
  assert.throws(()=>create([money,partial]));
 }
 const [year]=summarizeOperatingYearsV1(create([money]),null);
 assert.deepEqual(year.consumption,[]);
 assert.deepEqual(year.totals,[{currency:"CNY",recorded_cost_minor:null,recorded_sales_minor:32825,recorded_difference_minor:null}]);
});

test("prior season reads existing operating vouchers without copying or double counting, even if no harvest record exists",()=>{
 const seasonal=create([cost]),closed={...create([cost,money]),program_fact_id:"later-exact-version"};
 const one=summarizePriorOperatingV1(seasonal,null);
 assert.deepEqual(one?.years[0].totals,[{currency:"CNY",recorded_cost_minor:12025,recorded_sales_minor:null,recorded_difference_minor:null}]);
 const both=summarizePriorOperatingV1(seasonal,closed);
 assert.deepEqual(both?.years.map(r=>r.totals),[
 [{currency:"CNY",recorded_cost_minor:12025,recorded_sales_minor:null,recorded_difference_minor:null}],
 [{currency:"CNY",recorded_cost_minor:null,recorded_sales_minor:32825,recorded_difference_minor:null}]]);
 assert.deepEqual(summarizePriorOperatingV1(seasonal,create([{...cost,amount_minor:100}])),{status:"CONFLICTED_RECEIPT",years:[]});
 assert.deepEqual(summarizePriorOperatingV1(seasonal,{...closed,program_id:"different-plan"}),{status:"CONFLICTED_PLAN",years:[]});
 assert.equal(summarizePriorOperatingV1(null,null),null);
 assert.equal(seasonal.lines.length,1);
});
