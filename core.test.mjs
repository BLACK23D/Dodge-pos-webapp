import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source=await readFile(new URL("core.js",import.meta.url),"utf8");
const sandbox={globalThis:{},URL};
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

test("voice quantities are positive safe integers capped at fifty",()=>{
  assert.equal(core.boundedVoiceQuantity(3),3);
  assert.equal(core.boundedVoiceQuantity(999999999),50);
  assert.equal(core.boundedVoiceQuantity(-1),1);
  assert.equal(core.boundedVoiceQuantity(Number.MAX_VALUE),1);
});

test("product images enforce supported types and five megabyte limit",()=>{
  assert.equal(core.validProductImage({size:1024,type:"image/jpeg"}),true);
  assert.equal(core.validProductImage({size:6*1024*1024,type:"image/jpeg"}),false);
  assert.equal(core.validProductImage({size:1024,type:"image/svg+xml"}),false);
  assert.equal(core.validProductImage({size:1024,type:"text/html"}),false);
});

test("product image URLs allow only app, project storage and Open Food Facts",()=>{
  const base="https://pos.example.com/";
  const supabase="https://project.supabase.co";
  assert.equal(core.allowedProductImageUrl("/images/item.png",base,supabase),"https://pos.example.com/images/item.png");
  assert.equal(core.allowedProductImageUrl("https://project.supabase.co/storage/v1/object/sign/product-images/a",base,supabase).startsWith(supabase),true);
  assert.equal(core.allowedProductImageUrl("https://images.openfoodfacts.org/images/products/a.jpg",base,supabase).startsWith("https://images.openfoodfacts.org/"),true);
  assert.equal(core.allowedProductImageUrl("https://tracker.example.net/pixel.png",base,supabase),"");
  assert.equal(core.allowedProductImageUrl("javascript:alert(1)",base,supabase),"");
});
