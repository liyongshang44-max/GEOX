// ISRIC public model estimates only. The existing customer source selection
// must authorize this provider before any coordinates leave the local host.
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runScientificPythonV1} from '../external_evidence/provider/run_scientific_python_v1.js';
import {insidePolygon,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {computeGeometryCentroidV1} from './weather_provider_v1.js';

type SoilGridsPropertyV1='phh2o'|'wv003'|'wv1500';
type SoilGridsLayerV1={property:SoilGridsPropertyV1;depth:string;top:number;bottom:number;unit:string;divisor:number};
const layers:SoilGridsLayerV1[]=[{property:'phh2o',depth:'0-5cm',top:0,bottom:5,unit:'pH',divisor:10},...(['wv003','wv1500'] as const).flatMap(property=>[[0,5],[5,15],[15,30]].map(([top,bottom])=>({property,depth:top+'-'+bottom+'cm',top,bottom,unit:'m3/m3',divisor:1000})))];
const nativeCrs='http://www.opengis.net/def/crs/EPSG/0/152160';
// Reuse the existing isolated scientific interpreter. No network in decoder,
// no VRT or implicit resampling, no invented datum or missing-as-zero.
const driver=String.raw`
import json, sys, math, os, hashlib
os.environ['PROJ_NETWORK']='OFF'
from pyproj import CRS, Transformer
import rasterio
from rasterio.io import MemoryFile
crs=CRS.from_proj4("+proj=igh +lat_0=0 +lon_0=0 +datum=WGS84 +units=m +no_defs")
lon,lat=map(float,sys.argv[2:4])
x,y=Transformer.from_crs("EPSG:4326",crs,always_xy=True).transform(lon,lat)
if not all(map(math.isfinite,(x,y))): raise ValueError("PROJECTION")
if sys.argv[1]=="project":
    print(json.dumps([x,y]))
elif sys.argv[1]=="decode":
    with open(sys.argv[4],"rb") as f: data=f.read(2000001)
    if not 0<len(data)<=2000000 or hashlib.sha256(data).hexdigest()!=sys.argv[5]: raise ValueError("SOURCE_HASH")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_PAM_ENABLED="NO",PROJ_NETWORK="OFF"), MemoryFile(data) as mem:
        with mem.open(driver="GTiff") as ds:
            if ds.driver!="GTiff" or ds.count!=1 or ds.dtypes[0]!="int16" or not ds.crs or not CRS.from_wkt(ds.crs.to_wkt()).equals(crs,ignore_axis_order=True):
                raise ValueError("CRS_OR_ENCODING")
            a=ds.transform
            if not (1<=ds.width<=16 and 1<=ds.height<=16 and abs(a.a-250)<0.001 and abs(a.e+250)<0.001 and a.b==0 and a.d==0 and ds.scales[0]==1 and ds.offsets[0]==0):
                raise ValueError("GRID")
            row,col=ds.index(x,y)
            if not (0<=row<ds.height and 0<=col<ds.width): raise ValueError("OUTSIDE")
            v=ds.read(1,window=((row,row+1),(col,col+1)),masked=True)[0,0]
            if not bool(getattr(v,"mask",False)) and int(v)>=0:
                left,top=a*(col,row)
                print(json.dumps({"raw":int(v),"bounds":[left,top-250,left+250,top]}))
            else:
                raise ValueError("NODATA")
else:
    raise ValueError("MODE")
`;
type SoilGridsPublicReferenceRecordV1={
 coverage_id:string;property:SoilGridsPropertyV1;depth_top_cm:number;depth_bottom_cm:number;
 statistic:'MEAN';original_value:number;conversion_divisor:number;value:number;unit:string;source_url:string;
 source_sha256:string;retrieved_at:string;cell_bounds_native_m:[number,number,number,number];
 source_class:'MODEL_ESTIMATE';vertical_support:{kind:'INTERVAL';top_mm:number;bottom_mm:number};
};
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
export async function readCurrentSoilGridsPublicReferenceV1(geometry:unknown,assertCurrent:()=>Promise<void>|void,python:string,fetcher:typeof fetch=fetch){
 if(!validManagerPolygonV1(geometry)||typeof python!=='string'||!python.trim())throw Error('SOILGRIDS_SOURCE_RUNTIME_UNAVAILABLE');
 const p=computeGeometryCentroidV1(geometry),round=(n:number)=>Number(n.toFixed(6));
 if(!p)throw Error('SOILGRIDS_POINT_REQUIRED');
 const point={longitude:round(p.longitude),latitude:round(p.latitude)};
 if(!insidePolygon(point.longitude,point.latitude,geometry))throw Error('SOILGRIDS_POINT_OUTSIDE');
 const tmp=mkdtempSync(join(tmpdir(),'geox-soilgrids-'));
 try{
  const run=async(mode:string,file?:string,expectedHash?:string)=>{
   await assertCurrent();
   const out=await runScientificPythonV1(python,['-c',driver,mode,String(point.longitude),String(point.latitude),...(file?[file,expectedHash!]:[])],{cwd:tmp,maxBuffer:16384,timeout:8000});
   await assertCurrent();
   return JSON.parse(out.stdout);
  };
  const xy=await run('project');
  if(!Array.isArray(xy)||xy.length!==2||!xy.every(finite)||xy.some(n=>Math.abs(n)>21000000))throw Error('SOILGRIDS_PROJECTED_POINT_INVALID');
  const [x,y]=xy;
  const deadline=AbortSignal.timeout(12000);
  // Bounded batch: seven small native 250m coverage windows. No retries.
  const attempts=await Promise.allSettled(layers.map(async(layer,i)=>{
   const id=layer.property+'_'+layer.depth+'_mean',url=new URL('https://maps.isric.org/mapserv');
   for(const [k,v] of Object.entries({map:'/map/'+layer.property+'.map',SERVICE:'WCS',VERSION:'2.0.1',REQUEST:'GetCoverage',COVERAGEID:id,FORMAT:'GEOTIFF_INT16',SUBSETTINGCRS:nativeCrs,OUTPUTCRS:nativeCrs}))url.searchParams.set(k,v);
   url.searchParams.append('SUBSET','X('+Math.floor(x-250)+','+Math.ceil(x+250)+')');
   url.searchParams.append('SUBSET','Y('+Math.floor(y-250)+','+Math.ceil(y+250)+')');
   await assertCurrent();
   const response=await fetcher(url,{redirect:'error',signal:deadline,headers:{accept:'image/tiff,application/octet-stream'}});
   if(!response.ok||!response.body||!(/^(image\/(?:tiff|geotiff|x-tiff)|application\/(?:octet-stream|geotiff|x-geotiff))(?:;|$)/i).test(response.headers.get('content-type')??''))throw Error('SOILGRIDS_PROVIDER_UNAVAILABLE');
   const rd=response.body.getReader(),chunks:Buffer[]=[];let bytes=0;
   try{for(;;){const {done,value}=await rd.read();if(done)break;bytes+=value.byteLength;if(bytes>2_000_000)throw Error('SOILGRIDS_RESPONSE_SIZE');chunks.push(Buffer.from(value));}}
   finally{await rd.cancel().catch(()=>{});}
   await assertCurrent();
   const raw=Buffer.concat(chunks,bytes);
   if(raw.length<8||!['49492a00','4d4d002a'].includes(raw.subarray(0,4).toString('hex')))throw Error('SOILGRIDS_TIFF_REQUIRED');
   const file=join(tmp,String(i)+'.tif');writeFileSync(file,raw,{flag:'wx'});
   const retrieved_at=new Date().toISOString();
   return {layer,id,url:url.href,raw_sha256:sha256(raw),retrieved_at,file};
  }));
  // Wait for every in-flight read before removing the private temporary directory.
  const rows=attempts.map(v=>{if(v.status==='rejected')throw v.reason;return v.value;});
  // All reads must succeed; missing/nodata is not zero. Decode sequentially
  // to avoid spawning seven GDAL processes on a small customer host.
  const records:SoilGridsPublicReferenceRecordV1[]=[];
  for(const {layer,id,url,raw_sha256,retrieved_at,file} of rows){
   const v=await run('decode',file,raw_sha256),b=v?.bounds,raw=v?.raw;
   if(!Number.isInteger(raw)||raw<0||raw>(layer.property==='phh2o'?140:1000)||!Array.isArray(b)||b.length!==4||!b.every(finite)||Math.abs(b[2]-b[0]-250)>0.001||Math.abs(b[3]-b[1]-250)>0.001||x<b[0]||x>=b[2]||y<=b[1]||y>b[3])throw Error('SOILGRIDS_CELL_INVALID');
   records.push({coverage_id:id,property:layer.property,depth_top_cm:layer.top,depth_bottom_cm:layer.bottom,statistic:'MEAN' as const,original_value:raw,conversion_divisor:layer.divisor,value:raw/layer.divisor,unit:layer.unit,source_url:url,source_sha256:'sha256:'+raw_sha256,retrieved_at,cell_bounds_native_m:b,source_class:'MODEL_ESTIMATE' as const,vertical_support:{kind:'INTERVAL' as const,top_mm:layer.top*10,bottom_mm:layer.bottom*10}});
  }
  await assertCurrent();
  return {source:'ISRIC_SOILGRIDS_WCS' as const,license:'CC BY 4.0' as const,attribution:'ISRIC World Soil Information / SoilGrids',documentation_url:'https://docs.isric.org/globaldata/soilgrids/wcs.html',query_point:point,native_crs:nativeCrs,records,spatial_support:'PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE' as const,field_measurement:false as const,scientific_qualification:'NOT_ESTABLISHED' as const,action_authority:false as const,raw_retention:'NOT_RETAINED_DISPLAY_ONLY' as const,uncertainty:'NOT_QUANTIFIED_MEAN_ONLY' as const,hydraulic_parameter_mapping:'NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP' as const};
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
export type SoilGridsPublicReferenceV1=Awaited<ReturnType<typeof readCurrentSoilGridsPublicReferenceV1>>;
