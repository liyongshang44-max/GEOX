import React from "react";

export type FieldPanel="overview"|"monitor"|"land"|"planHome"|"plan"|"data"|"resources"|"devices"|"science"|"work"|"compare"|"execution"|"operating";
type AuthorizedPlanCatalog={seasons:readonly {season_id:string;status:string}[];programs:readonly {payload:{season_id:string;program_id:string}}[]};
// The same rule serves farm entry and field navigation. Multiple current seasons
// or plans are intentional choices; a future plan must not replace an active season.
export function uniqueCurrentManagerProgramV1(x:AuthorizedPlanCatalog):string|undefined{
 const active=x.seasons.filter(s=>s.status==="ACTIVE");
 // When no season is active, prefer a single explicitly planned season. A
 // closed season is historical, not a substitute for an unplanned next season.
 const eligible=active.length?active:x.seasons.filter(s=>s.status==="PLANNED");
 if(eligible.length!==1)return undefined;
 const programs=x.programs.filter(p=>p.payload.season_id===eligible[0].season_id);
 return programs.length===1?programs[0].payload.program_id:undefined;
}
// Work remains an independent daily-work entry, as do monitoring, archive and comparison.
export function autoOpenManagerProgramV1(x:AuthorizedPlanCatalog,panel:FieldPanel):string|undefined{
 return (["planHome","plan","science","data","execution","resources","devices","operating"] as FieldPanel[]).includes(panel)?uniqueCurrentManagerProgramV1(x):undefined;
}
const productDefinitions:readonly {name:string;subtitle:string;entry:FieldPanel;pages:readonly (readonly [FieldPanel,string])[]}[]=[
 {name:"MCFT",subtitle:"环境与田块监测",entry:"monitor",pages:[["monitor","田块监测"],["land","田块档案"]]},
 {name:"B-Line",subtitle:"权限与作业证据",entry:"execution",pages:[["execution","作业证据"]]},
 {name:"ADR",subtitle:"农技知识与科学评价",entry:"science",pages:[["science","科学评估"],["data","生产资料"]]},
 {name:"FOP",subtitle:"生产计划与工作经营",entry:"planHome",pages:[["planHome","方案概览"],["plan","生产季计划"],["compare","作物方案比较"],["work","工作安排"],["operating","季内经营"]]},
 {name:"Asset Line",subtitle:"资源与实施条件",entry:"resources",pages:[["resources","资源约束"],["devices","设备与供水"]]},
] as const;
export const managerProducts=productDefinitions.map(p=>({...p,panels:p.pages.map(([key])=>key)}));
export function ManagerProductNavigation({panel,disabled,onOpen}:{panel?:FieldPanel;disabled:boolean;onOpen:(panel:FieldPanel)=>void}){
 return <nav className="gxProductNavigation" aria-label="GEOX 五产品导航">{managerProducts.map(p=><button key={p.name} type="button" className="customerButton" aria-pressed={!!panel&&(p.panels as readonly FieldPanel[]).includes(panel)} disabled={disabled} onClick={()=>onOpen(p.entry)}><strong>{p.name}</strong><span>{p.subtitle}</span></button>)}</nav>;
}
// A single grouped navigation tree, not independent global product and plan bars.
// All children remain keyboard-accessible; the narrow layout folds the tree into a compact menu.
export function ManagerFieldNavigation({panel,disabled,onOpen}:{panel:FieldPanel;disabled:boolean;onOpen:(panel:FieldPanel)=>void}){
 const [expanded,setExpanded]=React.useState(false);
 const chosen=managerProducts.find(p=>(p.panels as readonly FieldPanel[]).includes(panel));
 const pageName=chosen?.pages.find(([key])=>key===panel)?.[1]??"总览";
 const go=(next:FieldPanel)=>{onOpen(next);setExpanded(false);};
 return <aside className="gxFieldRail" aria-label="田块工作区">
  <button type="button" className="customerButton gxFieldMenuToggle" aria-label="工作区菜单" aria-expanded={expanded} aria-controls="gx-field-nav" onClick={()=>setExpanded(v=>!v)}><span>{chosen?.name??"田块"} / {pageName}</span><span aria-hidden="true">{expanded?"⌃":"☰"}</span></button>
  <nav id="gx-field-nav" className={"gxFieldNavigation"+(expanded?" gxFieldNavOpen":"")} aria-label="田块工作区导航">
   <button type="button" className="customerButton gxFieldHome" aria-pressed={panel==="overview"} disabled={disabled} onClick={()=>go("overview")}>总览</button>
   {managerProducts.map(p=><div key={p.name} className="gxFieldNavGroup" data-active={chosen?.name===p.name}>
    <button type="button" data-product-entry={p.name} className="customerButton gxFieldProduct" aria-pressed={chosen?.name===p.name} disabled={disabled} onClick={()=>go(p.entry)}><strong>{p.name}</strong><span>{p.subtitle}</span></button>
    <div className="gxFieldSubpages" role="group" aria-label={p.name+" 页面"}>{p.pages.map(([key,label])=><button type="button" key={key} className="customerButton" aria-pressed={panel===key} disabled={disabled} onClick={()=>go(key)}>{label}</button>)}</div>
   </div>)}
  </nav>
 </aside>;
}
