const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const source=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const versionedJs='/'+html.match(/src="(js\/redesign\.js\?v=[^"]+)"/)[1];
const old='baby-allboys-pwa-v46-training-reschedule-static';
const other='unrelated-site-cache';
const names=new Set([old,other]);
const handlers={};
const assetKeys=new Set();
const responses=new Map();
let skipped=false,claimed=false;
const staticOrigin='https://local-baby.test';
const newCache={
  addAll:async keys=>keys.forEach(k=>{assert.ok(fs.existsSync(path.join(root,new URL(k,staticOrigin).pathname)));assetKeys.add(k);}),
  match:async req=>responses.get(req.url||req),
  put:(req,res)=>responses.set(req.url,res),
};
const response={ok:true,clone(){return this}};
const fake={
  URL,
  fetch:async req=>{if(req.mode==='navigate')return response;throw new Error('offline')},
  self:{addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:()=>skipped=true,
    clients:{claim:()=>claimed=true},location:{origin:staticOrigin}},
  caches:{open:async name=>{names.add(name);return newCache;},keys:async()=>[...names],delete:async name=>names.delete(name)}
};
vm.runInNewContext(source,fake);
async function dispatch(type){
  let ready;handlers[type]({waitUntil:promise=>ready=promise});await ready;
}
(async()=>{
  await dispatch('install');
  assert.ok(assetKeys.has(versionedJs));
  assert.ok(skipped);
  await dispatch('activate');
  assert.ok(claimed);
  assert.ok(!names.has(old));
  assert.ok(names.has(other));
  const request={method:'GET',mode:'navigate',url:staticOrigin+'/?zona=i&vista=resultados&fecha=F15&categoria=2016'};
  let output;
  handlers.fetch({request,respondWith:promise=>output=promise});
  assert.equal(await output,response);
  assert.equal(responses.get(request.url),response);
  console.log('PASS: service-worker install, asset alignment, cache v46 replacement, route caching and independent cache preservation (simulated).');
})().catch(error=>{console.error(error);process.exitCode=1;});
