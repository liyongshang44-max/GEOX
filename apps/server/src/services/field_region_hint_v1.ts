// Public Natural Earth 1:50m country geometry, used only to route candidate
// regional sources. No legal territory decision, exact parcel/crop domain,
// data-use permission or production/scientific qualification is inferred.
import {readFileSync} from 'node:fs';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {sha256} from '../domain/field/soil_csv_p2_v1.js';
type Ring=number[][];
type RegionFeature={code:string;type:string;polygons:Ring[][]};
type Bounds=[number,number,number,number];
const bounds=(ring:Ring):Bounds=>{
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
 for(const p of ring){x=Math.min(x,p[0]);y=Math.min(y,p[1]);X=Math.max(X,p[0]);Y=Math.max(Y,p[1]);}
 return [x,y,X,Y];
};
const intersects=(a:Bounds,b:Bounds)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
const inRing=(x:number,y:number,ring:Ring)=>{
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
};
const near=(ring:Ring,b:Bounds)=>{
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],z=ring[i];
  // Segment bounding boxes deliberately over-reject near ambiguous edges.
  if(intersects([Math.min(a[0],z[0]),Math.min(a[1],z[1]),Math.max(a[0],z[0]),Math.max(a[1],z[1])],b))return true;
 }
 return false;
};
export function createFieldRegionHintV1(raw:Buffer){
 if(raw.length<1||raw.length>4_000_000)throw Error('FIELD_REGION_ASSET_SIZE');
 const data=JSON.parse(raw.toString('utf8'));
 if(data?.original_git_blob!=='9d99f26dc470fcdbd08b062c813005acbdf73ccb'||data.source!=='Natural Earth 1:50m Admin 0 Countries v5.1.2'||data.license!=='PUBLIC_DOMAIN'||!Array.isArray(data.features)||data.features.length!==242)throw Error('FIELD_REGION_ASSET_INVALID');
 const features=(data.features as RegionFeature[]).map(f=>({...f,polygons:f.polygons.map(rings=>({rings,box:bounds(rings[0])}))}));
 const hash=sha256(raw);
 return (geometry:unknown)=>{
  if(!validManagerPolygonV1(geometry))return null;
  const b=bounds((geometry as {coordinates:Ring[]}).coordinates[0]),x=(b[0]+b[2])/2,y=(b[1]+b[3])/2;
  // 0.15 degrees is an intentional conservative exclusion margin, not a
  // claimed geodetic accuracy. Large/polar/dateline fields are not routed.
  const margin=0.15,box:Bounds=[b[0]-margin,b[1]-margin,b[2]+margin,b[3]+margin];
  if(b[2]-b[0]>1||b[3]-b[1]>1||box[0]<=-180||box[2]>=180||box[1]<=-80||box[3]>=80)return null;
  const matches:RegionFeature[]=[];
  for(const f of features){
   for(const p of f.polygons){
    if(!intersects(p.box,box))continue;
    // Refuse an uncertain/nearby boundary even when the midpoint is inside.
    if(p.rings.some(r=>near(r,box)))return null;
    if(inRing(x,y,p.rings[0])&&!p.rings.slice(1).some(r=>inRing(x,y,r)))matches.push({code:f.code,type:f.type,polygons:[]});
   }
  }
  if(matches.length!==1||!(/^[A-Z]{2}$/).test(matches[0].code)||!['Sovereign country','Country','Dependency'].includes(matches[0].type))return null;
  return {country_code:matches[0].code,source:data.source,source_sha256:hash,source_original_git_blob:data.original_git_blob,semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY' as const,scientific_qualification:'NOT_ESTABLISHED' as const,action_authority:false as const};
 };
}
export type FieldRegionHintV1=NonNullable<ReturnType<ReturnType<typeof createFieldRegionHintV1>>>;
let resolver:ReturnType<typeof createFieldRegionHintV1>|undefined;
export function resolveFieldRegionHintV1(geometry:unknown){
 if(!resolver)resolver=createFieldRegionHintV1(readFileSync(new URL('./field-region-ne50m-v5.1.2.json',import.meta.url)));
 return resolver(geometry);
}
