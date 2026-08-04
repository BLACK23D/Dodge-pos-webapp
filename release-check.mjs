import { readFile } from "node:fs/promises";
import process from "node:process";
import vm from "node:vm";

const source = await readFile(new URL("config.js", import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: "config.js" });
const config = sandbox.window.POS_CONFIG || {};
const failures = [];

for (const key of ["RELEASE_VERSION", "SUPPORT_URL", "PRIVACY_URL", "TERMS_URL"]) {
  if (!String(config[key] || "").trim()) failures.push(`${key} is required`);
}
for (const key of ["SUPPORT_URL", "PRIVACY_URL", "TERMS_URL"]) {
  const value = String(config[key] || "").trim();
  if (value && !/^https:\/\//i.test(value)) failures.push(`${key} must use HTTPS`);
}
if (config.ALLOW_SIGNUP !== false) failures.push("Public signup must remain disabled");
if (process.env.REQUIRE_CATALOG_CACHE === "true" && config.ENABLE_CATALOG_CACHE !== true) {
  failures.push("ENABLE_CATALOG_CACHE must be true for this release");
}
if (
  config.ENABLE_CATALOG_CACHE === true &&
  process.env.CATALOG_CACHE_DEPLOYMENT_VERIFIED !== "true"
) {
  failures.push(
    "CATALOG_CACHE_DEPLOYMENT_VERIFIED=true is required after staging HIT/MISS/STALE/BYPASS checks",
  );
}

if (failures.length) {
  console.error(`Production release blocked:\n${failures.map((item) => `- ${item}`).join("\n")}`);
  process.exit(1);
}
console.log(`Production release configuration passed for ${config.RELEASE_VERSION}.`);
