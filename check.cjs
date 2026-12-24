const root=process.cwd()+'/node_modules/',{chromium}=require(root+'playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch();try{
for(const lng of ['es','en']){
 const p=await b.newPage({viewport:{width:1280,height:900}});p.setDefaultTimeout(30000);
 const url='http://127.0.0.1:5194/java-agent/instrumentation',query='?lng='+lng+'&v1=on';
 const es=lng==='es',suffix=es?'(última)':'(latest)';
 await p.goto(url+query);
 const card=p.getByRole('link',{name:es?'Ver detalles de ActiveJ':'View details for ActiveJ',exact:true});
 const group=p.getByRole('button',{name:es?'Grupo Apache HttpClient con 5 instrumentaciones':'Apache HttpClient group with 5 instrumentations',exact:true});
 for(const loc of [card,group]){
 await loc.waitFor(); console.log(lng,await loc.getAttribute('aria-label'))}
 await group.click();assert.equal(await group.getAttribute('aria-expanded'),'true');await group.click();assert.equal(await group.getAttribute('aria-expanded'),'false');
 async function check(id){const latest=p.locator(id+' option').filter({hasText:suffix});await latest.first().waitFor({state:'attached'});assert.equal(await latest.count(),1);const options=await p.locator(id+' option').evaluateAll(os=>os.map(o=>[o.value,o.textContent.trim()]));assert(options.length>1);assert.equal(options.filter(([v,t])=>v===t).length,options.length-1);console.log(id,await latest.textContent(),options.length)}
 await check('#version-select');
 async function snap(id,page){await p.locator(id).scrollIntoViewIfNeeded();await p.screenshot({path:'evidence/'+lng+'-'+page+'.png',animations:'disabled'})}
 await snap('#version-select','list');
 await p.goto(url+'/spring-webmvc-6.0'+query);
 await p.getByRole('tab',{name:/Telemetr/}).click();
 await p.getByRole('button',{name:es?'Comparación de versiones':'Version Comparison'}).click();
 await check('#from-version-select');await check('#to-version-select');
 await snap('#to-version-select','comparison');
 await p.close();
}
}finally{await b.close()}})()
