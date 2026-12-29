/* SPDX-License-Identifier: MIT */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.ClaviraPersistence=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  function create({read,write,validate,blank,lock}){
    let raw, db=blank(), blocked=true;
    function snapshot(){return {raw,db,blocked};}
    function refresh(){
      try{
        raw=read();
        db=raw===null?blank():validate(raw);
        blocked=false;
      }catch(e){blocked=true;throw e;}
      return snapshot();
    }
    async function save(expected,next,{restore=false}={}){
      const work=()=>{
        let current;
        try{current=read();}catch(e){blocked=true;throw new Error("Browser storage is unavailable. Nothing was saved.");}
        if(current!==expected){
          // Never act on the stale storage event payload: read the actual current snapshot.
          try{refresh();}catch(e){}
          throw new Error("Ledger changed in another tab. Review the latest data and try again. Nothing was saved.");
        }
        if(blocked&&!restore)throw new Error("Restore a valid backup or repair browser storage first.");
        const encoded=JSON.stringify(next), valid=validate(encoded);
        try{write(encoded);}catch(e){throw new Error("Browser storage could not save. Your input has not been cleared. Free up storage or check browser permissions, then try again.");}
        raw=encoded;db=valid;blocked=false;
        return snapshot();
      };
      // Web Locks serializes cooperating tabs on this origin. The fallback is
      // best-effort freshness detection, not atomic across simultaneous writers.
      return lock?lock(work):work();
    }
    return {snapshot,refresh,save};
  }
  return {create};
});
