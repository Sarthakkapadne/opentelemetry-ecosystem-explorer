// Run from ecosystem-explorer with the dev server listening on 5194.
const {chromium}=require(process.cwd()+'/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const phase=process.argv[2];assert(['before','after'].includes(phase));
const path='/python/instrumentation', base='http://127.0.0.1:5194';
(async()=>{const browser=await chromium.launch();const report=[];
try{
for(const [id,params,button] of [['chips','metrics=supported','Clear all'],['empty','metrics=unsupported&semconv=migration','Clear all filters']]){
 const p=await browser.newPage({viewport:{width:1360,height:820}});p.setDefaultTimeout(8000);
 const input=p.getByRole('searchbox',{name:'Search',exact:true});
 const clear=p.getByRole('button',{name:button,exact:true});
 const snapshot=()=>p.evaluate(()=>({url:location.pathname+location.search,input:document.querySelector('input[type=search]')?.value,count:document.querySelector('.td-list-page__count')?.innerText,checked:document.querySelectorAll('input[type=checkbox]:checked').length}));
 const shot=label=>p.screenshot({path:process.cwd()+'/evidence'+'/'+id+'-'+label+'.png',animations:'disabled'});
 await p.goto(base+path+'?v1=on&'+params);
 await clear.waitFor();await input.waitFor();await p.waitForFunction(()=>document.querySelector('.td-list-page__count')?.textContent.includes('51'));
 const initial=await snapshot(); if(phase==='before')await shot('initial');
 const start=Date.now();await input.fill('flask');assert(!new URL(p.url()).searchParams.has('q'));
 await clear.click();const elapsed=Date.now()-start;assert(elapsed<250);
 await p.waitForFunction(()=>document.querySelector('.td-list-page__count')?.textContent.includes('51 of 51'));
 const immediate=await snapshot();await p.waitForTimeout(600);const settled=await snapshot();
 await shot(phase);
 const row={button,initial,elapsedMs:elapsed,immediate,settled};console.log(row);report.push(row);
 assert.equal(immediate.url,path);assert.equal(settled.url,path+(phase==='before'?'?q=flask':''));
 assert.equal(settled.input,phase==='before'?'flask':'');assert.equal(settled.checked,0);
 if(phase==='after'){
  assert.equal(immediate.input,'');assert.match(settled.count,/51 of 51/);
  await input.fill('flask');await p.waitForURL(base+path+'?q=flask');await p.waitForTimeout(350);
  assert.match((await snapshot()).count,/1 of 1 \(51 total/);
  await p.getByRole('button',{name:'Clear all',exact:true}).click();await p.waitForTimeout(450);
  assert.deepEqual(await snapshot(),settled);
  row.normalSearchAndCommittedClear='passed';
 }
 await p.close()
}
}finally{fs.writeFileSync(process.cwd()+'/evidence'+'/'+phase+'.json',JSON.stringify(report,null,2));await browser.close()}})()
