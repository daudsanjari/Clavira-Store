/* SPDX-License-Identifier: MIT */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ClaviraLedger = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const MAX = 100000000000; // cents, to keep integer arithmetic bounded
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const clone = value => JSON.parse(JSON.stringify(value));
  const str = (value, label, max = 200) => {
    assert(typeof value === "string" && value.trim().length > 0 && value.trim().length <= max, label + " is required (max " + max + " characters).");
    return value.trim();
  };
  const int = (value, label, min = 0, max = MAX) => {
    assert(Number.isSafeInteger(value) && value >= min && value <= max, label + " is out of range.");
    return value;
  };
  const cents = value => {
    assert(typeof value === "string" || typeof value === "number", "Enter a valid money amount.");
    const s = String(value).trim();
    assert(/^\d{1,9}(\.\d{1,2})?$/.test(s), "Enter money with at most two decimal places.");
    const parts = s.split(".");
    return int(Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0")), "Amount");
  };
  const date = value => {
    assert(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value), "Choose a real date.");
    const parsed = new Date(value + "T00:00:00Z");
    assert(!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10) === value, "Choose a real date.");
    return value;
  };
  const money = value => (value / 100).toFixed(2);
  const blank = () => ({version: 1, currency: "AED", entries: []});
  const types = ["product","purchase","sale","payment","expense","adjustment"];
  function project(db) {
    assert(db && db.version === 1 && ["AED","USD","INR","EUR","GBP","SAR"].includes(db.currency) && Array.isArray(db.entries) && db.entries.length <= 100000, "Invalid tracker backup.");
    const products = new Map(), sales = new Map(), rows=[], ids=new Set();
    let revenue=0, cogs=0, expenses=0, received=0, purchases=0, writeOff=0;
    for (const e of db.entries) {
      assert(e && types.includes(e.type), "Unknown event in the ledger.");
      const id=str(e.id,"Entry ID",80); assert(!ids.has(id),"Duplicate entry."); ids.add(id);
      date(e.date);
      const note = e.note === undefined ? "" : e.note;
      assert(typeof note === "string" && note.length<=500,"Invalid note.");
      switch (e.type) {
        case "product": {
          const sku=str(e.sku,"SKU",50).toUpperCase();
          assert(!products.has(sku),"SKU already exists.");
          const name=str(e.name,"Product name");
          products.set(sku,{sku,name,qty:0,value:0,min:int(e.min,"Low-stock threshold",0,1000000)});
          break;
        }
        case "purchase": {
          const p=products.get(e.sku); assert(p,"Product not found.");
          const qty=int(e.qty,"Quantity",1,1000000), cost=int(e.unitCost,"Unit cost");
          const total=int(qty*cost,"Purchase total");
          p.qty=int(p.qty+qty,"Stock",0,1000000); p.value=int(p.value+total,"Stock value");
          purchases=int(purchases+total,"Purchases");
          break;
        }
        case "sale": {
          const p=products.get(e.sku); assert(p,"Product not found.");
          const qty=int(e.qty,"Quantity",1,1000000); assert(p.qty>=qty,"Not enough stock.");
          const price=int(e.unitPrice,"Unit price");
          const total=int(qty*price,"Sale total");
          const paid=int(e.paid,"Amount received",0,total);
          // Proportional allocation from the inventory value (moving weighted average).
          // Last unit consumes the exact remainder, so no stranded rounding cents.
          const cost=qty===p.qty?p.value:Math.round(Number((BigInt(p.value)*BigInt(qty)*2n+BigInt(p.qty))/(BigInt(p.qty)*2n)));
          p.qty-=qty; p.value-=cost;
          sales.set(id,{id,date:e.date,sku:p.sku,name:p.name,qty,total,paid,cost,note});
          revenue=int(revenue+total,"Revenue"); cogs=int(cogs+cost,"Cost of goods sold"); received=int(received+paid,"Receipts");
          break;
        }
        case "payment": {
          const s=sales.get(e.saleId); assert(s,"Sale not found.");
          const amount=int(e.amount,"Payment",1,s.total-s.paid);
          s.paid+=amount; received=int(received+amount,"Receipts");
          break;
        }
        case "expense": expenses=int(expenses+int(e.amount,"Expense",1),"Expenses"); str(e.category,"Expense category",60); break;
        case "adjustment": {
          const p=products.get(e.sku); assert(p,"Product not found.");
          const qty=int(e.qty,"Quantity",1,p.qty); str(e.note,"Reason",500);
          const loss=qty===p.qty?p.value:Number((BigInt(p.value)*BigInt(qty)*2n+BigInt(p.qty))/(BigInt(p.qty)*2n));
          p.qty-=qty; p.value-=loss; writeOff=int(writeOff+loss,"Write-offs");
          break;
        }
      }
      rows.push(e);
    }
    return {products:[...products.values()],sales:[...sales.values()],rows,totals:{
      revenue,cogs,gross:revenue-cogs,expenses,writeOff,net:revenue-cogs-expenses-writeOff,
      received,due:revenue-received,purchases,cashFlow:received-purchases-expenses,
      stockValue:[...products.values()].reduce((a,p)=>a+p.value,0),
      units:[...products.values()].reduce((a,p)=>a+p.qty,0)
    }};
  }
  function append(db, event) {
    const next=clone(db);
    next.entries.push(clone(event));
    project(next); return next;
  }
  function csvCell(value) {
    let s=String(value??"");
    // Prevent spreadsheet formula execution for user-entered labels/notes.
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s="'"+s;
    return '"' + s.replaceAll('"','""') + '"';
  }
  function csv(rows) {return rows.map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";}
  function restore(text) {
    assert(typeof text==="string" && text.length<=25000000,"Backup is too large.");
    const parsed=JSON.parse(text); project(parsed); return clone(parsed);
  }
  return {blank,cents,money,date,project,append,csv,restore};
});
