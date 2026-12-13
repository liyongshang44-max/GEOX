// Reuse the existing Cook DPAPI / PSCredential mechanism, never its credential file.
// This is a trusted Windows service composition helper, not a route or grant issuer.
import {spawnSync} from 'node:child_process';
import {win32} from 'node:path';
const command="$ErrorActionPreference='Stop';$s=(Get-Content -Raw -LiteralPath $env:GEOX_S2_LOCAL_DPAPI).Trim()|ConvertTo-SecureString;$c=New-Object System.Management.Automation.PSCredential('local',$s);[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);[Console]::Write($c.GetNetworkCredential().Password)";
const valid=v=>typeof v==='string'&&v.length>=1&&v.length<=512&&!/[\x00-\x20\x7f]/.test(v);
export function createS2LocalCredentialLoaderV1({platform=process.platform,userProfile=process.env.USERPROFILE,systemRoot=process.env.SystemRoot,spawn=spawnSync}={}){
 if(platform!=='win32'||!userProfile||!systemRoot||!win32.isAbsolute(userProfile)||!win32.isAbsolute(systemRoot))throw Error('S2_LOCAL_WINDOWS_PROFILE_REQUIRED');
 const file=win32.join(userProfile,'GEOX-E2E01-LOCAL','cdse-credentials.dpapi');
 const exe=win32.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 return async()=>{
  try{
   const r=spawn(exe,['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:65536,env:{...process.env,GEOX_S2_LOCAL_DPAPI:file}});
   if(r.status!==0||r.error||typeof r.stdout!=='string'||r.stdout.length>65536)throw Error('READ');
   const j=JSON.parse(r.stdout);if(!j||Object.keys(j).sort().join(',')!=='clientId,clientSecret'||!valid(j.clientId)||!valid(j.clientSecret))throw Error('FORMAT');
   return {clientId:j.clientId,clientSecret:j.clientSecret};
  }catch{throw Error('S2_LOCAL_CREDENTIAL_UNAVAILABLE');}
 };
}
