/* SPDX-License-Identifier: MIT */
const test=require("node:test");
const assert=require("node:assert/strict");
const L=require("./ledger.js"), P=require("./persistence.js");
const product=(db,sku)=>L.append(db,{id:sku,type:"product",date:"2026-01-01",sku,name:sku,min:1});
function world({locked=true}={}){
 let raw=null, tail=Promise.resolve(), unavailable=false, quota=false;
 const lock=work=>{
   const result=tail.then(work);
   tail=result.catch(()=>{});
   return result;
 };
 const make=()=>P.create({
  read:()=>{if(unavailable)throw Error("storage denied");return raw;},
  write:s=>{if(quota)throw Error("quota");raw=s;},
  blank:L.blank,validate:L.restore,lock:locked?lock:null
 });
 return {make,get raw(){return raw;},set raw(v){raw=v;},set unavailable(v){unavailable=v;},set quota(v){quota=v;}};
}
test("v0.1.0 raw writes independently overwrite newer SKU",()=>{
 const w=world(),a=L.blank(),b=L.blank();
 w.raw=JSON.stringify(product(a,"A"));w.raw=JSON.stringify(product(b,"B"));
 assert.deepEqual(L.project(L.restore(w.raw)).products.map(x=>x.sku),["B"]);
});
test("two stale views: concurrent save rejects second, retry preserves both",async()=>{
 const w=world(),a=w.make(),b=w.make(),x=a.refresh(),y=b.refresh();
 const results=await Promise.allSettled([a.save(x.raw,product(x.db,"A")),b.save(y.raw,product(y.db,"B"))]);
 assert.deepEqual(results.map(r=>r.status),["fulfilled","rejected"]);
 assert.match(results[1].reason.message,/changed in another tab/);
 assert.equal(b.snapshot().db.entries[0].sku,"A");
 const current=b.snapshot();
 await b.save(current.raw,product(current.db,"B"));
 assert.deepEqual(L.project(L.restore(w.raw)).products.map(x=>x.sku),["A","B"]);
});
test("stale async restore rejects even if view refreshed during file read",async()=>{
 const w=world(),a=w.make(),b=w.make(),x=a.refresh(),y=b.refresh();
 const restoreExpected=y.raw, backup=product(L.blank(),"BACKUP");
 await a.save(x.raw,product(x.db,"NEW"));
 b.refresh();
 await assert.rejects(b.save(restoreExpected,backup,{restore:true}),/changed in another tab/);
 assert.equal(L.restore(w.raw).entries[0].sku,"NEW");
 const current=b.snapshot();
 await b.save(current.raw,backup,{restore:true});
 assert.equal(L.restore(w.raw).entries[0].sku,"BACKUP");
});
test("invalid saved data blocks normal write and can explicitly be restored",async()=>{
 const w=world(),a=w.make();w.raw="{oops";
 assert.throws(()=>a.refresh());assert.equal(a.snapshot().blocked,true);
 await assert.rejects(a.save(a.snapshot().raw,product(L.blank(),"A")),/Restore a valid/);
 assert.equal(w.raw,"{oops");
 await a.save(a.snapshot().raw,product(L.blank(),"RECOVER"),{restore:true});
 assert.equal(a.snapshot().blocked,false);
 assert.equal(L.restore(w.raw).entries[0].sku,"RECOVER");
});
test("read/write failure never reports success or alters stored data",async()=>{
 const w=world(),a=w.make(),x=a.refresh();
 w.unavailable=true;await assert.rejects(a.save(x.raw,product(x.db,"A")),/unavailable/);
 w.unavailable=false;a.refresh();w.quota=true;
 await assert.rejects(a.save(x.raw,product(x.db,"A")),/could not save/);
 assert.equal(w.raw,null);assert.equal(a.snapshot().db.entries.length,0);
 assert.equal(a.snapshot().blocked,false);
 w.quota=false;await a.save(x.raw,product(x.db,"A"));
 assert.equal(L.restore(w.raw).entries[0].sku,"A");
});
test("without lock, detects already-written conflicts, not simultaneous races",async()=>{
 const w=world({locked:false}),a=w.make(),b=w.make(),x=a.refresh(),y=b.refresh();
 await a.save(x.raw,product(x.db,"A"));
 await assert.rejects(b.save(y.raw,product(y.db,"B")),/changed in another tab/);
 assert.equal(L.restore(w.raw).entries[0].sku,"A");
});
