// Local customer-identity adapter for exact FDW PR #6 provider-neutral contract.
// It never issues tokens, scientific authority, or fallback principals.
// Actual IdP membership and revocation must still be proven on the user's host.
import {createHash} from 'node:crypto';

const nonempty = (value, label) => {
  if (typeof value !== 'string' || !value.length) throw Object.assign(new Error(label), {code: label});
  return value;
};
const denied = (code) => Object.assign(new Error(code), {code});
const stamp = () => new Date().toISOString();
const ref = (issuer, id, version = '1') => ({issuer,id,version});
const signedId = text => 'sha256:' + createHash('sha256').update(text).digest('hex');

export async function createIdentity(config, {http=fetch} = {}) {
  const {formalIdentityModuleUrl, issuer, audience, siteClientId, siteClientSecret, tenants, providerConfigVersion} = config ?? {};
  nonempty(formalIdentityModuleUrl, 'FDW_FORMAL_IDENTITY_URL_REQUIRED');
  nonempty(issuer, 'KEYCLOAK_ISSUER_REQUIRED');
  nonempty(audience, 'KEYCLOAK_AUDIENCE_REQUIRED');
  nonempty(siteClientId, 'KEYCLOAK_CLIENT_ID_REQUIRED');
  nonempty(siteClientSecret, 'KEYCLOAK_CLIENT_SECRET_REQUIRED');
  nonempty(providerConfigVersion, 'KEYCLOAK_MAPPING_VERSION_REQUIRED');
  if (!tenants || typeof tenants !== 'object' || Array.isArray(tenants) || !Object.keys(tenants).length) {
    throw denied('KEYCLOAK_SCOPE_MAPPING_REQUIRED');
  }
  const declaredIssuer = new URL(issuer);
  if (declaredIssuer.protocol !== 'https:' || declaredIssuer.search || declaredIssuer.hash || declaredIssuer.username) throw denied('KEYCLOAK_ISSUER_INVALID');
  if (!declaredIssuer.pathname.match(/^\/realms\/[a-zA-Z0-9._-]+$/)) throw denied('KEYCLOAK_ISSUER_INVALID');
  const root = issuer.replace(/\/$/, '');
  const {createFormalIdentityBoundary, createJwtCredentialVerifier, createPinnedJwksResolver} = await import(formalIdentityModuleUrl);
  const jwksUri = root + '/protocol/openid-connect/certs';
  const introspectionUri = root + '/protocol/openid-connect/token/introspect';
  const userinfoUri = root + '/protocol/openid-connect/userinfo';
  const resolveSigningKey = createPinnedJwksResolver({jwksUri,issuer,http,transport:http});
  const fresh = new Map();

  async function responseBody(uri, options) {
    let r;
    try { r = await http(uri,{redirect:'error',signal:AbortSignal.timeout(5_000),...options}); }
    catch { throw denied('IDENTITY_UNAVAILABLE'); }
    if (!r?.ok) throw denied('IDENTITY_UNAVAILABLE');
    let raw;
    try { raw=await r.text(); } catch { throw denied('IDENTITY_UNAVAILABLE'); }
    if (raw.length > 65_536) throw denied('IDENTITY_UNAVAILABLE');
    try { return JSON.parse(raw); } catch { throw denied('IDENTITY_UNAVAILABLE'); }
  }

  const verifier = createJwtCredentialVerifier({
    issuer, audience, providerConfigVersion, mode:config.mode ?? 'customer',
    allowedAlgorithms:['RS256'], resolveSigningKey,
    async credentialStatus({credential,subject,credential_ref}) {
      const form = new URLSearchParams({token:credential,client_id:siteClientId,client_secret:siteClientSecret});
      const introspection=await responseBody(introspectionUri,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:form});
      if (introspection.active !== true) return {status:'REVOKED'};
      if (introspection.sub !== subject || (introspection.client_id && introspection.client_id !== siteClientId)) throw denied('IDENTITY_TRUST_MISMATCH');
      const info=await responseBody(userinfoUri,{method:'GET',headers:{authorization:'Bearer '+credential}});
      if (info.sub !== subject) throw denied('MEMBERSHIP_SUBJECT_MISMATCH');
      // A live UserInfo group projection is required on every request. If the mapper
      // disappears or errors, fail closed rather than use a stale access-token group.
      if (!Array.isArray(info.groups) || !info.groups.every(x=>typeof x==='string')) throw denied('CUSTOMER_DIRECTORY_NOT_CONFIGURED');
      const now=Date.now();
      if (fresh.size > 32) fresh.clear();
      fresh.set(credential_ref,{subject,groups:[...info.groups],until:now+4_000});
      return {status:'ACTIVE',checked_at:stamp(),valid_until:new Date(now+30_000).toISOString(),source_ref:ref(issuer,'introspection-current')};
    }
  });
  const directory={
    kind:'EXTERNAL_DIRECTORY',
    async resolveMembership({subject_ref,canonical_tenant_ref,credential_ref}) {
      const proof=fresh.get(credential_ref);
      fresh.delete(credential_ref);
      if (!proof || Date.now()>=proof.until || proof.subject!==subject_ref.subject) throw denied('IDENTITY_UNAVAILABLE');
      const selected=Object.values(tenants).find(x=>x?.canonicalTenantRef?.id===canonical_tenant_ref.id && x?.canonicalTenantRef?.issuer===canonical_tenant_ref.issuer && x?.canonicalTenantRef?.version===canonical_tenant_ref.version);
      if (!selected) throw denied('TENANT_BINDING_DENIED');
      const group=nonempty(selected.requiredGroup,'KEYCLOAK_GROUP_REQUIRED');
      if (!proof.groups.includes(group)) throw denied('MEMBERSHIP_DENIED');
      const grants=selected.resourceGrants;
      if (!Array.isArray(grants) || !grants.every(x=>x && typeof x.field_id==='string' && typeof x.crop_cycle_id==='string' && Array.isArray(x.actions))) throw denied('RESOURCE_POLICY_REQUIRED');
      const capabilities=selected.capabilities ?? [];
      const now=Date.now();
      return {
        status:'VERIFIED',subject_ref,
        canonical_tenant_ref:structuredClone(selected.canonicalTenantRef),
        organization_ref:structuredClone(selected.organizationRef),
        membership_ref:ref(issuer,'group:'+group),
        membership_status:'ACTIVE',organization_status:'ACTIVE',tenant_status:'ACTIVE',mapping_status:'ACTIVE',
        membership_checked_at:new Date(now).toISOString(),valid_until:new Date(now+30_000).toISOString(),
        mapping_version:providerConfigVersion,source_ref:ref(issuer,'userinfo-live-groups'),
        resource_grants:structuredClone(grants),capabilities:structuredClone(capabilities)
      };
    }
  };
  return createFormalIdentityBoundary({issuer,audience,providerConfigVersion,verifier,directory,mode:config.mode ?? 'customer'});
}
