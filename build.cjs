const fs=require("node:fs");
const path=require("node:path");
const base=__dirname;
const read=p=>fs.readFileSync(path.join(base,p),"utf8");
const html=read("page.html").replace("/* LEDGER */",()=>read("ledger.js")).replace("/* PERSISTENCE */",()=>read("persistence.js")).replace("/* APP */",()=>read("app.js"));
fs.writeFileSync(path.join(base,"index.html"),html);
