import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {deflateSync} from 'node:zlib';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {acquireAndRetainS2SpatialIndexV1,decodeS2SpatialIndexTiffV1,retainS2SpatialIndexV1,readRetainedS2SpatialIndexV1,prepareCdseS2SpatialIndexRequestV1,readCdseS2FieldReferenceV1,readCdseS2FieldSeriesV1,type S2FieldRequestV1,type S2FieldPortsV1} from './cdse_s2_field_reference_v1.js';
const id='S2B_MSIL2A_20251210T105309_N0511_R051_T31UET_20251210T130000';
const id2='S2A_MSIL2A_20251211T105509_N0511_R051_T31UET_20251211T140000';
const start='2025-12-10T00:00:00.000Z',end='2025-12-11T00:00:00.000Z';
function request():S2FieldRequestV1{const geometry={type:'Polygon',coordinates:[[[4,51],[4.001,51],[4.001,51.001],[4,51.001],[4,51]]]};const updated_ts_ms='1765324800000';return {boundary:{tenant_id:'fixture',project_id:'fixture',group_id:'fixture',field_id:'fixture',geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})},from:start,to:end,scene_id:id};}
// Valid synthetic RGBA PNG, not an acquired satellite image.
function png(w:number,h:number,valid=35){
 const chunk=(type:string,data:Buffer)=>{const name=Buffer.from(type);let crc=0xffffffff;for(const x of Buffer.concat([name,data])){crc^=x;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE((crc^0xffffffff)>>>0,8+data.length);return out;};
 const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;const raster=Buffer.alloc((4*w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*(4*w+1)+1+4*x;raster.set([40,80,20,y*w+x<valid?255:0],i);}
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(raster)),chunk('IEND',Buffer.alloc(0))]);
}
function fixture(options:{noPixels?:boolean;noGeometryCount?:boolean;wrongInterval?:boolean;paginate?:boolean;http?:number;empty?:boolean;badImage?:boolean;corruptImage?:boolean;wrongAlpha?:boolean;revoke?:boolean;twoScenes?:boolean}={}){
 const calls:{url:string;body:any}[]=[];let checks=0;
 const ports:S2FieldPortsV1={accessToken:'x'.repeat(60),assertCurrent:()=>{if(options.revoke&&++checks>=2)throw Error('REVOKED');},fetch:async(url,init)=>{
 const body=JSON.parse(String(init?.body));calls.push({url:String(url),body});
 const json=(v:unknown,contentType='application/json')=>new Response(JSON.stringify(v),{headers:{'content-type':contentType}});
 if(options.http)return new Response('',{status:options.http});
 if(String(url).endsWith('/search'))return json({type:'FeatureCollection',features:options.empty?[]:[{collection:'sentinel-2-l2a',id,properties:{datetime:'2025-12-10T10:53:09Z','eo:cloud_cover':null}},...(options.twoScenes?[{collection:'sentinel-2-l2a',id:id2,properties:{datetime:'2025-12-11T10:55:09Z'}}]:[])],context:options.paginate?{next:1}:{}},'application/geo+json');
 if(String(url).endsWith('/statistics/v1'))return json({status:'OK',geometryPixelCount:options.noGeometryCount?undefined:70,data:[{interval:{from:options.wrongInterval?body.aggregation.timeRange.to:body.aggregation.timeRange.from,to:body.aggregation.timeRange.to},outputs:{ndvi:{bands:{B0:{stats:{sampleCount:body.aggregation.width*body.aggregation.height,noDataCount:body.aggregation.width*body.aggregation.height-(options.noPixels?0:35),mean:options.noPixels?null:body.aggregation.timeRange.from===start?0.42:0.37}}}}}}]});
 const p=png(body.output.width,body.output.height,options.wrongAlpha?34:35);if(options.badImage)p[25]=2;if(options.corruptImage)p[45]^=1;return new Response(p,{headers:{'content-type':'image/png'}});
 }};return {calls,ports};
}
test('exact selected scene, AOI denominator, provenance and RGB transport (synthetic fixture)',async()=>{const f=fixture();const r=await readCdseS2FieldReferenceV1(request(),f.ports);assert.equal(r.status,'SCENE_REFERENCE_AVAILABLE');if(r.status!=='SCENE_REFERENCE_AVAILABLE')throw Error('unexpected status');assert.equal(r.ndvi,0.42);assert.equal(r.valid_coverage,0.5);assert.equal(r.scenes[0].scene_cloud_percent,null);assert.equal(r.test_only,true);assert.equal(r.action_authority,false);assert.equal(r.scientific_qualification,'NOT_ESTABLISHED');assert.equal(f.calls.length,3);assert.equal(r.catalog.sha256.length,64);assert.equal(r.rgb?.sha256.length,64);assert.equal(r.rgb_validation,'PNG_RGBA_DECODED_ALPHA_MATCH');assert.equal(r.rgb_valid_pixels,35);assert.deepEqual(f.calls[1].body.input,f.calls[2].body.input);console.log('S2_FIXTURE_RECEIPT='+JSON.stringify({status:r.status,ndvi:r.ndvi,valid_coverage:r.valid_coverage,grid:r.grid,scene:r.scene,real_provider:false}));});
test('catalog-only and empty catalog do not invoke processing',async()=>{for(const empty of [false,true]){const f=fixture({empty}),q=request();delete q.scene_id;const r=await readCdseS2FieldReferenceV1(q,f.ports);assert.equal(r.status,empty?'NO_SCENES':'CATALOG_AVAILABLE');assert.equal(f.calls.length,1);}});
test('zero clear pixels is unknown NDVI, no map call',async()=>{const f=fixture({noPixels:true});const r=await readCdseS2FieldReferenceV1(request(),f.ports);assert.equal(r.status,'NO_VALID_PIXELS');if(r.status!=='NO_VALID_PIXELS')throw Error('unexpected status');assert.equal(r.ndvi,null);assert.equal(r.valid_coverage,0);assert.equal(f.calls.length,2);});
test('missing AOI denominator, wrong interval and wrong RGBA header fail closed',async()=>{for(const [o,code] of [[{noGeometryCount:true},/GEOMETRY_PIXEL_COUNT/],[{wrongInterval:true},/INTERVAL_MISMATCH/],[{badImage:true},/RGB_CHUNK_CRC/]] as const){await assert.rejects(readCdseS2FieldReferenceV1(request(),fixture(o).ports),code);}});
test('invalid boundary digest and absent token do not transmit coordinates',async()=>{const f=fixture(),q=request();q.boundary.boundary_sha256='0'.repeat(64);await assert.rejects(readCdseS2FieldReferenceV1(q,f.ports),/BOUNDARY_INVALID/);await assert.rejects(readCdseS2FieldReferenceV1(request(),{...f.ports,accessToken:''}),/TOKEN_REQUIRED/);assert.equal(f.calls.length,0);});
test('revocation during catalog denies result and further requests',async()=>{const f=fixture({revoke:true});await assert.rejects(readCdseS2FieldReferenceV1(request(),f.ports),/REVOKED/);assert.equal(f.calls.length,1);});
test('pagination, HTTP permission denial and unknown scene do not silently substitute',async()=>{for(const [o,code] of [[{paginate:true},/PAGINATION_REQUIRED/],[{http:403},/HTTP_403/],[{empty:true},/SCENE_NOT_IN_CATALOG/]] as const){const f=fixture(o);await assert.rejects(readCdseS2FieldReferenceV1(request(),f.ports),code);assert.equal(f.calls.length,1);}});
test('actual evalscript selects exact product and masks cloud/no-data; no silent mosaic',async()=>{const f=fixture();await readCdseS2FieldReferenceV1(request(),f.ports);const s=f.calls[1].body.aggregation.evalscript;const ctx=vm.createContext({});vm.runInContext(s,ctx);const selected=vm.runInContext(`preProcessScenes({scenes:{tiles:[{productId:'other'},{productId:'${id}.SAFE'}]}}).scenes.tiles.length`,ctx);assert.equal(selected,1);assert.throws(()=>vm.runInContext(`preProcessScenes({scenes:{tiles:[{productId:'${id}'},{productId:'${id}'}]}})`,ctx),/AMBIGUOUS/);const pixel=(scl:number,mask:number)=>JSON.parse(vm.runInContext(`JSON.stringify(evaluatePixel([{B02:0.1,B03:0.1,B04:0.2,B08:0.6,SCL:${scl},dataMask:${mask}}]))`,ctx));assert.ok(Math.abs(pixel(4,1).ndvi[0]-0.5)<1e-9);assert.equal(pixel(9,1).dataMask[0],0);assert.equal(pixel(4,0).dataMask[0],0);assert.equal(pixel(5,1).dataMask[0],1);});

test('selected scene series shares one catalog, keeps precise chronological products and decodes each map',async()=>{const f=fixture({twoScenes:true}),{scene_id,...q}=request();const r=await readCdseS2FieldSeriesV1({...q,to:'2025-12-12T00:00:00.000Z',scene_ids:[id2,id]},f.ports);assert.deepEqual(r.rows.map(x=>x.scene.scene_id),[id,id2]);assert.deepEqual(r.rows.map(x=>x.ndvi),[0.42,0.37]);assert.equal(f.calls.length,5);assert.equal(f.calls.filter(x=>x.url.endsWith('/search')).length,1);assert.ok(r.rows.every(x=>x.status==='SCENE_REFERENCE_AVAILABLE'&&x.rgb_valid_pixels===35));console.log('S2_SERIES_FIXTURE_RECEIPT='+JSON.stringify({selected:r.rows.map(x=>x.scene.scene_id),calls:f.calls.length,real_provider:false}));});
test('selection is bounded before transmission; unknown scene rejected before processing',async()=>{const f=fixture(),{scene_id,...q}=request();await assert.rejects(readCdseS2FieldSeriesV1({...q,scene_ids:[id,id+'.SAFE']},f.ports),/SERIES_SELECTION_INVALID/);assert.equal(f.calls.length,0);await assert.rejects(readCdseS2FieldSeriesV1({...q,scene_ids:[id,id2]},f.ports),/SCENE_NOT_IN_CATALOG/);assert.equal(f.calls.length,1);});
test('PNG body corruption and decoded coverage mismatch deny scene result',async()=>{for(const [o,code] of [[{corruptImage:true},/RGB_CHUNK_CRC/],[{wrongAlpha:true},/RGB_STATISTICS_COVERAGE_MISMATCH/]] as const)await assert.rejects(readCdseS2FieldReferenceV1(request(),fixture(o).ports),code);});

test('offline joint spatial NDVI/NDMI preparation reuses exact scene selection and masks',()=>{
 const q=request(),bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[{collection:'sentinel-2-l2a',id,properties:{datetime:'2025-12-10T10:53:09Z'}}]})),retained={bytes,sha256:sha256(bytes)};
 const p=prepareCdseS2SpatialIndexRequestV1(q.boundary,retained,id);
 assert.equal(p.status,'PREPARED_NOT_ACQUIRED');assert.equal(p.real_provider,false);assert.equal(p.grid.nominal_resolution_m,20);
 assert.equal(p.request_sha256,digest(p.body));assert.equal(p.body.output.responses[0].format.type,'image/tiff');assert.equal(p.bands.length,4);
 const ctx=vm.createContext({});vm.runInContext(p.body.evalscript,ctx);
 const pixel=(s:object)=>JSON.parse(vm.runInContext('JSON.stringify(evaluatePixel(['+JSON.stringify(s)+']))',ctx));
 const a=pixel({B08:0.6,B04:0.2,B11:0.3,SCL:4,dataMask:1});
 assert.ok(Math.abs(a[0]-0.5)<1e-9);assert.ok(Math.abs(a[1]-1/3)<1e-9);assert.deepEqual(a.slice(2),[1,1]);
 assert.deepEqual(pixel({B08:0.6,B04:0.2,SCL:4,dataMask:1}).slice(1),[-9999,1,0]);
 for(const x of [{B08:0.6,B04:0.2,B11:0.3,SCL:9,dataMask:1},{B08:0,B04:0,B11:0,SCL:4,dataMask:1},{B08:0.6,B04:0.2,B11:0.3,SCL:4,dataMask:0}])assert.deepEqual(pixel(x),[-9999,-9999,0,0]);
 assert.equal(vm.runInContext(`preProcessScenes({scenes:{tiles:[{productId:'other'},{productId:'${id}.SAFE'}]}}).scenes.tiles.length`,ctx),1);
 assert.throws(()=>vm.runInContext(`preProcessScenes({scenes:{tiles:[{productId:'${id}'},{productId:'${id}'}]}})`,ctx),/AMBIGUOUS/);
 assert.throws(()=>prepareCdseS2SpatialIndexRequestV1(q.boundary,{...retained,sha256:'0'.repeat(64)},id),/CATALOG_BYTES/);
 assert.throws(()=>prepareCdseS2SpatialIndexRequestV1(q.boundary,retained,id2),/EXACT_SCENE/);
 assert.throws(()=>prepareCdseS2SpatialIndexRequestV1({...q.boundary,boundary_sha256:'0'.repeat(64)},retained,id),/BOUNDARY_INVALID/);
});

// Classic little-endian GeoTIFF fixture; no acquired satellite data.
function floatGeoTiff(p:ReturnType<typeof prepareCdseS2SpatialIndexRequestV1>){
 const {width:w,height:h,bbox:b}=p.grid;
 const tags:{k:number,type:number,v:number[]}[]=[
 {k:256,type:4,v:[w]},{k:257,type:4,v:[h]},{k:258,type:3,v:[32,32,32,32]},{k:259,type:3,v:[1]},
 {k:262,type:3,v:[1]},{k:273,type:4,v:[0]},{k:277,type:3,v:[4]},{k:278,type:4,v:[h]},{k:279,type:4,v:[w*h*16]},{k:284,type:3,v:[1]},{k:339,type:3,v:[3,3,3,3]},
 {k:33550,type:12,v:[(b[2]-b[0])/w,(b[3]-b[1])/h,0]},{k:33922,type:12,v:[0,0,0,b[0],b[3],0]},{k:34735,type:3,v:[1,1,0,3,1024,0,1,2,1025,0,1,1,2048,0,1,4326]}];
 const size=(x:number)=>x===3?2:x===4?4:8;
 let off=8+2+tags.length*12+4;const ext=tags.reduce((n,t)=>n+(t.v.length*size(t.type)>4?t.v.length*size(t.type):0),0),start=off+ext;
 const out=Buffer.alloc(start+w*h*16);out.write('II');out.writeUInt16LE(42,2);out.writeUInt32LE(8,4);out.writeUInt16LE(tags.length,8);
 tags.forEach((t,i)=>{const at=10+i*12,len=t.v.length*size(t.type);out.writeUInt16LE(t.k,at);out.writeUInt16LE(t.type,at+2);out.writeUInt32LE(t.v.length,at+4);let where=at+8;if(len>4){out.writeUInt32LE(off,where);where=off;off+=len;}t.v.forEach((v,j)=>{const pos=where+j*size(t.type);if(t.type===3)out.writeUInt16LE(v,pos);else if(t.type===4)out.writeUInt32LE(t.k===273?start:v,pos);else out.writeDoubleLE(v,pos);});});
 for(let i=0;i<w*h;i++){const at=start+i*16;out.writeFloatLE(i===0?0.5:-9999,at);out.writeFloatLE(i===0?-0.25:-9999,at+4);out.writeFloatLE(i===0?1:0,at+8);out.writeFloatLE(i===0?1:0,at+12);}
 return {out,start};
}
test('spatial TIFF grid, independent mask, content-addressed original retention and product readback',async()=>{
 const q=request(),bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[{collection:'sentinel-2-l2a',id,properties:{datetime:'2025-12-10T10:53:09Z'}}]})),p=prepareCdseS2SpatialIndexRequestV1(q.boundary,{bytes,sha256:sha256(bytes)},id),{out,start}=floatGeoTiff(p);
 const v=decodeS2SpatialIndexTiffV1(out,p);assert.equal(v.ndvi.valid_pixels,1);assert.equal(v.ndmi.mean,-0.25);assert.equal(Buffer.from(v.ndvi.pixels,'base64').readFloatLE(0),0.5);
 const bad=Buffer.from(out);bad.writeFloatLE(0,start+8);assert.throws(()=>decodeS2SpatialIndexTiffV1(bad,p),/TIFF_MASK_VALUE/);
 assert.throws(()=>decodeS2SpatialIndexTiffV1(out,{...p,grid:{...p.grid,bbox:[p.grid.bbox[0]+0.1,...p.grid.bbox.slice(1)]}}),/TIFF_GRID_MISMATCH/);
 const objects=new Map<string,Buffer>();let writes=0,allowed=true;const check=()=>{if(!allowed)throw Error('REVOKED');};
 const store={async getObject(k:string){return objects.has(k)?{status:200,body:Buffer.from(objects.get(k)!)}:{status:404,body:Buffer.alloc(0)};},async putObject(x:{key:string;body:Buffer}){writes++;objects.set(x.key,Buffer.from(x.body));return {status:200};}};
 const original={bytes:out,request_sha256:p.request_sha256,retrieved_at:'2025-12-11T00:00:00.000Z'};
 const sel=await retainS2SpatialIndexV1(p,original,{objects:store,assertCurrent:check});assert.equal(writes,2);
 assert.deepEqual(await retainS2SpatialIndexV1(p,original,{objects:store,assertCurrent:check}),sel);assert.equal(writes,2);
 const result=await readRetainedS2SpatialIndexV1(p,sel,{objects:store,assertDisplay:check});assert.equal(result.raster.ndvi.mean,0.5);
 await assert.rejects(readRetainedS2SpatialIndexV1(p,{...sel,receipt_sha256:'0'.repeat(64)},{objects:store,assertDisplay:check}),/RECEIPT_MISMATCH/);
 allowed=false;await assert.rejects(readRetainedS2SpatialIndexV1(p,sel,{objects:store,assertDisplay:check}),/REVOKED/);
});

test('spatial acquisition makes one guarded Process request; missing authority produces zero calls',async()=>{
 const q=request(),bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[{collection:'sentinel-2-l2a',id,properties:{datetime:'2025-12-10T10:53:09Z'}}]})),catalog={bytes,sha256:sha256(bytes)},p=prepareCdseS2SpatialIndexRequestV1(q.boundary,catalog,id),{out}=floatGeoTiff(p);
 let allowed=false,calls=0,keys=0;const objects=new Map<string,Buffer>();
 const ports={assertCurrent:()=>{if(!allowed)throw Error('REVOKED');},loadAccessToken:()=>{keys++;return 'x'.repeat(60);},fetcher:async(url:unknown,init?:RequestInit)=>{calls++;assert.equal(String(url),'https://sh.dataspace.copernicus.eu/process/v1');assert.equal(digest(JSON.parse(String(init?.body))),p.request_sha256);return new Response(new Uint8Array(out),{headers:{'content-type':'image/tiff'}});},objects:{async getObject(k:string){return objects.has(k)?{status:200,body:Buffer.from(objects.get(k)!)}:{status:404,body:Buffer.alloc(0)};},async putObject(x:{key:string;body:Buffer}){objects.set(x.key,Buffer.from(x.body));return {status:200};}}};
 await assert.rejects(acquireAndRetainS2SpatialIndexV1(q.boundary,catalog,id,ports),/REVOKED/);assert.equal(keys,0);assert.equal(calls,0);
 allowed=true;const result=await acquireAndRetainS2SpatialIndexV1(q.boundary,catalog,id,ports);assert.equal(calls,1);assert.equal(keys,1);assert.equal(objects.size,2);assert.equal(result.receipt.original_sha256,sha256(out));
});
