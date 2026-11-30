"""PV03 source-bound canopy / phenology / reference ET demand research lane.
No target fitting, no product import, no inference of observed transpiration from total ET.
"""
import hashlib, json, math, re
from pathlib import Path
from datetime import date, datetime, timedelta
from collections import Counter, defaultdict
from decimal import Decimal as D, ROUND_HALF_UP
import openpyxl

HASHES={
 "LIRF_Maize_2008.xlsx":"c892a002d1ece2b96a3c5f6c577edd402f646c50483d9d131566a42fad238add",
 "LIRF_Weather_2008.xlsx":"8b9a40b068c5ca60d7652c3f36caf794c481064df4b245844c0fdfdbbd91641b",
 "LIRF_Maize_2010.xlsx":"6f795043f40fb0f9d47af8c1aab9ac67ec23d8607d0bd01893c6f0c3ef93ce1f",
 "LIRF_Weather_2010.xlsx":"8ca4e6738be8cd15e64438794aadf0199d45c6eca2cef031d5365cc35a24c06e"}
OLD=[date.fromisoformat(x) for x in ["2008-08-20","2008-09-18","2010-08-27","2010-09-04","2010-09-09"]]
BANNED={d+timedelta(days=k) for d in OLD for k in range(-1,3)}
MAX_AGE=7 # explicit experimental support limit, not scientifically qualified
KMAX=D("1.05") # independent published AquaCrop maize default, no ET optimization
Q=D("0.000001")
def q(x):return D(str(x)).quantize(Q,rounding=ROUND_HALF_UP)
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def num(x):return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x)
def phase(s):
 if s=="Emergence" or re.fullmatch(r"V(?:[1-9]|1[0-9]|2[0-5])",s):return "VEGETATIVE_OBSERVED"
 if re.fullmatch(r"R[1-3]",s):return "REPRODUCTIVE_OBSERVED"
 if re.fullmatch(r"R[45](?:/R[45])?",s):return "LATE_REPRODUCTIVE_AGEING_UNRESOLVED"
 return None
def coefficient(stage,cc,issue,end,scope,ref):
 if ref!="ASCE_SHORT_GRASS_ETO":raise ValueError("REFERENCE_MISMATCH")
 if not stage or not cc or stage["scope"]!=scope or cc["scope"]!=scope:raise ValueError("SUPPORT_MISMATCH_OR_MISSING")
 if cc["role"]!="DIRECT_GREEN_COVER_MEASUREMENT":raise ValueError("CANOPY_NOT_DIRECT")
 st,ct=date.fromisoformat(stage["day"]),date.fromisoformat(cc["day"])
 if st>=issue or ct>=issue:raise ValueError("SAME_DAY_OR_FUTURE_OBSERVATION")
 if end<issue or (end-st).days>MAX_AGE or (end-ct).days>MAX_AGE:raise ValueError("OBSERVATION_STALE")
 ph=phase(stage["value"])
 if not ph:raise ValueError("STAGE_UNSUPPORTED_OR_MATURE")
 c=D(str(cc["value"]))
 if not c.is_finite() or not 0<=c<=1:raise ValueError("INVALID_CANOPY")
 # CC* is a bounded coverage fraction. Kmax is a prior before ageing/senescence adjustments.
 eff=min(D(1),D("1.72")*c-c*c+D(".30")*c*c*c)
 return {"phase":ph,"cc":float(c),"cc_star":float(eff),"kc_tr":str(q(KMAX*eff)),"ageing_adjustment_verified":False,"senescence_adjustment_verified":False,"stress_adjustment_verified":False,"stage_age_at_issue_days":(issue-st).days,"canopy_age_at_issue_days":(issue-ct).days,"potential_role":"UNADJUSTED_CANOPY_CONDITIONAL_POTENTIAL_TRANSPIRATION_PRIOR"}
def check_reject(stage,cc,issue,end,scope,ref,want):
 try:coefficient(stage,cc,issue,end,scope,ref)
 except ValueError as e:assert str(e)==want,(str(e),want)
 else:raise AssertionError("negative case accepted "+want)
scope="fixture"
d=date(2008,7,10)
st={"scope":scope,"day":"2008-07-08","value":"V9"}
cc={"scope":scope,"day":"2008-07-08","value":.45,"role":"DIRECT_GREEN_COVER_MEASUREMENT"}
assert coefficient(st,cc,d,d,scope,"ASCE_SHORT_GRASS_ETO")["kc_tr"]=="0.628779"
assert coefficient(st,{**cc,"value":0},d,d,scope,"ASCE_SHORT_GRASS_ETO")["kc_tr"]=="0.000000"
assert coefficient(st,{**cc,"value":1},d,d,scope,"ASCE_SHORT_GRASS_ETO")["kc_tr"]=="1.050000"
for args in [
 (st,cc,d,d,scope,"ASCE_TALL_ALFALFA_ETR","REFERENCE_MISMATCH"),
 (st,{**cc,"scope":"other"},d,d,scope,"ASCE_SHORT_GRASS_ETO","SUPPORT_MISMATCH_OR_MISSING"),
 (st,{**cc,"role":"INTERPOLATED"},d,d,scope,"ASCE_SHORT_GRASS_ETO","CANOPY_NOT_DIRECT"),
 (st,{**cc,"day":"2008-07-10"},d,d,scope,"ASCE_SHORT_GRASS_ETO","SAME_DAY_OR_FUTURE_OBSERVATION"),
 (st,cc,d,d+timedelta(days=6),scope,"ASCE_SHORT_GRASS_ETO","OBSERVATION_STALE"),
 ({**st,"value":"R6"},cc,d,d,scope,"ASCE_SHORT_GRASS_ETO","STAGE_UNSUPPORTED_OR_MATURE"),
 (st,{**cc,"value":1.1},d,d,scope,"ASCE_SHORT_GRASS_ETO","INVALID_CANOPY")]:check_reject(*args)
def direct_cover(c,year):
 f=c.fill.fgColor
 return c.data_type!="f" and num(c.value) and 0<=c.value<=1 and ((year==2008 and f.type=="indexed" and f.indexed==47) or (year==2010 and f.type=="theme" and f.theme==9 and abs(f.tint-.5999938962981048)<1e-8))
def evidence(c,day,scope,sha,role):
 return {"sheet":"Tmnt1","cell":c.coordinate,"day":day.isoformat(),"value":c.value,"scope":scope,"source_sha256":sha,"role":role,"observation_clock":"UNKNOWN_CALENDAR_DAY_ONLY","availability":"HISTORICAL_CONDITIONAL_NOT_ACTUAL_ISSUE_AVAILABILITY"}
def dayof(y,v):return date(y,1,1)+timedelta(days=int(v)-1)
out=Path("acceptance-output");out.mkdir(exist_ok=True)
cases=[];canopy_validation=[];exclusions=Counter();inventory={};target_sources={}
for year,root in [(2008,Path("lirf-source")),(2010,Path("lirf-years"))]:
 name=f"LIRF_Maize_{year}.xlsx";mw=root/name;ww=root/f"LIRF_Weather_{year}.xlsx"
 assert digest(mw)==HASHES[name] and digest(ww)==HASHES[ww.name]
 book=openpyxl.load_workbook(mw,data_only=False);s=book["Tmnt1"]
 desc=" ".join(str(v) for row in book["Data Descriptions"].values for v in row if v is not None)
 assert "Orange cells are field measured data" in desc and "interpolations (canopy cover)" in desc and "adjacent field" in desc
 assert s["O3"].value=="Canopy" and s["M3"].value=="Growth" and s["AA3"].value=="BREB ETc"
 wb=openpyxl.load_workbook(ww,read_only=True,data_only=True);ws=wb["Hourly"];rows=iter(ws.values);next(rows);header=next(rows);units=next(rows);roles=next(rows)
 assert header[18:20]==("ETr","ETo") and units[18:20]==("mm","mm") and roles[0]=="(end of period)"
 weather=defaultdict(list)
 for idx,row in enumerate(rows,5):
  if isinstance(row[0],datetime):weather[row[0]].append((idx,row))
 scope=f"LIRF:{year}:Tmnt1:MEAN_4_REPLICATES"
 stage=None;cover=None;last_end=None;cover_events=[];stage_events=[];selected=[]
 for i in range(5,s.max_row+1):
  a=s.cell(i,1)
  if not num(a.value) or int(a.value)!=a.value:continue
  day=dayof(year,a.value);sc=s.cell(i,13);ccell=s.cell(i,15)
  if isinstance(sc.value,str) and sc.value.strip() and sc.data_type!="f":
   stage=evidence(sc,day,scope,HASHES[name],"VISUAL_STAGE_OBSERVATION");stage_events.append(stage)
  if direct_cover(ccell,year):
   cover=evidence(ccell,day,scope,HASHES[name],"DIRECT_GREEN_COVER_MEASUREMENT");cover_events.append(cover)
  if i>s.max_row-3:continue
  issue=day+timedelta(days=1);end=issue+timedelta(days=2)
  if last_end and issue<last_end:exclusions["NONOVERLAP"]+=1;continue
  if any(day+timedelta(days=j) in BANNED for j in range(4)):exclusions["PRIOR_DIAGNOSTIC_WINDOW"]+=1;continue
  try:coef=coefficient(stage,cover,issue,end,scope,"ASCE_SHORT_GRASS_ETO")
  except ValueError as e:exclusions[str(e)]+=1;continue
  if date.fromisoformat(stage["day"]) in BANNED or date.fromisoformat(cover["day"]) in BANNED:exclusions["PRIOR_DIAGNOSTIC_INPUT_DATE"]+=1;continue
  if [s.cell(k,1).value for k in range(i,i+4)]!=list(range(int(a.value),int(a.value)+4)):exclusions["DAY_GAP"]+=1;continue
  if not all((s.cell(k,2).value or 0)==0 and (s.cell(k,3).value or 0)==0 for k in range(i,i+4)):exclusions["T1_RECORDED_WATER_INPUT"]+=1;continue
  start=datetime.combine(issue,datetime.min.time())
  wr=[weather[start+timedelta(hours=k)] for k in range(-23,73)]
  if not all(len(v)==1 and num(v[0][1][9]) and v[0][1][9]==0 and num(v[0][1][18]) and num(v[0][1][19]) for v in wr):exclusions["WEATHER_INCOMPLETE_OR_WET"]+=1;continue
  # Target availability screening only; target magnitudes are not used for selection or prediction.
  cells=[s.cell(k,27) for k in range(i,i+4)]
  if not all(c.data_type!="f" and num(c.value) for c in cells):exclusions["BREB_MISSING_OR_FORMULA"]+=1;continue
  forcing=[]
  for j,v in enumerate(wr[24:],1):
   row,w=v[0];eto=q(max(0,w[19]));etr=q(max(0,w[18]))
   forcing.append({"hour":j,"end_mst":(start+timedelta(hours=j)).isoformat()+"-07:00","weather_source_sha256":HASHES[ww.name],"eto_cell":f"T{row}","etr_cell":f"S{row}","eto_raw":str(w[19]),"etr_raw":str(w[18]),"eto_nonnegative_mm":str(eto),"etr_nonnegative_mm":str(etr),"potential_t_mm":str(q(eto*D(coef["kc_tr"]))),"fixed_etr_scalar_proxy_mm":str(q(etr*D(".75")))})
  key=f"{year}:{issue.isoformat()}"
  cases.append({"key":key,"scope":scope,"issue_mst":issue.isoformat()+"T00:00:00-07:00","calendar_end":end.isoformat(),"stage":stage,"canopy":cover,"coefficient":coef,"forcing":forcing,"target_refs":[c.coordinate for c in cells],"actual_t_mm":None,"actual_et_model_mm":None,"root_zone_initial_state":"NOT_BOUND","actual_et_status":"HOLD_ROOT_STATE_SURFACE_WATER_AND_STRESS_NOT_ESTABLISHED"})
  target_sources[key]=[c.value for c in cells]
  selected.append(key);last_end=issue+timedelta(days=3)
 # Independent future canopy measurements: only persistence, no interpolation/fitting.
 # Each pair is a direct observed-to-observed interval with a bounded prior observation.
 for a,b in zip(cover_events,cover_events[1:]):
  aa,bb=date.fromisoformat(a["day"]),date.fromisoformat(b["day"])
  if aa in BANNED or bb in BANNED or not 1<=(bb-aa).days<=MAX_AGE:continue
  prior=[v for v in stage_events if date.fromisoformat(v["day"])<=aa]
  if not prior or not phase(prior[-1]["value"]):continue
  canopy_validation.append({"from":a,"to":b,"lead_calendar_days":(bb-aa).days,"prediction":a["value"],"observation":b["value"],"error_fraction":a["value"]-b["value"],"status":"DIRECT_FUTURE_CANOPY_OBSERVATION_PERSISTENCE_CHECK"})
 inventory[str(year)]={"direct_cover_cells":len(cover_events),"stage_cells":len(stage_events),"selected":selected}
 book.close();wb.close()
assert cases and canopy_validation
# Freeze input manifest before calculating any target error. No target values in this manifest.
manifest={"schema":"PV03_CANOPY_DEMAND_PRETARGET_V1","source_hashes":HASHES,"prior_window_exclusion":[d.isoformat() for d in sorted(BANNED)],"kctr_max":str(KMAX),"support_limit_calendar_days":MAX_AGE,"target_values_excluded":True,"cases":cases,"inventory":inventory,"exclusions":dict(exclusions)}
mf=out/"PV03_CANOPY_DEMAND_INPUT.json";mf.write_text(json.dumps(manifest,indent=2)+"\n");mh=digest(mf)
results=[]
for c in cases:
 vals=target_sources[c["key"]];assert all(num(v) for v in vals)
 horizons=[]
 for h in (24,48,72):
  t=sum(D(x["potential_t_mm"]) for x in c["forcing"][:h]);et=sum(D(str(v)) for v in vals[1:1+h//24])
  scalar=sum(D(x["fixed_etr_scalar_proxy_mm"]) for x in c["forcing"][:h])
  horizons.append({"h":h,"potential_t_mm":float(t),"neighbor_total_breb_et_mm":float(et),"potential_minus_neighbor_total_et_mm":float(t-et),"fixed_etr_scalar_proxy_mm":float(scalar),"previous_day_total_et_persistence_mm":float(D(str(vals[0]))*D(h)/24),"metric_role":"CROSS_QUANTITY_PROXY_RESIDUAL_NOT_TRANSPIRATION_OR_ACTUAL_ET_ERROR"})
 results.append({"key":c["key"],"coefficient":c["coefficient"],"stage":c["stage"],"canopy":c["canopy"],"horizons":horizons,"target_refs":c["target_refs"]})
def metrics(e):return {"n":len(e),"bias":sum(e)/len(e),"mae":sum(abs(x) for x in e)/len(e),"rmse":math.sqrt(sum(x*x for x in e)/len(e))}
receipt={"status":"PASS_PV03_SOURCE_BOUND_CANOPY_POTENTIAL_DEMAND_RESEARCH_ONLY","manifest_sha256":mh,"source_doi":"10.15482/USDA.ADC/1254006","method":"FAO AquaCrop v4 Ch3 Eq3.10b-c; maize default 1.05 as published independent prior; bounded CC*; no ageing/senescence/stress factors","method_sources":["https://www.fao.org/fileadmin/user_upload/faowater/docs/AquaCropV40Chapter3.pdf","https://doi.org/10.3390/w11061153"],"negative_controls":7,"new_nonoverlapping_neighbor_et_windows":len(cases),"new_hourly_potential_points":len(cases)*72,"independent_same_quantity_transpiration_n":0,"independent_actual_et_model_n":0,"independent_external_site_n":0,"canopy_persistence_observation_pairs":len(canopy_validation),"canopy_persistence_metrics_fraction":metrics([x["error_fraction"] for x in canopy_validation]),"canopy_pairs":canopy_validation,"proxy_residuals":[{"h":h,**metrics([v["potential_minus_neighbor_total_et_mm"] for r in results for v in r["horizons"] if v["h"]==h])} for h in (24,48,72)],"results":results,"inventory":inventory,"exclusions":dict(exclusions),"target_fit":False,"production_eligible":False,"formal_eligible":False,"action_authorized":False,"limits":["SAME_LIRF_SOURCE_NEW_DATES_NOT_EXTERNAL_SITE","BREB_NEIGHBOR_TOTAL_ET_NOT_POTENTIAL_T","CANOPY_PERSISTENCE_NOT_DYNAMIC_GROWTH_MODEL","SOURCE_DAILY_OBSERVATION_CLOCK_UNKNOWN","PRIOR_STAGE_FRESHNESS_7D_RESEARCH_RULE","R4_R5_AGEING_UNRESOLVED","NO_ROOT_STATE_OR_SURFACE_EVAPORATION_VALIDATED","HISTORICAL_KNOWN_WEATHER_NOT_AS_OF","NO_EXACT_ET_AGGREGATION_CLOCK","NO_SCIENTIFIC_PARAMETER_PROMOTION"]}
(out/"PV03_CANOPY_DEMAND_RESULT.json").write_text(json.dumps(receipt,indent=2)+"\n")
print(json.dumps({k:v for k,v in receipt.items() if k not in ("canopy_pairs",)}))
