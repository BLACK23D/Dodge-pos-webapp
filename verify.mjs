import { access, readFile } from "node:fs/promises";
import process from "node:process";

const root = new URL(".", import.meta.url);
const failures = [];
const requireCheck = (condition, message) => {
  if (!condition) failures.push(message);
};
const read = (path) => readFile(new URL(path, root), "utf8");

const [html, appScript, config, serviceWorker, vercel] = await Promise.all([
  read("index.html"),
  read("app.js"),
  read("config.js"),
  read("sw.js"),
  read("vercel.json"),
]);

const workflow = await read(".github/workflows/ci.yml");
const actionReferences = workflow
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => /^-?\s*uses:/.test(line));
requireCheck(actionReferences.length > 0, "CI workflow has no action references");
for (const reference of actionReferences) {
  requireCheck(
    /@[0-9a-f]{40}(?:\s+#\s+[^\s]+)?$/.test(reference),
    `CI contains a mutable action reference: ${reference}`,
  );
}

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
requireCheck(!duplicateIds.length, `Duplicate element IDs: ${duplicateIds.join(", ")}`);

const localAssets = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1].split(/[?#]/)[0])
  .filter((path) =>
    path &&
    !path.startsWith("http") &&
    !path.startsWith("#") &&
    !path.includes("${")
  );
for (const path of new Set(localAssets)) {
  try {
    await access(new URL(path, root));
  } catch {
    failures.push(`Missing local asset: ${path}`);
  }
}

const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
for (const [index, match] of inlineScripts.entries()) {
  try {
    new Function(match[1]);
  } catch (error) {
    failures.push(`Inline script ${index + 1} does not parse: ${error.message}`);
  }
}
requireCheck(inlineScripts.length === 0, "Production HTML must not contain inline scripts");
requireCheck(!/\sonclick=|\sstyle=/i.test(html), "Production HTML contains inline behavior or styles");
requireCheck(!/\.style\./.test(appScript), "Application script must not create inline styles");

requireCheck(/ALLOW_SIGNUP:\s*false/.test(config), "Production signup must remain disabled");
for (const gate of ["ENABLE_MPESA", "ENABLE_ETIMS", "ENABLE_AUTOMATIC_WHATSAPP"]) {
  requireCheck(
    new RegExp(`${gate}:\\s*false`).test(config),
    `${gate} must remain false until provider acceptance is recorded`,
  );
}
requireCheck(!/service[_-]?role/i.test(config), "Client config must not contain a service-role key");
requireCheck(
  /ENABLE_CATALOG_CACHE:\s*(?:true|false)/.test(config),
  "Catalog cache feature flag must be an explicit boolean",
);
for (const key of ["RELEASE_VERSION", "SUPPORT_URL", "PRIVACY_URL", "TERMS_URL"]) {
  requireCheck(new RegExp(`${key}:`).test(config), `Client config is missing ${key}`);
}
requireCheck(
  appScript.includes('"BarcodeDetector" in globalThis') &&
    !appScript.includes("Html5Qrcode"),
  "Barcode scanning must preserve strict CSP and provide a safe support check",
);
requireCheck(
  appScript.includes('functions.invoke("catalog-read"') &&
    appScript.includes("loadCatalogDirect()") &&
    appScript.includes("bypassCatalogCacheOnce=true"),
  "Catalog caching must retain database fallback and invalidation bypass",
);
requireCheck(
  appScript.includes('rpc("posinv_get_catalog_page"') &&
    appScript.includes('rpc("posinv_get_low_stock_page"') &&
    appScript.includes("isMissingPagedCatalogRpc") &&
    appScript.includes("catalogServerPaging=true") &&
    appScript.includes("catalogSearchTimer=setTimeout"),
  "Catalog and low-stock reads must retain server pagination, search debounce, and rolling fallback",
);
requireCheck(
  appScript.includes("CORE.canQueueOfflineOrder") &&
    appScript.includes("CORE.isRetryableNetworkError") &&
    appScript.includes("CORE.nextBoundedPage"),
  "Runtime safety guards must protect offline queuing, retries, and admin pagination",
);
requireCheck(
  appScript.includes("catalogRenderLimit=80") &&
    appScript.includes('data-load-more'),
  "Catalog rendering must remain bounded for mobile devices",
);
requireCheck(
  vercel.includes("Strict-Transport-Security") &&
    vercel.includes("frame-ancestors 'none'") &&
    vercel.includes("object-src 'none'"),
  "Vercel security headers are incomplete",
);
requireCheck(!vercel.includes("'unsafe-inline'"), "CSP must not allow unsafe-inline");
requireCheck(
  /if\s*\(req\.method\s*!==\s*"GET"/.test(serviceWorker),
  "Service worker must bypass non-GET requests",
);
requireCheck(
  /res\.ok/.test(serviceWorker),
  "Service worker must not persist failed responses",
);
requireCheck(
  Buffer.byteLength(html) <= 150_000,
  "index.html exceeds the 150 KB release budget",
);

if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`Web repository checks passed (${ids.length} IDs, ${new Set(localAssets).size} local assets).`);
