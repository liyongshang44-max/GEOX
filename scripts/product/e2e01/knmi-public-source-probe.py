"""Bounded KNMI official Open Data sample, public reference only; no field coordinates.
Not a production poller. Do not log credentials or presigned URLs.
"""
import base64, hashlib, json, os, re, tempfile, urllib.request, urllib.parse
from datetime import datetime, timezone
import netCDF4
import numpy as np

BASE="https://api.dataplatform.knmi.nl/open-data/v1/datasets/"
DOC="https://developer.dataplatform.knmi.nl/open-data-api"
DATASETS=("daily-in-situ-meteorological-observations","uwcw-ha-det-nl-s1")
LIMIT=64*1024*1024

def get(url,key=None,limit=2*1024*1024):
    u=urllib.parse.urlsplit(url)
    if u.scheme!="https" or not u.hostname or u.username or u.password:
        raise RuntimeError("UNSAFE_SOURCE_URL")
    req=urllib.request.Request(url,headers={"Authorization":key} if key else {})
    # The authorization header is never sent to a download host.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            raise RuntimeError("UNEXPECTED_REDIRECT")
    with urllib.request.build_opener(NoRedirect).open(req,timeout=60) as r:
        b=r.read(limit+1)
        if len(b)>limit: raise RuntimeError("SOURCE_SIZE_LIMIT")
        return b

def public_key():
    text=get(DOC).decode("utf-8")
    candidates=[]
    for s in set(re.findall(r"eyJ[A-Za-z0-9_-]{60,400}",text)):
        try:
            d=json.loads(base64.urlsafe_b64decode(s+"="*((-len(s))%4)))
            if set(d)=={"org","id","h"} and d["h"]=="murmur128": candidates.append(s)
        except (ValueError,TypeError): pass
    if len(candidates)!=1: raise RuntimeError("PUBLIC_KEY_NOT_ESTABLISHED")
    return candidates[0]

def safe(v):
    if np.ma.is_masked(v): return None
    if isinstance(v,np.generic): v=v.item()
    if isinstance(v,bytes): return v.decode("utf-8",errors="replace")
    if isinstance(v,float) and not np.isfinite(v): return None
    if isinstance(v,(int,float,str,bool)) or v is None: return v
    return str(v)

def info(ds):
    return {n:{"dims":list(v.dimensions),"shape":list(v.shape),"units":str(getattr(v,"units","")),"standard_name":str(getattr(v,"standard_name","")),"long_name":str(getattr(v,"long_name",""))} for n,v in ds.variables.items()}

def inspect_bytes(data,dataset,name):
    digest=hashlib.sha256(data).hexdigest()
    with tempfile.NamedTemporaryFile(suffix=".nc") as f:
        f.write(data);f.flush()
        with netCDF4.Dataset(f.name) as ds:
            variables=info(ds)
            print("KNMI_NATIVE_FILE="+json.dumps({"dataset":dataset,"version":"1.0","filename":name,"sha256":digest,"bytes":len(data),"variables":variables,"attrs":{k:safe(ds.getncattr(k)) for k in ("title","institution","source","time_coverage_start","time_coverage_end","license") if k in ds.ncattrs()}},ensure_ascii=False))
            # Exact public station lookup if a one-dimensional numeric station coordinate exists.
            # Do not guess a station from array order; report actual native metadata otherwise.
            if dataset==DATASETS[0]:
                for n,v in ds.variables.items():
                    if v.ndim!=1 or not re.search("station|wmo",n,re.I): continue
                    vals=v[:]
                    matches=[i for i,x in enumerate(vals) if str(safe(x)) in ("340","6340","06340","0-20000-0-06340")]
                    if len(matches)!=1: continue
                    dim=v.dimensions[0]; i=matches[0]; result={}
                    for k in ("TG","TN","TX","RH","latitude","longitude","lat","lon","time"):
                        if k not in ds.variables: continue
                        x=ds.variables[k]
                        idx=tuple(i if d==dim else slice(0,min(3,x.shape[j])) for j,d in enumerate(x.dimensions))
                        a=np.ma.asarray(x[idx])
                        result[k]={"units":str(getattr(x,"units","")),"values":[safe(z) for z in a.flatten()]}
                    print("KNMI_PUBLIC_STATION_REFERENCE="+json.dumps({"station_coordinate":n,"station_value":safe(vals[i]),"data":result},ensure_ascii=False))
                    break
            else:
                # Inspect actual forecast reference/time/units; no point conversion until
                # native axes and accumulation semantics are established.
                result={}
                for n,v in ds.variables.items():
                    if v.ndim<=1 and re.search("time|forecast|latitude|longitude",n,re.I):
                        a=np.ma.asarray(v[:] if v.ndim==0 else v[:min(4,len(v))])
                        result[n]={"units":str(getattr(v,"units","")),"values":[safe(x) for x in a.flatten()]}
                print("KNMI_FORECAST_COORDINATE_SAMPLE="+json.dumps(result,ensure_ascii=False))
    return digest

def run():
    key=public_key()
    for dataset in DATASETS:
        base=BASE+dataset+"/versions/1.0/files"
        listing=json.loads(get(base+"?maxKeys=20&sorting=desc&orderBy=lastModified",key))
        files=listing.get("files",[])
        names=[x.get("filename") for x in files]
        print("KNMI_NATIVE_LIST="+json.dumps({"dataset":dataset,"files":names}))
        candidates=[x for x in files if isinstance(x.get("filename"),str) and re.fullmatch(r"[A-Za-z0-9_.-]+\.nc",x["filename"]) and isinstance(x.get("size"),int) and 0<x["size"]<=LIMIT]
        if not candidates:
            # Official API may omit size. Never guess or exceed a bounded download.
            raise RuntimeError("BOUNDED_NETCDF_FILE_NOT_ESTABLISHED_"+dataset)
        chosen=candidates[0]
        if dataset==DATASETS[1]:
            preferred=[x for x in candidates if re.search("temperature|precipitation|(?:^|[_-])t2m(?:[_-]|\\.)",x["filename"],re.I)]
            if preferred: chosen=preferred[0]
        name=chosen["filename"]
        receipt=json.loads(get(base+"/"+urllib.parse.quote(name,safe="")+"/url",key))
        url=receipt.get("temporaryDownloadUrl")
        if not isinstance(url,str): raise RuntimeError("DOWNLOAD_URL_MISSING")
        data=get(url,limit=LIMIT)
        if len(data)!=chosen["size"]: raise RuntimeError("NATIVE_FILE_SIZE_MISMATCH")
        inspect_bytes(data,dataset,name)
    print("KNMI_PUBLIC_SOURCE_BYTES_AND_SCHEMA=PASS / NOT_CUSTOMER_DATA")

if __name__=="__main__":
    try: run()
    except Exception as e:
        # Network exception text can contain a signed download URL: never print it.
        print("KNMI_PUBLIC_SOURCE_PROBE_FAILED="+type(e).__name__)
        if isinstance(e,RuntimeError) and re.fullmatch("[A-Z0-9_-]+",str(e),re.I): print("REASON="+str(e))
        raise SystemExit(1)
