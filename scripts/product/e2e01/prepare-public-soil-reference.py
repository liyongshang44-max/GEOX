"""One bounded public BRO map lookup. No customer data, DB writes, or field-soil promotion."""
import hashlib
import json
import pathlib
import sys
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

BASE = "https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0"
LON, LAT = 4.377915, 51.496296
LIMIT = 2_000_000

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(NoRedirect())
def sha(b): return hashlib.sha256(b).hexdigest()
def read(params):
    url = BASE + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent":"GEOX-R1-public-reference/1.0"})
    with opener.open(req, timeout=30) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError("SOURCE_HTTP")
        b = response.read(LIMIT + 1)
        if not 0 < len(b) <= LIMIT:
            raise ValueError("SOURCE_SIZE")
        return url, b, response.headers.get("Content-Type", "")

def main():
    dest = pathlib.Path(sys.argv[1])
    dest.mkdir(parents=False, exist_ok=False)
    cap_url, cap, cap_type = read(dict(SERVICE="WMS", VERSION="1.3.0", REQUEST="GetCapabilities"))
    (dest/"CAPABILITIES.xml").write_bytes(cap)
    root = ET.fromstring(cap)
    if root.tag.split("}")[-1] != "WMS_Capabilities" or root.get("version") != "1.3.0":
        raise ValueError("WMS_CAPABILITIES")
    ns = {"w":"http://www.opengis.net/wms"}
    advertised = [{"name":x.findtext("w:Name",namespaces=ns),"title":x.findtext("w:Title",namespaces=ns),"queryable":x.get("queryable")} for x in root.findall(".//w:Layer",ns)]
    print("BRO_ADVERTISED_LAYERS="+json.dumps(advertised,ensure_ascii=True)[:12000])
    layers = [x for x in root.findall(".//w:Layer",ns) if x.findtext("w:Name",namespaces=ns) == "soilarea"]
    if len(layers) != 1:
        raise ValueError("BRO_SOILAREA_NOT_UNIQUE")
    layer = layers[0]
    if layer.findtext("w:Title",namespaces=ns) not in ("Bodemvlakken","Soil areas","Soil Areas"):
        raise ValueError("BRO_SOILAREA_TITLE_MISMATCH")
    layer_name = layer.findtext("w:Name",namespaces=ns)
    if layer.get("queryable") != "1":
        raise ValueError("BRO_SOILAREA_NOT_QUERYABLE")
    parents = {child:parent for parent in root.iter() for child in parent}
    crs = set()
    node = layer
    while node is not None:
        crs.update(x.text for x in node.findall("w:CRS",ns))
        node = parents.get(node)
    if "CRS:84" in crs:
        coord = "CRS:84"
        bbox = [LON-.005,LAT-.005,LON+.005,LAT+.005]
    elif "EPSG:4326" in crs:
        coord = "EPSG:4326"
        bbox = [LAT-.005,LON-.005,LAT+.005,LON+.005]
    else:
        raise ValueError("WMS_GEOGRAPHIC_CRS_NOT_ADVERTISED")
    formats = [x.text for x in root.findall(".//w:GetFeatureInfo/w:Format",ns)]
    print("BRO_ADVERTISED_INFO_FORMATS="+json.dumps(formats))
    fmt = next((x for x in ("application/json","application/geo+json","text/plain","application/vnd.ogc.gml","text/xml","application/xml","text/html") if x in formats),None)
    if not fmt:
        raise ValueError("WMS_INFO_FORMAT_NOT_ADVERTISED")
    info_url, data, content_type = read(dict(SERVICE="WMS",VERSION="1.3.0",REQUEST="GetFeatureInfo",LAYERS=layer_name,QUERY_LAYERS=layer_name,STYLES="",CRS=coord,BBOX=",".join(f"{x:.6f}" for x in bbox),WIDTH=101,HEIGHT=101,I=50,J=50,FORMAT="image/png",INFO_FORMAT=fmt,FEATURE_COUNT=5))
    (dest/"FEATURE-INFO.original").write_bytes(data)
    if b"ServiceException" in data or b"ExceptionReport" in data:
        raise ValueError("WMS_SERVICE_EXCEPTION")
    receipt = dict(source="BRO Bodemkaart SGM / TNO / PDOK",license="CC BY 4.0",source_url=info_url,capabilities_url=cap_url,capabilities_sha256=sha(cap),raw_sha256=sha(data),content_type=content_type,advertised_format=fmt,query_point={"longitude":LON,"latitude":LAT},layer=layer_name,spatial_support="PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE",retrieved_at=datetime.now(timezone.utc).isoformat(),field_measurement=False,scientific_qualification="NOT_ESTABLISHED",action_authority=False)
    (dest/"SOURCE-RECEIPT.json").write_text(json.dumps(receipt,indent=2),encoding="utf-8")
    print("BRO_MAP_RESPONSE_RETAINED="+json.dumps(receipt,separators=(",",":")))
    # Print only scalar attributes from a structured response; no inferred soil values.
    if fmt in ("application/json","application/geo+json"):
        parsed=json.loads(data)
        features=parsed.get("features")
        if not isinstance(features,list) or not 1 <= len(features) <= 5:
            raise ValueError("BRO_FEATURE_COUNT")
        for f in features:
            props=f.get("properties")
            if not isinstance(props,dict): raise ValueError("BRO_FEATURE_PROPERTIES")
            print("BRO_MAP_SOURCE_ATTRIBUTES="+json.dumps({k:v for k,v in props.items() if v is None or isinstance(v,(str,int,float,bool))},ensure_ascii=True)[:12000])
    else:
        print("BRO_MAP_RESPONSE_FORMAT_REQUIRES_NATIVE_ATTRIBUTE_REVIEW="+fmt)
    print("BRO_PUBLIC_MAP_POINT_RESPONSE=RETAINED_NOT_FIELD_MEASUREMENT")

if __name__=="__main__":
    main()
