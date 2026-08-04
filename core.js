(function exposePosCore(root){
  const canQueueOfflineOrder=(mode,paymentMethod)=>mode==="SALE"&&paymentMethod==="CASH";
  const isRetryableNetworkError=(online,message)=>!online||/fetch|network|connection|abort|timeout|timed out/i.test(String(message||""));
  const nextBoundedPage=(current,direction,total,pageSize)=>{
    const candidate=direction==="next"?current+1:current-1;
    return candidate>=0&&candidate*pageSize<total?candidate:current;
  };
  root.POS_CORE=Object.freeze({canQueueOfflineOrder,isRetryableNetworkError,nextBoundedPage});
})(globalThis);
