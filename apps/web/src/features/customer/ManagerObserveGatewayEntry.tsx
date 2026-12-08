// Isolated use of the existing FDW HttpOnly session and existing FOUI workspace.
// The gateway keeps the access token; native Manager Authority reauthorizes every GET.
import React from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter} from "react-router-dom";
import {LocaleProvider,useLocale} from "../../lib/locale";
import CustomerWorkspacePage from "./pages/CustomerWorkspacePage";
import type {ManagerObserveTransport} from "../../api/observationHistoryContract";
import "../../styles.css";

type Session={csrf:string;expiresAt:string};
async function readSession():Promise<Session|null>{
 const r=await fetch("/api/session",{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error"});
 if(!r.ok)throw Error("FORMAL_SESSION_UNAVAILABLE");
 const s=await r.json();
 if(s?.authenticated===false)return null;
 if(s?.authenticated!==true||typeof s.csrf!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(s.csrf)||typeof s.expiresAt!=="string"||!Number.isFinite(Date.parse(s.expiresAt))||Date.parse(s.expiresAt)<=Date.now())throw Error("FORMAL_SESSION_INVALID");
 return {csrf:s.csrf,expiresAt:s.expiresAt};
}
function GatewayWorkspace(){
 const {text:t}=useLocale();
 const [session,setSession]=React.useState<Session|null>(null),[pending,setPending]=React.useState(true),[error,setError]=React.useState(false);
 const epoch=React.useRef(0),loggingOut=React.useRef(false);
 const refresh=React.useCallback(async()=>{
  if(loggingOut.current)return;
  const n=++epoch.current;setSession(null);setPending(true);setError(false);
  try{const s=await readSession();if(epoch.current===n)setSession(s);}
  catch{if(epoch.current===n)setError(true);}
  finally{if(epoch.current===n)setPending(false);}
 },[]);
 React.useEffect(()=>{void refresh();const focus=()=>{void refresh();};window.addEventListener("focus",focus);return()=>{++epoch.current;window.removeEventListener("focus",focus);};},[refresh]);
 React.useEffect(()=>{if(!session)return;const timer=window.setTimeout(()=>{++epoch.current;setSession(null);setPending(false);},Math.max(0,Date.parse(session.expiresAt)-Date.now()));return()=>window.clearTimeout(timer);},[session]);
 const transport=React.useCallback<ManagerObserveTransport>(async(path,init)=>{
  const n=epoch.current;
  const matches=async()=>{const current=await readSession();return Boolean(session&&current?.csrf===session.csrf&&current.expiresAt===session.expiresAt&&n===epoch.current);};
  const deny=()=>{if(n===epoch.current){++epoch.current;setSession(null);setError(true);setPending(false);}throw Error("MANAGER_SESSION_OR_SCOPE_DENIED");};
  const landRead=/^\/api\/v1\/manager\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:geometry|weather-context|current-condition|recorded-context)$/.test(path)||/^\/api\/v1\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/soil-documents$/.test(path);
  const nativeTwinRead=path==="/api/v1/manager/fields/field_test_cook_station_context/customer-native-twin";
  if(init.method!=="GET"||(!landRead&&!nativeTwinRead&&!/^\/api\/v1\/manager\/fields(?:\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:observations\?.+|historical-forecast|crop-reviews(?:\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:scientific-result|knowledge-evidence))?))?$/.test(path)))return deny();
  try{
   if(!await matches())return deny();
   const r=await fetch(path,{...init,method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error"});
   if(r.status===401||r.status===403||!await matches())return deny();
   return r;
  }catch{return deny();}
 },[session]);
 async function logout(){
  if(!session||loggingOut.current)return;
  loggingOut.current=true;++epoch.current;setSession(null);setPending(true);setError(false);
  try{
   const r=await fetch("/auth/logout",{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"x-fdw-csrf":session.csrf}});
   const out=await r.json();
   if(!r.ok||out.localSessionCleared!==true||typeof out.endSessionUrl!=="string")throw Error();
   const end=new URL(out.endSessionUrl);
   if(end.origin!=="https://auth.fdw.localhost:18443"||end.pathname!=="/realms/fdw-local/protocol/openid-connect/logout")throw Error();
   window.location.assign(end.toString());
  }catch{setError(true);}
  finally{loggingOut.current=false;setPending(false);}
 }
 return <main>
  <header className="customerShellTopbar"><strong>{t("GEOX 经理观察 · 隔离接线","GEOX Manager Observe · isolated integration")}</strong>{session&&<button type="button" onClick={()=>void logout()}>{t("退出登录","Sign out")}</button>}</header>
  {pending?<p role="status">{t("核验正式会话","Checking formal session")}</p>:error?<section role="alert"><p>{t("会话或访问权限未确认，未保留旧数据。","Session or access not confirmed; previous data cleared.")}</p><button type="button" onClick={()=>void refresh()}>{t("重新核验","Check again")}</button><a href="/auth/login">{t("重新登录","Sign in again")}</a></section>:session?<CustomerWorkspacePage manager={{sessionKey:session.csrf,transport}}/>:<a href="/auth/login">{t("经理登录","Manager sign in")}</a>}
 </main>;
}
const root=document.getElementById("root");
if(!root)throw Error("R1_OBSERVE_ROOT_REQUIRED");
createRoot(root).render(<LocaleProvider><BrowserRouter><GatewayWorkspace/></BrowserRouter></LocaleProvider>);
