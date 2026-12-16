// P1-R1 bounded simple WGS84 polygon validation; no geometry repair.
export function validManagerPolygonV1(v:any):boolean{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['type','coordinates'].includes(k))||v.type!=='Polygon'||!Array.isArray(v.coordinates)||v.coordinates.length!==1)return false;
 const p=v.coordinates[0];if(!Array.isArray(p)||p.length<4||p.length>501)return false;
 for(const x of p)if(!Array.isArray(x)||x.length!==2||x.some(n=>typeof n!=='number'||!Number.isFinite(n))||Math.abs(x[0])>180||Math.abs(x[1])>90)return false;
 const eq=(a:number[],b:number[])=>a[0]===b[0]&&a[1]===b[1];
 if(!eq(p[0],p[p.length-1])||new Set(p.slice(0,-1).map(x=>JSON.stringify(x))).size!==p.length-1)return false;
 const xs=p.map(x=>x[0]);if(Math.max(...xs)-Math.min(...xs)>=180)return false;
 const cross=(a:number[],b:number[],c:number[]) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a:number[],b:number[],c:number[])=>Math.min(a[0],b[0])<=c[0]&&c[0]<=Math.max(a[0],b[0])&&Math.min(a[1],b[1])<=c[1]&&c[1]<=Math.max(a[1],b[1]);
 let s=0;const n=p.length-1;
 for(let i=0;i<n;i++){
  s+=cross(p[0],p[i],p[i+1]);if(cross(p[(i+n-1)%n],p[i],p[(i+1)%n])===0)return false;
  for(let j=i+2;j<n;j++){if(i===0&&j===n-1)continue;const a=p[i],b=p[i+1],c=p[j],d=p[j+1];const u=cross(a,b,c),w=cross(a,b,d),x=cross(c,d,a),y=cross(c,d,b);if((u*w<0&&x*y<0)||(u===0&&on(a,b,c))||(w===0&&on(a,b,d))||(x===0&&on(c,d,a))||(y===0&&on(c,d,b)))return false;}
 }
 return Math.abs(s)>1e-14;
}

// Product display reuses MCFT00_GEOMETRY_AND_HASH.cjs polygonAreaM2's
// GEOX_WGS84_AUTHALIC_SPHERE_POLYGON_AREA_V1, on the bounded simple WGS84 ring.
// No change to the frozen validator or to registered/cultivated area.
export function managerBoundaryDerivedAreaM2V1(v:unknown):number|null{
 if(!validManagerPolygonV1(v))return null;
 const ring=(v as {coordinates:number[][][]}).coordinates[0],radius=6371007.1809;
 let sum=0;
 for(let i=0;i<ring.length-1;i++){
  const lon1=ring[i][0]*Math.PI/180,lat1=ring[i][1]*Math.PI/180;
  const lon2=ring[i+1][0]*Math.PI/180,lat2=ring[i+1][1]*Math.PI/180;
  let delta=lon2-lon1;
  if(delta>Math.PI)delta-=2*Math.PI;
  if(delta< -Math.PI)delta+=2*Math.PI;
  sum+=delta*(2+Math.sin(lat1)+Math.sin(lat2));
 }
 const area=Math.round(Math.abs(sum)*radius*radius/2*1e6)/1e6;
 return Number.isFinite(area)&&area>0?area:null;
}
