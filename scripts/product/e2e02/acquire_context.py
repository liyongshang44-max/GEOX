"""E2E02 read-only public source acquisition. No customer DB writes or scientific promotion."""
import datetime as dt
import hashlib
import json
import math
import pathlib
import re
import sys
import urllib.parse
import urllib.request

PDOK_ID = "25281db9-db71-5965-94f3-e591ada7c278"
PDOK_URL = "https://api.pdok.nl/rvo/gewaspercelen/ogc/v1/collections/brpgewas/items/" + PDOK_ID
PDOK_SHA = "c0c90cffb60894fef08f2a72d0980f267736a2fc45686c46bda319ca76c5e133"
KNMI_URL = "https://www.daggegevens.knmi.nl/klimatologie/daggegevens"
VARIABLES = ("TG", "TN", "TX", "RH")
START, END = dt.date(2016,1,1), dt.date(2025,12,31)
LIMIT = 8 * 1024 * 1024

def sha(b):
    return hashlib.sha256(b).hexdigest()

def fetch(url, body=None, accept="*/*"):
    headers = {"Accept": accept, "User-Agent": "GEOX-E2E02-public-source/1.0"}
    payload = None
    if body is not None:
        payload = urllib.parse.urlencode(body).encode("ascii")
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    req = urllib.request.Request(url, data=payload, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as res:
        if res.status != 200 or urllib.parse.urlsplit(res.geturl()).hostname != urllib.parse.urlsplit(url).hostname:
            raise ValueError("SOURCE_RESPONSE_NOT_EXACT_PROVIDER")
        b = res.read(LIMIT + 1)
    if not b or len(b) > LIMIT:
        raise ValueError("SOURCE_BYTES_LIMIT")
    return b

def exact_field(raw):
    if sha(raw) != PDOK_SHA:
        raise ValueError("PDOK_ORIGINAL_SOURCE_SHA_CHANGED")
    f = json.loads(raw)
    if f.get("type") != "Feature" or str(f.get("id")) != PDOK_ID:
        raise ValueError("PDOK_FEATURE_ID_MISMATCH")
    g = f.get("geometry")
    if not isinstance(g,dict) or g.get("type") != "Polygon" or len(g.get("coordinates",[])) != 1:
        raise ValueError("PDOK_POLYGON_UNSUPPORTED")
    ring = g["coordinates"][0]
    if len(ring) < 4 or ring[0] != ring[-1] or any(len(p)!=2 or not all(isinstance(n,(int,float)) and math.isfinite(n) for n in p) or not (-180<=p[0]<=180 and -90<=p[1]<=90) for p in ring):
        raise ValueError("PDOK_RING_INVALID")
    # Translate before shoelace to avoid precision cancellation for small fields.
    x0,y0=ring[0]
    points=[(x-x0,y-y0) for x,y in ring]
    cross=[x*v-u*y for (x,y),(u,v) in zip(points,points[1:])]
    area2=sum(cross)
    if abs(area2)<1e-15:
        raise ValueError("PDOK_POLYGON_DEGENERATE")
    lon=x0+sum((p[0]+q[0])*a for p,q,a in zip(points,points[1:],cross))/(3*area2)
    lat=y0+sum((p[1]+q[1])*a for p,q,a in zip(points,points[1:],cross))/(3*area2)
    return g, [lon,lat]

def distance_km(a,b):
    lon1,lat1,lon2,lat2=map(math.radians,(*a,*b))
    t=math.sin((lat2-lat1)/2)**2+math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return 6371.0088*2*math.asin(math.sqrt(min(1,max(0,t))))

def parse_knmi(raw):
    stations, rows, header = {}, {}, None
    for line in raw.decode("utf-8-sig",errors="strict").splitlines():
        s=line.strip()
        if not s:
            continue
        if s.startswith("#"):
            m=re.fullmatch(r"#\s*(\d{3}):?\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(.+)",s)
            if m:
                sid,lon,lat,alt,name=m.groups()
                if sid in stations: raise ValueError("DUPLICATE_STATION")
                stations[sid]={"station_id":sid,"longitude":float(lon),"latitude":float(lat),"altitude_m":float(alt),"name":name.strip()}
                continue
            fields=[v.strip() for v in s[1:].split(",")]
            if fields[:2]==["STN","YYYYMMDD"]:
                if header is not None or len(fields)!=6 or set(fields[2:])!=set(VARIABLES):
                    raise ValueError("KNMI_HEADER_INVALID")
                header=fields
            continue
        if not header: raise ValueError("KNMI_MISSING_HEADER")
        parts=[v.strip() for v in s.split(",")]
        if len(parts)!=len(header): raise ValueError("KNMI_ROW_SHAPE")
        record=dict(zip(header,parts))
        sid=record["STN"]
        day=dt.datetime.strptime(record["YYYYMMDD"],"%Y%m%d").date().isoformat()
        if not re.fullmatch(r"\d{3}",sid): raise ValueError("KNMI_ROW_STATION_ID:"+sid)
        if (sid,day) in rows: raise ValueError("KNMI_DUPLICATE_STATION_DAY:"+sid+":"+day)
        values={}
        for v in VARIABLES:
            z=record[v]
            if z=="": values[v]=None; continue
            if not re.fullmatch(r"-?\d+",z): raise ValueError("KNMI_VALUE_ENCODING")
            n=int(z)
            if v=="RH" and n < -1: raise ValueError("KNMI_PRECIP_RANGE")
            if v!="RH" and not -500<=n<=600: raise ValueError("KNMI_TEMP_RANGE")
            values[v]=n
        if values["TN"] is not None and values["TX"] is not None and values["TN"]>values["TX"]: raise ValueError("KNMI_TEMP_ORDER")
        rows[(sid,day)]=values
    if not header or not stations or not rows:
        print("KNMI_PUBLIC_HEADER_DIAGNOSTIC",json.dumps({"parsed_header":header,"station_count":len(stations),"row_count":len(rows),"first_lines":raw.decode("utf-8-sig",errors="replace").splitlines()[:55]}))
        raise ValueError("KNMI_EMPTY")
    return stations,rows

def summary(rows,sid,start,end):
    all_days=[(start+dt.timedelta(days=i)).isoformat() for i in range((end-start).days+1)]
    present={day:v for (station,day),v in rows.items() if station==sid}
    if set(present)-set(all_days): raise ValueError("KNMI_UNEXPECTED_DATE")
    return {"expected_days":len(all_days),"received_days":len(present),"missing_days":len(set(all_days)-set(present)),
            "missing_by_variable":{v:sum(day not in present or present[day][v] is None for day in all_days) for v in VARIABLES},
            "observed_air_frost_days_TN_below_0C":sum(v["TN"] is not None and v["TN"]<0 for v in present.values()),
            "trace_precip_days":sum(v["RH"]==-1 for v in present.values()),
            "trace_precipitation_semantics":"RH=-1 means <0.05 mm; not zero or negative precipitation",
            "representativeness":"NOT_ESTABLISHED","future_weather_prediction":False}

def run(out):
    out.mkdir(parents=True,exist_ok=True)
    receipt={"status":"HOLD","field_id":"field_geox_e2e01_001","pdok_id":PDOK_ID,"source_sha256":PDOK_SHA,
             "period":[START.isoformat(),END.isoformat()],"scientific_qualification":"NOT_ESTABLISHED","customer_data_written":False,
             "provider_lifecycle":"legacy KNMI daily script API announced end-2026; not a long-term provider choice"}
    try:
        raw=fetch(PDOK_URL,accept="application/geo+json")
        (out/"PDOK-ORIGINAL.geojson").write_bytes(raw)
        receipt["observed_pdok_sha256"]=sha(raw)
        geom,point=exact_field(raw)
        (out/"POLYGON.json").write_text(json.dumps(geom,separators=(",",":")))
        receipt["field_centroid_lon_lat"]=point
        params={"stns":"ALL","vars":":".join(VARIABLES),"start":"20250701","end":"20250701"}
        meta=fetch(KNMI_URL,params)
        (out/"KNMI-STATIONS.csv").write_bytes(meta)
        stations,rows=parse_knmi(meta)
        receipt["unlocated_station_ids"]=sorted({sid for sid,_ in rows}-set(stations))
        # A station row without coordinate metadata is not a spatial candidate.
        usable={sid:s for sid,s in stations.items() if (sid,"2025-07-01") in rows and all(rows[(sid,"2025-07-01")][v] is not None for v in VARIABLES)}
        if len(usable)<3: raise ValueError("KNMI_STATION_CANDIDATES_INSUFFICIENT")
        nearest=sorted((dict(s,distance_km=distance_km(point,[s["longitude"],s["latitude"]])) for s in usable.values()),key=lambda s:(s["distance_km"],s["station_id"]))[:3]
        receipt["station_metadata_sha256"]=sha(meta)
        receipt["candidate_selection"]="three nearest available stations by WGS84 centroid great-circle distance; no transfer claim"
        receipt["candidates"]=nearest
        for station in nearest:
            sid=station["station_id"]
            params={"stns":sid,"vars":":".join(VARIABLES),"start":START.strftime("%Y%m%d"),"end":END.strftime("%Y%m%d")}
            b=fetch(KNMI_URL,params)
            path="KNMI-"+sid+".csv"
            (out/path).write_bytes(b)
            ss,rr=parse_knmi(b)
            if set(s for s,_ in rr)!={sid} or sid not in ss or ss[sid]!=stations[sid]: raise ValueError("KNMI_STATION_METADATA_CHANGED")
            station.update(summary(rr,sid,START,END),source_url=KNMI_URL,request=params,source_file=path,raw_sha256=sha(b),byte_length=len(b))
        receipt["status"]="PASS_SOURCE_SERIES_ONLY"
    except Exception as e:
        receipt["error"]=type(e).__name__+":"+str(e)[:240]
    (out/"RECEIPT.json").write_text(json.dumps(receipt,indent=2))
    print(json.dumps(receipt,indent=2))
    return 0 if receipt["status"]=="PASS_SOURCE_SERIES_ONLY" else 1

if __name__=="__main__":
    sys.exit(run(pathlib.Path(sys.argv[1])))
