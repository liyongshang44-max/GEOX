// Browser acceptance entrypoint, not included in the production Vite entry.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {managerApi,type CustomerNativeTwin} from '../../api/managerWorkspaceV1';
import CustomerNativeTwinPanelV1 from './CustomerNativeTwinPanelV1';
import CustomerNativeScenarioPanelV1 from './CustomerNativeScenarioPanelV1';
const root=document.getElementById('root')!;
const field=decodeURIComponent(root.dataset.field??'');
const api=managerApi((path,init)=>fetch(path,init));
function Fixture(){
 const [native,setNative]=React.useState<CustomerNativeTwin|null>(null),[error,setError]=React.useState('');
 React.useEffect(()=>{let active=true;api.customerNativeTwin(field).then(x=>{if(active)setNative(x);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]);
 return <><p>TEST_ONLY fixture manager session; not Keycloak</p>{error&&<p role="alert">{error}</p>}{native&&<><CustomerNativeTwinPanelV1 language="zh" result={native}/><CustomerNativeScenarioPanelV1 language="zh" result={native} calculate={b=>api.customerNativeScenarios(field,b)}/></>}</>;
}
createRoot(root).render(<Fixture/>);
