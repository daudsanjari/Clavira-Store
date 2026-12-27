/* SPDX-License-Identifier: MIT */
const test=require("node:test");
const assert=require("node:assert/strict");
const L=require("./ledger.js");
const date="2026-01-01";
const event=(id,type,data)=>({id,type,date,...data});
const base=()=>L.append(L.blank(),event("p","product",{sku:"DEMO-S",name:"Example shirt",min:2}));
test("weighted average and partial payments are separate from profit",()=>{
 let db=base(); db=L.append(db,event("b1","purchase",{sku:"DEMO-S",qty:3,unitCost:1000}));
 db=L.append(db,event("b2","purchase",{sku:"DEMO-S",qty:2,unitCost:2000}));
 db=L.append(db,event("s","sale",{sku:"DEMO-S",qty:2,unitPrice:3000,paid:2500}));
 db=L.append(db,event("e","expense",{amount:500,category:"Transport"}));
 let v=L.project(db); assert.equal(v.products[0].qty,3); assert.equal(v.products[0].value,4200);
 assert.equal(v.totals.gross,3200); assert.equal(v.totals.net,2700); assert.equal(v.totals.due,3500);
 db=L.append(db,event("pay","payment",{saleId:"s",amount:3500}));v=L.project(db);
 assert.equal(v.totals.received,6000);assert.equal(v.totals.due,0);assert.equal(v.totals.net,2700);
});
test("rounding conserves the entire cost over multiple sales",()=>{
 let db=base();db=L.append(db,event("b1","purchase",{sku:"DEMO-S",qty:1,unitCost:100}));
 db=L.append(db,event("b2","purchase",{sku:"DEMO-S",qty:2,unitCost:101}));
 for(let i=0;i<3;i++) db=L.append(db,event("s"+i,"sale",{sku:"DEMO-S",qty:1,unitPrice:200,paid:200}));
 const v=L.project(db);assert.equal(v.totals.cogs,302);assert.equal(v.products[0].value,0);assert.equal(v.products[0].qty,0);
});
test("write-off reduces units and value, not revenue",()=>{
 let db=L.append(base(),event("b","purchase",{sku:"DEMO-S",qty:10,unitCost:1500}));
 db=L.append(db,event("w","adjustment",{sku:"DEMO-S",qty:2,note:"Damaged"}));
 const v=L.project(db);assert.equal(v.products[0].qty,8);assert.equal(v.totals.writeOff,3000);assert.equal(v.totals.net,-3000);
});
test("invalid quantities, duplicate SKUs, bad dates and overpayments rejected atomically",()=>{
 const db=base();assert.throws(()=>L.append(db,event("p2","product",{sku:"demo-s",name:"Duplicate",min:0})),/already/);
 assert.throws(()=>L.append(db,event("s","sale",{sku:"DEMO-S",qty:1,unitPrice:20,paid:0})),/stock/);
 assert.throws(()=>L.append(db,event("b","purchase",{sku:"DEMO-S",qty:-1,unitCost:20})),/range/);
 assert.throws(()=>L.date("2026-02-30"));assert.equal(db.entries.length,1);
 let n=L.append(db,event("b","purchase",{sku:"DEMO-S",qty:1,unitCost:10}));
 n=L.append(n,event("s","sale",{sku:"DEMO-S",qty:1,unitPrice:20,paid:0}));
 assert.throws(()=>L.append(n,event("x","payment",{saleId:"s",amount:21})),/range/);
});
test("backup validation, amount parser and safe CSV",()=>{
 const db=base();assert.deepEqual(L.restore(JSON.stringify(db)),db);
 assert.throws(()=>L.restore('{"version":2}'));assert.throws(()=>L.cents("1.234"));assert.throws(()=>L.cents("-1"));
 assert.equal(L.cents("0.01"),1);assert.equal(L.cents("12.5"),1250);
 assert.equal(L.csv([["=HYPERLINK()","a,b","a\"b"]]),"\"'=HYPERLINK()\",\"a,b\",\"a\"\"b\"\r\n");
});
