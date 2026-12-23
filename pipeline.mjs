import {chromium} from "playwright";
import {AxeBuilder} from "@axe-core/playwright";
import {PNG} from "pngjs";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import assert from "node:assert/strict";
const phase=process.argv[2];
const types={".js":"application/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".html":"text/html",".woff2":"font/woff2",".wasm":"application/wasm"};
const server=http.createServer((req,res)=>{
 let f=path.join("dist",new URL(req.url,"http://localhost").pathname);
 if(!fs.statSync(f,{throwIfNoEntry:false})?.isFile()) f="dist/index.html";
 res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");
 fs.createReadStream(f).pipe(res);
});
await new Promise(resolve=>server.listen(4173,"127.0.0.1",resolve));
const browser=await chromium.launch();
try {
for(const colorScheme of ["light","dark"])for(const lng of ["en","es"])for(const route of ["collector","java-agent","collector/components/core/otlpreceiver"]){
 const detail=route.includes("/");
 if(detail&&lng==="es")continue;
 const ctx=await browser.newContext({colorScheme,viewport:{width:1280,height:900}});
 const p=await ctx.newPage();
 await p.goto("http://127.0.0.1:4173/"+route+"?lng="+lng+"&v1=on");
 const target=detail?".td-sibling-nav__link--active .td-sibling-nav__slug":".td-pipeline-stage__count";
 const cells=p.locator(target);
 await cells.first().waitFor();
 await p.waitForLoadState("networkidle");
 assert.equal(await p.locator("html").getAttribute("data-theme"),colorScheme);
 const ratios=await cells.evaluateAll(els=>els.map(e=>{
 const context=document.createElement("canvas").getContext("2d");
 const paint=c=>{context.fillStyle=c;context.fillRect(0,0,1,1)};
 const lum=()=>context.getImageData(0,0,1,1).data.slice(0,3).reduce((s,v,i)=>{let x=v/255;return s+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)},.05);
 const parents=[];for(let n=e;n;n=n.parentElement)parents.unshift(n);
 paint("white");parents.forEach(n=>paint(getComputedStyle(n).backgroundColor));
 const bg=lum();paint(getComputedStyle(e).color);const fg=lum();
 return Math.max(bg/fg,fg/bg);
 }));
 const axe=(await new AxeBuilder({page:p}).analyze()).violations;
 console.log(phase,colorScheme,lng,route,ratios.map(x=>x.toFixed(2)).join(","),axe.map(v=>v.id+":"+v.nodes.length).join(","));
 if(detail){assert.equal(await p.getByRole("main").count(),1);assert.equal(axe.length,0);await ctx.close();continue}
 assert.equal(ratios.length,5);
 if(phase!=="names")assert(ratios.every(r=>r>=3));
 if(phase!=="contrast"){
 const links=p.locator(".td-pipeline-stage");
 for(const link of await links.all()){
 const text=(await link.innerText()).replace(/\s+/g," ").trim();
 assert.equal(await p.getByRole("link",{name:text,exact:true}).count(),1,text);
 }
 assert(!axe.some(v=>v.id==="label-content-name-mismatch"&&v.nodes.some(n=>n.html.includes("td-pipeline-stage"))));
 }
 if(phase==="both"&&route==="collector")assert.equal(axe.length,0);
 if(lng==="en"&&route==="collector")await p.locator(".td-pipeline-anatomy").screenshot({path:"evidence/"+colorScheme+".png"});
 await ctx.close();
}
}finally{await browser.close();server.close()}
