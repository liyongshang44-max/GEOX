import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ManagerFieldNavigation,ManagerProductNavigation,managerProducts,uniqueCurrentManagerProgramV1,autoOpenManagerProgramV1} from './ManagerFieldNavigationV1.tsx';

const panels=managerProducts.flatMap(p=>p.pages.map(([key])=>key));
const render=(panel,disabled=false)=>renderToStaticMarkup(React.createElement(ManagerFieldNavigation,{panel,disabled,onOpen:()=>{throw Error('render must never navigate')}}));
test('each original and new panel has exactly one product owner',()=>{
 assert.equal(managerProducts.length,5);
 assert.deepEqual(managerProducts.map(p=>p.name),['MCFT','B-Line','ADR','FOP','Asset Line']);
 assert.equal(panels.length,12);
 assert.equal(new Set(panels).size,12);
 for(const p of managerProducts){
  assert.deepEqual(p.panels,p.pages.map(([key])=>key));
  assert(p.panels.includes(p.entry));
 }
 assert.equal(managerProducts.find(p=>p.name==='MCFT').entry,'monitor');
 assert.equal(managerProducts.find(p=>p.name==='FOP').entry,'planHome');
});
test('one field tree, one mobile disclosure, one active child for each scope',()=>{
 for(const panel of ['overview',...panels]){
  const html=render(panel);
  assert.equal((html.match(/<nav /g)||[]).length,1);
  assert.equal((html.match(/data-product-entry=/g)||[]).length,5);
  assert.equal((html.match(/class="gxFieldSubpages"/g)||[]).length,5);
  assert.match(html,/aria-label="工作区菜单" aria-expanded="false"/);
  const group=managerProducts.find(p=>p.panels.includes(panel));
  assert.equal((html.match(/aria-pressed="true"/g)||[]).length,group?2:1);
  for(const p of managerProducts){
   assert(html.includes('aria-label="'+p.name+' 页面"'));
   for(const [,label] of p.pages)assert(html.includes('>'+label+'</button>'));
  }
 }
});
test('while a pending guard is active every navigation destination is disabled',()=>{
 const html=render('plan',true);
 const buttons=[...html.matchAll(/<button\b[^>]*>/g)].map(x=>x[0]);
 assert.equal(buttons.length,19);
 assert.equal(buttons.filter(x=>x.includes('disabled=""')).length,18);
 assert.equal(buttons.filter(x=>x.includes('gxFieldMenuToggle')).length,1);
});
test('farm start still exposes the five products, without field subpages',()=>{
 const html=renderToStaticMarkup(React.createElement(ManagerProductNavigation,{disabled:false,onOpen:()=>{}}));
 assert.equal((html.match(/<button\b/g)||[]).length,5);
 assert(!html.includes('gxFieldSubpages'));
});

test('farm and field plan-bearing pages use one current-season selection with no future substitution',()=>{
 const s=(season_id,status)=>({season_id,status}),p=(program_id,season_id)=>({payload:{program_id,season_id}});
 const cases=[
  [{seasons:[s('A','ACTIVE'),s('B','PLANNED')],programs:[p('future','B')]},undefined],
  [{seasons:[s('A','ACTIVE'),s('B','PLANNED')],programs:[p('future','B'),p('active','A')]},'active'],
  [{seasons:[s('A','ACTIVE'),s('B','ACTIVE')],programs:[p('active','A')]},undefined],
  [{seasons:[s('A','ACTIVE')],programs:[p('one','A'),p('two','A')]},undefined],
  [{seasons:[s('A','ACTIVE')],programs:[p('active','A')]},'active'],
  [{seasons:[s('B','PLANNED')],programs:[p('future','B')]},'future'],
  [{seasons:[s('A','CLOSED'),s('B','PLANNED')],programs:[p('historical','A')]},undefined],
  [{seasons:[s('A','CLOSED'),s('B','PLANNED')],programs:[p('historical','A'),p('future','B')]},'future'],
  [{seasons:[s('A','COMPLETED'),s('B','PLANNED')],programs:[p('historical','A')]},undefined],
  [{seasons:[s('A','CLOSED')],programs:[p('historical','A')]},undefined],
  [{seasons:[s('A','PLANNED'),s('B','PLANNED')],programs:[p('one','A')]},undefined],
  [{seasons:[],programs:[p('unmatched','A')]},undefined],
  [{seasons:[s('A','PLANNED'),s('B','PLANNED')],programs:[p('p1','A'),p('p2','B')]},undefined],
  [{seasons:[],programs:[]},undefined],
 ];
 for(const [catalog,expected] of cases){
  assert.equal(uniqueCurrentManagerProgramV1(catalog),expected);
  for(const panel of ['planHome','plan','science','data','resources','devices','execution','operating'])assert.equal(autoOpenManagerProgramV1(catalog,panel),expected,panel);
  for(const panel of ['overview','monitor','land','compare','work'])assert.equal(autoOpenManagerProgramV1(catalog,panel),undefined,panel);
 }
});
