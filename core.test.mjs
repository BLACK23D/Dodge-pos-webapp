import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source=await readFile(new URL("core.js",import.meta.url),"utf8");
const sandbox={globalThis:{}};
vm.runInNewContext(source,sandbox,{filename:"core.js"});
const core=sandbox.globalThis.POS_CORE;

test("offline queue accepts only cash sales",()=>{
  assert.equal(core.canQueueOfflineOrder("SALE","CASH"),true);
  assert.equal(core.canQueueOfflineOrder("PURCHASE","CASH"),false);
  assert.equal(core.canQueueOfflineOrder("SALE","MPESA"),false);
});

test("retryable network failures include aborts and timeouts",()=>{
  assert.equal(core.isRetryableNetworkError(true,"The operation was aborted"),true);
  assert.equal(core.isRetryableNetworkError(true,"Request timed out"),true);
  assert.equal(core.isRetryableNetworkError(true,"permission denied"),false);
  assert.equal(core.isRetryableNetworkError(false,"unknown"),true);
});

test("admin pagination stays within available pages",()=>{
  assert.equal(core.nextBoundedPage(0,"previous",101,50),0);
  assert.equal(core.nextBoundedPage(0,"next",101,50),1);
  assert.equal(core.nextBoundedPage(2,"next",101,50),2);
});
