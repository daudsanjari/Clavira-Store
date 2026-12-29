/* SPDX-License-Identifier: MIT */
(function(){
"use strict";
const L=ClaviraLedger, KEY="clavira-stockbook.v1";
const $=id=>document.getElementById(id);
let db=L.blank(), blocked=false, busy=false;
const persistence=ClaviraPersistence.create({
 read:()=>localStorage.getItem(KEY),write:value=>localStorage.setItem(KEY,value),
 validate:L.restore,blank:L.blank,
 lock:typeof navigator.locks?.request==="function"?work=>navigator.locks.request(KEY,work):null
});
function adopt(){const state=persistence.snapshot();db=state.db;blocked=state.blocked;}
function refresh(){try{persistence.refresh();}finally{adopt();}}
async function save(expected,next,restore=false){try{await persistence.save(expected,next,{restore});}finally{adopt();}}
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
function message(text,error=false){const el=$("message");el.textContent=text;el.hidden=false;el.classList.toggle("error",error);}
try{refresh();}
catch(e){blocked=true;message("Saved data could not be read. No changes will be saved until storage is readable or a valid backup is restored. "+e.message,true);}

function format(v){return db.currency+" "+new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}).format(v/100);}
function table(id,headers,rows){const t=$(id);t.replaceChildren();const head=t.createTHead().insertRow();headers.forEach(h=>{const th=document.createElement("th");th.scope="col";th.textContent=h;head.append(th);});const body=t.createTBody();if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=headers.length;td.textContent="Nothing recorded yet.";td.className="muted";return;}for(const r of rows){const tr=body.insertRow();for(const item of r){const td=tr.insertCell();if(typeof item==="object"){td.textContent=item.text;td.className=item.className||"";}else td.textContent=String(item??"");}}}
function options(select,items,placeholder){const val=select.value;select.replaceChildren();select.append(new Option(placeholder,""));for(const item of items)select.append(new Option(item.label,item.value));if(items.some(i=>i.value===val))select.value=val;}
function render(){
const v=L.project(db), t=v.totals;
$("cards").replaceChildren();
for(const [label,value,sub] of [["Revenue",format(t.revenue),"Booked sales"],["Gross profit",format(t.gross),"Revenue − product cost"],["Net profit",format(t.net),"After expense & write-offs"],["Amount due",format(t.due),"Unpaid sales"],["Received",format(t.received),"Actual receipts recorded"],["Stock value",format(t.stockValue),t.units+" units"],["Expenses",format(t.expenses),"Paid operating costs"],["Cash movement",format(t.cashFlow),"Receipts − purchases − expenses"]]){
 const c=document.createElement("article");c.className="card";const a=document.createElement("span"),b=document.createElement("strong"),d=document.createElement("small");a.textContent=label;b.textContent=value;d.textContent=sub;if(value.includes("-"))b.className="negative";c.append(a,b,d);$("cards").append(c);
}
const sorted=v.products.slice().sort((a,b)=>a.sku.localeCompare(b.sku));
table("low",["SKU","Product","Qty","Alert at"],sorted.filter(p=>p.qty<=p.min).map(p=>[p.sku,p.name,{text:p.qty,className:"warn"},p.min]));
const due=v.sales.filter(s=>s.paid<s.total);
table("due",["Date","Product","Due"],due.slice().reverse().map(s=>[s.date,s.name,format(s.total-s.paid)]));
table("recent",["Date","Type","Product / category","Quantity or amount","Note"],v.rows.slice(-12).reverse().map(e=>[e.date,e.type,e.sku||e.category||"",e.qty??(e.amount?format(e.amount):""),e.note||""]));
const sq=$("stockSearch").value.toLowerCase(), ss=$("salesSearch").value.toLowerCase();
table("products",["SKU","Product","In stock","Avg cost","Stock value","Alert at"],sorted.filter(p=>(p.sku+" "+p.name).toLowerCase().includes(sq)).map(p=>[p.sku,p.name,{text:p.qty,className:p.qty<=p.min?"warn":""},format(p.qty?Math.round(p.value/p.qty):0),format(p.value),p.min]));
table("salesTable",["Date","SKU","Qty","Sale","Paid","Due","Gross profit","Reference"],v.sales.slice().reverse().filter(s=>(s.sku+" "+s.name+" "+s.note).toLowerCase().includes(ss)).map(s=>[s.date,s.sku,s.qty,format(s.total),format(s.paid),{text:format(s.total-s.paid),className:s.total>s.paid?"warn":""},format(s.total-s.cost),s.note]));
table("expenseTable",["Date","Category","Amount","Note"],v.rows.filter(e=>e.type==="expense").slice().reverse().map(e=>[e.date,e.category,format(e.amount),e.note||""]));
document.querySelectorAll(".productSelect").forEach(select=>options(select,sorted.map(p=>({value:p.sku,label:p.sku+" · "+p.name+" ("+p.qty+" in stock)"})),"Choose a product"));
options($("saleSelect"),due.map(s=>({value:s.id,label:s.date+" · "+s.sku+" · "+format(s.total-s.paid)+" due · "+(s.note||s.id.slice(0,8))})),"Choose an unpaid sale");
$("currency").value=db.currency;$("currency").disabled=!!db.entries.length||blocked||busy;
document.querySelectorAll("form button").forEach(b=>b.disabled=blocked||busy);
document.querySelectorAll("form input,form select,form textarea").forEach(input=>input.disabled=busy);
$("importFile").disabled=busy;
$("restoreButton").disabled=busy;
$("retryStorage").hidden=!blocked;$("retryStorage").disabled=busy;
}
for(const button of document.querySelectorAll("nav [data-page]"))button.addEventListener("click",()=>{document.querySelectorAll("nav [data-page]").forEach(b=>b.setAttribute("aria-selected",String(b===button)));document.querySelectorAll("main section").forEach(s=>s.hidden=s.id!==button.dataset.page);});
for(const input of document.querySelectorAll("input[type=date]"))input.value=today();
for(const form of document.querySelectorAll("form[data-type]"))form.addEventListener("submit",async e=>{
e.preventDefault();if(busy)return;try{
if(blocked)throw Error("Restore a valid backup or repair browser storage first.");
const expected=persistence.snapshot().raw;
const f=Object.fromEntries(new FormData(form)), type=form.dataset.type;
const entry={id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),type,date:f.date,note:f.note||""};
if(type==="product")Object.assign(entry,{sku:f.sku.trim().toUpperCase(),name:f.name,min:Number(f.min)});
if(type==="purchase")Object.assign(entry,{sku:f.sku,qty:Number(f.qty),unitCost:L.cents(f.unitCost)});
if(type==="sale")Object.assign(entry,{sku:f.sku,qty:Number(f.qty),unitPrice:L.cents(f.unitPrice),paid:L.cents(f.paid)});
if(type==="payment")Object.assign(entry,{saleId:f.saleId,amount:L.cents(f.amount)});
if(type==="expense")Object.assign(entry,{category:f.category,amount:L.cents(f.amount)});
if(type==="adjustment")Object.assign(entry,{sku:f.sku,qty:Number(f.qty)});
const next=L.append(db,entry);busy=true;render();
await save(expected,next);form.reset();form.querySelector("[name=date]").value=today();message("Saved "+type+".");
}catch(err){message(err.message,true);}finally{busy=false;render();}
});
$("stockSearch").addEventListener("input",render);$("salesSearch").addEventListener("input",render);
$("currency").addEventListener("change",async()=>{if(busy)return;try{
const expected=persistence.snapshot().raw,n={...db,currency:$("currency").value};L.project(n);
busy=true;render();await save(expected,n);message("Currency saved.");
}catch(e){message(e.message,true);}finally{busy=false;render();}});
$("retryStorage").addEventListener("click",()=>{
 if(busy)return;
 try{refresh();render();message("Storage is available. Review your entry before saving.");}
 catch(err){render();message("Saved data could not be read. Your inputs have not been cleared. "+err.message,true);}
});
window.addEventListener("storage",e=>{
 if(e.key!==KEY&&e.key!==null)return;
 try{const previous=persistence.snapshot().raw;refresh();render();
 if(previous!==persistence.snapshot().raw)message("Ledger updated in another tab. Review your entry before saving.");
 }catch(err){render();message("Saved data could not be read. No changes will be saved until storage is readable or a valid backup is restored. "+err.message,true);}
});
function download(text,name,mime){const a=document.createElement("a"),url=URL.createObjectURL(new Blob([text],{type:mime}));a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
$("exportJson").onclick=()=>download(JSON.stringify(db,null,2),"clavira-backup-"+today()+".json","application/json");
$("exportStock").onclick=()=>download(L.csv([["SKU","Name","Qty","Value "+db.currency,"Alert threshold"],...L.project(db).products.map(p=>[p.sku,p.name,p.qty,L.money(p.value),p.min])]),"clavira-stock.csv","text/csv;charset=utf-8");
$("exportSales").onclick=()=>download(L.csv([["Sale ID","Date","SKU","Quantity","Revenue "+db.currency,"Paid","Due","COGS","Gross profit","Reference"],...L.project(db).sales.map(s=>[s.id,s.date,s.sku,s.qty,L.money(s.total),L.money(s.paid),L.money(s.total-s.paid),L.money(s.cost),L.money(s.total-s.cost),s.note])]),"clavira-sales.csv","text/csv;charset=utf-8");
$("exportLedger").onclick=()=>{const cols=["id","type","date","sku","name","min","qty","unitCost","unitPrice","paid","saleId","amount","category","note"];download(L.csv([cols,...db.entries.map(e=>cols.map(k=>["unitCost","unitPrice","paid","amount"].includes(k)&&e[k]!==undefined?L.money(e[k]):e[k]??""))]),"clavira-ledger.csv","text/csv;charset=utf-8");};
$("restoreButton").onclick=async()=>{if(busy)return;try{const expected=persistence.snapshot().raw;const file=$("importFile").files[0];if(!file)throw Error("Select a backup first.");if(file.size>25000000)throw Error("Backup is too large.");busy=true;render();const next=L.restore(await file.text());if(!confirm("Replace your current ledger with "+next.entries.length+" validated entries? This cannot be undone unless you have a backup."))return;await save(expected,next,true);message("Backup restored.");}catch(e){message(e.message,true);}finally{busy=false;render();}};
render();
})();
