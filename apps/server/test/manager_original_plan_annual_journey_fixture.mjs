import assert from 'node:assert/strict';
export const seasonExecutionFixtureSchema=` CREATE TABLE public.operation_plan_index_v1(tenant_id text,project_id text,group_id text,field_id text,operation_plan_id text,status text,season_id text,program_id text,act_task_id text,receipt_fact_id text,source_fact_id text,updated_ts bigint);
 CREATE TABLE public.dispatch_queue_v1(tenant_id text,project_id text,group_id text,act_task_id text,queue_id text,command_id text,task_fact_id text,outbox_fact_id text,publish_fact_id text,ack_fact_id text,receipt_fact_id text,state text,dispatch_started bool,lease_until_ts bigint);
`;
export async function verifyOriginalPlanAnnualJourney({p,A,fscope,day,page,query,apiResponse,rect,action,screen,planTab,open,login,expect,setCase,revokeCase,advanceClock,skipExecutionFixture=false,cropLabel="玉米"}){
  const {program_id,season_id}=p.payload;
  const harvestDay=day(12),inputDay=harvestDay,saleDay=harvestDay;
  if(!skipExecutionFixture){
  const ref={kind:'CASE',id:'fixture-case',version:1,content_hash:'sha256:'+'a'.repeat(64)};
  const fact=(fact_id,type,payload)=>({fact_id,type,payload:{...fscope,...payload}});
  const link={scope:fscope,case_ref:ref,server_verified:true,source_authority_ref:'native-plan:fixture-plan-fact',approval_request_fact_id:'request-fact',approval_decision_fact_id:'decision-fact',
   operation_plan_fact_id:'fixture-plan-fact',operation_plan_id:'fixture-operation',task_fact_id:'fixture-task-fact'};
  const caseInput={scope:fscope,case_record:{scope:fscope,ref,current:true,decision:'APPROVE'},link_candidates:[link],facts:[
   fact('request-fact','approval_request_v1',{request_id:'fixture-approval'}),fact('decision-fact','approval_decision_v1',{request_id:'fixture-approval',decision:'APPROVE'}),
   fact('fixture-plan-fact','operation_plan_v1',{operation_plan_id:'fixture-operation',program_id,season_id,approval_request_id:'fixture-approval',approval_decision_fact_id:'decision-fact',business_case_source:{case_ref:ref}}),
   fact('fixture-task-fact','ao_act_task_v0',{operation_plan_id:'fixture-operation',act_task_id:'fixture-task'})
  ],observations:[],costs:[]};
  setCase(caseInput);
  await query("INSERT INTO public.operation_plan_index_v1 VALUES($1,$2,$3,$4,'fixture-operation','DISPATCHED',$5,$6,'fixture-task',NULL,'fixture-transition-head',1)",[fscope.tenant_id,fscope.project_id,fscope.group_id,A,season_id,program_id]);
  await planTab();await page.getByLabel('已有经营计划').selectOption(program_id);
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'作业证据',exact:true}).click();
  const execution=rect('原计划作业证据核对');
  await expect(execution.getByText(/作业 1 · 待核/)).toBeVisible({timeout:12000});
  // In-memory native-shape fixture for receiving a receipt, not live execution or a production write.
  link.receipt_fact_id='fixture-receipt';
  caseInput.facts.push(fact('fixture-receipt','ao_act_receipt_v0',{act_task_id:'fixture-task'}));
  await query("UPDATE public.operation_plan_index_v1 SET receipt_fact_id='fixture-receipt',source_fact_id='fixture-receipt',status='ACKED'");
  await expect(execution.getByText(/作业 1 · 已记录回执/)).toBeVisible({timeout:12000});
  await execution.getByText(/作业 1 · 已记录回执/).click();
  await expect(execution.getByText(/原作业编号：fixture-operation/)).toBeVisible();
  await expect(execution.getByText(/原作业计划事实：fixture-plan-fact/)).toBeVisible();
  await expect(execution.getByText(/回执：fixture-receipt/)).toBeVisible();
  await screen('原计划作业回执-TEST_ONLY.jpg');
  // A Case source linked to another program may not appear in this original plan.
  caseInput.facts[2].payload.program_id='other-program';
  await expect(execution.getByText(/暂没有可核实/)).toBeVisible({timeout:12000});
  caseInput.facts[2].payload.program_id=program_id;
  await expect(execution.getByText(/作业 1 · 已记录回执/)).toBeVisible({timeout:12000});
  revokeCase();
  await expect(execution.getByText(/暂没有可核实/)).toBeVisible({timeout:12000});
  await expect(execution.getByText(/fixture-receipt/)).toHaveCount(0);

  }

  // Advance the three isolated clocks together, without changing database
  // season dates, inserting final product business facts, or touching a server clock.
  const future=new Date(Date.now()+18*86400000);
  await advanceClock(future);
  await page.reload();await open('TEST_ONLY 田块 A');await planTab();
  await page.getByLabel('已有经营计划').selectOption(program_id);
  await page.getByLabel('作物季关闭原因',{exact:true}).fill('TEST_ONLY 已过计划结束日，开始年度核算。');
  const closing=apiResponse('POST','/historical-production/'+season_id+'/close');
  await action('确认关闭作物季').click();await closing;
  await expect(page.getByText('作物季已关闭并回读确认。原计划未修改。',{exact:true})).toBeVisible();
  await action('核对实际生产资料').first().click();
  await action('历史生产实绩').click();
  await page.getByLabel('资料所属作物季',{exact:true}).selectOption(season_id);
  const historic=rect('历史生产实绩');
  await historic.getByRole('button',{name:'录入资料',exact:true}).click();
  await historic.getByLabel('实际收获商品',{exact:true}).fill('TEST_ONLY '+cropLabel);
  await historic.getByLabel('实际收获日期',{exact:true}).fill(harvestDay);
  await historic.getByLabel('实际收获面积 ha',{exact:true}).fill('20');
  await historic.getByLabel('实际收获重量',{exact:true}).fill('120');
  await historic.getByLabel('重量单位',{exact:true}).selectOption('t');
  await historic.getByLabel('资料来源或凭证名称',{exact:true}).fill('TEST_ONLY 收获账单');
  await historic.getByLabel('资料日期',{exact:true}).fill(saleDay);
  await historic.getByLabel('经营记录所属原计划',{exact:true}).selectOption(program_id);
  const add=async(i,kind,date,item,source,qty,amount)=>{
   await historic.getByRole('button',{name:'增加经营明细'}).click();
   const box=historic.getByRole('group',{name:'经营明细 '+i,exact:true});
   await box.getByLabel('记录类型').selectOption(kind);
   await box.getByLabel('业务日期').fill(date);await box.getByLabel('项目或商品').fill(item);await box.getByLabel('凭证编号').fill(source);await box.getByLabel('凭证行号').fill('1');
   if(qty)await box.getByLabel('数量',{exact:true}).fill(qty);
   if(amount)await box.getByLabel('凭证金额').fill(amount);
  };
  await add(1,'CONSUMPTION',inputDay,'TEST_ONLY 肥料','TEST_ONLY 领用凭证', '50',null);
  await add(2,'COST',inputDay,'TEST_ONLY 肥料成本','TEST_ONLY 成本凭证',null,'120.25');
  await add(3,'SALE',saleDay,'TEST_ONLY '+cropLabel,'TEST_ONLY 销售发票','100','300.65');
  const savedAccounting=apiResponse('POST','/historical-production/'+season_id);
  await historic.getByRole('button',{name:'保存资料',exact:true}).click();const archive=(await (await savedAccounting).json()).item;
  await expect(historic.getByText('已保存并回读确认')).toBeVisible();
  const persisted=await page.evaluate(async path=>(await (await fetch(path)).json()).item.current,'/api/v1/manager/fields/'+A+'/historical-production/'+season_id);
  assert.equal(persisted.fact_id,archive.fact_id);
  assert.equal(persisted.record.operating.program_id,program_id);assert.equal(persisted.record.operating.program_fact_id,p.fact_id);
  await action('退出登录').click();await login();await open('TEST_ONLY 田块 A');await planTab();
  await page.getByLabel('已有经营计划').selectOption(program_id);
  const settlement=rect('原计划经营记录');
  await expect(settlement.getByText('120.25 CNY',{exact:true})).toBeVisible();
  await expect(settlement.getByText('300.65 CNY',{exact:true})).toBeVisible();
  await expect(settlement.getByText('180.40 CNY',{exact:true})).toBeVisible();
  await action('返回农场').click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
  await page.getByLabel('计划年度').fill(saleDay.slice(0,4));
  const annual=rect('田块年度经营总结');
  await annual.getByLabel('核对经营记录作物季').selectOption(season_id);
  await expect(annual.getByText('180.40 CNY',{exact:true})).toBeVisible();
  await expect(annual.getByText(/TEST_ONLY 肥料 · 50 kg/)).toBeVisible();
  await screen('同一原计划-关闭至年度经营总结-TEST_ONLY.jpg');

  console.log((skipExecutionFixture?'PASS ONE_BROWSER_DB_ORIGINAL_PLAN_CLOSED_ACCOUNTING_TEST_ONLY=':'PASS ONE_BROWSER_DB_ORIGINAL_PLAN_SCIENCE_RECEIPT_ANNUAL_TEST_ONLY=')+program_id);
  return archive;
}
