"""Bounded public DOI acquisition. No credentials, no search for other datasets."""
import urllib.request as u, urllib.parse as p, urllib.error, json, hashlib, pathlib, re, zipfile, io, sys
from html.parser import HTMLParser
DOI="10.34731/1a9s-ax66"
OUT=pathlib.Path("selhausen-receipt");OUT.mkdir(exist_ok=True)
DATA=pathlib.Path("selhausen-data")
attempts=[]; metadata=[]; candidates=[]; rights=[]; files=[]
MAX=100*1024*1024
def allowed(url):
 a=p.urlsplit(url); host=a.hostname or ""
 return a.scheme=="https" and not a.username and not a.password and a.port in (None,443) and (host in ("doi.org","hdl.handle.net","api.datacite.org","doi.tereno.net","tereno.earth-data.de") or host.endswith((".tereno.net",".fz-juelich.de",".earth-data.de")))
class Redirect(u.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  if not allowed(newurl):raise ValueError("REDIRECT_HOST_NOT_ALLOWED")
  return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=u.build_opener(Redirect())
def get(url,limit=2*1024*1024,accept="application/json, application/xml, text/html, */*"):
 assert allowed(url)
 try:
  with opener.open(u.Request(url,headers={"User-Agent":"GEOX-research/1.0 public dataset acquisition","Accept":accept}),timeout=25) as res:
   b=res.read(limit+1)
   if len(b)>limit:raise ValueError("SIZE_LIMIT")
   final=res.geturl(); typ=res.headers.get("Content-Type",""); attempts.append({"url":url,"final":final,"http":res.status,"type":typ,"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest()})
   return b,final,typ
 except Exception as e:
  attempts.append({"url":url,"error":type(e).__name__,"detail":str(e)[:400]});return None,None,None
def visit(obj,base,key=""):
 if isinstance(obj,dict):
  for k,v in obj.items():
   if k.lower() in ("rightslist","rights","license","licence","licenseurl","rightsuri"):rights.append({"key":k,"value":v,"source":base})
   visit(v,base,k)
 elif isinstance(obj,list):
  for v in obj:visit(v,base,key)
 elif isinstance(obj,str) and (obj.startswith("https://") or obj.startswith("/")):
  url=p.urljoin(base,obj)
  if allowed(url) and (re.search(r"\.(zip|csv|xlsx|txt|pdf|r|py)(?:$|\?)",url,re.I) or key.lower() in ("contenturl","downloadurl","downloadlink","fileurl")):candidates.append(url)
class Links(HTMLParser):
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=="a" and a.get("href"):
   visit(a["href"],self.base)
   if "license" in a.get("rel","").split():rights.append({"key":"html_license","value":p.urljoin(self.base,a["href"]),"source":self.base})
urls=["https://api.datacite.org/dois/"+DOI,"https://doi.tereno.net/api/dois/"+DOI,"https://doi.tereno.net/api/dois/"+p.quote(DOI,safe=""),"https://doi.org/"+DOI]
for i,url in enumerate(urls):
 b,base,typ=get(url)
 if b is None:continue
 name=f"metadata-{i}.bin";(OUT/name).write_bytes(b);metadata.append({"name":name,"url":base})
 try:
  obj=json.loads(b)
 except (ValueError,UnicodeError):
  parser=Links();parser.base=base;parser.feed(b.decode("utf-8",errors="replace"))
 else:
  visit(obj,base)
# Only a DOI-scoped DataCite record with explicit CC BY 4.0 or CC0 and no contradictory rights authorizes automatic archival.
license_ok=False
for m in metadata:
 try:
  a=json.loads((OUT/m["name"]).read_bytes())["data"]["attributes"]
  if a["doi"].lower()!=DOI:continue
  rl=a.get("rightsList",[])
  uris=[x.get("rightsUri","").rstrip("/").removesuffix("/legalcode") for x in rl]
  license_ok=bool(uris) and all(x in ("https://creativecommons.org/licenses/by/4.0","http://creativecommons.org/licenses/by/4.0","https://creativecommons.org/publicdomain/zero/1.0","http://creativecommons.org/publicdomain/zero/1.0") for x in uris)
 except (KeyError,TypeError,ValueError):continue
 if license_ok:break
# Conservative: unknown or conflicting rights statements remain HOLD for human source review.
for x in rights:
 if re.search(r"restricted|permission required|on request|noncommercial|non-commercial|registration required|embargo",json.dumps(x["value"]),re.I):license_ok=False
# Follow only the exact alternate identifier published by both DOI records.
handle="https://hdl.handle.net/20.500.11952/butt.data.handle/00000065"
bound=[]
for m in metadata:
 try:
  a=json.loads((OUT/m["name"]).read_bytes())["data"]["attributes"]
  if a["doi"].lower()==DOI and any(x.get("alternateIdentifier")==handle for x in a.get("alternateIdentifiers",[])):bound.append(m["url"])
 except (ValueError,KeyError,TypeError):pass
if license_ok and len(bound)>=2:
 b,base,typ=get(handle)
 if b is not None:
  (OUT/"handle-landing.bin").write_bytes(b)
  metadata.append({"name":"handle-landing.bin","url":base})
  try:visit(json.loads(b),base)
  except (ValueError,UnicodeError):
   parser=Links();parser.base=base;parser.feed(b.decode("utf-8",errors="replace"))
candidates=list(dict.fromkeys(candidates))
# Limit to explicitly named measurement/contract files, no general site crawl or unrelated archives.
selected=[x for x in candidates if re.search(r"sap.?flow|crop.?growth|additional.?information|leaf.?gas|selhausen|minirhizotron",p.unquote(p.urlsplit(x).path),re.I)]
if license_ok:
 DATA.mkdir(exist_ok=True)
 remaining=MAX
 for i,url in enumerate(selected[:12]):
  if remaining<=0:break
  b,final,typ=get(url,remaining,"application/octet-stream, */*")
  if b is None:continue
  if "text/html" in typ.lower() or b.lstrip().lower().startswith((b"<!doctype html",b"<html")):continue
  name=pathlib.PurePosixPath(p.unquote(p.urlsplit(url).path)).name
  if not re.fullmatch(r"[\w .-]+\.(zip|csv|xlsx|txt|pdf|r|py)",name,re.I):continue
  if name.lower().endswith(".zip"):
   try:
    with zipfile.ZipFile(io.BytesIO(b)) as z:
     if sum(x.file_size for x in z.infolist())>300*1024*1024 or z.testzip() is not None:continue
     members=z.namelist()
     if not any(re.search(r"SAP_FLOW|CROP_GROWTH|ADDITIONAL_INFORMATION|LEAF_GAS",x,re.I) for x in members):continue
   except (ValueError,zipfile.BadZipFile):continue
  else:members=[]
  target=DATA/f"{i:02d}-{name}";target.write_bytes(b);remaining-=len(b)
  files.append({"file":target.name,"url":url,"final":final,"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest(),"zip_members":members[:300]})
status="SOURCE_BYTES_ACQUIRED_CONTRACT_REVIEW_PENDING" if files else ("HOLD_NO_APPROVED_DOWNLOAD_LINK" if license_ok else "HOLD_DATASET_LICENSE_UNVERIFIED")
receipt={"doi":DOI,"status":status,"license_auto_gate":license_ok,"rights_evidence":rights,"attempts":attempts,"metadata":metadata,"candidate_urls":candidates,"selected_urls":selected,"files":files,"measurement_contract_verified":False,"production_eligible":False}
(OUT/"SOURCE_RECEIPT.json").write_text(json.dumps(receipt,indent=2)+"\n")
print(json.dumps(receipt))
sys.exit(0 if files else 2)
