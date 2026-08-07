(function exposePosCore(root){
  const canQueueOfflineOrder=(mode,paymentMethod)=>mode==="SALE"&&paymentMethod==="CASH";
  const isRetryableNetworkError=(online,message)=>!online||/fetch|network|connection|abort|timeout|timed out/i.test(String(message||""));
  const nextBoundedPage=(current,direction,total,pageSize)=>{
    const candidate=direction==="next"?current+1:current-1;
    return candidate>=0&&candidate*pageSize<total?candidate:current;
  };
  const boundedVoiceQuantity=(value,max=50)=>{
    const quantity=Number(value);
    return Number.isSafeInteger(quantity)&&quantity>0?Math.min(quantity,max):1;
  };
  const validProductImage=(file,maxBytes=5*1024*1024)=>Boolean(
    file&&Number(file.size)>0&&Number(file.size)<=maxBytes&&
    ["image/jpeg","image/png","image/webp","image/heic","image/heif"].includes(String(file.type||"").toLowerCase())
  );
  const allowedProductImageUrl=(value,baseHref,supabaseUrl)=>{
    if(!value)return "";
    try{
      const url=new URL(String(value),baseHref);
      if(url.protocol==="blob:")return url.href;
      if(!["http:","https:"].includes(url.protocol))return "";
      const allowedOrigins=new Set([new URL(baseHref).origin,new URL(supabaseUrl).origin]);
      return allowedOrigins.has(url.origin)||url.hostname==="images.openfoodfacts.org"?url.href:"";
    }catch(_){return "";}
  };
  root.POS_CORE=Object.freeze({canQueueOfflineOrder,isRetryableNetworkError,nextBoundedPage,boundedVoiceQuantity,validProductImage,allowedProductImageUrl});
})(globalThis);
