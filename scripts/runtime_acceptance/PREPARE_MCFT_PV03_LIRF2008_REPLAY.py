# Read exact original cached XLSX cells, never interpolate independent observations.
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from decimal import Decimal,ROUND_HALF_EVEN
from datetime import datetime,timedelta,timezone
import hashlib,json,posixpath
P=Path("lirf-source")
expected={"LIRF_Maize_2008.xlsx":"c892a002d1ece2b96a3c5f6c577edd402f646c50483d9d131566a42fad238add",
"LIRF_Weather_2008.xlsx":"8b9a40b068c5ca60d7652c3f36caf794c481064df4b245844c0fdfdbbd91641b",
"LIRF_Soils.xlsx":"c6ff157bd85648b20c9dc853b48799db56dbca4b9c94bfb7c8b1a7123151ee18",
"DataDictionary_r1.xlsx":"eb971a756bc09220fb98521e30ed28eb92c7e2dd0b12931f6273914bec81d8c1",
"LIRF_Methodology_r1.pdf":"1f1b7fbbb2098992bf7ea589c3801786f6ef6b160ce0fcfb70599eaf159d915a"}
for f,s in expected.items():assert hashlib.sha256((P/f).read_bytes()).hexdigest()==s,f
receipt=json.loads((P/"SOURCE_RECEIPT.json").read_text());assert receipt["status"]=="PASS_PUBLIC_SOURCE_BYTES_ACQUIRED"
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
with ZipFile(P/"LIRF_Maize_2008.xlsx") as z:
    styles=ET.fromstring(z.read("xl/styles.xml")).find("x:cellXfs",ns)
    measured_styles={str(i) for i,x in enumerate(styles) if x.attrib.get("fillId")=="4"}
# Orange fill in the source Data Descriptions identifies field-measured cells.
def observed_profile(c,row):
    vals=[c[x+str(row)] for x in "EFGH"]
    assert all(x["formula"] is None and x["style"] in measured_styles for x in vals)
    assert all(Decimal(0)<=dec(x)<=Decimal(100) for x in vals)
    mm=sum(dec(x)*d/100 for x,d in zip(vals,[150,300,300,300]))
    return {"row":row,"layer_pct_raw":[x["value"] for x in vals],"cells":[x+str(row) for x in "EFGH"],"styles":[x["style"] for x in vals],"storage_mm":q(mm)},mm
weather=cells("LIRF_Weather_2008.xlsx","Hourly")
# Local Mountain Standard Time is fixed UTC-07; the serial is end-of-hour.
# Measurement dates are known, measurement clock hour is not in the workbook.
# Use three explicit equal local-hour anchors as timing sensitivity; do not
# multiply sample count by these three assumptions.
cases=[]
for treatment in ("Tmnt1","Tmnt2","Tmnt3","Tmnt4","Tmnt5","Tmnt6"):
    c=cells("LIRF_Maize_2008.xlsx",treatment)
    assert dec(c["A127"])==253 and dec(c["A129"])==255
    assert dec(c["N127"])==dec(c["N129"])==1050
    assert all("C"+str(r) not in c or dec(c["C"+str(r)])==0 for r in (127,129,130))
    applied=dec(c["C128"])
    assert applied>=0 and c["C128"]["formula"] is None
    a,initial=observed_profile(c,127);b,target=observed_profile(c,129)
    # FC recovered from INITIAL measured SWD and storage (retrospective source
    # field capacity; not a prospectively calibrated parameter).
    deficit=dec(c["AD127"]);fc=(initial+deficit)/1050
    for anchor in (8,12,16):
        first=Decimal(39700)+Decimal(anchor)/24
        forcing=[]
        for row in range(6053,6161):
            serial=dec(weather["A"+str(row)])
            if not (serial>first+Decimal("0.000001") and serial<=first+3+Decimal("0.000001")):continue
            hour=round((serial-first)*24)
            et=dec(weather["S"+str(row)]);rain=dec(weather["J"+str(row)])
            assert rain>=0
            mst=datetime(1899,12,30,tzinfo=timezone(timedelta(hours=-7)))+timedelta(hours=round(serial*24))
            forcing.append({"hour":hour,"original_target_time_mst":mst.isoformat(),"weather_row":row,"precip_cell":"J"+str(row),"etr_cell":"S"+str(row),
              "rain_raw":str(rain),"etr_raw":str(et),"rain_mm":q(rain),"etr_nonnegative_mm":q(max(Decimal(0),et)),"etr_clipped":et<0})
        assert [x["hour"] for x in forcing]==list(range(1,73))
        cases.append({"treatment":treatment,"nominal_measurement_hour_mst":anchor,"source_doy_initial":253,"source_doy_target":255,
          "initial":a,"target":b,"initial_deficit_cell":"AD127","initial_deficit_raw":str(deficit),"fc_fraction":q(fc),
          "irrigation_daily_cell":"C128","irrigation_doy":254,"irrigation_applied_mm_raw":str(applied),"assumed_effective_mm":q(applied),
          "assumed_application_offset_hours":24+12-anchor,
          "pwp_fraction":q(fc/2),"forcing":forcing})
manifest={"schema_version":"PV03_LIRF2008_NOMINAL_TWO_DAY_CONDITIONAL_INPUT_V2","source_doi":receipt["source_doi"],
 "source_hashes":expected,"acquired_at_utc":receipt["acquired_at_utc"],"cases":cases,
 "assumptions":{"root_depth_mm":1050,"root_depth_basis":"source estimate, not measured; fixed 0-105 cm profile; four replication means near drip row",
 "fc_basis":"initial profile plus source measured SWD, retrospective field FC",
 "pwp_basis":"half FC per published source methodology (assumption)",
 "saturation_fraction":0.40,"kc_tall_reference":0.75,"kc_basis":"independent fixed sensitivity assumption; do not use source Kcb adjusted to measured SWC",
 "runoff_fraction":0.10,"drainage_coefficient_per_hour":0.20,"uncertainty":"controlled positive assumptions, not calibrated",
 "irrigation_basis":"C128 measured daily applied amount for DOY254; zero or blank outside that day. Actual subdaily time and root-zone effective fraction unknown. Fixed noon MST event and 100% effective fraction are explicit research sensitivity assumptions, not verified executed irrigation.",
 "forcing":"known historical hourly GLY04 rain and tall-reference ETr; use ETr paired with tall-reference coefficient, clip negative ETr to zero and retain raw signed values",
 "time":"nominal same-hour MST anchors 08/12/16; exact sample clock unavailable; no interpolated truth; no as-of forecast",
 "independence":"target E129:H129 withheld from model; retrospective FC provenance and treatment means limit inference; no parameter fit to target"}}
Path("acceptance-output").mkdir(exist_ok=True)
Path("acceptance-output/PV03_LIRF2008_INPUT.json").write_text(json.dumps(manifest,indent=2)+"\n")
print(json.dumps({"status":"PASS_LIRF2008_SOURCE_INPUT_EXTRACTION","cases":len(cases),"distinct_treatments":6,"independent_nominal_dates":2}))
