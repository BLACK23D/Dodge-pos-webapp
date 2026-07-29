import { access, readFile } from "node:fs/promises";
import process from "node:process";

const root = new URL(".", import.meta.url);
const failures = [];
const requireCheck = (condition, message) => {
  if (!condition) failures.push(message);
};
const read = (path) => readFile(new URL(path, root), "utf8");

const [html, config, serviceWorker, vercel] = await Promise.all([
  read("index.html"),
  read("config.js"),
  read("sw.js"),
  read("vercel.json"),
]);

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

requireCheck(/ALLOW_SIGNUP:\s*false/.test(config), "Production signup must remain disabled");
requireCheck(!/service[_-]?role/i.test(config), "Client config must not contain a service-role key");
requireCheck(
  vercel.includes("Strict-Transport-Security") &&
    vercel.includes("frame-ancestors 'none'") &&
    vercel.includes("object-src 'none'"),
  "Vercel security headers are incomplete",
);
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
