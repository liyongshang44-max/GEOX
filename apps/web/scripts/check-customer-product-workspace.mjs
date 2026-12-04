import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../src/app/App.tsx");
const layout = read("../src/layouts/CustomerLayout.tsx");
const api = read("../src/api/productProjection.ts");
const overview = read("../src/features/customer/pages/CustomerWorkspacePage.tsx");
const field = read("../src/features/customer/pages/CustomerFieldWorkspacePage.tsx");

for (const fragment of [
  '<Route path="workspace" element={<CustomerWorkspacePage />} />',
  '<Route path="workspace/fields/:fieldRef" element={<CustomerFieldWorkspacePage />} />',
]) {
  assert.ok(app.includes(fragment), "missing FOUI customer route: " + fragment);
}

assert.ok(layout.includes('to: "/customer/workspace"'), "workspace navigation is missing");
assert.ok(api.includes('"/api/product/v1/overview"'), "overview must use canonical Product API");
assert.ok(api.includes('"/api/product/v1/fields/"'), "field workspace must use canonical Product API");
assert.ok(api.includes('method: "GET"'), "Product API client must remain GET-only");
assert.doesNotMatch(api, /method:\s*"(POST|PUT|PATCH|DELETE)"/, "Product API client must not expose write methods");

const customerPages = overview + "\n" + field;
assert.doesNotMatch(customerPages, /fetchCustomerDashboardAggregate|customerReports|\/api\/v1\/customer|\/api\/v1\/reports/, "new workspace must not consume legacy Customer or Report APIs");
assert.ok(customerPages.includes("UNAVAILABLE"), "unavailable states must remain explicit");
assert.ok(field.includes("Dispatch"), "field workspace must state the Dispatch evidence boundary");
assert.ok(field.includes("Outbox"), "field workspace must state the Outbox evidence boundary");
assert.ok(field.includes("Receipt"), "field workspace must state the Receipt evidence boundary");
assert.ok(field.includes("不可用不代表未执行"), "unknown execution must not be rendered as non-execution");

console.log("CUSTOMER_PRODUCT_WORKSPACE_CHECK PASS");
