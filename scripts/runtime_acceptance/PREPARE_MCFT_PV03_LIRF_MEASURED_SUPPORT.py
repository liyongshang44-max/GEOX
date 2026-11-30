# Real measured pressure-plate samples, exact original bytes, no cross-site stitching.
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from decimal import Decimal,ROUND_HALF_UP,ROUND_HALF_EVEN
import hashlib,json,posixpath
P=Path("lirf-source")
expected="c6ff157bd85648b20c9dc853b48799db56dbca4b9c94bfb7c8b1a7123151ee18"
assert hashlib.sha256((P/"LIRF_Soils.xlsx").read_bytes()).hexdigest()==expected
receipt=json.loads((P/"SOURCE_RECEIPT.json").read_text())
assert receipt["status"]=="PASS_PUBLIC_SOURCE_BYTES_ACQUIRED"
assert next(x for x in receipt["files"] if x["file"]=="LIRF_Soils.xlsx")["sha256"]==expected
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

def norm(v):return str(v.quantize(Decimal("0.000001"),rounding=ROUND_HALF_UP))
with ZipFile(P/"LIRF_Soils.xlsx") as z:
    workbook=ET.fromstring(z.read("xl/workbook.xml"))
    sheet=next(s for s in workbook.findall("x:sheets/x:sheet",ns) if s.attrib["name"]=="Moisture Release")
    rid=sheet.attrib["{"+ns["r"]+"}id"]
    rel=next(r for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")) if r.attrib["Id"]==rid)
    path=rel.attrib["Target"];path=path.lstrip("/") if path.startswith("/") else posixpath.normpath(posixpath.join("xl",path))
    tree=ET.fromstring(z.read(path))
    shared=["".join(x.text or "" for x in s.findall(".//x:t",ns)) for s in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("x:si",ns)]
    plotids={c.attrib["r"]:shared[int(c.find("x:v",ns).text)] for c in tree.findall(".//x:sheetData/x:row/x:c",ns) if c.attrib.get("t")=="s" and c.find("x:v",ns) is not None}
c=cells("LIRF_Soils.xlsx","Moisture Release")
sites={}
for row in range(5,32):
    site=int(dec(c["A"+str(row)]));plot=plotids["B"+str(row)]
    lo=dec(c["C"+str(row)])*10;hi=dec(c["D"+str(row)])*10
    assert 0<=lo<hi
    samples={}
    for key,cols,mean_col in (("fc33",("P","W"),"AD"),("pwp1475",("S","Z"),"AG")):
        vals=[{"cell":col+str(row),"raw":c[col+str(row)]["value"]} for col in cols if col+str(row) in c]
        assert vals and all(c[x["cell"]]["formula"] is None and Decimal(0)<=Decimal(x["raw"])<=1 for x in vals)
        mean=sum(Decimal(x["raw"]) for x in vals)/len(vals)
        cached=dec(c[mean_col+str(row)])
        assert abs(mean-cached)<Decimal("0.000000001")
        samples[key]={"subsamples":vals,"cached_mean_cell":mean_col+str(row),"cached_mean_raw":c[mean_col+str(row)]["value"],"normalized_fraction":norm(mean)}
    assert Decimal(samples["fc33"]["normalized_fraction"])>Decimal(samples["pwp1475"]["normalized_fraction"])
    group=sites.setdefault(site,{"site_id":site,"plot_id":plot,"layers":[]})
    assert group["plot_id"]==plot
    group["layers"].append({"row":row,"top_mm":norm(lo),"bottom_mm":norm(hi),"depth_cells":["C"+str(row),"D"+str(row)],"samples":samples})
assert sum(len(x["layers"]) for x in sites.values())==27
for v in sites.values():v["layers"].sort(key=lambda l:Decimal(l["top_mm"]))
manifest={"schema_version":"PV03_LIRF_LAB_MEASURED_LAYER_SOURCE_V1","source_doi":receipt["source_doi"],"source_file":"LIRF_Soils.xlsx",
 "file_sha256":expected,"acquired_at_utc":receipt["acquired_at_utc"],"sites":list(sites.values()),
 "source_definition":{"sheet":"Moisture Release","measurement":"disturbed subsamples, volumetric SWC at 33 and 1475 kPa","data_description_rows":[23,24,25,29,30,31,32],
 "fc33":"pressure plate proxy, not field-measured FC","pwp1475":"pressure plate proxy, not exact measured biological wilting",
 "saturation":"not present; 3 kPa is not saturation","root_depth":"not measured","spatial":"single sampling site, no field-wide extrapolation",
 "time":"historical research transfer only; no prospective applicability claim","normalization":"mean of available original measured subsamples, six decimal half-up, raw and cached source values retained"}}
Path("acceptance-output").mkdir(exist_ok=True)
Path("acceptance-output/PV03_LIRF_MEASURED_SUPPORT_INPUT.json").write_text(json.dumps(manifest,indent=2)+"\n")
print(json.dumps({"status":"PASS_LIRF_MEASURED_LAB_SOURCE_CELLS","sites":len(sites),"layers":27}))
