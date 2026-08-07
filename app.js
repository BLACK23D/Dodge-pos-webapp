const CFG = window.POS_CONFIG || {};
const CORE=globalThis.POS_CORE;
if(!CORE)throw new Error("POS runtime guards failed to load");
const REQUEST_TIMEOUT_MS=15000;
function timeoutSignal(ms=REQUEST_TIMEOUT_MS){
  if(typeof AbortSignal.timeout==="function")return AbortSignal.timeout(ms);
  const controller=new AbortController();
  setTimeout(()=>controller.abort(new DOMException("Request timed out","TimeoutError")),ms);
  return controller.signal;
}
function boundedQuery(query,ms=REQUEST_TIMEOUT_MS){
  return typeof query.abortSignal==="function"
    ?query.abortSignal(timeoutSignal(ms))
    :query;
}
function boundedFetch(input,init={}){
  return fetch(input,{
    ...init,
    signal:init.signal||timeoutSignal()
  });
}
let STORE_SETTINGS={
  store_name:CFG.STORE_NAME||"Dodge POS",currency:CFG.CURRENCY||"KSh ",
  tax_name:CFG.TAX_NAME||"VAT",tax_mode:"NON_VAT",
  general_vat_rate:Number(CFG.TAX_RATE||0),tax_inclusive:true,
  low_stock:Number(CFG.LOW_STOCK||10),default_language:"en",
  store_profile:"GENERAL",owner_phone:"",require_shift:false,
  mpesa_shortcode:"",mpesa_shortcode_type:"TILL",timezone:"Africa/Nairobi"
};
const money = (n)=> (STORE_SETTINGS.currency||"KSh ") + (Math.round(Number(n||0)*100)/100).toFixed(2);
const round2 = (n)=> Math.round(n*100)/100;
const $ = (id)=>document.getElementById(id);
const taxRate=()=>Number(STORE_SETTINGS.general_vat_rate||0);
const lowStock=()=>Number(STORE_SETTINGS.low_stock||10);
const escapeHtml = (value)=>String(value??"").replace(/[&<>"']/g,(ch)=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
const safeImageUrl = (value)=>{
  if(!value)return "";
  try{
    const url=new URL(String(value),location.href);
    return ["http:","https:","blob:"].includes(url.protocol)?url.href:"";
  }catch(_){ return ""; }
};
const publicError=(error,fallback="The request could not be completed. Try again.")=>{
  const message=String(error?.message||error||"");
  reportClientError(error,"client-operation");
  if(/failed to fetch|network|timeout|timed out|abort/i.test(message))return "Connection failed. Check your internet and try again.";
  if(/permission|not authorized|forbidden|manager required/i.test(message))return "You do not have permission to perform this action.";
  if(/already exists|duplicate/i.test(message))return "That record already exists. Review the details and try again.";
  if(/subscription.*(inactive|expired)|inactive.*subscription/i.test(message))return "This shop subscription is inactive. Contact the administrator.";
  if(/insufficient stock|out of stock|unknown product|inactive product/i.test(message))return "The sale could not be completed because product stock changed. Refresh and try again.";
  if(/shift.*(required|open|closed)|open.*shift/i.test(message))return "Check the active shift before continuing.";
  return fallback;
};
const notify=(message,type="")=>{
  const item=document.createElement("div");
  item.className=`toast${type?` ${type}`:""}`;
  item.textContent=message;
  $("toastRegion").appendChild(item);
  setTimeout(()=>item.remove(),7000);
};
let activeDialog=null,dialogReturnFocus=null;
let interactionResolver=null;
function openDialog(id,focusId){
  const dialog=$(id);
  dialogReturnFocus=document.activeElement;
  dialog.classList.remove("hidden");
  document.querySelectorAll("body>div").forEach(element=>{
    if(element!==dialog&&element.id!=="toastRegion"){
      element.inert=true;
      element.setAttribute("aria-hidden","true");
    }
  });
  activeDialog=dialog;
  const target=focusId?$(focusId):dialog.querySelector("button,input,select,[tabindex]:not([tabindex='-1'])");
  setTimeout(()=>target?.focus(),0);
}
function closeDialog(id,returnFocusId){
  const dialog=$(id);
  dialog.classList.add("hidden");
  if(activeDialog!==dialog)return;
  document.querySelectorAll("body>div").forEach(element=>{
    element.inert=false;
    element.removeAttribute("aria-hidden");
  });
  activeDialog=null;
  const target=returnFocusId?$(returnFocusId):dialogReturnFocus;
  setTimeout(()=>target?.focus?.(),0);
}
document.addEventListener("keydown",(event)=>{
  if(!activeDialog)return;
  if(event.key==="Escape"){
    if(activeDialog.id==="passwordUpdateModal")return;
    const closeById={
      resetRequestModal:()=>closeDialog("resetRequestModal","forgotBtn"),
      shopModal:closeShopModal,
      tenderModal:closeTender,
      receipt:closeReceipt,
      addModal:()=>closeDialog("addModal","addBtn"),
      scanModal:stopScan,
      drawer:closeCart,
      interactionModal:()=>finishInteraction(null)
    }[activeDialog.id];
    if(closeById){event.preventDefault();closeById();}
    return;
  }
  if(event.key!=="Tab")return;
  const focusable=[...activeDialog.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])")]
    .filter(element=>element.getClientRects().length);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
});
function askUser({title,message,input=false,defaultValue="",confirmLabel="Continue"}){
  if(interactionResolver)return Promise.reject(new Error("Another confirmation is already open"));
  $("interactionTitle").textContent=title;
  $("interactionMessage").textContent=message;
  $("interactionInputField").classList.toggle("hidden",!input);
  $("interactionInput").value=defaultValue;
  $("interactionConfirm").textContent=confirmLabel;
  openDialog("interactionModal",input?"interactionInput":"interactionConfirm");
  return new Promise(resolve=>{interactionResolver=resolve;});
}
function finishInteraction(value){
  const resolve=interactionResolver;
  interactionResolver=null;
  closeDialog("interactionModal");
  resolve?.(value);
}
const askConfirm=(message,title="Confirm action")=>askUser({title,message,confirmLabel:"Confirm"}).then(value=>value===true);
const askText=(message,defaultValue="",title="Enter details")=>askUser({title,message,input:true,defaultValue,confirmLabel:"Continue"});
$("interactionForm").onsubmit=event=>{
  event.preventDefault();
  finishInteraction($("interactionInputField").classList.contains("hidden")?true:$("interactionInput").value);
};
$("interactionCancel").onclick=()=>finishInteraction(null);

let sb, session=null, sessionContext=null, cashier="", userRole="Staff", mode="SALE", recoveringPassword=false,passwordFlow="recovery";
let PRODUCTS=[], STOCK={}, CUSTOMERS=[], VENDORS=[];
let activeCat="All", activeSub="All", cart=new Map(), curView="pos", checkoutRequestId=null;
let payMethod="CASH", mpesaIntent=null, activeShift=null, ownerReport=null, appLanguage="en";
let adminShopRows=[], adminShopTotal=0, adminSummary=null, adminSearchTimer=null;
let adminServerPaging=true;
let adminFormMode="create", adminTargetShopId=null, selectedAdminPlan="MONTHLY";
let adminCreateRequestId=null;
let loadDataInFlight=null,bypassCatalogCacheOnce=false;
let adminPage=0;
let catalogRenderLimit=80;
let catalogServerPaging=null,catalogCursor=null,catalogHasMore=false,catalogTotal=0,catalogFacets=[],catalogSummary=null;
let catalogSearchTimer=null,catalogRequestSequence=0;
let LOW_STOCK_ROWS=[],lowStockCursor=null,lowStockHasMore=false;
const ADMIN_PAGE_SIZE=50,CATALOG_RENDER_STEP=80;

const I18N={
  en:{sale:"Sale",orders:"Orders",stock:"Stock",duka:"Duka",search:"Search products",
      ops:"Duka operations",shift:"Cashier shift",supplier:"Supplier restocking",
      expiry:"Batch & expiry alerts",report:"Owner report",settings:"Kenya settings",
      prepare:"Prepare order",share:"Share on WhatsApp",send:"Send automatically"}
};
function applyLanguage(language){
  appLanguage="en";
  const t=I18N[appLanguage];
  document.documentElement.lang=appLanguage;
  $("navPosLabel").textContent=t.sale;$("navOrdersLabel").textContent=t.orders;
  $("navStockLabel").textContent=t.stock;$("navOpsLabel").textContent=t.duka;
  $("search").placeholder=t.search;$("opsHeading").textContent=t.ops;
  $("shiftHeading").textContent=t.shift;$("supplierHeading").textContent=t.supplier;
  $("expiryHeading").textContent=t.expiry;$("reportHeading").textContent=t.report;
  $("settingsHeading").textContent=t.settings;$("createRestockBtn").textContent=t.prepare;
  $("shareReportBtn").textContent=t.share;$("sendReportBtn").textContent=t.send;
  localStorage.setItem("pos-language",appLanguage);
}

const CAT_TILE = {
  "Drinks & Beverages":"images/cat-drinks.svg?v=2","Breads & Cereals":"images/cat-breads.svg?v=2",
  "Meats & Seafood":"images/cat-meats.svg?v=2","Dairy & Eggs":"images/cat-dairy.svg?v=2",
  "Frozen Food":"images/cat-frozen.svg?v=2","Fruits & Vegetables":"images/cat-fruits.svg?v=2"
};
const tileFor=(c)=>CAT_TILE[c]||"images/cat-drinks.svg?v=2";
const imgFor=(p)=>safeImageUrl(p.resolved_image_url||p.image_url)||tileFor(p.category);
function productImagePath(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  if(!/^https?:/i.test(raw))return /^[a-f0-9-]{36}\/[^/].+/i.test(raw)?raw:"";
  try{
    const url=new URL(raw);
    const marker="/storage/v1/object/public/product-images/";
    const index=url.pathname.indexOf(marker);
    return index>=0?decodeURIComponent(url.pathname.slice(index+marker.length)):"";
  }catch(_){return "";}
}
async function hydrateProductImages(products){
  const paths=[...new Set(products.map(product=>productImagePath(product.image_url)).filter(Boolean))];
  if(!paths.length)return products;
  const signedByPath=new Map();
  for(let index=0;index<paths.length;index+=400){
    const batches=[];
    for(let offset=index;offset<Math.min(paths.length,index+400);offset+=100)batches.push(paths.slice(offset,offset+100));
    const results=await Promise.all(batches.map(batch=>sb.storage.from("product-images").createSignedUrls(batch,3600)));
    results.forEach(({data,error})=>{
      if(error){reportClientError(error,"product-image-signing");return;}
      (data||[]).forEach(item=>{if(item.path&&item.signedUrl)signedByPath.set(item.path,item.signedUrl);});
    });
  }
  products.forEach(product=>{
    const path=productImagePath(product.image_url);
    product.resolved_image_url=path?signedByPath.get(path)||"":safeImageUrl(product.image_url);
  });
  return products;
}
const unitOf=(p)=> mode==="SALE" ? Number(p.sales_price) : Number(p.purchase_price||0);
const canPurchase=()=>["Owner","Staff","Manager"].includes(userRole);
const canManage=()=>["Owner","Manager"].includes(userRole);
const newRequestId=()=>globalThis.crypto?.randomUUID?.()||
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,(char)=>{
    const value=Math.floor(Math.random()*16);
    return (char==="x"?value:(value&3)|8).toString(16);
  });
const resetCheckoutRequest=()=>{ checkoutRequestId=null; };
const isInviteCallback=()=>location.hash.includes("type=invite")||location.search.includes("type=invite");
const needsPasswordSetup=(user)=>Boolean(
  user?.user_metadata?.provisioning_request_id&&user.user_metadata.onboarding_complete!==true
);
const friendlyAuthError=(message)=>/invalid login credentials/i.test(message||"")
  ?"Email or password is incorrect."
  :(message||"Login failed.");
async function reportClientError(error,context="client"){
  const message=String(error?.message||error||"Unknown error").slice(0,500);
  console.error(`[${context}]`,message);
  if(!sb||!session)return;
  try{
    await sb.rpc("posinv_log_client_error",{
      p_context:String(context).slice(0,80),
      p_message:message,
      p_path:location.pathname.slice(0,200)
    });
  }catch(_){}
}
function configureReleaseLinks(){
  const links=[
    ["supportLink",CFG.SUPPORT_URL],
    ["privacyLink",CFG.PRIVACY_URL],
    ["termsLink",CFG.TERMS_URL]
  ];
  let visible=false;
  links.forEach(([id,value])=>{
    if(!value)return;
    const link=$(id);
    link.href=value;
    link.classList.remove("hidden");
    visible=true;
  });
  if(CFG.RELEASE_VERSION){
    $("releaseVersion").textContent=`v${CFG.RELEASE_VERSION}`;
    $("releaseVersion").classList.remove("hidden");
    visible=true;
  }
  $("loginLegal").classList.toggle("hidden",!visible);
}

// ---------- boot ----------
(function boot(){
  if(!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes("YOUR-PROJECT")){
    authError("⚠️ Add your Supabase URL and anon key to config.js first."); return;
  }
  sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY,{
    global:{fetch:boundedFetch}
  });
  sb.auth.onAuthStateChange((event,newSession)=>{
    if(event==="PASSWORD_RECOVERY"||(event==="SIGNED_IN"&&newSession&&needsPasswordSetup(newSession.user))){
      recoveringPassword=true;
      passwordFlow=event==="PASSWORD_RECOVERY"?"recovery":"invite";
      session=newSession;
      showPasswordUpdate();
    }
  });
  $("brandName").textContent=STORE_SETTINGS.store_name;
  $("storeName").textContent=STORE_SETTINGS.store_name;
  configureReleaseLinks();
  $("authToggle").classList.toggle("hidden",CFG.ALLOW_SIGNUP!==true);
  $("tTaxLbl").textContent=STORE_SETTINGS.tax_name;
  applyLanguage(localStorage.getItem("pos-language")||"en");
  const recoveryHint=location.hash.includes("type=recovery");
  sb.auth.getSession().then(async({data})=>{
    if(data.session&&(recoveryHint||isInviteCallback()||needsPasswordSetup(data.session.user))){
      session=data.session;
      recoveringPassword=true;
      passwordFlow=recoveryHint?"recovery":"invite";
      showPasswordUpdate();
      return;
    }
    if(data.session&&!recoveringPassword){
      session=data.session;
      try{
        await startApp();
      }catch(error){
        await sb.auth.signOut({scope:"local"}).catch(()=>{});
        session=null;
        authError(error?.message||"Unable to start the workspace. Sign in and try again.");
      }
    }
  }).catch(()=>authError("Unable to connect. Check your internet connection and try again."));
})();

// ---------- auth ----------
let signup=false;
$("authToggle").onclick=(e)=>{ e.preventDefault(); if(CFG.ALLOW_SIGNUP!==true)return; signup=!signup;
  $("authTitle").textContent=signup?"Create account":"Sign in";
  $("authSub").textContent=signup?"Set up a cashier login.":"Log in to start ringing up sales.";
  $("authBtn").textContent=signup?"Create account":"Sign in";
  $("nameField").classList.toggle("hidden",!signup);
  $("forgotBtn").classList.toggle("hidden",signup);
  $("authToggle").innerHTML=signup?'Have an account? <a href="#">Sign in</a>':'New here? <a href="#">Create an account</a>';
  clearMsg();
};
$("authBtn").onclick=async()=>{
  const email=$("fEmail").value.trim(), pass=$("fPass").value, name=$("fName").value.trim();
  if(!email||!pass) return authError("Enter your email and password.");
  if(!$("fEmail").checkValidity())return authError("Enter a valid email address.");
  $("authBtn").disabled=true; $("authBtn").textContent="Please wait…";
  try{
    if(signup){
      const {error}=await sb.auth.signUp({email,password:pass,options:{data:{name:name||email}}});
      if(error) throw error;
      const {data}=await sb.auth.getSession();
      if(!data.session){ authOk("Account created! You can sign in now."); signup=false; $("authToggle").click(); }
      else { session=data.session; startApp(); }
    }else{
      const {data,error}=await sb.auth.signInWithPassword({email,password:pass});
      if(error) throw error; session=data.session; await startApp();
    }
  }catch(err){ authError(friendlyAuthError(err.message)); }
  finally{ $("authBtn").disabled=false; $("authBtn").textContent=signup?"Create account":"Sign in"; }
};
function authError(m){$("authMsg").className="msg err";$("authMsg").textContent=m;}
function authOk(m){$("authMsg").className="msg ok";$("authMsg").textContent=m;}
function clearMsg(){$("authMsg").className="msg";$("authMsg").textContent="";}
$("forgotBtn").onclick=()=>{
  $("resetEmail").value=$("fEmail").value.trim();
  setModalMsg("resetMsg","");
  openDialog("resetRequestModal","resetEmail");
};
$("cancelResetBtn").onclick=()=>closeDialog("resetRequestModal","forgotBtn");
$("sendResetBtn").onclick=async()=>{
  const email=$("resetEmail").value.trim();
  if(!email||!$("resetEmail").checkValidity()) return setModalMsg("resetMsg","Enter a valid email address.","err");
  const button=$("sendResetBtn");
  button.disabled=true; button.textContent="Sending…"; setModalMsg("resetMsg","");
  try{
    const redirectTo=new URL(location.pathname,location.origin).href;
    const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo});
    if(error) throw error;
    setModalMsg("resetMsg","If an account exists, check your email for a reset link.","ok");
  }catch(err){ setModalMsg("resetMsg",publicError(err,"Unable to send the reset link. Try again."),"err"); }
  finally{ button.disabled=false; button.textContent="Send reset link"; }
};
function showPasswordUpdate(){
  $("login").classList.remove("hidden");
  $("app").classList.add("hidden");
  $("passwordUpdateTitle").textContent=passwordFlow==="invite"?"Create your password":"Choose a new password";
  $("updatePasswordBtn").textContent=passwordFlow==="invite"?"Create password":"Update password";
  setModalMsg("passwordUpdateMsg","");
  openDialog("passwordUpdateModal","newPassword");
}
$("updatePasswordBtn").onclick=async()=>{
  const password=$("newPassword").value, confirmation=$("confirmPassword").value;
  if(password.length<8) return setModalMsg("passwordUpdateMsg","Use at least 8 characters.","err");
  if(password!==confirmation) return setModalMsg("passwordUpdateMsg","Passwords do not match.","err");
  const button=$("updatePasswordBtn");
  button.disabled=true; button.textContent="Updating…"; setModalMsg("passwordUpdateMsg","");
  try{
    const metadata={...(session?.user?.user_metadata||{}),onboarding_complete:true};
    const {error}=await sb.auth.updateUser({password,data:metadata});
    if(error) throw error;
    await sb.auth.signOut({scope:"local"});
    history.replaceState({},document.title,location.pathname);
    recoveringPassword=false; session=null;
    closeDialog("passwordUpdateModal","fEmail");
    $("newPassword").value=""; $("confirmPassword").value="";
    authOk(passwordFlow==="invite"
      ?"Password created. Sign in with your new password."
      :"Password updated. Sign in with your new password.");
  }catch(err){ setModalMsg("passwordUpdateMsg",publicError(err,"Unable to update your password. Try again."),"err"); }
  finally{ button.disabled=false; button.textContent=passwordFlow==="invite"?"Create password":"Update password"; }
};
function setModalMsg(id,message,type=""){
  const el=$(id);
  el.className=type?`msg ${type}`:"msg";
  el.textContent=message;
}
async function signOut(){
  const queued=await listOfflineOrders().catch(()=>[]);
  if(queued.length){
    notify("Sync queued offline sales before signing out.","err");
    return;
  }
  await sb.auth.signOut();
  location.reload();
}
$("logoutBtn").onclick=signOut;
$("adminLogoutBtn").onclick=signOut;
$("gateLogoutBtn").onclick=signOut;
$("fPass").addEventListener("keydown",event=>{if(event.key==="Enter")$("authBtn").click();});
window.addEventListener("error",event=>reportClientError(event.error||event.message,"window-error"));
window.addEventListener("unhandledrejection",event=>reportClientError(event.reason,"unhandled-rejection"));

// ---------- start ----------
async function startApp(){
  const u=session.user;
  const {data:context,error:contextError}=await boundedQuery(
    sb.rpc("posinv_get_session_context")
  );
  if(contextError){
    throw new Error("The service is temporarily unavailable. Please try again.");
  }
  sessionContext=context||{};
  if(sessionContext.is_platform_admin){
    await showAdminApp();
    return;
  }
  if(!sessionContext.subscription_active){
    showSubscriptionGate(sessionContext);
    return;
  }

  $("login").classList.add("hidden");
  $("adminApp").classList.add("hidden");
  $("subscriptionGate").classList.add("hidden");
  $("app").classList.remove("hidden");
  cashier=sessionContext.name||(u.user_metadata&&u.user_metadata.name)||u.email;
  userRole=sessionContext.role||"Staff";
  $("whoName").textContent=`${cashier} · ${userRole}`;
  const hour=new Date().getHours();
  $("greeting").textContent=hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
  $("mBuy").classList.toggle("hidden",!canPurchase());
  $("addBtn").classList.toggle("hidden",!canManage());
  await loadKenyaSettings();
  applyFeatureGates();
  await loadData();
  syncOfflineOrders();
}
function applyFeatureGates(){
  const mpesa=CFG.ENABLE_MPESA===true;
  document.querySelector(".pay-method").classList.toggle("single",!mpesa);
  $("payMpesa").classList.toggle("hidden",!mpesa);
  $("paySplit").classList.toggle("hidden",!mpesa);
  $("sendStkBtn").classList.toggle("hidden",!mpesa);
  $("sendReportBtn").classList.toggle("hidden",CFG.ENABLE_AUTOMATIC_WHATSAPP!==true);
}

function showSubscriptionGate(context){
  $("login").classList.add("hidden");
  $("app").classList.add("hidden");
  $("adminApp").classList.add("hidden");
  $("subscriptionGate").classList.remove("hidden");
  $("gateShop").textContent=context.shop_name||"Unassigned";
  $("gatePlan").textContent=context.subscription_plan||"No plan";
  $("gateExpiry").textContent=context.subscription_ends_at
    ?new Date(context.subscription_ends_at).toLocaleDateString("en-KE",{dateStyle:"medium"})
    :"Not available";
}

async function showAdminApp(){
  $("login").classList.add("hidden");
  $("app").classList.add("hidden");
  $("subscriptionGate").classList.add("hidden");
  $("adminApp").classList.remove("hidden");
  $("adminEmail").textContent=session.user.email||"Platform administrator";
  await loadAdminShops();
}

function effectiveShopStatus(shop){
  const expired=shop.ends_at&&new Date(shop.ends_at).getTime()<=Date.now();
  return expired&&shop.status==="ACTIVE"?"EXPIRED":shop.status;
}

async function loadAdminShops(){
  $("adminShops").innerHTML='<div class="admin-empty"><div class="spin"></div>Loading shop accounts…</div>';
  const query=$("adminSearch").value.trim();
  let {data,error}=await boundedQuery(sb.rpc("posinv_admin_list_shops",{
    p_query:query,p_limit:ADMIN_PAGE_SIZE,p_offset:adminPage*ADMIN_PAGE_SIZE
  }));
  // Rolling-deployment compatibility while migration 23 reaches production.
  if(error&&/function|schema cache|p_query|could not find/i.test(error.message||"")){
    adminServerPaging=false;
    adminPage=0;
    ({data,error}=await boundedQuery(sb.rpc("posinv_admin_list_shops")));
  }else{
    adminServerPaging=true;
  }
  if(error){
    $("adminShops").innerHTML=`<div class="admin-empty">${escapeHtml(publicError(error,"Could not load shops. Try again."))}</div>`;
    return;
  }
  const paged=data&&!Array.isArray(data)&&Array.isArray(data.rows);
  const legacyRows=Array.isArray(data)?data:[];
  adminShopRows=paged?data.rows:legacyRows.slice(0,100);
  adminShopTotal=paged?Number(data.total||0):legacyRows.length;
  adminSummary=paged?data.summary:null;
  renderAdminShops();
}

function renderAdminShops(){
  const query=$("adminSearch").value.trim().toLowerCase();
  const rows=adminShopRows.filter(shop=>
    !query||String(shop.name||"").toLowerCase().includes(query)||String(shop.owner_email||"").toLowerCase().includes(query)
  );
  const active=adminSummary?Number(adminSummary.active||0):adminShopRows.filter(shop=>effectiveShopStatus(shop)==="ACTIVE").length;
  const suspended=adminSummary?Number(adminSummary.suspended||0):adminShopRows.filter(shop=>["SUSPENDED","CLOSED"].includes(effectiveShopStatus(shop))).length;
  const due=adminSummary?Number(adminSummary.due_soon||0):adminShopRows.filter(shop=>{
    const remaining=shop.ends_at?new Date(shop.ends_at).getTime()-Date.now():0;
    return effectiveShopStatus(shop)==="ACTIVE"&&remaining>0&&remaining<=7*24*60*60*1000;
  }).length;
  $("metricShops").textContent=(adminSummary?Number(adminSummary.shops||0):adminShopTotal).toLocaleString();
  $("metricActive").textContent=active.toLocaleString();
  $("metricDue").textContent=due.toLocaleString();
  $("metricSuspended").textContent=suspended.toLocaleString();

  if(!rows.length){
    $("adminShops").innerHTML='<div class="admin-empty">No shop accounts match this search.</div>';
    return;
  }
  $("adminShops").innerHTML=`
    <div class="admin-row head"><span>Shop</span><span>Plan</span><span>Status</span><span>Access</span><span>Actions</span></div>
    ${rows.map(shop=>{
      const status=effectiveShopStatus(shop);
      const end=shop.ends_at?new Date(shop.ends_at):null;
      const remaining=end?Math.ceil((end.getTime()-Date.now())/(24*60*60*1000)):0;
      const accessLabel=end?end.toLocaleDateString("en-KE",{dateStyle:"medium"}):"No entitlement";
      const accessMeta=end&&remaining>0?`${remaining} day${remaining===1?"":"s"} remaining`:"Renewal required";
      const statusAction=status==="SUSPENDED"
        ?`<button type="button" data-admin-action="activate" data-shop-id="${escapeHtml(shop.id)}">Activate</button>`
        :status==="ACTIVE"
          ?`<button class="danger" type="button" data-admin-action="suspend" data-shop-id="${escapeHtml(shop.id)}">Suspend</button>`
          :"";
      return `<div class="admin-row">
        <div><div class="shop-name">${escapeHtml(shop.name)}</div><div class="shop-owner">${escapeHtml(shop.owner_email)} · ${Number(shop.products||0).toLocaleString()} products</div></div>
        <div class="shop-plan">${escapeHtml(shop.plan||"No plan")}</div>
        <span class="status-pill status-${escapeHtml(status)}">${escapeHtml(status)}</span>
        <div class="shop-expiry">${escapeHtml(accessLabel)}<small>${escapeHtml(accessMeta)}</small></div>
        <div class="admin-actions">
          <button type="button" data-admin-action="renew" data-shop-id="${escapeHtml(shop.id)}">Renew</button>
          ${statusAction}
        </div>
      </div>`;
    }).join("")}
    ${adminServerPaging&&adminShopTotal>ADMIN_PAGE_SIZE?`<nav class="admin-pager" aria-label="Shop account pages">
      <button type="button" data-admin-page="previous" ${adminPage===0?"disabled":""}>Previous</button>
      <span>Page ${(adminPage+1).toLocaleString()} of ${Math.max(1,Math.ceil(adminShopTotal/ADMIN_PAGE_SIZE)).toLocaleString()}</span>
      <button type="button" data-admin-page="next" ${(adminPage+1)*ADMIN_PAGE_SIZE>=adminShopTotal?"disabled":""}>Next</button>
    </nav>`:!adminServerPaging&&adminShopTotal>adminShopRows.length?'<div class="admin-empty">Backend pagination migration required to browse all shop accounts safely.</div>':""}`;
}

function selectAdminPlan(plan){
  selectedAdminPlan=plan;
  $("planPicker").querySelectorAll("[data-plan]").forEach(button=>
    button.classList.toggle("on",button.dataset.plan===plan)
  );
}

function openShopModal(mode="create",shopId=null){
  adminFormMode=mode;
  adminTargetShopId=shopId;
  const renewing=mode==="renew";
  $("shopModalTitle").textContent=renewing?"Renew subscription":"Add a shop";
  $("shopModalSub").textContent=renewing
    ?"Extend this shop’s access from its current expiry date."
    :"Create the store and send its owner a secure password-setup invitation.";
  $("shopIdentityFields").classList.toggle("hidden",renewing);
  $("saveShopBtn").textContent=renewing?"Confirm renewal":"Create shop & invite owner";
  setModalMsg("shopFormMsg","");
  if(!renewing){
    $("shopForm").reset();
    adminCreateRequestId=newRequestId();
    selectAdminPlan("MONTHLY");
  }else{
    const shop=adminShopRows.find(item=>item.id===shopId);
    selectAdminPlan(shop&&["WEEKLY","MONTHLY","ANNUAL"].includes(shop.plan)?shop.plan:"MONTHLY");
  }
  openDialog("shopModal",renewing?null:"adminShopName");
  if(renewing)setTimeout(()=>$("planPicker").querySelector(".on")?.focus(),0);
}

function closeShopModal(){
  closeDialog("shopModal","newShopBtn");
}

async function invokeAdminAction(body){
  const {data,error}=await sb.functions.invoke("admin-provision-shop",{body});
  if(error){
    let message=publicError(error,"Could not create the shop. Try again.");
    try{
      const payload=await error.context.json();
      if(payload&&payload.error)message=payload.error;
    }catch(_){}
    throw new Error(message);
  }
  return data;
}

$("newShopBtn").onclick=()=>openShopModal();
$("cancelShopBtn").onclick=closeShopModal;
$("adminSearch").oninput=()=>{
  clearTimeout(adminSearchTimer);
  adminPage=0;
  adminSearchTimer=setTimeout(loadAdminShops,300);
};
$("planPicker").onclick=(event)=>{
  const button=event.target.closest("[data-plan]");
  if(button)selectAdminPlan(button.dataset.plan);
};
$("shopForm").onsubmit=async(event)=>{
  event.preventDefault();
  const button=$("saveShopBtn");
  button.disabled=true;
  setModalMsg("shopFormMsg","");
  try{
    if(adminFormMode==="renew"){
      await invokeAdminAction({
        action:"renew",
        shopId:adminTargetShopId,
        plan:selectedAdminPlan
      });
    }else{
      const invitedEmail=$("adminOwnerEmail").value.trim();
      await invokeAdminAction({
        action:"create",
        requestId:adminCreateRequestId||(adminCreateRequestId=newRequestId()),
        shopName:$("adminShopName").value.trim(),
        ownerName:$("adminOwnerName").value.trim(),
        ownerEmail:$("adminOwnerEmail").value.trim(),
        ownerPhone:$("adminOwnerPhone").value.trim()||null,
        plan:selectedAdminPlan
      });
      notify(`Shop created. Invitation sent to ${invitedEmail}. The owner can also use Forgot password.`,"ok");
    }
    closeShopModal();
    await loadAdminShops();
  }catch(error){
    setModalMsg("shopFormMsg",publicError(error,"Could not update the shop. Try again."),"err");
  }finally{
    button.disabled=false;
  }
};
$("adminShops").onclick=async(event)=>{
  const pageButton=event.target.closest("[data-admin-page]");
  if(pageButton){
    const nextPage=CORE.nextBoundedPage(adminPage,pageButton.dataset.adminPage,adminShopTotal,ADMIN_PAGE_SIZE);
    if(nextPage!==adminPage){adminPage=nextPage;await loadAdminShops();}
    return;
  }
  const button=event.target.closest("[data-admin-action]");
  if(!button)return;
  const action=button.dataset.adminAction,shopId=button.dataset.shopId;
  if(action==="renew"){openShopModal("renew",shopId);return;}
  const shop=adminShopRows.find(item=>item.id===shopId);
  const verb=action==="suspend"?"suspend":"activate";
  if(!await askConfirm(`${verb[0].toUpperCase()+verb.slice(1)} ${shop?shop.name:"this shop"}?`,"Update shop access"))return;
  button.disabled=true;
  try{
    await invokeAdminAction({action,shopId});
    await loadAdminShops();
  }catch(error){
    notify(publicError(error,"Could not update the shop. Try again."),"err");
  }finally{
    button.disabled=false;
  }
};
async function loadKenyaSettings(){
  const {data,error}=await boundedQuery(sb.rpc("posinv_get_kenya_settings"));
  if(error||!data)throw new Error("Store settings could not be verified. Retry before taking payments.");
  STORE_SETTINGS={...STORE_SETTINGS,...data};
  $("brandName").textContent=STORE_SETTINGS.store_name;
  $("storeName").textContent=STORE_SETTINGS.store_name;
  $("tTaxLbl").textContent=STORE_SETTINGS.tax_mode==="NON_VAT"
    ?STORE_SETTINGS.tax_name
    :`${STORE_SETTINGS.tax_name} (${(taxRate()*100).toFixed(0)}%)`;
  applyLanguage(localStorage.getItem("pos-language")||STORE_SETTINGS.default_language||"en");
}
async function fetchAllRows(buildQuery,maxRows=5000){
  const pageSize=1000,rows=[];
  const signal=timeoutSignal();
  for(let from=0;from<maxRows;from+=pageSize){
    let query=buildQuery().range(from,from+pageSize-1);
    if(typeof query.abortSignal==="function")query=query.abortSignal(signal);
    const {data,error}=await query;
    if(error)return {data:null,error};
    const page=data||[];
    rows.push(...page);
    if(page.length<pageSize)return {data:rows,error:null};
  }
  return {data:null,error:new Error(`Catalog exceeds the supported limit of ${maxRows.toLocaleString()} rows`)};
}
async function loadCatalogDirect(){
  const {data:products,error}=await fetchAllRows(
    ()=>sb.from("posinv_products").select("sku,barcode,name,category,subcategory,sales_price,purchase_price,image_url,tax_category,unit_type,reorder_level,preferred_vendor,batch_tracked,expiry_tracked").eq("active",true).order("name")
  );
  return {data:error?null:{products:products||[]},error};
}
async function loadCatalog(){
  const bypass=bypassCatalogCacheOnce;
  bypassCatalogCacheOnce=false;
  if(CFG.ENABLE_CATALOG_CACHE!==true||bypass)return loadCatalogDirect();
  const {data,error}=await sb.functions.invoke("catalog-read",{
    body:{action:"read"}
  });
  const catalog=data?.catalog;
  const validProducts=Array.isArray(catalog?.products)&&catalog.products.length<=5000&&catalog.products.every(product=>
    product&&typeof product==="object"&&
    typeof product.sku==="string"&&product.sku.length>0&&product.sku.length<=80&&
    typeof product.name==="string"&&product.name.length>0&&product.name.length<=200&&
    Number.isFinite(Number(product.sales_price))&&Number.isFinite(Number(product.purchase_price))
  );
  if(!error&&catalog&&validProducts){
    return {data:catalog,error:null};
  }
  reportClientError(error||new Error("Invalid cached catalog response"),"catalog-cache");
  return loadCatalogDirect();
}
function isMissingPagedCatalogRpc(error){
  const message=String(error?.message||error||"").toLowerCase();
  return error?.code==="PGRST202"||error?.code==="42883"||message.includes("schema cache")||message.includes("could not find the function");
}
function catalogPageArgs(cursor=null){
  return {
    p_query:$('search').value.trim()||null,
    p_category:activeCat==="All"?null:activeCat,
    p_subcategory:activeSub==="All"?null:activeSub,
    p_after_name:cursor?.name||null,
    p_after_sku:cursor?.sku||null,
    p_limit:CATALOG_RENDER_STEP
  };
}
function validCatalogPage(data){
  return data&&data.version===1&&Array.isArray(data.products)&&data.products.length<=CATALOG_RENDER_STEP&&
    data.products.every(product=>product&&typeof product.sku==="string"&&typeof product.name==="string"&&Number.isFinite(Number(product.on_hand)));
}
async function requestCatalogPage(cursor=null){
  const {data,error}=await boundedQuery(sb.rpc("posinv_get_catalog_page",catalogPageArgs(cursor)));
  if(error||!validCatalogPage(data))return {data:null,error:error||new Error("Invalid paginated catalog response")};
  return {data,error:null};
}
async function applyCatalogPage(page,append=false){
  const hydrated=await hydrateProductImages(page.products||[]);
  const existing=append?new Map(PRODUCTS.map(product=>[product.sku,product])):new Map();
  hydrated.forEach(product=>existing.set(product.sku,product));
  PRODUCTS=[...existing.values()];
  if(!append)STOCK={};
  hydrated.forEach(product=>{STOCK[product.sku]=Number(product.on_hand);});
  catalogCursor=page.next_cursor||null;
  catalogHasMore=page.has_more===true;
  catalogTotal=Number(page.total||PRODUCTS.length);
  catalogFacets=Array.isArray(page.facets)?page.facets:catalogFacets;
  catalogSummary=page.summary||catalogSummary;
}
async function loadLegacyCatalogState(){
  const [{data:catalog,error:catalogError},{data:inv,error:inventoryError}]=await Promise.all([
    loadCatalog(),
    fetchAllRows(()=>sb.from("posinv_inventory").select("sku,on_hand").order("sku"))
  ]);
  const error=catalogError||inventoryError;
  if(error)return {error};
  catalogServerPaging=false;catalogCursor=null;catalogHasMore=false;catalogFacets=[];catalogSummary=null;
  PRODUCTS=await hydrateProductImages(catalog.products||[]);STOCK={};
  (inv||[]).forEach(row=>{STOCK[row.sku]=Number(row.on_hand);});
  catalogTotal=PRODUCTS.length;
  return {error:null};
}
async function loadInitialCatalogState(){
  const page=await requestCatalogPage();
  if(page.error){
    if(isMissingPagedCatalogRpc(page.error))return loadLegacyCatalogState();
    return {error:page.error};
  }
  catalogServerPaging=true;
  await applyCatalogPage(page.data,false);
  return {error:null};
}
async function invalidateCatalogCache(){
  if(CFG.ENABLE_CATALOG_CACHE!==true)return true;
  try{
    const {data,error}=await sb.functions.invoke("catalog-read",{
      body:{action:"invalidate"}
    });
    if(error||data?.invalidated!==true){
      bypassCatalogCacheOnce=true;
      if(error)reportClientError(error,"catalog-cache-invalidation");
      return false;
    }
    return true;
  }catch(error){
    bypassCatalogCacheOnce=true;
    reportClientError(error,"catalog-cache-invalidation");
    return false;
  }
}
async function loadData(){
  if(loadDataInFlight)return loadDataInFlight;
  loadDataInFlight=loadDataOnce().finally(()=>{loadDataInFlight=null;});
  return loadDataInFlight;
}
async function loadDataOnce(){
  catalogRequestSequence++;
  $("grid").innerHTML='<div class="empty"><div class="spin"></div>Loading…</div>';
  const [
    catalogState,
    {data:customers,error:customersError},
    {data:vendors,error:vendorsError}
  ]=await Promise.all([
    loadInitialCatalogState(),
    fetchAllRows(()=>sb.from("posinv_customers").select("name").order("name"),1000),
    fetchAllRows(()=>sb.from("posinv_vendors").select("name").order("name"),1000)
  ]);
  const loadError=catalogState.error||customersError||vendorsError;
  if(loadError){
    $("grid").innerHTML='<div class="empty">Could not load POS data.<br>'+escapeHtml(loadError.message)+'</div>';
    return;
  }
  CUSTOMERS=(customers||[]).map(customer=>customer.name);
  VENDORS=(vendors||[]).map(vendor=>vendor.name);
  fillParty(); buildCats(); updateOverview(); renderGrid();
}

async function reloadCatalogPage(){
  if(catalogServerPaging!==true){catalogRenderLimit=CATALOG_RENDER_STEP;renderGrid();return;}
  const requestId=++catalogRequestSequence;
  $("grid").innerHTML='<div class="empty"><div class="spin"></div>Loading…</div>';
  const result=await requestCatalogPage();
  if(requestId!==catalogRequestSequence)return;
  if(result.error){$("grid").innerHTML='<div class="empty">'+escapeHtml(publicError(result.error,"Could not load products. Try again."))+'</div>';return;}
  await applyCatalogPage(result.data,false);
  updateOverview();renderGrid();
}
async function loadNextCatalogPage(button){
  if(catalogServerPaging!==true||!catalogHasMore||!catalogCursor)return;
  const requestId=catalogRequestSequence;
  button.disabled=true;button.textContent="Loading…";
  const result=await requestCatalogPage(catalogCursor);
  if(requestId!==catalogRequestSequence)return;
  if(result.error){notify(publicError(result.error,"Could not load more products. Try again."),"err");renderGrid();return;}
  await applyCatalogPage(result.data,true);updateOverview();renderGrid();
}

function updateOverview(){
  const tracked=catalogSummary?Number(catalogSummary.tracked||0):Object.values(STOCK).filter(Number.isFinite).length;
  const low=catalogSummary?Number(catalogSummary.low||0):Object.values(STOCK).filter(qty=>Number.isFinite(qty)&&qty<=lowStock()).length;
  const healthy=catalogSummary?Number(catalogSummary.healthy||0):Object.values(STOCK).filter(qty=>Number.isFinite(qty)&&qty>lowStock()).length;
  const health=tracked?Math.round((healthy/tracked)*100):0;
  $("overviewLabel").textContent=mode==="SALE"?"Catalog overview":"Inventory receiving";
  $("overviewValue").textContent=`${(catalogTotal||PRODUCTS.length).toLocaleString()} products`;
  $("overviewMeta").textContent=low?`${low.toLocaleString()} low-stock items`:"Stock levels look healthy";
  $("stockHealth").textContent=`${health}%`;
  $("stockRing").setAttribute("aria-label",`${health}% of tracked products are above the low-stock threshold`);
}

// ---------- mode & party ----------
async function setMode(m){
  if(m==="PURCHASE"&&!canPurchase()){
    notify("Your role can create sales only.");
    return false;
  }
  if(m!==mode&&cart.size&&!await askConfirm("Switch modes and clear the current cart?","Clear current cart"))return false;
  mode=m; cart.clear(); catalogRenderLimit=CATALOG_RENDER_STEP; resetCheckoutRequest(); renderCartBar();
  $("mSale").classList.toggle("on",m==="SALE"); $("mBuy").classList.toggle("on",m==="PURCHASE");
  document.body.classList.toggle("purchase",m==="PURCHASE");
  fillParty(); updateOverview(); renderGrid();
  return true;
}
$("mSale").onclick=()=>void setMode("SALE");
$("mBuy").onclick=()=>void setMode("PURCHASE");
function fillParty(){
  const sel=$("party"); const list=mode==="SALE"?CUSTOMERS:VENDORS;
  const ph=mode==="SALE"?"Walk-in customer":"Select vendor";
  sel.innerHTML='<option value="">'+escapeHtml(ph)+'</option>'+
    list.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
}
$("party").addEventListener("change",resetCheckoutRequest);

// ---------- categories / subcategories ----------
function buildCats(){
  const source=catalogServerPaging===true?catalogFacets:PRODUCTS;
  const cats=["All",...Array.from(new Set(source.map(p=>p.category).filter(Boolean)))];
  $("cats").innerHTML=cats.map(c=>`<button type="button" class="chip ${c===activeCat?'on':''}" data-c="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("");
  $("cats").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{ activeCat=b.dataset.c; activeSub="All"; catalogRenderLimit=CATALOG_RENDER_STEP; buildCats(); buildSubs(); void reloadCatalogPage(); });
  buildSubs();
}
function buildSubs(){
  if(activeCat==="All"){ $("subs").innerHTML=""; return; }
  const source=catalogServerPaging===true?catalogFacets:PRODUCTS;
  const subs=["All",...Array.from(new Set(source.filter(p=>p.category===activeCat).map(p=>p.subcategory).filter(Boolean)))];
  if(subs.length<=1){ $("subs").innerHTML=""; return; }
  $("subs").innerHTML=subs.map(s=>`<button type="button" class="chip ${s===activeSub?'on':''}" data-s="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("");
  $("subs").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{ activeSub=b.dataset.s; catalogRenderLimit=CATALOG_RENDER_STEP; buildSubs(); void reloadCatalogPage(); });
}

$("search").addEventListener("input",()=>{
  catalogRenderLimit=CATALOG_RENDER_STEP;
  if(catalogServerPaging!==true){renderGrid();return;}
  clearTimeout(catalogSearchTimer);
  catalogSearchTimer=setTimeout(()=>void reloadCatalogPage(),250);
});
function renderGrid(){
  const q=$("search").value.trim().toLowerCase();
  let list=catalogServerPaging===true?PRODUCTS:PRODUCTS.filter(p=>{
    const okC=activeCat==="All"||p.category===activeCat;
    const okS=activeSub==="All"||p.subcategory===activeSub;
    const okQ=!q||p.name.toLowerCase().includes(q)||String(p.barcode||p.sku).toLowerCase().includes(q);
    return okC&&okS&&okQ;
  });
  if(!list.length){ $("grid").innerHTML='<div class="empty">No products match.</div>'; return; }
  const visible=catalogServerPaging===true?list:list.slice(0,catalogRenderLimit);
  $("grid").innerHTML=visible.map(p=>{
    const st=STOCK[p.sku]; let cls="in",txt=(st==null?"":st+" in stock");
    if(st!=null&&st<=0){cls="out";txt="Out of stock";} else if(st!=null&&st<=lowStock()){cls="low";}
    return `<button type="button" class="prod" data-sku="${escapeHtml(p.sku)}" aria-label="Add ${escapeHtml(p.name)} to cart">
      <div class="thumb"><img src="${escapeHtml(imgFor(p))}" data-fallback="${escapeHtml(tileFor(p.category))}" loading="lazy" alt=""></div>
      <div class="nm">${escapeHtml(p.name)}</div><div class="cat">${escapeHtml(p.subcategory||p.category||"")}</div>
      <div class="row"><span class="pr">${money(unitOf(p))}</span><span class="stk ${cls}">${txt}</span></div></button>`;
  }).join("")+((catalogServerPaging===true?catalogHasMore:visible.length<list.length)?`<button type="button" class="load-more" data-load-more>Load ${catalogServerPaging===true?"more":Math.min(CATALOG_RENDER_STEP,list.length-visible.length).toLocaleString()} · ${visible.length.toLocaleString()} of ${(catalogServerPaging===true?catalogTotal:list.length).toLocaleString()}</button>`:"");
  $("grid").querySelectorAll("img[data-fallback]").forEach(image=>{
    image.addEventListener("error",()=>{
      if(image.src!==new URL(image.dataset.fallback,location.href).href)image.src=image.dataset.fallback;
    },{once:true});
  });
}
$("grid").onclick=async(event)=>{
  const loadMore=event.target.closest("[data-load-more]");
  if(loadMore){if(catalogServerPaging===true)await loadNextCatalogPage(loadMore);else{catalogRenderLimit+=CATALOG_RENDER_STEP;renderGrid();}return;}
  const product=event.target.closest(".prod");
  if(product)addToCart(product.dataset.sku);
};

// ---------- cart ----------
function addToCart(sku){
  const p=PRODUCTS.find(x=>String(x.sku)===String(sku)); if(!p) return;
  const e=cart.get(sku)||{p,qty:0,disc:0}; e.qty++; e.p=p; cart.set(sku,e);
  const available=Number(STOCK[p.sku]);
  if(mode==="SALE"&&Number.isFinite(available)&&e.qty>available){
    e.qty--;
    if(e.qty<=0)cart.delete(sku); else cart.set(sku,e);
    notify(`${p.name} has only ${available} in stock.`);
    return;
  }
  resetCheckoutRequest();
  if(navigator.vibrate)navigator.vibrate(15); renderCartBar();
}
function changeQty(sku,d){ const e=cart.get(sku); if(!e)return;
  const available=Number(STOCK[e.p.sku]);
  if(mode==="SALE"&&d>0&&Number.isFinite(available)&&e.qty+d>available){
    notify(`${e.p.name} has only ${available} in stock.`);
    return;
  }
  resetCheckoutRequest();
  e.qty+=d;
  if(e.qty<=0)cart.delete(sku); else cart.set(sku,e); renderCartBar(); renderCartItems(); }
function setDisc(sku,val){ const e=cart.get(sku); if(!e)return;
  if(!canManage()){e.disc=0;cart.set(sku,e);notify("Manager approval is required for discounts.","err");renderCartTotals();return;}
  let d=parseFloat(val)||0; d=Math.max(0,Math.min(100,d)); resetCheckoutRequest(); e.disc=d/100; cart.set(sku,e); renderCartTotals(); }
function lineBase(e){ return round2(unitOf(e.p)*e.qty*(1-(e.disc||0))); }
function lineTax(e){
  if(mode!=="SALE"||e.p.tax_category!=="GENERAL"||STORE_SETTINGS.tax_mode==="NON_VAT")return 0;
  const base=lineBase(e), rate=taxRate();
  return STORE_SETTINGS.tax_mode==="VAT_INCLUSIVE"
    ?round2(base-(base/(1+rate)))
    :round2(base*rate);
}
function lineTotal(e){
  const base=lineBase(e);
  return STORE_SETTINGS.tax_mode==="VAT_EXCLUSIVE"?round2(base+lineTax(e)):base;
}
function cartTotals(){
  let sub=0,disc=0,tax=0,grand=0;
  cart.forEach(e=>{
    const gross=unitOf(e.p)*e.qty;
    const itemTax=lineTax(e), itemTotal=lineTotal(e);
    sub+=itemTotal-itemTax; tax+=itemTax; grand+=itemTotal;
    disc+=round2(gross*(e.disc||0));
  });
  return {sub:round2(sub),disc:round2(disc),tax:round2(tax),grand:round2(grand)};
}
function renderCartBar(){
  let n=0; cart.forEach(e=>n+=e.qty); const {grand}=cartTotals();
  $("cartN").textContent=n; $("cartTot").textContent=money(grand);
  $("cartLbl").textContent=mode==="SALE"?"View sale":"View purchase";
  $("cartbar").setAttribute("aria-label",`${mode==="SALE"?"Open sale":"Open purchase"} with ${n} item${n===1?"":"s"}, total ${money(grand)}`);
  $("cartbar").classList.toggle("hidden",n===0||curView!=="pos");
}
function openCart(){
  if(cart.size===0)return;
  renderCartItems();
  openDialog("drawer","cartCloseBtn");
}
function closeCart(){
  closeDialog("drawer","cartbar");
}
function renderCartTotals(){
  const {sub,disc,tax,grand}=cartTotals();
  $("tSub").textContent=money(sub); $("tDisc").textContent="−"+money(disc);
  $("discRow").classList.toggle("hidden",disc<=0);
  $("taxRow").classList.toggle("hidden",mode!=="SALE");
  $("tTax").textContent=money(tax); $("tGrand").textContent=money(grand);
  $("checkoutBtn").textContent=(mode==="SALE"?"Charge ":"Receive stock ")+money(grand);
  renderCartBar();
}
function renderCartItems(){
  if(cart.size===0){ closeCart(); return; }
  $("cartTitle").firstChild.textContent=(mode==="SALE"?"Current sale ":"Purchase / restock ");
  let html="";
  cart.forEach((e,sku)=>{ html+=`<div class="ci">
    <div class="r1"><div class="cinm"><b>${escapeHtml(e.p.name)}</b><span>${money(unitOf(e.p))} each</span></div>
      <div class="qty"><button type="button" data-cart-action="decrease" data-sku="${escapeHtml(sku)}" aria-label="Decrease ${escapeHtml(e.p.name)}">−</button><b>${e.qty}</b><button type="button" data-cart-action="increase" data-sku="${escapeHtml(sku)}" aria-label="Increase ${escapeHtml(e.p.name)}">+</button></div>
      <div class="lt">${money(lineTotal(e))}</div></div>
    ${canManage()?`<div class="r2">Discount % <input type="number" min="0" max="100" value="${Math.round((e.disc||0)*100)}" data-discount-sku="${escapeHtml(sku)}" aria-label="Discount percentage for ${escapeHtml(e.p.name)}"></div>`:""}
  </div>`; });
  $("cartItems").innerHTML=html;
  $("cartItems").querySelectorAll("[data-cart-action]").forEach(button=>{
    button.onclick=()=>changeQty(button.dataset.sku,button.dataset.cartAction==="increase"?1:-1);
  });
  $("cartItems").querySelectorAll("[data-discount-sku]").forEach(input=>{
    input.oninput=()=>setDisc(input.dataset.discountSku,input.value);
  });
  renderCartTotals();
}
$("checkoutBtn").onclick=()=>{
  if(mode==="SALE")openTender();
  else{closeCart();finalize({method:"CASH",cash:0,mpesa:0,receipt:"",phone:""});}
};

// ---------- tender (SALE) ----------
function openTender(){
  closeCart();
  const {grand}=cartTotals();
  setPayMethod("CASH");
  $("tenderInput").value=grand.toFixed(2);
  $("mpesaAmount").value=Math.ceil(grand).toFixed(0);
  $("mpesaPhone").value="";$("mpesaReceipt").value="";
  $("stkStatus").textContent="";$("stkStatus").className="stk-status";
  mpesaIntent=null;
  const ups=[grand, Math.ceil(grand), Math.ceil(grand/5)*5, Math.ceil(grand/10)*10];
  const uniq=[...new Set(ups.map(v=>v.toFixed(2)))];
  $("quickCash").innerHTML=uniq.map(v=>`<button type="button" data-quick-cash="${v}">${money(+v)}</button>`).join("");
  $("quickCash").querySelectorAll("[data-quick-cash]").forEach(button=>{
    button.onclick=()=>{$("tenderInput").value=button.dataset.quickCash;calcChange();};
  });
  calcChange(); openDialog("tenderModal","tenderInput");
}
function setPayMethod(method){
  payMethod=method;
  ["Cash","Mpesa","Split"].forEach(name=>$("pay"+name).classList.toggle("on",method===name.toUpperCase()));
  const usesCash=method!=="MPESA", usesMpesa=method!=="CASH";
  $("cashField").classList.toggle("hidden",!usesCash);
  $("cashField").classList.toggle("wide",method==="CASH");
  $("mpesaAmountField").classList.toggle("hidden",!usesMpesa);
  $("mpesaPhoneField").classList.toggle("hidden",!usesMpesa);
  $("mpesaRefField").classList.toggle("hidden",!usesMpesa);
  $("sendStkBtn").classList.toggle("hidden",!usesMpesa||CFG.ENABLE_MPESA!==true);
  $("quickCash").classList.toggle("hidden",!usesCash);
  calcChange();
}
function calcChange(){
  const {grand}=cartTotals();
  const cash=payMethod==="MPESA"?0:(parseFloat($("tenderInput").value)||0);
  const mpesa=payMethod==="CASH"?0:(parseFloat($("mpesaAmount").value)||0);
  $("changeDue").textContent=money(Math.max(0,cash+mpesa-grand));
}
$("tenderInput") && $("tenderInput").addEventListener("input",calcChange);
$("mpesaAmount").addEventListener("input",calcChange);
$("payCash").onclick=()=>setPayMethod("CASH");
$("payMpesa").onclick=()=>setPayMethod("MPESA");
$("paySplit").onclick=()=>setPayMethod("SPLIT");
function closeTender(){ closeDialog("tenderModal","checkoutBtn"); }
async function sendStkPush(){
  const {grand}=cartTotals();
  const amount=parseFloat($("mpesaAmount").value)||0;
  const phone=$("mpesaPhone").value.trim();
  if(!phone||amount<=0){ $("stkStatus").textContent="Enter the customer phone and M-PESA amount."; $("stkStatus").className="stk-status err"; return; }
  if(!Number.isInteger(amount)){ $("stkStatus").textContent="M-PESA accepts whole shillings only."; $("stkStatus").className="stk-status err"; return; }
  if(!navigator.onLine){ $("stkStatus").textContent="STK Push needs an internet connection."; $("stkStatus").className="stk-status err"; return; }
  checkoutRequestId=checkoutRequestId||newRequestId();
  $("sendStkBtn").disabled=true;$("stkStatus").textContent="Sending STK request…";$("stkStatus").className="stk-status";
  try{
    const {data,error}=await sb.functions.invoke("mpesa-stk",{body:{
      requestId:checkoutRequestId,phone,amount,accountReference:`POS${String(Date.now()).slice(-8)}`
    }});
    if(error)throw error;
    mpesaIntent={status:"PENDING",requestId:checkoutRequestId};
    $("stkStatus").textContent=data?.message||"Check the customer’s phone.";
    for(let attempt=0;attempt<45;attempt++){
      await new Promise(resolve=>setTimeout(resolve,2000));
      const {data:intent,error:intentError}=await boundedQuery(
        sb.from("posinv_payment_intents")
          .select("status,mpesa_receipt,result_description")
          .eq("id",checkoutRequestId)
          .single(),
        10000
      );
      if(intentError)continue;
      mpesaIntent=intent;
      if(intent.status==="CONFIRMED"){
        $("mpesaReceipt").value=intent.mpesa_receipt||"";
        $("stkStatus").textContent=`Payment confirmed · ${intent.mpesa_receipt}`;
        $("stkStatus").className="stk-status ok";return;
      }
      if(["FAILED","CANCELLED","TIMEOUT"].includes(intent.status)){
        throw new Error(intent.result_description||"M-PESA payment was not completed");
      }
    }
    throw new Error("Payment confirmation timed out. Check the transaction before retrying.");
  }catch(err){
    $("stkStatus").textContent=publicError(err,"M-PESA is unavailable.");
    $("stkStatus").className="stk-status err";
  }finally{ $("sendStkBtn").disabled=false; }
}
$("sendStkBtn").onclick=sendStkPush;
$("confirmPay").onclick=()=>{
  const cash=payMethod==="MPESA"?0:(parseFloat($("tenderInput").value)||0);
  const mpesa=payMethod==="CASH"?0:(parseFloat($("mpesaAmount").value)||0);
  const {grand}=cartTotals();
  if(payMethod!=="CASH"&&!Number.isInteger(mpesa)){
    notify("M-PESA accepts whole shillings only.");
    return;
  }
  if(cash+mpesa<grand){
    notify(`Tendered amount is ${money(grand-cash-mpesa)} short.`);
    return;
  }
  if(payMethod!=="CASH"&&!mpesaIntent?.status&& !$("mpesaReceipt").value.trim()){
    notify("Send an STK Push or enter the M-PESA receipt. Manual receipts remain pending until reconciled.");
    return;
  }
  if(!navigator.onLine&&payMethod!=="CASH"){
    notify("Only cash sales can be queued while offline.");
    return;
  }
  $("confirmPay").disabled=true;
  closeTender();
  finalize({
    method:payMethod,cash,mpesa,
    receipt:$("mpesaReceipt").value.trim(),
    phone:$("mpesaPhone").value.trim()
  }).finally(()=>$("confirmPay").disabled=false);
};

// ---------- finalize order ----------
async function finalize(payment){
  if(cart.size===0)return;
  const {sub,tax,grand}=cartTotals();
  $("checkoutBtn").disabled=true;
  try{
    checkoutRequestId=checkoutRequestId||newRequestId();
    const party=$("party").value || (mode==="SALE"?"Walk-in":"Supplier");
    const items=[]; cart.forEach(e=>items.push({
      sku:String(e.p.sku), qty:e.qty, disc_pct:e.disc||0,
      product_name:e.p.name, line_total:lineTotal(e)
    }));
    const payload={
      p_request_id:checkoutRequestId,
      p_type:mode,
      p_party:party,
      p_items:items.map(({sku,qty,disc_pct})=>({sku,qty,disc_pct})),
      p_payment_method:payment.method,
      p_cash_amount:payment.cash,
      p_mpesa_amount:payment.mpesa,
      p_mpesa_receipt:payment.receipt||null,
      p_mpesa_phone:payment.phone||null
    };
    if(!navigator.onLine){
      if(!CORE.canQueueOfflineOrder(mode,payment.method)){
        notify("Only cash sales can be queued while offline.","err");
        return;
      }
      await queueOfflineOrder({userId:session.user.id,shopId:sessionContext.shop_id,payload,items,totals:{sub,tax,grand},party,mode,createdAt:new Date().toISOString()});
      applyQueuedInventory(items,mode);
      notify("Sale saved offline. It will sync automatically when the connection returns.");
      cart.clear();resetCheckoutRequest();renderCartBar();closeCart();renderGrid();updateOfflineState();
      return;
    }
    const {data:order,error:oe}=await boundedQuery(
      sb.rpc("posinv_create_order_ke",payload).single(),
      20000
    );
    if(oe) throw oe;
    const serverGrand=Number(order.total_paid);
    showReceipt(order,items,{
      sub,tax:Number(order.tax_amount),grand:serverGrand,
      tendered:payment.cash+payment.mpesa,party,paymentMethod:payment.method,
      paymentStatus:order.payment_status,etimsStatus:order.etims_status
    });
    if(order.etims_status==="QUEUED"&&CFG.ENABLE_ETIMS===true)void submitEtims(order.id);
    applyQueuedInventory(items,mode);
    cart.clear(); resetCheckoutRequest(); renderCartBar(); updateOverview(); renderGrid();
  }catch(err){
    const networkFailure=CORE.isRetryableNetworkError(navigator.onLine,err.message);
    if(networkFailure&&mode==="SALE"&&payment.method==="CASH"){
      const items=[];cart.forEach(e=>items.push({sku:String(e.p.sku),qty:e.qty,disc_pct:e.disc||0,product_name:e.p.name,line_total:lineTotal(e)}));
      const payload={
        p_request_id:checkoutRequestId,p_type:mode,p_party:$("party").value||"Walk-in",
        p_items:items.map(({sku,qty,disc_pct})=>({sku,qty,disc_pct})),
        p_payment_method:"CASH",p_cash_amount:payment.cash,p_mpesa_amount:0,
        p_mpesa_receipt:null,p_mpesa_phone:null
      };
      await queueOfflineOrder({userId:session.user.id,shopId:sessionContext.shop_id,payload,items,totals:{sub,tax,grand},party:payload.p_party,mode,createdAt:new Date().toISOString()});
      applyQueuedInventory(items,mode);
      notify("Connection lost. The cash sale is queued and will sync automatically.");
      cart.clear();resetCheckoutRequest();renderCartBar();closeCart();renderGrid();updateOfflineState();
    }else notify(publicError(err,"The sale could not be completed. Try again."),"err");
  }
  finally{ $("checkoutBtn").disabled=false; }
}

// ---------- receipt ----------
function showReceipt(order,items,t){
  const chg=Math.max(0,(t.tendered||0)-t.grand);
  const rows=items.map(i=>`<tr><td>${i.qty}× ${escapeHtml(i.product_name)}${i.disc_pct>0?' ('+Math.round(i.disc_pct*100)+'% off)':''}</td><td class="tr">${money(i.line_total)}</td></tr>`).join("");
  $("rcBody").innerHTML=`
    <h4>${escapeHtml(STORE_SETTINGS.store_name||"Store")}</h4>
    <div class="c">${mode==="SALE"?"SALES RECEIPT":"PURCHASE ORDER"}</div>
    <div class="c">Order #${order.id} · ${new Date(order.order_on).toLocaleString()}</div>
    <div class="c">${mode==="SALE"?"Customer":"Vendor"}: ${escapeHtml(t.party)} · Cashier: ${escapeHtml(cashier)}</div>
    <hr><table>${rows}</table><hr>
    <table>
      <tr><td>Subtotal</td><td class="tr">${money(t.sub)}</td></tr>
      ${mode==="SALE"&&t.tax>0?`<tr><td>${escapeHtml(STORE_SETTINGS.tax_name||"VAT")}</td><td class="tr">${money(t.tax)}</td></tr>`:""}
      <tr><td><b>Total</b></td><td class="tr"><b>${money(t.grand)}</b></td></tr>
      ${mode==="SALE"&&t.tendered?`<tr><td>Tendered</td><td class="tr">${money(t.tendered)}</td></tr><tr><td>Change</td><td class="tr">${money(chg)}</td></tr>`:""}
      ${mode==="SALE"?`<tr><td>Payment</td><td class="tr">${escapeHtml(t.paymentMethod||"CASH")} · ${escapeHtml(t.paymentStatus||"CONFIRMED")}</td></tr>`:""}
      ${mode==="SALE"?`<tr><td>eTIMS</td><td class="tr">${escapeHtml(t.etimsStatus||"NOT_REQUIRED")}</td></tr>`:""}
    </table><hr>
    <div class="c">${escapeHtml(CFG.FOOTER_MESSAGE||"Thank you!")}</div>`;
  openDialog("receipt","printReceiptBtn");
}
function closeReceipt(){ closeDialog("receipt","search"); }

// ---------- views / nav ----------
function showView(v){
  curView=v;
  $("posView").classList.toggle("hidden",v!=="pos");
  $("ordersView").classList.toggle("hidden",v!=="orders");
  $("stockView").classList.toggle("hidden",v!=="stock");
  $("opsView").classList.toggle("hidden",v!=="ops");
  renderCartBar();
  ["Pos","Orders","Stock","Ops"].forEach(n=>{
    const button=$("nav"+n),active=v===n.toLowerCase();
    button.classList.toggle("on",active);
    if(active)button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  if(v==="orders") loadOrders();
  if(v==="stock") void loadLowStock(false);
  if(v==="ops") loadOperations();
}
$("navPos").onclick=()=>showView("pos");
$("navOrders").onclick=()=>showView("orders");
$("navStock").onclick=()=>showView("stock");
$("navOps").onclick=()=>showView("ops");
$("cartbar").onclick=openCart;
$("cartCloseBtn").onclick=closeCart;
$("cancelTenderBtn").onclick=closeTender;
$("printReceiptBtn").onclick=()=>window.print();
$("closeReceiptBtn").onclick=closeReceipt;

// ---------- orders (refund / void) ----------
const ORDER_PAGE_SIZE=40;
let orderPage=0,orderTotal=0;
async function loadOrders(){
  $("ordersList").innerHTML='<div class="empty"><div class="spin"></div>Loading…</div>';
  const from=orderPage*ORDER_PAGE_SIZE;
  const {data,error,count}=await sb.from("posinv_orders")
    .select("id,order_on,type,status,party,total_paid,payment_method,payment_status,etims_status,mpesa_receipt",{count:"exact"})
    .order("order_on",{ascending:false})
    .range(from,from+ORDER_PAGE_SIZE-1);
  if(error){ $("ordersList").innerHTML='<div class="empty">'+escapeHtml(publicError(error,"Could not load orders. Try again."))+'</div>'; return; }
  orderTotal=Number(count||0);
  if(!data.length&&orderPage>0){orderPage--;return loadOrders();}
  if(!data.length){ $("ordersList").innerHTML='<div class="empty">No orders yet.</div>';renderOrderPager();return; }
  $("ordersList").innerHTML=data.map(o=>{
    const canAct=canManage()&&o.status!=="Void"&&o.status!=="Refund";
    const canRetryEtims=CFG.ENABLE_ETIMS===true&&canManage()&&o.type==="SALE"&&["QUEUED","FAILED"].includes(o.etims_status);
    return `<div class="listcard">
      <div class="top"><b>#${o.id} · ${money(o.total_paid)}</b>
        <span class="badge b-${escapeHtml(o.status)}">${escapeHtml(o.status)}</span></div>
      <div class="meta"><span class="badge b-${escapeHtml(o.type)}">${escapeHtml(o.type)}</span> ${escapeHtml(o.party||"")} · ${new Date(o.order_on).toLocaleString()}</div>
      <div class="op-status"><span class="dot ${o.payment_status==="CONFIRMED"?"ok":o.payment_status==="FAILED"?"bad":""}"></span>${escapeHtml(o.payment_method)} · ${escapeHtml(o.payment_status)} · eTIMS ${escapeHtml(o.etims_status)}</div>
      ${(canAct||canRetryEtims)?`<div class="acts">
        ${canRetryEtims?`<button type="button" class="act-refund" data-retry-etims="${Number(o.id)}">Retry eTIMS</button>`:""}
        ${canAct?`
        <button type="button" class="act-refund" data-order-id="${Number(o.id)}" data-order-status="Refund" data-payment-method="${escapeHtml(o.payment_method)}" data-payment-status="${escapeHtml(o.payment_status)}">Refund</button>
        <button type="button" class="act-void" data-order-id="${Number(o.id)}" data-order-status="Void" data-payment-method="${escapeHtml(o.payment_method)}" data-payment-status="${escapeHtml(o.payment_status)}">Void</button>`:""}</div>`:""}
    </div>`;
  }).join("");
  $("ordersList").querySelectorAll("[data-order-status]").forEach(button=>{
    button.onclick=()=>setStatus(
      Number(button.dataset.orderId),
      button.dataset.orderStatus,
      button.dataset.paymentMethod,
      button.dataset.paymentStatus
    );
  });
  $("ordersList").querySelectorAll("[data-retry-etims]").forEach(button=>{
    button.onclick=async()=>{
      button.disabled=true;
      await submitEtims(Number(button.dataset.retryEtims));
      button.disabled=false;
      await loadOrders();
    };
  });
  renderOrderPager();
}
function renderOrderPager(){
  const pages=Math.max(1,Math.ceil(orderTotal/ORDER_PAGE_SIZE));
  $("ordersPager").classList.toggle("hidden",orderTotal<=ORDER_PAGE_SIZE);
  $("ordersPageStatus").textContent=`Page ${orderPage+1} of ${pages}`;
  $("ordersPrev").disabled=orderPage===0;
  $("ordersNext").disabled=orderPage+1>=pages;
}
$("ordersPrev").onclick=()=>{if(orderPage>0){orderPage--;loadOrders();}};
$("ordersNext").onclick=()=>{if((orderPage+1)*ORDER_PAGE_SIZE<orderTotal){orderPage++;loadOrders();}};
async function submitEtims(orderId){
  if(CFG.ENABLE_ETIMS!==true){
    notify("eTIMS is disabled until provider certification is complete.","err");
    return false;
  }
  const {data,error}=await sb.functions.invoke("etims-submit",{body:{orderId}});
  if(error){
    reportClientError(error,"etims-submit");
    notify("eTIMS submission failed. The sale remains queued; retry it from Orders.","err");
    return false;
  }
  notify(data?.invoiceNumber?`eTIMS accepted · ${data.invoiceNumber}`:"eTIMS submission accepted.","ok");
  return true;
}
async function setStatus(id,status,paymentMethod,paymentStatus){
  const needsProviderReversal=["MPESA","SPLIT"].includes(paymentMethod)&&paymentStatus==="CONFIRMED";
  let reversalReference=null;
  if(needsProviderReversal){
    reversalReference=await askText(
      "Reverse the payment with the M-PESA provider first, then enter its reversal reference.",
      "",
      "Provider reversal reference"
    );
    if(reversalReference===null)return;
    reversalReference=reversalReference.trim().toUpperCase();
    if(!/^[A-Z0-9-]{8,40}$/.test(reversalReference)){
      notify("Enter a valid provider reversal reference.");
      return;
    }
  }
  if(!await askConfirm(`Mark order #${id} as ${status}? This adjusts inventory.`,"Confirm inventory adjustment"))return;
  const {error}=needsProviderReversal
    ?await sb.rpc("posinv_confirm_external_reversal",{
      p_order_id:id,p_status:status,p_reversal_reference:reversalReference
    })
    :await sb.rpc("posinv_set_order_status",{p_order_id:id,p_status:status});
  if(error){ notify(publicError(error,"Could not complete the reversal. Try again."),"err"); return; }
  loadOrders(); loadData();
}

// ---------- low stock ----------
async function loadLowStock(append=false){
  if(catalogServerPaging!==true){renderStock();return;}
  if(!append){LOW_STOCK_ROWS=[];lowStockCursor=null;lowStockHasMore=false;$("stockList").innerHTML='<div class="empty"><div class="spin"></div>Loading…</div>';}
  const {data,error}=await boundedQuery(sb.rpc("posinv_get_low_stock_page",{
    p_after_sku:append?lowStockCursor?.sku||null:null,
    p_limit:100
  }));
  if(error){
    if(isMissingPagedCatalogRpc(error)){renderStock();return;}
    $("stockList").innerHTML='<div class="empty">'+escapeHtml(publicError(error,"Could not load stock alerts. Try again."))+'</div>';return;
  }
  if(!data||data.version!==1||!Array.isArray(data.products)){
    $("stockList").innerHTML='<div class="empty">Could not verify stock alerts.</div>';return;
  }
  const existing=append?new Map(LOW_STOCK_ROWS.map(product=>[product.sku,product])):new Map();
  data.products.forEach(product=>existing.set(product.sku,product));
  LOW_STOCK_ROWS=[...existing.values()];lowStockCursor=data.next_cursor||null;lowStockHasMore=data.has_more===true;
  renderStock(LOW_STOCK_ROWS);
}
function renderStock(serverRows=null){
  const rows=serverRows
    ?serverRows.map(p=>({p,st:Number(p.on_hand)}))
    :PRODUCTS.map(p=>({p,st:STOCK[p.sku]})).filter(r=>r.st!=null&&r.st<=Number(r.p.reorder_level??lowStock())).sort((a,b)=>a.st-b.st);
  if(!rows.length){ $("stockList").innerHTML='<div class="empty">Nothing low. Stock looks healthy. 📦</div>'; return; }
  $("stockList").innerHTML=rows.map(r=>`<div class="listcard">
    <div class="top"><b>${escapeHtml(r.p.name)}</b><span class="badge ${r.st<=0?'b-Void':'b-Open'}">${r.st<=0?'OUT':r.st+' left'}</span></div>
    <div class="meta">${escapeHtml(r.p.category)} · SKU ${escapeHtml(r.p.sku)}</div>
    ${canPurchase()?`<div class="acts"><button type="button" class="act-refund" data-restock-sku="${escapeHtml(r.p.sku)}">Restock (Purchase)</button></div>`:""}
  </div>`).join("")+(serverRows&&lowStockHasMore?'<button type="button" class="load-more" data-low-stock-more>Load more stock alerts</button>':"");
  $("stockList").querySelectorAll("[data-restock-sku]").forEach(button=>{
    button.onclick=()=>restock(button.dataset.restockSku);
  });
  const loadMore=$("stockList").querySelector("[data-low-stock-more]");
  if(loadMore)loadMore.onclick=()=>void loadLowStock(true);
}
async function restock(sku){
  if(mode!=="PURCHASE"&&!await setMode("PURCHASE"))return;
  if(!PRODUCTS.some(product=>String(product.sku)===String(sku))){
    const product=LOW_STOCK_ROWS.find(item=>String(item.sku)===String(sku));
    if(product){PRODUCTS.push(product);STOCK[product.sku]=Number(product.on_hand);}
  }
  addToCart(sku);showView("pos");openCart();
}

// ---------- barcode scan ----------
let scannerStream=null,scannerFrame=null,scannerBusy=false,barcodeDetector=null;
$("scanBtn").onclick=startScan;
async function scanBarcodeFrame(){
  if(!scannerStream||!barcodeDetector)return;
  if(!scannerBusy&&$("scannerVideo").readyState>=2){
    scannerBusy=true;
    try{
      const results=await barcodeDetector.detect($("scannerVideo"));
      if(results.length){
        const value=String(results[0].rawValue||"").trim();
        if(value){await onScan(value);return;}
      }
    }catch(error){
      reportClientError(error,"barcode-detection");
    }finally{
      scannerBusy=false;
    }
  }
  if(scannerStream)scannerFrame=requestAnimationFrame(scanBarcodeFrame);
}
async function startScan(){
  openDialog("scanModal","cancelScanBtn");
  $("scanStatus").textContent="Starting camera…";
  try{
    if(!("BarcodeDetector" in globalThis)){
      throw new Error("Barcode scanning is not supported by this browser");
    }
    const preferred=["ean_13","ean_8","upc_a","upc_e","code_128","code_39","codabar"];
    const supported=typeof BarcodeDetector.getSupportedFormats==="function"
      ?await BarcodeDetector.getSupportedFormats()
      :preferred;
    const formats=preferred.filter(format=>supported.includes(format));
    barcodeDetector=new BarcodeDetector(formats.length?{formats}:undefined);
    scannerStream=await navigator.mediaDevices.getUserMedia({
      audio:false,
      video:{facingMode:{ideal:"environment"}}
    });
    $("scannerVideo").srcObject=scannerStream;
    await $("scannerVideo").play();
    $("scanStatus").textContent="Point the camera at a product barcode.";
    scannerFrame=requestAnimationFrame(scanBarcodeFrame);
  }catch(err){
    await stopScan();
    reportClientError(err,"barcode-camera");
    notify("Camera unavailable. Type the product name or SKU in search instead.","err");
  }
}
async function stopScan(){
  if(scannerFrame)cancelAnimationFrame(scannerFrame);
  scannerFrame=null;
  scannerBusy=false;
  scannerStream?.getTracks().forEach(track=>track.stop());
  scannerStream=null;
  barcodeDetector=null;
  $("scannerVideo").pause();
  $("scannerVideo").srcObject=null;
  closeDialog("scanModal","scanBtn");
}
async function onScan(code){
  code=String(code).trim();
  let hit=PRODUCTS.find(p=>String(p.barcode||p.sku)===code);
  if(!hit&&catalogServerPaging===true){
    const {data,error}=await boundedQuery(sb.rpc("posinv_get_catalog_page",{
      p_query:code,p_category:null,p_subcategory:null,p_after_name:null,p_after_sku:null,p_limit:10
    }));
    if(error){stopScan();notify("Could not verify this barcode. Check the connection and retry.","err");return;}
    hit=Array.isArray(data?.products)?data.products.find(product=>String(product.barcode||product.sku)===code):null;
    if(hit){PRODUCTS.push(hit);STOCK[hit.sku]=Number(hit.on_hand);}
  }
  stopScan();
  if(hit){ addToCart(hit.sku); openCart(); return; }
  if(!canManage()){
    notify("This barcode is not in the catalog. Ask a Manager to add the product.");
    return;
  }
  // Unknown barcode → open Add Product, pre-filling from Open Food Facts if recognized.
  let prefill={sku:code,name:"",image_url:""};
  if(code.length>=6){
    try{
      const r=await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,image_front_small_url`);
      const j=await r.json();
      if(j&&j.status===1&&j.product){ prefill.name=j.product.product_name||""; prefill.image_url=j.product.image_front_small_url||""; }
    }catch(e){}
  }
  openAddProduct(prefill);
}

// ---------- add product (saves to catalog) ----------
let addImgUrl="", addImgFile=null;
function openAddProduct(pf){
  pf=pf||{sku:"",name:"",image_url:""};
  $("apSku").value=pf.sku||""; $("apSku").readOnly=!!pf.sku;
  $("apName").value=pf.name||""; $("apSub").value="";
  $("apSale").value=""; $("apBuy").value=""; $("apStock").value="0";
  $("apTax").value="GENERAL";$("apUnit").value="ITEM";$("apReorder").value=String(lowStock());
  $("apBatch").checked=["PHARMACY","AGROVET"].includes(STORE_SETTINGS.store_profile);
  $("apExpiry").checked=["PHARMACY","AGROVET"].includes(STORE_SETTINGS.store_profile);
  $("apVendor").innerHTML='<option value="">Any vendor</option>'+VENDORS.map(v=>`<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  addImgUrl=pf.image_url||""; addImgFile=null; $("apFile").value="";
  const categorySource=catalogServerPaging===true?catalogFacets:PRODUCTS;
  const cats=Array.from(new Set(categorySource.map(p=>p.category).filter(Boolean))).sort();
  $("apCat").innerHTML=cats.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")+'<option value="Scanned">Other</option>';
  renderAddPreview();
  openDialog("addModal","apSku");
}
function renderAddPreview(){
  const src=addImgFile?URL.createObjectURL(addImgFile):safeImageUrl(addImgUrl);
  $("apPrevImg").src=src||"";
  if(addImgFile&&src){
    $("apPrevImg").onload=$("apPrevImg").onerror=()=>URL.revokeObjectURL(src);
  }else{
    $("apPrevImg").onload=$("apPrevImg").onerror=null;
  }
  $("apPrevImg").classList.toggle("hidden",!src);
  $("apPrevEmpty").classList.toggle("hidden",Boolean(src));
}
async function saveProduct(){
  if(!canManage()){ notify("Only Managers can add products."); return; }
  const sku=$("apSku").value.trim(), name=$("apName").value.trim();
  if(!sku||!name){ notify("Barcode and product name are required."); return; }
  const cat=$("apCat").value, sub=$("apSub").value.trim();
  const sale=parseFloat($("apSale").value)||0, buy=parseFloat($("apBuy").value)||0;
  const stock=parseInt($("apStock").value)||0;
  $("apSave").disabled=true; $("apSave").textContent="Saving…";
  try{
    let image_url=addImgUrl;
    if(addImgFile){
      try{
        const ext=(addImgFile.name.split(".").pop()||"jpg").toLowerCase();
        const path=`${sessionContext.shop_id}/${sku}-${Date.now()}.${ext}`;
        const {error:ue}=await sb.storage.from("product-images").upload(path,addImgFile,{upsert:true,contentType:addImgFile.type});
        if(ue) throw ue;
        image_url=path;
      }catch(ue){ publicError(ue);notify("Product saved without the photo. Ask an administrator to check photo storage.","err"); }
    }
    const {data:createdSku,error}=await sb.rpc("posinv_add_product_ke",{
      p_sku:sku,
      p_name:name,
      p_category:cat,
      p_subcategory:sub,
      p_sales_price:sale,
      p_purchase_price:buy,
      p_opening_stock:stock,
      p_image_url:image_url||null,
      p_tax_category:$("apTax").value,
      p_unit_type:$("apUnit").value,
      p_reorder_level:parseFloat($("apReorder").value)||0,
      p_preferred_vendor:$("apVendor").value||null,
      p_batch_tracked:$("apBatch").checked,
      p_expiry_tracked:$("apExpiry").checked
    });
    if(error) throw error;
    closeDialog("addModal","addBtn");
    await invalidateCatalogCache();
    await loadData();
    if(catalogServerPaging===true&&!PRODUCTS.some(product=>String(product.sku)===String(createdSku))){
      const {data}=await boundedQuery(sb.rpc("posinv_get_catalog_page",{
        p_query:String(createdSku),p_category:null,p_subcategory:null,p_after_name:null,p_after_sku:null,p_limit:10
      }));
      const product=Array.isArray(data?.products)?data.products.find(item=>String(item.sku)===String(createdSku)):null;
      if(product){PRODUCTS.push(product);STOCK[product.sku]=Number(product.on_hand);}
    }
    addToCart(createdSku); openCart();
  }catch(err){ notify(publicError(err,"Could not save the product. Try again."),"err"); }
  finally{ $("apSave").disabled=false; $("apSave").textContent="Save product"; }
}

$("addBtn").onclick=()=>{ if(canManage())openAddProduct({}); };
$("apFile").addEventListener("change",(e)=>{
  const file=e.target.files[0]||null;
  if(file&&!CORE.validProductImage(file)){
    e.target.value="";
    addImgFile=null;
    notify("Use a JPEG, PNG, WebP, HEIC or HEIF image no larger than 5 MB.","err");
    renderAddPreview();
    return;
  }
  addImgFile=file;
  if(addImgFile)addImgUrl="";
  renderAddPreview();
});
$("apSave").onclick=saveProduct;
$("cancelAddProductBtn").onclick=()=>closeDialog("addModal","addBtn");
$("cancelScanBtn").onclick=stopScan;

// ---------- reliable offline cash queue ----------
const QUEUE_DB="mobile-pos-kenya", QUEUE_STORE="pending-orders";
function openQueueDb(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(QUEUE_DB,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(QUEUE_STORE,{keyPath:"payload.p_request_id"});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function queueOfflineOrder(order){
  const db=await openQueueDb();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(QUEUE_STORE,"readwrite");
    tx.objectStore(QUEUE_STORE).put(order);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
  db.close();
}
async function listOfflineOrders(userId=session?.user?.id,shopId=sessionContext?.shop_id){
  const db=await openQueueDb();
  const rows=await new Promise((resolve,reject)=>{
    const request=db.transaction(QUEUE_STORE).objectStore(QUEUE_STORE).getAll();
    request.onsuccess=()=>resolve(request.result||[]);
    request.onerror=()=>reject(request.error);
  });
  db.close();return userId&&shopId?rows.filter(order=>order.userId===userId&&order.shopId===shopId):[];
}
async function removeOfflineOrder(requestId){
  const db=await openQueueDb();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(QUEUE_STORE,"readwrite");
    tx.objectStore(QUEUE_STORE).delete(requestId);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
  db.close();
}
function applyQueuedInventory(items,orderMode){
  items.forEach(item=>{
    if(!Number.isFinite(Number(STOCK[item.sku])))return;
    STOCK[item.sku]+=orderMode==="SALE"?-Number(item.qty):Number(item.qty);
  });
}
let syncingOffline=false;
async function syncOfflineOrders(){
  if(syncingOffline||!navigator.onLine||!session)return;
  syncingOffline=true;
  try{
    const queued=await listOfflineOrders();
    for(const order of queued){
      if(order.shopId!==sessionContext?.shop_id){
        notify("A queued sale belongs to a different shop and was not synced.","err");
        break;
      }
      const {error}=await boundedQuery(
        sb.rpc("posinv_create_order_ke",order.payload).single(),
        20000
      );
      if(error){
        if(/stock|inactive|unknown product/i.test(error.message||"")){
          notify(publicError(error,"A queued sale needs attention. Review stock and try again."),"err");
          await loadData().catch(()=>{});
          break;
        }
        throw error;
      }
      await removeOfflineOrder(order.payload.p_request_id);
    }
    if(queued.length)await loadData();
  }catch(err){ console.warn("Offline sync paused",err); }
  finally{ syncingOffline=false;updateOfflineState(); }
}
async function updateOfflineState(){
  const count=(await listOfflineOrders().catch(()=>[])).length;
  $("offlineBanner").classList.toggle("hidden",navigator.onLine);
  const connectionPill=$("connectionPill");
  connectionPill.classList.toggle("offline",!navigator.onLine);
  connectionPill.querySelector("span").textContent=navigator.onLine?"Connected":"Offline";
  $("opsOfflineQueue").textContent=count?`${count} offline cash sale${count===1?"":"s"} waiting to sync`:"";
}
window.addEventListener("online",()=>{
  updateOfflineState();
  setTimeout(syncOfflineOrders,Math.floor(Math.random()*3000));
});
window.addEventListener("offline",updateOfflineState);
updateOfflineState();

// ---------- Kenya operations ----------
function reportLines(report){
  if(!report)return[];
  return [
    `${STORE_SETTINGS.store_name} — ${report.day}`,
    `Sales: ${money(report.sales)} (${report.orders} orders)`,
    `Cash: ${money(report.cash)}`,
    `M-PESA: ${money(report.mpesa)}`,
    `Purchases: ${money(report.purchases)}`,
    `Low stock: ${report.low_stock}`,
    `Pending M-PESA: ${report.pending_mpesa}`,
    `eTIMS attention: ${report.pending_etims}`,
    `Expiring batches: ${report.expiring_batches}`
  ];
}
async function loadOperations(){
  $("opsMetrics").innerHTML='<div class="empty"><div class="spin"></div>Loading…</div>';
  const [
    shiftResult,reportResult,supplierResult,batchResult,pendingMpesaResult
  ]=await Promise.all([
    sb.from("posinv_shifts").select("*").eq("opened_by",session.user.id).eq("status","OPEN").order("opened_at",{ascending:false}).limit(1).maybeSingle(),
    sb.rpc("posinv_owner_daily_report"),
    sb.from("posinv_supplier_orders").select("id,vendor_name,status,created_at,sent_at").order("created_at",{ascending:false}).limit(8),
    sb.from("posinv_stock_batches").select("id,sku,batch_number,expires_on,qty_remaining,vendor_name").gt("qty_remaining",0).not("expires_on","is",null).order("expires_on").limit(20),
    canManage()
      ? sb.from("posinv_orders").select("id,party,mpesa_amount,mpesa_receipt,order_on").eq("type","SALE").eq("payment_status","PENDING").in("payment_method",["MPESA","SPLIT"]).order("order_on",{ascending:false}).limit(50)
      : Promise.resolve({data:[],error:null})
  ]);
  const migrationError=shiftResult.error||reportResult.error||supplierResult.error||batchResult.error||pendingMpesaResult.error;
  if(migrationError){
    $("opsMetrics").innerHTML=`<div class="empty">Kenya operations need backend migration 11.<br>${escapeHtml(migrationError.message)}</div>`;
    return;
  }
  activeShift=shiftResult.data||null;ownerReport=reportResult.data||{};
  const metrics=[
    ["Sales",money(ownerReport.sales)],["M-PESA",money(ownerReport.mpesa)],
    ["Cash",money(ownerReport.cash)],["Low stock",String(ownerReport.low_stock??0)]
  ];
  $("opsMetrics").innerHTML=metrics.map(([label,value])=>`<div class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
  renderShift();
  renderPendingMpesa(pendingMpesaResult.data||[]);
  await renderSupplierOrders(supplierResult.data||[]);
  renderExpiry(batchResult.data||[]);
  $("ownerReportText").innerHTML=reportLines(ownerReport).map(escapeHtml).join("<br>");
  $("settingsSection").classList.toggle("hidden",!canManage());
  if(canManage())fillSettings();
  updateOfflineState();
}
function renderPendingMpesa(orders){
  $("mpesaReconcileSection").classList.toggle("hidden",!canManage()||!orders.length);
  if(!canManage()||!orders.length){$("pendingMpesaList").innerHTML="";return;}
  $("pendingMpesaList").innerHTML=orders.map(order=>`<div class="listcard">
    <div class="top"><b>#${order.id} · ${escapeHtml(order.party||"Walk-in")}</b><span class="badge b-Open">PENDING</span></div>
    <div class="meta">M-PESA ${money(order.mpesa_amount)} · ${new Date(order.order_on).toLocaleString()}</div>
    <div class="op-actions"><button class="mini-btn dark" data-reconcile-mpesa="${order.id}">Verify receipt</button></div>
  </div>`).join("");
  $("pendingMpesaList").querySelectorAll("[data-reconcile-mpesa]").forEach(button=>button.onclick=async()=>{
    const order=orders.find(row=>row.id===Number(button.dataset.reconcileMpesa));
    const receipt=await askText("Receipt from the M-PESA provider statement",order?.mpesa_receipt||"","Reconcile M-PESA payment");
    if(receipt===null)return;
    const normalized=receipt.trim().toUpperCase();
    if(!/^[A-Z0-9]{8,20}$/.test(normalized)){notify("Enter a valid M-PESA receipt.");return;}
    button.disabled=true;
    const {error}=await sb.rpc("posinv_reconcile_mpesa_order",{p_order_id:order.id,p_mpesa_receipt:normalized});
    if(error){button.disabled=false;notify(publicError(error,"Could not open the shift. Try again."),"err");return;}
    notify("M-PESA payment reconciled and queued for eTIMS.");
    loadOperations();
  });
}
function renderShift(){
  $("shiftStatus").textContent=activeShift?"OPEN":"CLOSED";
  $("shiftStatus").className=`badge ${activeShift?"b-Paid":"b-Refund"}`;
  if(activeShift){
    $("shiftCard").innerHTML=`<b>Opened ${new Date(activeShift.opened_at).toLocaleString()}</b>
      <div class="meta">Opening float ${money(activeShift.opening_cash)} · ${escapeHtml(activeShift.opened_by_name)}</div>
      <div class="op-actions"><button class="mini-btn danger" id="closeShiftBtn" type="button">Close & balance shift</button></div>`;
    $("closeShiftBtn").onclick=closeShift;
  }else{
    $("shiftCard").innerHTML=`<b>No open shift</b><div class="meta">Open a shift to track expected cash and identify differences.</div>
      <div class="op-actions"><button class="mini-btn" id="openShiftBtn" type="button">Open shift</button></div>`;
    $("openShiftBtn").onclick=openShift;
  }
}
async function openShift(){
  const value=await askText("Opening cash float (KSh)","0","Open cashier shift");
  if(value===null)return;
  const amount=Number(value);
  if(!Number.isFinite(amount)||amount<0){notify("Enter a valid opening cash amount.");return;}
  const {data,error}=await sb.rpc("posinv_open_shift",{p_opening_cash:amount}).single();
  if(error){notify(publicError(error,"Could not close the shift. Try again."),"err");return;}activeShift=data;renderShift();
}
async function closeShift(){
  const value=await askText("Count the cash currently in the drawer (KSh)","","Close cashier shift");
  if(value===null)return;
  const amount=Number(value);
  if(!Number.isFinite(amount)||amount<0){notify("Enter a valid closing cash amount.");return;}
  const notes=await askText("Optional shift note","","Shift note");
  if(notes===null)return;
  const {data,error}=await sb.rpc("posinv_close_shift",{p_shift_id:activeShift.id,p_closing_cash:amount,p_notes:notes}).single();
  if(error){notify(publicError(error,"Could not load operations. Try again."),"err");return;}
  notify(`Expected ${money(data.expected_cash)} · Counted ${money(data.closing_cash)} · Difference ${money(data.cash_difference)}`);
  activeShift=null;loadOperations();
}
async function renderSupplierOrders(orders){
  if(!orders.length){$("supplierOrders").innerHTML='<div class="listcard"><div class="meta">No supplier orders prepared yet.</div></div>';return;}
  const ids=orders.map(order=>order.id);
  const {data:items,error}=await sb.from("posinv_supplier_order_items").select("supplier_order_id,sku,product_name,qty,estimated_unit_cost").in("supplier_order_id",ids).order("product_name");
  if(error){$("supplierOrders").innerHTML=`<div class="empty">${escapeHtml(publicError(error,"Could not load supplier orders. Try again."))}</div>`;return;}
  const byOrder={};(items||[]).forEach(item=>(byOrder[item.supplier_order_id]??=[]).push(item));
  $("supplierOrders").innerHTML=orders.map(order=>{
    const rows=byOrder[order.id]||[];
    return `<div class="listcard"><div class="top"><b>#${order.id} · ${escapeHtml(order.vendor_name)}</b><span class="badge b-Open">${escapeHtml(order.status)}</span></div>
      <div class="meta">${rows.length} products · ${new Date(order.created_at).toLocaleString()}</div>
      <div class="op-actions"><button class="mini-btn" data-share-supplier="${order.id}">WhatsApp order</button>
      ${order.status==="DRAFT"?`<button class="mini-btn dark" data-mark-sent="${order.id}">Mark sent</button>`:""}</div></div>`;
  }).join("");
  $("supplierOrders").querySelectorAll("[data-share-supplier]").forEach(button=>{
    button.onclick=()=>{
      const id=Number(button.dataset.shareSupplier),order=orders.find(row=>row.id===id),rows=byOrder[id]||[];
      const text=[`${STORE_SETTINGS.store_name} purchase order #${id}`,`Supplier: ${order.vendor_name}`,...rows.map(row=>`${row.qty} × ${row.product_name} (${row.sku})`)].join("\n");
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,"_blank","noopener");
    };
  });
  $("supplierOrders").querySelectorAll("[data-mark-sent]").forEach(button=>button.onclick=async()=>{
    const {error}=await sb.rpc("posinv_mark_supplier_order",{p_order_id:Number(button.dataset.markSent),p_status:"SENT"});
    if(error)notify(publicError(error,"Could not update the supplier order. Try again."),"err");else loadOperations();
  });
}
function renderExpiry(batches){
  if(!batches.length){$("expiryList").innerHTML='<div class="listcard"><div class="meta">No recorded batches nearing expiry.</div></div>';return;}
  const soon=Date.now()+30*86400000;
  $("expiryList").innerHTML=batches.map(batch=>{
    const expired=new Date(batch.expires_on).getTime()<Date.now();
    const near=new Date(batch.expires_on).getTime()<=soon;
    return `<div class="listcard"><div class="top"><b>${escapeHtml(batch.sku)} · ${escapeHtml(batch.batch_number)}</b>
      <span class="badge ${expired?"b-Void":near?"b-Open":"b-Paid"}">${expired?"EXPIRED":new Date(batch.expires_on).toLocaleDateString()}</span></div>
      <div class="meta">${batch.qty_remaining} remaining${batch.vendor_name?` · ${escapeHtml(batch.vendor_name)}`:""}</div></div>`;
  }).join("");
}
$("createRestockBtn").onclick=async()=>{
  if(!canPurchase()){notify("Only Staff or Managers can prepare supplier orders.");return;}
  const vendor=await askText(`Vendor name\nAvailable: ${VENDORS.join(", ")}`,VENDORS[0]||"","Prepare supplier order");
  if(!vendor)return;
  const {data,error}=await sb.rpc("posinv_create_restock_order",{p_vendor_name:vendor});
  if(error)notify(publicError(error,"Could not prepare the supplier order. Try again."),"err");else{notify(`Supplier order #${data} prepared.`);loadOperations();}
};
$("shareReportBtn").onclick=()=>{
  if(!ownerReport)return;
  window.open(`https://wa.me/?text=${encodeURIComponent(reportLines(ownerReport).join("\n"))}`,"_blank","noopener");
};
$("sendReportBtn").onclick=async()=>{
  $("sendReportBtn").disabled=true;
  const {error}=await sb.functions.invoke("owner-daily-report",{body:{}});
  $("sendReportBtn").disabled=false;
  if(error)notify(publicError(error,"Automatic WhatsApp delivery is not configured."),"err");
  else notify("Owner report sent.");
};
function fillSettings(){
  $("setStoreName").value=STORE_SETTINGS.store_name||"";
  $("setTaxMode").value=STORE_SETTINGS.tax_mode||"NON_VAT";
  $("setLanguage").value=STORE_SETTINGS.default_language||"en";
  $("setProfile").value=STORE_SETTINGS.store_profile||"GENERAL";
  $("setOwnerPhone").value=STORE_SETTINGS.owner_phone||"";
  $("setRequireShift").checked=!!STORE_SETTINGS.require_shift;
  $("setMpesaCode").value=STORE_SETTINGS.mpesa_shortcode||"";
  $("setMpesaType").value=STORE_SETTINGS.mpesa_shortcode_type||"TILL";
}
$("saveSettingsBtn").onclick=async()=>{
  const button=$("saveSettingsBtn");button.disabled=true;
  const {data,error}=await sb.rpc("posinv_update_kenya_settings",{
    p_store_name:$("setStoreName").value.trim(),
    p_tax_mode:$("setTaxMode").value,
    p_default_language:$("setLanguage").value,
    p_store_profile:$("setProfile").value,
    p_owner_phone:$("setOwnerPhone").value.trim()||null,
    p_require_shift:$("setRequireShift").checked,
    p_mpesa_shortcode:$("setMpesaCode").value.trim()||null,
    p_mpesa_shortcode_type:$("setMpesaType").value
  });
  button.disabled=false;
  if(error){notify(publicError(error,"Could not save Kenya settings. Try again."),"err");return;}
  STORE_SETTINGS={...STORE_SETTINGS,...data};applyLanguage(STORE_SETTINGS.default_language);
  $("storeName").textContent=STORE_SETTINGS.store_name;notify("Kenya settings saved.");loadData();
};

// ---------- English voice commands ----------
function startVoice(){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition){notify("Voice commands are not supported by this browser.");return;}
  const recognition=new Recognition();
  recognition.lang="en-KE";
  recognition.interimResults=false;recognition.maxAlternatives=1;
  $("voiceBtn").classList.add("voice-active");
  recognition.onend=()=>{$("voiceBtn").classList.remove("voice-active");};
  recognition.onerror=()=>{notify("I could not hear that command. Try again.");};
  recognition.onresult=(event)=>{
    const spoken=String(event.results[0][0].transcript||"").trim().toLowerCase();
    const quantities={one:1,two:2,three:3,four:4,five:5,moja:1,mbili:2,tatu:3,nne:4,tano:5};
    const qtyMatch=spoken.match(/\b(\d+|one|two|three|four|five|moja|mbili|tatu|nne|tano)\b/);
    const requestedQty=qtyMatch?(Number(qtyMatch[1])||quantities[qtyMatch[1]]||1):1;
    const qty=CORE.boundedVoiceQuantity(requestedQty);
    if(qty<requestedQty)notify("Voice quantities are limited to 50 items per command.");
    const query=spoken.replace(/\b(add|ongeza|weka|one|two|three|four|five|moja|mbili|tatu|nne|tano|\d+)\b/g," ").replace(/\s+/g," ").trim();
    const product=PRODUCTS.find(item=>item.name.toLowerCase().includes(query)||query.includes(item.name.toLowerCase()));
    if(product){
      for(let i=0;i<qty;i++)addToCart(product.sku);
      openCart();
    }else{
      $("search").value=query||spoken;renderGrid();
    }
  };
  recognition.start();
}
$("voiceBtn").onclick=startVoice;

// ---------- service worker ----------
if("serviceWorker" in navigator){ window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{})); }
