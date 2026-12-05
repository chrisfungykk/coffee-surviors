// Re-render the exact server rolls using the shipping browser game and CSS.
import './native-host.mjs';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {readFileSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.COFFEE_PLAYWRIGHT_MODULE||'playwright');
const ids=Object.keys(JSON.parse(readFileSync('admin/item-library.json')).gear);

const fixture=readFileSync('scripts/gear-draw-fixture.js','utf8');
const engine=readFileSync('native-engine.mjs','utf8').replaceAll('"./client/build/', '"'+pathToFileURL(resolve('client/build')).href+'/');
const {configureTalents,coffeeDrawAudit}=await import('data:text/javascript;base64,'+Buffer.from(engine+'\n'+fixture+'\nexport {coffeeDrawAudit}').toString('base64'));
const script=readFileSync('client/build/main-B5fPZH1M.js','utf8')+'\n'+fixture+'\nexport {coffeeDrawAudit,coffeeSetItems};';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
 const page=await browser.newPage();
 await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   const file=resolve('client',path.slice(1)||'index.html');
   if(path.endsWith('/main-B5fPZH1M.js'))return route.fulfill({contentType:'application/javascript',body:script});
   if(!file.startsWith(resolve('client')+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile())return route.fulfill({status:404});
   return route.fulfill({path:file});
 });
 await page.goto('http://localhost/',{waitUntil:'domcontentloaded'});
 const verify=async(keys,presets)=>{
   configureTalents({$gear:presets});
   const draws=coffeeDrawAudit(keys);
   const cases=Object.values(draws).flat();
   const errors=cases.filter(r=>r.error);
   assert.deepEqual(errors.slice(0,3),[]);
   const client=await page.evaluate(async({keys,draws,presets})=>{
     const lib=await import('/build/main-B5fPZH1M.js');
     lib.coffeeSetItems(presets);
     const tip=document.createElement('div');
     tip.style.cssText='position:fixed;z-index:99999;top:0;left:0;width:360px;contain:layout style';
     document.body.append(tip);
     const match=(html,lines,name)=>{
       tip.innerHTML=html;
       const els=[...tip.querySelectorAll('.bon-affix')];
       if(!name||!tip.innerText.includes(name)||els.length!==lines.length)throw Error('裝備提示不完整 '+name);
       for(let i=0;i<els.length;i++){
         const node=els[i],box=node.getBoundingClientRect();
         if(!box.width||!box.height||node.innerText!=='✧ '+lines[i])throw Error('詞條不可見 '+name);
       }
     };
     const output=lib.coffeeDrawAudit(keys,match,draws);
     tip.remove();
     return output;
   },{keys,presets,draws});
   for(const key of keys)assert.deepEqual(client[key],draws[key],'item '+key);
   console.log({equipment:keys.length,draws:cases.length,empty:cases.filter(x=>!x.count).length,
     affixes:cases.reduce((s,x)=>s+x.count,0),types:[...new Set(cases.flatMap(x=>x.rolls.map(a=>a.stat)))].sort(),errors:0});
   return draws;
 };
 const results=await verify(ids,{});
 const stat=value=>({min:value,max:value,weight:1});
 const precision={str:stat(.155555),armor:stat(.124555),cd:stat(.12345678),crit:stat(.00001),
   basic:stat(.034567),'skill:firebolt':stat(.0123456),'skill:atk_sword':stat(.1234567)};
 await verify(['1101'],{1101:{affixes:Object.fromEntries([0,1,2,3,4,5].map(q=>[q,{count:7,pool:precision}]))}});
 mkdirSync('var',{recursive:true});
 writeFileSync('var/checked-gear-draws.json',JSON.stringify(results));
} finally {await browser.close()}
process.exit(0);
