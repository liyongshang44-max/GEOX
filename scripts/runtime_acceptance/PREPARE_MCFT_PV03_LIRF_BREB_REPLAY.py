# Independent BREB daily ET comparator. No target fitting; no same-plot or exact-clock promotion.
from pathlib import Path
from datetime import datetime,timedelta,timezone
from decimal import Decimal,ROUND_HALF_EVEN
from collections import Counter,defaultdict
import hashlib,json,math,openpyxl
roots={2008:Path("lirf-source"),2010:Path("lirf-years")}
expected={
 "LIRF_Maize_2008.xlsx":"c892a002d1ece2b96a3c5f6c577edd402f646c50483d9d131566a42fad238add",
 "LIRF_Weather_2008.xlsx":"8b9a40b068c5ca60d7652c3f36caf794c481064df4b245844c0fdfdbbd91641b",
 "LIRF_Maize_2010.xlsx":"6f795043f40fb0f9d47af8c1aab9ac67ec23d8607d0bd01893c6f0c3ef93ce1f",
 "LIRF_Weather_2010.xlsx":"8ca4e6738be8cd15e64438794aadf0199d45c6eca2cef031d5365cc35a24c06e",
 "DataDictionary_r1.xlsx":"eb971a756bc09220fb98521e30ed28eb92c7e2dd0b12931f6273914bec81d8c1",
 "LIRF_Methodology_r1.pdf":"1f1b7fbbb2098992bf7ea589c3801786f6ef6b160ce0fcfb70599eaf159d915a"}
for n,sha in expected.items():
    root=roots[2010] if "2010" in n else roots[2008]
    assert hashlib.sha256((root/n).read_bytes()).hexdigest()==sha,n
receipts=[json.loads((p/"SOURCE_RECEIPT.json").read_text()) for p in roots.values()]
assert [r["status"] for r in receipts]==["PASS_PUBLIC_SOURCE_BYTES_ACQUIRED","PASS_LIRF_MULTI_YEAR_SOURCE_BYTES"]
assert all(r["source_doi"]=="10.15482/USDA.ADC/1254006" for r in receipts)
def D(x):return Decimal(str(x))
def q(x):return str(D(x).quantize(Decimal("0.000001"),rounding=ROUND_HALF_EVEN))
def num(v):return isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v)
zone=timezone(timedelta(hours=-7))
cases=[];excluded=Counter();inventory={}
for year in roots:
    root=roots[year]
    mf=root/f"LIRF_Maize_{year}.xlsx";wf=root/f"LIRF_Weather_{year}.xlsx"
    w=openpyxl.load_workbook(mf,data_only=True);form=openpyxl.load_workbook(mf,data_only=False)
    s=w["Tmnt1"];f=form["Tmnt1"];season=w["Seasonal"]
    assert s["AA3"].value=="BREB ETc" and s["AA4"].value=="mm"
    assert [s.cell(3,j).value for j in range(5,9)]==["0 - 15","15 - 45","45 - 75","75 - 105"]
    fc_cols=[next(c.column for c in season[5] if c.value==label) for label in ["0 - 15 cm","15 - 45 cm","45 - 75 cm","75 - 105 cm"]]
    assert season.cell(7,fc_cols[0]-1).value==1
    fc_cells=[season.cell(7,j) for j in fc_cols]
    assert all(num(c.value) and 0<c.value<40 for c in fc_cells)
    fc=sum(D(c.value)*d/100 for c,d in zip(fc_cells,[150,300,300,300]))/1050
    wx=openpyxl.load_workbook(wf,read_only=True,data_only=True);ws=wx["Hourly"]
    assert ws["A3"].value=="Standard Time" and ws["A4"].value=="(end of period)" and ws["J2"].value=="Rain_Tot" and ws["S2"].value=="ETr"
    hourly=defaultdict(list)
    for row,r in enumerate(ws.values,1):
        if isinstance(r[0],datetime):hourly[r[0]].append((row,r[9],r[18],r[20]))
    wx.close()
    inv=sum(num(s.cell(i,27).value) and f.cell(i,27).data_type!="f" for i in range(5,s.max_row+1))
    inventory[str(year)]={"raw_breb_daily_cells":inv,"scope":"adjacent fully irrigated field south of T1 plots; not same plot","fc_cells":[c.coordinate for c in fc_cells]}
    last_end=None
    for i in range(5,s.max_row-3):
        if s.cell(i,14).value!=1050:continue
        vals=[s.cell(i,j) for j in range(5,9)]
        if not all(num(c.value) and 0<=c.value<=100 and f[c.coordinate].data_type!="f" and c.fill.fgColor.type=="theme" and c.fill.fgColor.theme==9 and abs(c.fill.fgColor.tint-0.59999389629810485)<1e-9 for c in vals):continue
        days=[s.cell(k,1).value for k in range(i,i+4)]
        if not all(num(v) and int(v)==v for v in days) or days!=list(range(int(days[0]),int(days[0])+4)):excluded["DATE_GAP"]+=1;continue
        if any(s.cell(k,14).value!=1050 for k in range(i,i+4)):excluded["PROFILE_DEPTH_NOT_FIXED"]+=1;continue
        if any((s.cell(k,2).value or 0)!=0 or (s.cell(k,3).value or 0)!=0 for k in range(i,i+4)):excluded["RECORDED_T1_WATER_INPUT"]+=1;continue
        obs=[s.cell(k,27) for k in range(i,i+4)]
        if not all(num(c.value) and c.value>=0 and f[c.coordinate].data_type!="f" for c in obs):excluded["BREB_DAILY_OBS_MISSING_OR_FORMULA"]+=1;continue
        start=datetime(year,1,1)+timedelta(days=int(days[0]))
        if last_end and start<last_end:excluded["OVERLAPPING_72H_WINDOW"]+=1;continue
        # All 96 hourly records must exist uniquely with zero station precipitation,
        # including the previous day whose unknown-clock soil observation initializes the model.
        wsrows=[hourly[start+timedelta(hours=k)] for k in range(-23,73)]
        if not all(len(a)==1 and num(a[0][1]) and a[0][1]==0 and num(a[0][2]) for a in wsrows):excluded["HOURLY_WEATHER_MISSING_DUPLICATE_OR_WET"]+=1;continue
        storage=sum(D(c.value)*d/100 for c,d in zip(vals,[150,300,300,300]))
        if not 0<=storage<=420 or not 0<fc<Decimal("0.4"):excluded["HYDRAULIC_ASSUMPTION_INCOMPATIBLE"]+=1;continue
        forcing=[]
        for j,a in enumerate(wsrows[24:],1):
            row,rain,et,flag=a[0];end=start+timedelta(hours=j)
            forcing.append({"hour":j,"original_target_time_mst":end.replace(tzinfo=zone).isoformat(),"weather_row":row,"precip_cell":"J"+str(row),"etr_cell":"S"+str(row),"rain_raw":str(rain),"etr_raw":str(et),"rain_mm":q(rain),"etr_nonnegative_mm":q(max(0,et)),"etr_clipped":et<0,"weather_flag":flag})
        cases.append({"year":year,"treatment":"Tmnt1","source_doy_initial":int(days[0]),"nominal_measurement_hour_mst":0,"nominal_horizon_hours":72,"source_doy_target":int(days[-1]),"calendar_start_mst":start.replace(tzinfo=zone).isoformat(),"calendar_end_mst":(start+timedelta(hours=72)).replace(tzinfo=zone).isoformat(),"initial":{"row":i,"storage_mm":q(storage),"layer_pct_raw":[str(c.value) for c in vals],"cells":[c.coordinate for c in vals]},"fc_fraction":q(fc),"pwp_fraction":q(fc/2),"fc_source_cells":[c.coordinate for c in fc_cells],"fc_raw_pct":[str(c.value) for c in fc_cells],"breb_previous_day_mm":str(obs[0].value),"breb_daily":[{"doy":int(day),"cell":c.coordinate,"mm":str(c.value)} for day,c in zip(days[1:],obs[1:])],"forcing":forcing})
        last_end=start+timedelta(hours=72)
    w.close();form.close()
assert cases and {c["year"] for c in cases}=={2008,2010}
manifest={"schema_version":"PV03_LIRF_BREB_DAILY_ET_CONDITIONAL_INPUT_V1","source_hashes":expected,"acquired_at_utc":max(r["acquired_at_utc"] for r in receipts),"source_doi":"10.15482/USDA.ADC/1254006","cases":cases,"inventory":inventory,"exclusions":dict(excluded),"assumptions":{"target":"BREB daily ET estimated from 30-minute energy balance measurements in adjacent fully irrigated field; not T1 same-field ground truth","clock":"day-labelled daily total matched to nominal MST calendar boundary; BREB exact aggregation clock not stated; previous-day soil sampling clock unknown","initial":"previous-day observed T1 1050mm profile transferred to next midnight without imputed observations; initialization time uncertainty remains","fc":"retrospective source Seasonal T1 field-capacity values depth weighted; no ET target fitting","pwp":"half FC research assumption","saturation":"0.4 assumed","kc":"0.75 fixed before ET evaluation; no tuning against BREB or source Kcb","dynamics":"runoff=0.1 drainage=0.2/h; same research assumptions as earlier LIRF","forcing":"known historical hourly tall reference ETr; nonnegative clipping retains original; not as-of forecast","water_inputs":"zero recorded T1 and station rain/irrigation only; adjacent BREB field water input not established; blank T1 daily inputs interpreted as no recorded input","dependence":"non-overlapping 72h windows within year, nested horizons correlated, two years not independent field replications","no_promotion":"not exact root-zone absolute storage, not scientific qualification, no production or action authority"}}
Path("acceptance-output").mkdir(exist_ok=True)
Path("acceptance-output/PV03_LIRF_BREB_INPUT.json").write_text(json.dumps(manifest,indent=2)+"\n")
print(json.dumps({"status":"PASS_LIRF_BREB_INPUT_EXTRACTION_RESEARCH_ONLY","cases":len(cases),"windows":[[c["year"],c["calendar_start_mst"]] for c in cases],"inventory":inventory,"exclusions":dict(excluded)}))
