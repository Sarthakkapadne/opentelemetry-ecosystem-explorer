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
for(const colorScheme of ["light","dark"]) for(const [name,route] of [["detail","/collector/components/core/otlpreceiver"],["landing","/collector"]]){
 const ctx=await browser.newContext({colorScheme,viewport:{width:1280,height:900},reducedMotion:"reduce"});
 const page=await ctx.newPage();
 const prefix="evidence/"+phase+"-"+name+"-"+colorScheme;
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",msg=>{if(msg.type()==="error")console.log(msg.text().slice(0,200))});
 try {
 await page.goto("http://127.0.0.1:4173"+route+"?v1=on");
 const sel=name==="detail"?".td-detail__main":".td-pipeline-stage";
 await page.locator(sel).first().waitFor();
 await page.waitForLoadState("networkidle");
 await page.evaluate(()=>document.fonts.ready);
 assert.equal(await page.locator("html.v1-app").getAttribute("data-theme"),colorScheme);
 const mains=await page.getByRole("main").count();
 const nested=await page.locator("main main").count();
 const expected=Number(phase==="before"&&name==="detail");
 console.log(prefix,{mains,nested,errors});
 assert.equal(mains,1+expected);assert.equal(nested,expected);assert.deepEqual(errors,[]);
 if(name==="detail")assert.match(await page.locator(sel).innerText(),/OTLP Receiver/i);
 const audit=await new AxeBuilder({page}).analyze();
 fs.writeFileSync(prefix+".json",JSON.stringify({mains,nested,violations:audit.violations,incomplete:audit.incomplete},null,2));
 console.log("axe",audit.violations.map(v=>v.id+":"+v.nodes.length));
 if(phase==="after"){
 const prev=JSON.parse(fs.readFileSync(prefix.replace("after","before")+".json"));
 for(const v of audit.violations){
 assert(!["landmark-main-is-top-level","landmark-no-duplicate-main"].includes(v.id));
 assert(v.nodes.length<=(prev.violations.find(p=>p.id===v.id)?.nodes.length??0),v.id);
 }
 }
 for(const width of [1280,768,390,320]){
 await page.setViewportSize({width,height:900});
 await page.evaluate(()=>document.fonts.ready);
 const file=prefix+"-"+width+".png";
 const snap=await page.screenshot({path:file,fullPage:true,animations:"disabled"});
 if(phase==="after"){
 const a=PNG.sync.read(fs.readFileSync(file.replace("after","before"))),b=PNG.sync.read(snap);
 assert.equal(a.width,b.width);assert.equal(a.height,b.height);
 let pixels=0;for(let i=0;i<a.data.length;i+=4)if(a.data.readUInt32BE(i)!==b.data.readUInt32BE(i))pixels++;
 console.log(file,"changed pixels",pixels);
 if(pixels)process.exitCode=1;
 }
 }
 await page.keyboard.press("Tab");
 assert(await page.evaluate(()=>document.activeElement!==document.body));
 }catch(e){console.log((await page.locator("body").innerText()).slice(0,450));await page.screenshot({path:prefix+"-error.png"});throw e}
 finally{await ctx.close()}
}
}finally{await browser.close();server.close()}
