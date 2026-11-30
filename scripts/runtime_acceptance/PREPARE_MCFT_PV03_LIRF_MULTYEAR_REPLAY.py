# Multiyear held-out measured profile pairs. Never interpolate observation truth.
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from decimal import Decimal,ROUND_HALF_EVEN
from datetime import datetime,timedelta,timezone
from collections import Counter
import hashlib,json,posixpath
P=Path("lirf-years")
expected={
 "LIRF_Maize_2009.xlsx":"d046d0795e5a977d9aedaa018a3d5c9ab456768f9427204379b8d63a44f94b46",
 "LIRF_Weather_2009.xlsx":"74a06347f992523a427cbac45b5413c26075c534c1af179c5a96332defa8f053",
 "LIRF_Maize_2010.xlsx":"6f795043f40fb0f9d47af8c1aab9ac67ec23d8607d0bd01893c6f0c3ef93ce1f",
 "LIRF_Weather_2010.xlsx":"8ca4e6738be8cd15e64438794aadf0199d45c6eca2cef031d5365cc35a24c06e",
 "LIRF_Maize_2011.xlsx":"44b31f38675169c0c7f500dee77f03d08e3e9f30f3cd7588232e2bbcf46543d0",
 "LIRF_Weather_2011.xlsx":"1d27f24fa1afff0da117c71e0e8db07b46661813640550bd647f8506f4461cce"}
for f,s in expected.items():assert hashlib.sha256((P/f).read_bytes()).hexdigest()==s,f
receipt=json.loads((P/"SOURCE_RECEIPT.json").read_text())
assert receipt["status"]=="PASS_LIRF_MULTI_YEAR_SOURCE_BYTES"
assert {x["file"]:x["sha256"] for x in receipt["files"]}==expected
ns={"x":"http://schemas.openxmlformats.org/spreadsheetml/2006/main","r":"http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
def cells(file,sheet):
    with ZipFile(P/file) as z:
        workbook=ET.fromstring(z.read("xl/workbook.xml"))
        s=next(s for s in workbook.findall("x:sheets/x:sheet",ns) if s.attrib["name"]==sheet)
        rid=s.attrib["{"+ns["r"]+"}id"]
        rel=next(r for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")) if r.attrib["Id"]==rid)
        target=rel.attrib["Target"]
        target=target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl",target))
        d=ET.fromstring(z.read(target));out={}
        for c in d.findall(".//x:sheetData/x:row/x:c",ns):
            v=c.find("x:v",ns)
            if v is not None and c.attrib.get("t","n")=="n":
                f=c.find("x:f",ns)
                out[c.attrib["r"]]={"value":v.text,"formula":f.text if f is not None else None,"style":c.attrib.get("s")}
        return out
def dec(x):return Decimal(x["value"])
def q(x):return str(x.quantize(Decimal("0.000001"),rounding=ROUND_HALF_EVEN))

def observed_profile(c,row,styles):
    vals=[c.get(x+str(row)) for x in "EFGH"]
    if not all(x and x["formula"] is None and x["style"] in styles for x in vals):return None
    if not all(Decimal(0)<=dec(x)<=Decimal(100) for x in vals):return None
    mm=sum(dec(x)*d/100 for x,d in zip(vals,[150,300,300,300]))
    return {"row":row,"layer_pct_raw":[x["value"] for x in vals],"cells":[x+str(row) for x in "EFGH"],"styles":[x["style"] for x in vals],"storage_mm":q(mm)},mm
def value(c,key):return dec(c[key]) if key in c else None
epoch=datetime(1899,12,30,tzinfo=timezone(timedelta(hours=-7)))
cases=[];counts=Counter();dates=set();rejected=Counter();ambiguous_weather_hours=[]
for year in (2009,2010,2011):
    maize=f"LIRF_Maize_{year}.xlsx";weather_file=f"LIRF_Weather_{year}.xlsx"
    with ZipFile(P/maize) as z:
        st=ET.fromstring(z.read("xl/styles.xml"))
        styles=st.find("x:cellXfs",ns);fills=st.find("x:fills",ns)
        fill_id="5" if year==2011 else "4"
        fg=fills[int(fill_id)].find("x:patternFill/x:fgColor",ns)
        assert fg.attrib.get("theme")=="9" and fg.attrib.get("tint")=="0.59999389629810485"
        measured={str(i) for i,x in enumerate(styles) if x.attrib.get("fillId")==fill_id}
    weather=cells(weather_file,"Hourly");weather_by_hour={};duplicates={}
    for key,w in weather.items():
        if not key.startswith("A") or not key[1:].isdigit():continue
        serial=dec(w);hour=round(serial*24)
        if abs(serial*24-hour)>Decimal("0.00001"):continue
        r=int(key[1:])
        if not all(k+str(r) in weather for k in ("J","S")):continue
        if hour in duplicates:
            duplicates[hour].append(r);continue
        if hour in weather_by_hour:
            duplicates[hour]=[weather_by_hour.pop(hour),r];continue
        weather_by_hour[hour]=r
    for hour,rows in sorted(duplicates.items()):
        ambiguous_weather_hours.append({"year":year,"hour_mst":(epoch+timedelta(hours=hour)).isoformat(),"source_rows":rows,
          "action":"ALL_DUPLICATES_EXCLUDED; ANY_EVALUATED_WINDOW_USING_THIS_HOUR_HELD"})
    first_year=(datetime(year,1,1,tzinfo=epoch.tzinfo)-epoch).days*24
    for t in range(1,7):
        treatment="Tmnt"+str(t);c=cells(maize,treatment);profiles={}
        for r in range(5,180):
            if value(c,"N"+str(r))!=1050 or value(c,"A"+str(r)) is None:continue
            observed=observed_profile(c,r,measured)
            if observed is not None:profiles[r]=observed
        for a,(initial,storage) in profiles.items():
            for b,(target,_) in profiles.items():
                if not 1<=b-a<=3:continue
                doy0=int(value(c,"A"+str(a)));doy1=int(value(c,"A"+str(b)))
                if doy1-doy0!=b-a:rejected["DATE_GAP"]+=1;continue
                if any(value(c,"N"+str(r))!=1050 for r in range(a,b+1)):
                    rejected["PROFILE_DEPTH_NOT_FIXED"]+=1;continue
                if any((value(c,"C"+str(r)) or Decimal(0))!=0 for r in range(a,b+1)):
                    rejected["RECORDED_IRRIGATION_IN_EVALUATED_INTERVAL"]+=1;continue
                deficit=value(c,"AD"+str(a))
                if deficit is None:rejected["INITIAL_FC_SOURCE_MISSING"]+=1;continue
                fc=(storage+deficit)/1050
                if not Decimal(0)<fc<Decimal("0.4") or not 0<=storage<=420:
                    rejected["HYDRAULIC_ASSUMPTION_INCOMPATIBLE"]+=1;continue
                prospective=[]
                for anchor in (8,12,16):
                    start=first_year+(doy0-1)*24+anchor
                    forcing=[]
                    for k in range(1,73):
                        r=weather_by_hour.get(start+k)
                        if r is None:break
                        et=dec(weather["S"+str(r)]);rain=dec(weather["J"+str(r)])
                        if rain<0:break
                        mst=epoch+timedelta(hours=start+k)
                        forcing.append({"hour":k,"original_target_time_mst":mst.isoformat(),"weather_row":r,
                          "precip_cell":"J"+str(r),"etr_cell":"S"+str(r),"rain_raw":str(rain),"etr_raw":str(et),
                          "rain_mm":q(rain),"etr_nonnegative_mm":q(max(Decimal(0),et)),"etr_clipped":et<0})
                    if len(forcing)!=72:break
                    prospective.append({"year":year,"treatment":treatment,"nominal_measurement_hour_mst":anchor,
                      "source_doy_initial":doy0,"source_doy_target":doy1,"nominal_horizon_hours":24*(b-a),
                      "initial":initial,"target":target,"initial_deficit_cell":"AD"+str(a),"initial_deficit_raw":str(deficit),
                      "fc_fraction":q(fc),"pwp_fraction":q(fc/2),"forcing":forcing,
                      "daily_irrigation_cell_audit":[{"cell":"C"+str(r),"value":str(value(c,"C"+str(r))) if value(c,"C"+str(r)) is not None else None} for r in range(a,b+1)]})
                if len(prospective)!=3:rejected["WEATHER_72H_INCOMPLETE"]+=1;continue
                cases.extend(prospective);counts[(year,24*(b-a))]+=1;dates.add((year,doy1))
assert len(cases)==63 and len(dates)==8, (len(cases),len(dates),rejected)
manifest={"schema_version":"PV03_LIRF_2009_2011_NOMINAL_MULTI_HORIZON_CONDITIONAL_INPUT_V1","source_doi":receipt["source_doi"],
 "source_hashes":expected,"acquired_at_utc":receipt["acquired_at_utc"],"cases":cases,
 "nominal_pairs_by_year_horizon":[{"year":y,"hours":h,"n":n} for (y,h),n in sorted(counts.items())],
 "distinct_validation_dates":[{"year":y,"doy":d} for y,d in sorted(dates)],"exclusions":dict(rejected),"ambiguous_weather_hours":ambiguous_weather_hours,
 "assumptions":{"root_depth_mm":1050,"root_depth_basis":"source estimate fixed 0–105 cm; four replication treatment means near drip row",
 "fc_basis":"initial measured deficit plus initial measured storage; retrospective FC; no target tuning",
 "pwp_basis":"half FC assumption per source methodology","saturation_fraction":0.40,"kc_tall_reference":0.75,
 "kc_basis":"fixed research sensitivity assumption, no use of source Kcb tuned to observed SWC",
 "runoff_fraction":0.10,"drainage_coefficient_per_hour":0.20,"uncertainty":"positive research assumptions not calibrated",
 "irrigation_basis":"no recorded irrigation on any date spanning initial to target; blank interpreted as no recorded irrigation; no truth claim for forecast beyond evaluated horizon",
 "forcing":"known historical GLY04 station rain and tall-reference ETr, paired tall-reference coefficient; negative ETr clipped to zero, raw values retained",
 "time":"nominal same-hour MST 08/12/16; exact sampling clocks unknown; as-of forecast absent",
 "independence":"held-out target measured cells only; overlapping intervals and treatment means are correlated; 3 anchors are sensitivity, not 3 samples; no inferential independence claim"}}
Path("acceptance-output").mkdir(exist_ok=True)
Path("acceptance-output/PV03_LIRF_MULTI_YEAR_INPUT.json").write_text(json.dumps(manifest,indent=2)+"\n")
print(json.dumps({"status":"PASS_LIRF_MULTI_YEAR_MEASURED_INPUT_EXTRACTION","cases":len(cases),"nominal_pairs":len(cases)//3,"dates":len(dates),"counts":manifest["nominal_pairs_by_year_horizon"]}))
