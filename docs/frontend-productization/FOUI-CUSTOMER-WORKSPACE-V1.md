# FOUI Customer Workspace V1

Status: frontend candidate; not released.

## Routes

- \`/customer/workspace\`: customer overview backed by \`GET /api/product/v1/overview\`.
- \`/customer/workspace/fields/:fieldRef\`: field workspace backed by \`GET /api/product/v1/fields/:fieldRef\`.

The existing Customer Portal routes remain intact. This successor surface does not add new consumers of \`/api/v1/customer/*\`, \`/api/v1/reports/*\`, or \`/api/v1/fields/portfolio\`.

## Data and authority boundary

- The browser uses the existing authenticated GEOX Customer/Client session and API client. The server derives tenant, project, group, role, and allowed field scope from the authenticated principal.
- This surface does not directly consume the FDW real-manager OIDC session. The B5 real-manager browser/read proof remains TEST_ONLY; production manager identity-provider integration is a separate governed item.
- The browser does not submit scope values to broaden access, hold database credentials, or use a service-wide bearer token.
- The UI is a read-only consumer of \`FOUI_PRODUCT_PROJECTION\`; it does not create approvals, tasks, dispatches, receipts, acceptances, Outcomes, or scientific conclusions.
- \`generated_at\` is labelled as projection generation time. A \`CURRENT\` reporting pointer is not presented as a wall-clock freshness guarantee.
- Missing display names and area values remain unavailable; raw field identifiers are not promoted to customer display names.

## Wave-02 limitations retained in the UI

- Attention, recent Operations, Reports, execution evidence, Outcomes, History, Capability Availability, and Geometry remain explicit unavailable/limited collections where the API reports them unavailable.
- An unavailable attention collection is not presented as “no attention”.
- An unavailable execution-evidence collection is not presented as “not executed”, “failed”, or “no receipt”.
- Root-zone numerical state is displayed only when the Product Projection returns an available exact state. Water-stress interpretation and confidence remain “not established” unless the source contract changes.

## B3 recovery presentation boundary

Wave-02 Field Workspace does not contain per-event Dispatch, Outbox, and Receipt state. The page states this limitation explicitly. It does not infer retry eligibility, execution failure, or non-execution from an absent Receipt.

B3-A execution recovery remains an authority-owned Queue/Executor contract. This UI candidate does not modify Queue claim, lease, Dispatch, Receipt, or recovery transitions.

## Verification

- \`pnpm --filter @geox/web typecheck\`
- \`pnpm --filter @geox/web build\`
- \`pnpm --filter @geox/web check:customer-product-workspace\`

These checks qualify the frontend candidate only; they do not establish Product API deployment or customer production release.
