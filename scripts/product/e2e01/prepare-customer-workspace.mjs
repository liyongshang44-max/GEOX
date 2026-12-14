// Owner-operated preparation, not an IdP administrator or deployment command.
// Bind an actual independently provisioned Keycloak user; no password/token input.
// The caller must create and assign /fdw-customer-<subject> in fdw-local.
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {customerWorkspaceProfile} from './contract.mjs';
const [existingConfig,outDir,subject,farmName,expiresAt,approvalRef,actions,...rest]=process.argv.slice(2);
if(rest.length||![existingConfig,outDir,subject,farmName,expiresAt,approvalRef,actions].every(Boolean))throw Error('USAGE: node prepare-customer-workspace.mjs existing-config.json new-directory actual-keycloak-subject "farm name" expires-at-UTC owner-approval-ref comma-separated-approved-field-actions');
const original=JSON.parse(readFileSync(resolve(existingConfig),'utf8')),out=resolve(outDir);
if(existsSync(out)||original.customerWorkspace!==undefined||original.subject===subject||!original.fdwKit||!original.migrationSubject||!original.migrationSource||!original.migrationPhysical)throw Error('CUSTOMER_PREPARATION_INPUT_INVALID');
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:farmName,revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:actions.split(','),approval_ref:approvalRef,expires_at:expiresAt};
const profile=customerWorkspaceProfile(policy,subject);
if(!policy.field_grants.includes('READ_FIELD_GEOMETRY')||Date.parse(expiresAt)<=Date.now())throw Error('CUSTOMER_APPROVAL_INVALID');
// Preserve only existing non-secret binding metadata. Never copy old grants,
// sources, credentials, display selections or scientific authority.
const config={fdwKit:original.fdwKit,ownerPolicy:join(out,'owner-land-grants.json'),subject,writeAdmitted:true,pgContainerId:original.pgContainerId,migrationSubject:original.migrationSubject,migrationSource:original.migrationSource,migrationPhysical:original.migrationPhysical,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY'};
mkdirSync(out);
writeFileSync(config.ownerPolicy,JSON.stringify(policy,null,2)+'\n',{flag:'wx',mode:0o600});
writeFileSync(join(out,'config.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({status:'PREPARED_NOT_INSTALLED',test_only:true,production_hold:true,farm_name:profile.farm_name,required_keycloak_group:profile.requiredGroup,field_id:profile.field_id,scope:profile.scope,config_path:join(out,'config.json'),expires_at:policy.expires_at,actual_identity_and_membership_verified:false,service_started:false,database_written:false}));
