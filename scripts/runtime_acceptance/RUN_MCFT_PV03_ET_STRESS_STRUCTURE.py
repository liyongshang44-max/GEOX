"""PV03 research-only structural counterfactual, not a production or validated FAO56 model.
Read frozen native trajectories and exact source weather. No fitting or parameter selection.
The dry-window surface reservoir is a bookkeeping sub-budget of root storage, NOT additional water.
"""
from pathlib import Path
from decimal import Decimal as D, ROUND_HALF_UP
from datetime import datetime
from collections import defaultdict
import hashlib,json,math,openpyxl

OUT=Path("acceptance-output")
HASHES={
 "PV03_LIRF_BREB_INPUT.json":"319c2d1e0d44f1d21de84ca65ba6a8c192dc3b7a267cad82b941d864094fb175",
 "PV03_LIRF_BREB_RESULT.json":"c48c046a84918e224057c0bd423140d99de5d18955b6f8bbb6048806f4785b8c",
 "PV03_LIRF_BREB_STAGE_AUDIT.json":"d81340ea963a6f66440dbc771626ef856a4c99ac45e599354a2be2ca5082a512",
 "PV03_LIRF_BREB_FACTOR_RESULT.json":"ba1a652b516242007051a700375523360223731f52a43a7ec7af1d7e2f6eb7dc"}
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(n):
 p=OUT/n;assert digest(p)==HASHES[n],n;return json.loads(p.read_text())
m=load("PV03_LIRF_BREB_INPUT.json")
prior=load("PV03_LIRF_BREB_RESULT.json")
stages=load("PV03_LIRF_BREB_STAGE_AUDIT.json")
factor=load("PV03_LIRF_BREB_FACTOR_RESULT.json")
assert len(m["cases"])==len(prior["results"])==len(stages["cases"])==len(factor["results"])==5
Q=D("0.000001");ZERO=D(0);ONE=D(1)
def q(x):return D(str(x)).quantize(Q,rounding=ROUND_HALF_UP)
def clip(x,lo,hi):return min(hi,max(lo,x))
def n(x):return float(x)
def ks(storage,fc,pwp,p=D("0.55")):
 assert fc>pwp>=0 and 0<p<1
 taw=fc-pwp;raw=p*taw;dr=clip(fc-storage,ZERO,taw)
 return ONE if dr<=raw else clip((taw-dr)/(taw-raw),ZERO,ONE)
# FAO56 Ch8/Table22 p=.55 at approximately ETc=5mm/day; fixed for structural contrast only.
assert ks(D(200),D(200),D(100))==1
assert ks(D(145),D(200),D(100))==1
assert ks(D("122.5"),D(200),D(100))==D("0.5")
assert ks(D(100),D(200),D(100))==0
assert ks(D(99),D(200),D(100))==0
assert ks(D(0),D(200),D(100))==0
assert all(ks(D(i),D(200),D(100))<=ks(D(i+1),D(200),D(100)) for i in range(201))
def simulate(initial,fc,pwp,refs,kcb,ke,budget,stress,drain=True):
 # Dry-window only, zero precip/irrigation. Root-store lumped approximation.
 # Kcb and Ke share the reference convention of refs; not field-estimated.
 S=q(initial); B=q(min(D(budget),S));sat=D(420);points=[]
 assert 0<=S<=sat and 0<=B<=S and 0<=kcb and 0<=ke
 for i,ref in enumerate(refs,1):
  ref=q(ref);assert ref>=0
  k=ks(S,fc,pwp) if stress else ONE
  potential_t=q(ref*kcb);potential_e=q(ref*ke)
  # Evaporation is not multiplied by Ks. Surface budget is included in S.
  E=min(potential_e,B,S)
  # When stress enabled, do not withdraw transpiration from below PWP.
  upper=max(ZERO,S-E-pwp) if stress else S-E
  T=min(q(potential_t*k),upper)
  before=S-E-T
  drainage=q(max(ZERO,before-fc)*D("0.2")) if drain else ZERO
  nxt=before-drainage
  B=min(B-E,nxt)
  assert S==nxt+E+T+drainage and 0<=B<=nxt<=sat
  if stress and S<=pwp:assert T==0
  points.append({"h":i,"storage_before_mm":n(S),"storage_after_mm":n(nxt),"ks":n(k),"potential_transpiration_mm":n(potential_t),"potential_evaporation_mm":n(potential_e),"transpiration_mm":n(T),"evaporation_mm":n(E),"et_mm":n(E+T),"drainage_mm":n(drainage),"surface_remaining_mm":n(B),"mass_balance_residual_mm":0})
  S=nxt
 return points
# Counterfactual controls distinguish transpiration from total ET at PWP.
z=[D("0.25")]*72
dry=simulate(D(100),D(200),D(100),z,D(".65"),D(".10"),D(0),True)
wet=simulate(D(100),D(200),D(100),z,D(".65"),D(".10"),D(5),True)
assert all(x["transpiration_mm"]==0 and x["et_mm"]==0 for x in dry)
assert all(x["transpiration_mm"]==0 for x in wet)
assert sum(x["evaporation_mm"] for x in wet)>0
assert sum(x["evaporation_mm"] for x in wet)<=5
zero=simulate(D(0),D(200),D(100),z,D(".65"),D(".10"),D(5),True)
assert all(x["et_mm"]==0 for x in zero)
results=[]
weather={}
for year in (2008,2010):
 name=f"LIRF_Weather_{year}.xlsx";p=Path("lirf-source" if year==2008 else "lirf-years")/name
 assert digest(p)==m["source_hashes"][name]
 w=openpyxl.load_workbook(p,read_only=True,data_only=True);s=w["Hourly"]
 it=s.values;next(it);head=next(it);units=next(it);roles=next(it)
 assert head[18:20]==("ETr","ETo") and units[18:20]==("mm","mm") and roles[0]=="(end of period)"
 weather[year]={i:r for i,r in enumerate(it,5)}
 w.close()

for i,c in enumerate(m["cases"]):
 src=prior["results"][i];stage=stages["cases"][i];f=factor["results"][i]
 assert c["calendar_start_mst"]==src["calendar_start_mst"]==stage["start"]==f["start"]
 assert len(c["forcing"])==72 and all(D(x["rain_mm"])==0 for x in c["forcing"])
 etr=[];eto=[];cells=[]
 for x in c["forcing"]:
  row=x["weather_row"];w=weather[c["year"]][row]
  assert w[0]==datetime.fromisoformat(x["original_target_time_mst"]).replace(tzinfo=None)
  assert q(w[9])==0 and q(w[18])==q(x["etr_raw"])
  assert isinstance(w[19],(int,float)) and math.isfinite(w[19])
  etr.append(q(x["etr_nonnegative_mm"]));eto.append(q(max(0,w[19])))
  cells.append({"h":x["hour"],"mst":x["original_target_time_mst"],"row":row,"etr_cell":f"S{row}","eto_cell":f"T{row}","etr_raw":str(w[18]),"eto_raw":str(w[19]),"eto_clipped":w[19]<0,"etr_mm":n(etr[-1]),"eto_mm":n(eto[-1])})
 initial=q(c["initial"]["storage_mm"]);fc=q(D(c["fc_fraction"])*1050);pwp=q(D(c["pwp_fraction"])*1050)
 native=src["baseline"]["points"];assert len(native)==72
 factorbase=next(x for x in f["cells"] if x["kc"]=="0.750000" and x["storage_mode"]=="OBSERVED" and x["stage_mode"]=="FIXED_LABEL")
 assert [x["actual_crop_et_mm"] for x in native]==[x["actual_crop_et_mm"] for x in factorbase["points"]]
 # E0: scalar reproduction, independent implementation check only, not replacement of native.
 reproduction=simulate(initial,fc,pwp,etr,D(".75"),ZERO,ZERO,False)
 for x,y in zip(reproduction,native):
  assert q(x["et_mm"])==q(y["actual_crop_et_mm"]) and q(x["storage_after_mm"])==q(y["storage_mean_mm"]), (c["calendar_start_mst"],x["h"],x,y)

 # Factor contrasts: split budget then stress; Ke/B sensitivity isolated.
 # Equal potential total coefficient .75 in split scenarios, no empirical Kcb estimation.
 designs=[
 ("ETr_SCALAR_NO_STRESS","ETr",D(".75"),ZERO,ZERO,False),
 ("ETr_SCALAR_STRESS","ETr",D(".75"),ZERO,ZERO,True),
 ("ETr_SPLIT_NO_STRESS_B5","ETr",D(".65"),D(".10"),D(5),False),
 ("ETr_SPLIT_STRESS_B5","ETr",D(".65"),D(".10"),D(5),True),
 ("ETr_SPLIT_STRESS_B0","ETr",D(".65"),D(".10"),ZERO,True),
 # Raw grass reference with same scalar coefficient is a convention diagnostic, not a valid transfer.
 ("ETo_SAME_SCALAR_DIAGNOSTIC_ONLY","ETo",D(".75"),ZERO,ZERO,False),
 # FAO56 Table17 grass-reference field maize endpoints, NOT a mapped stage value.
 ("ETo_FAO_MID_PRIOR_DRY","ETo",D("1.15"),ZERO,ZERO,True),
 ("ETo_FAO_HIGH_MOISTURE_HARVEST_PRIOR_DRY","ETo",D(".50"),ZERO,ZERO,True),
 ("ETo_FAO_DRY_HARVEST_PRIOR_DRY","ETo",D(".15"),ZERO,ZERO,True)]
 profiles=[("OBSERVED",initial),("OBSERVED_MINUS_20",max(ZERO,initial-20)),("OBSERVED_PLUS_20",min(D(420),initial+20)),("AT_RAW_THRESHOLD",q(fc-D(".55")*(fc-pwp))),("AT_PWP",pwp),("ZERO_STORAGE",ZERO)]
 traces=[]
 for sn,S in profiles:
  for name,ref,kcb,ke,b,stress in designs:
   ps=simulate(S,fc,pwp,etr if ref=="ETr" else eto,kcb,ke,b,stress)
   hs=[]
   for hh in (24,48,72):
    pts=ps[:hh];et=sum(x["et_mm"] for x in pts);obs=sum(float(x["mm"]) for x in c["breb_daily"][:hh//24])
    hs.append({"h":hh,"et_mm":et,"transpiration_mm":sum(x["transpiration_mm"] for x in pts),"evaporation_mm":sum(x["evaporation_mm"] for x in pts),"min_ks":min(x["ks"] for x in pts),"stress_hours":sum(x["ks"]<1 for x in pts),"end_storage_mm":pts[-1]["storage_after_mm"],"drainage_mm":sum(x["drainage_mm"] for x in pts),"observed_neighbor_et_mm":obs if sn=="OBSERVED" else None,"diagnostic_error_mm":et-obs if sn=="OBSERVED" else None})
   traces.append({"profile":sn,"mode":name,"reference":ref,"initial_mm":n(S),"kcb":n(kcb),"ke":n(ke),"surface_initial_mm":n(min(b,S)),"stress_enabled":stress,"horizons":hs,"points":ps})
 results.append({"start":c["calendar_start_mst"],"year":c["year"],"last_observed_stage":stage,"stage_to_coefficient_status":"HOLD_NO_CURRENT_PHASE_MAPPING_OR_CLIMATE_ADJUSTMENT","fc_mm":n(fc),"pwp_mm":n(pwp),"taw_mm":n(fc-pwp),"raw_mm":n(D(".55")*(fc-pwp)),"reference_cells":cells,"etr72_mm":n(sum(etr)),"eto72_mm":n(sum(eto)),"traces":traces})

def get(r,p,m,h):return next(x for x in next(t for t in r["traces"] if t["profile"]==p and t["mode"]==m)["horizons"] if x["h"]==h)
summary=[]
for h in (24,48,72):
 rows=[]
 for mode,*_ in designs:
  ps=[get(r,"OBSERVED",mode,h) for r in results];e=[x["diagnostic_error_mm"] for x in ps]
  rows.append({"mode":mode,"n":len(e),"bias":sum(e)/len(e),"mae":sum(abs(x) for x in e)/len(e),"rmse":math.sqrt(sum(x*x for x in e)/len(e)),"mean_et":sum(x["et_mm"] for x in ps)/len(ps),"mean_transpiration":sum(x["transpiration_mm"] for x in ps)/len(ps),"mean_evaporation":sum(x["evaporation_mm"] for x in ps)/len(ps)})
 summary.append({"h":h,"diagnostic_only_no_ranking_or_selection":rows})
contrasts=[]
for r in results:
 for profile,*_ in profiles:
  a=get(r,profile,"ETr_SCALAR_NO_STRESS",72);b=get(r,profile,"ETr_SCALAR_STRESS",72)
  c=get(r,profile,"ETr_SPLIT_NO_STRESS_B5",72);d=get(r,profile,"ETr_SPLIT_STRESS_B5",72);e=get(r,profile,"ETr_SPLIT_STRESS_B0",72)
  contrasts.append({"start":r["start"],"profile":profile,"scalar_stress_effect_mm":b["et_mm"]-a["et_mm"],"split_stress_effect_mm":d["et_mm"]-c["et_mm"],"surface_budget_effect_under_stress_mm":d["et_mm"]-e["et_mm"],"stress_partition_interaction_mm":(d["et_mm"]-c["et_mm"])-(b["et_mm"]-a["et_mm"]),"split_stress_transpiration_mm":d["transpiration_mm"],"split_stress_evaporation_mm":d["evaporation_mm"],"scalar_min_ks":b["min_ks"]})
count=sum(len(r["traces"]) for r in results)
receipt={"status":"PASS_PV03_ET_STRESS_STRUCTURE_COUNTERFACTUAL_RESEARCH_ONLY","native_baseline_numeric_points_reproduced":360,"candidate_trajectories":count,"candidate_points":count*72,"test_only":True,"production_eligible":False,"formal_eligible":False,"action_authorized":False,"target_fit":False,"selected_parameters":None,"independent_validation_n":0,"source_hashes":HASHES,"sources":{"fa056_ch7_table17":"https://www.fao.org/4/x0490e/x0490e0c.htm","fa056_ch8_table22_eq84":"https://www.fao.org/4/X0490E/x0490e0e.htm","lirf":"10.15482/USDA.ADC/1254006"},"limits":["NOT_FULL_FAO56_IMPLEMENTATION","FIXED_P_NO_DAILY_ET_ADJUSTMENT","NO_CLIMATE_ADJUSTMENT_OR_PHASE_AUTHORITY","SURFACE_BUDGET_0_OR_5_MM_COUNTERFACTUAL_NOT_MEASURED","DRY_WINDOW_ONLY_NO_WETTING_REPLENISHMENT","NO_LAYER_SPECIFIC_EVAPORATION_OR_HYDRAULIC_TRANSFER","ROOT_DEPTH_AND_PWP_RESEARCH_ASSUMPTIONS","BREB_NEIGHBOR_FIELD_NOT_SAME_PLOT","HISTORICAL_KNOWN_FORCING_NOT_AS_OF","SAME_FIVE_DIAGNOSTIC_WINDOWS_NOT_NEW_VALIDATION","SOURCE_MODEL_KCB_KS_ET_PARTITIONS_NOT_INDEPENDENT_TRUTH"],"summary":summary,"contrasts72":contrasts,"results":results}
(OUT/"PV03_ET_STRESS_STRUCTURE_RESULT.json").write_text(json.dumps(receipt,indent=2)+"\n")
print(json.dumps({k:v for k,v in receipt.items() if k!="results"}))
