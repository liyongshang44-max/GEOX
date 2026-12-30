// Product-owned static runtime assets. Keep separate from shared Runtime entrypoint
// packaging so changes here do not mutate B-Line's commercial principal bootstrap surface.
const fs = require("node:fs");
const path = require("node:path");

const base = path.resolve(__dirname, "..");
const dist = path.join(base, "dist");
const copy = (relative) => {
  const source = path.join(base, relative);
  const destination = path.join(dist, "apps", "server", relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
};

copy(path.join("src", "domain", "agronomy", "preseason-soil-acidity-v1.mjs"));
copy(path.join("src", "domain", "agronomy", "production-evidence-v1.mjs"));
// Include the exact transitive runtime modules for the existing scientific
// consumers. TypeScript emits .ts but does not copy these .mjs sources.
for (const name of [
  "nl-grain-maize-sowing-v1.mjs",
  "nl-maize-n-reference-v1.mjs",
  "nl-maize-n-method-profiles-v1.mjs",
  "nl-maize-n-reference-v1-historical-evaluator-v1.mjs",
  "maize-irrigation-reference-v1.mjs",
  "irrigation-depth-conversion-v1.mjs",
  "nl-maize-pk-reference-v1.mjs",
  "manager-production-science-reference-v1.mjs",
  "manager-production-science-source-catalog-v1.mjs",
  "manager-cbs-archive-region-reference-v1.mjs",
]) {
  copy(path.join("src", "domain", "agronomy", name));
}
copy(path.join("src", "services", "field-region-ne50m-v5.1.2.json"));
