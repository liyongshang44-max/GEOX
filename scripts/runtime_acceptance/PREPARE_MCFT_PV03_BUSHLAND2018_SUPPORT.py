# Native parameter candidate input and independent observation inventory.
# No sub-hour clock rounding, no interpolation, no root-zone equivalence promotion.
import hashlib,json,pathlib,datetime,itertools,collections
from decimal import Decimal,ROUND_HALF_UP
import openpyxl
p=pathlib.Path("bushland")
r=json.loads((p/"SOURCE_RECEIPT.json").read_text())
assert r["status"]=="PASS_BUSHLAND_ORIGINAL_BYTES"
expected={
 "Bushland_TX_soil_properties.xlsx":"3770155f5ac604131b210c622b7bd8e3af72105526af3bfbb1ffa15bc076e34e",
 "2018_East_Maize_Soil-water.xlsx":"98f918004460c4cebc2622c63f72526bcaa5fad041410d52e8dd3250c92dba88",
 "2018_East_Maize_Lys_ClimDat.xlsx":"479a164106831c7500b6b3c9817f37142bcf4b10085a85492db486b4490f3fe7",
 "2018_15-min_weather_SWMRU_CPRL_1.xlsx":"c718bc7ddf7092d0abaaad4029bed2b6a0fcfd5c3ad0c1d7687c84ccdf5d229c",
 "Bushland_conventions.xlsx":"eb0ace111da3bb2bf7d8b43a5ebfacbf3f2a33beda463b14764ec4a08d498515"}
for n,h in expected.items():assert hashlib.sha256((p/n).read_bytes()).hexdigest()==h,n
def q(v):return str(Decimal(str(v)).quantize(Decimal("0.000001"),rounding=ROUND_HALF_UP))
w=openpyxl.load_workbook(p/"Bushland_TX_soil_properties.xlsx",read_only=True,data_only=True)
s=w["Bushland soil properties"];rows=list(s.values)
assert rows[0][1:3]==("Depth to top of layer in cm","Depth to bottom of layer in cm")
assert "33 kPa" in rows[0][6] and "1500 kPa" in rows[0][7] and "θs" in rows[0][17]
layers=[]
for i,x in enumerate(rows[1:],2):
    if x[0]!="Pullman":continue
    # B4/C4 are numeric text in the original workbook; preserve and parse, never repeat strings.
    top,bottom=Decimal(str(x[1])),Decimal(str(x[2]))
    assert 0<=top<bottom and 0<=x[7]<x[6]<x[17]<=1
    layers.append({"source_ref":f"research:usda:bushland:soil-properties:row{i}:B:C:G:H:R","source_sha256":"sha256:"+expected["Bushland_TX_soil_properties.xlsx"],"top_mm":q(top*10),"bottom_mm":q(bottom*10),"original_depth_cm":[str(x[1]),str(x[2])],"fc33":q(x[6]),"pwp1500":q(x[7]),"theta_s_model":q(x[17])})
assert len(layers)==13 and layers[-1]["bottom_mm"]=="2400.000000"
notes=list(w["Soil behavior"].values);w.close()
zone=datetime.timezone(datetime.timedelta(hours=-6))
w=openpyxl.load_workbook(p/"2018_East_Maize_Soil-water.xlsx",read_only=True,data_only=True)
s=w["2018 E Maize Soil VWC"];g=collections.defaultdict(dict);missing_clock=0
for i,x in enumerate(s.values,1):
    if x[0]!=2018 or not isinstance(x[6],(float,int)):continue
    if not isinstance(x[3],datetime.time):missing_clock+=1;continue
    assert 0<=x[6]<1 and x[2].timetuple().tm_yday==x[1]
    t=datetime.datetime.combine(x[2].date(),x[3],tzinfo=zone)
    k=(int(x[5]),t,str(x[7]))
    assert x[4] not in g[k]
    g[k][x[4]]={"row":i,"depth_cm":x[4],"raw_fraction":str(x[6]),"cells":[f"C{i}",f"D{i}",f"E{i}",f"F{i}",f"G{i}",f"H{i}"]}
w.close()
required=set(range(10,151,20))
profiles=[]
for (tube,t,loc),values in sorted(g.items()):
    if not required<=set(values):continue
    profiles.append({"tube":tube,"location":loc,"observed_at_cst":t.isoformat(),"observed_at_utc":t.astimezone(datetime.timezone.utc).isoformat(),"source_layers":[values[d] for d in sorted(required)],"vertical_mapping":"CENTER_DEPTHS_ONLY; NOT OBSERVED ROOT-ZONE INTEGRAL","root_zone_equivalence":False})
assert len(profiles)==312 and len({x["observed_at_cst"][:10] for x in profiles})==18
pairs={}
for h in (24,48,72):
    matches=[]
    for a,b in itertools.combinations(profiles,2):
        if a["tube"]!=b["tube"] or a["location"]!=b["location"]:continue
        delta=abs((datetime.datetime.fromisoformat(b["observed_at_cst"])-datetime.datetime.fromisoformat(a["observed_at_cst"])).total_seconds())
        if delta==h*3600:matches.append({"a":a["observed_at_utc"],"b":b["observed_at_utc"],"tube":a["tube"]})
    pairs[str(h)]=matches
assert all(not p for p in pairs.values())
manifest={"schema_version":"PV03_BUSHLAND2018_SITE_PRIOR_AND_CLOCKED_PROFILE_INPUT_V1","source_hashes":expected,"acquired_at_utc":r["acquired_at_utc"],"soil_layers":layers,"soil_behavior_notes":[list(x) for x in notes],"timestamped_profiles":profiles,"missing_clock_measurement_rows":missing_clock,"exact_same_tube_horizon_pairs":pairs,
 "scope_limits":["SITE_PRIOR_NOT_2018_TARGET_PLOT_MEASUREMENT","BIOLOGICAL_ROOT_DEPTH_UNKNOWN","NEUTRON_CENTER_DEPTH_NOT_DIRECT_LAYER_MEAN","NO_EXACT_24_48_72_HORIZON_PAIRS","LYSIMETER_RELATIVE_STORAGE_NOT_ABSOLUTE_ROOT_ZONE","SOURCE_INTRO_REQUESTS_AUTHOR_CONTACT_BEFORE_RESEARCH_PUBLICATION"]}
pathlib.Path("acceptance-output").mkdir(exist_ok=True)
pathlib.Path("acceptance-output/PV03_BUSHLAND2018_SUPPORT_INPUT.json").write_text(json.dumps(manifest,indent=2))
print(json.dumps({"status":"PASS_BUSHLAND_SITE_PRIOR_AND_TIMESTAMPED_PROFILE_EXTRACTION","layers":len(layers),"profiles":len(profiles),"dates":18,"exact_pairs":{k:len(v) for k,v in pairs.items()},"missing_clock_measurement_rows":missing_clock}))
