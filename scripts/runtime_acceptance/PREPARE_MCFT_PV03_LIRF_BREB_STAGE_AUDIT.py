# Bind last non-formula biological observation strictly before each nominal start.
import json,hashlib
from pathlib import Path
import openpyxl
out=Path("acceptance-output")
raw=(out/"PV03_LIRF_BREB_INPUT.json").read_bytes()
assert hashlib.sha256(raw).hexdigest()=="319c2d1e0d44f1d21de84ca65ba6a8c192dc3b7a267cad82b941d864094fb175"
m=json.loads(raw);rows=[]
for c in m["cases"]:
    year=c["year"];name=f"LIRF_Maize_{year}.xlsx"
    p=Path("lirf-source" if year==2008 else "lirf-years")/name
    sha=hashlib.sha256(p.read_bytes()).hexdigest()
    assert sha==m["source_hashes"][name]
    w=openpyxl.load_workbook(p,data_only=False);s=w["Tmnt1"]
    assert s["M3"].value=="Growth" and s["M4"].value=="Stage"
    i=c["initial"]["row"]
    j=next(j for j in range(i,4,-1) if s.cell(j,13).data_type=="s" and s.cell(j,13).value)
    assert s.cell(j,1).value<=c["source_doy_initial"]
    rows.append({"start":c["calendar_start_mst"],"file":name,"sha256":sha,"sheet":"Tmnt1","cell":s.cell(j,13).coordinate,"doy":s.cell(j,1).value,"stage":s.cell(j,13).value,"age_calendar_days_at_nominal_start":c["source_doy_initial"]+1-s.cell(j,1).value,"authority":"LAST_OBSERVATION_ONLY"})
    w.close()
assert [(r["cell"],r["stage"]) for r in rows]==[("M106","R2"),("M135","R4/R5"),("M104","R3"),("M104","R3"),("M104","R3")]
(out/"PV03_LIRF_BREB_STAGE_AUDIT.json").write_text(json.dumps({"cases":rows},indent=2)+"\n")
print(json.dumps({"status":"PASS_LAST_OBSERVED_STAGE_SOURCE_AUDIT","cases":rows}))
