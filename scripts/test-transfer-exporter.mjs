import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';
const source=readFileSync('tools/character-transfer/export-official.js','utf8');
async function run({host='source.example.test',origin='https://source.example.test/',secure=true,session={token:'QA_SECRET',name:'qaexport'},status=200,doc={'characters.v1':'[]','account.v1':'{"inventory":[],"cards":{}}'}}={}){
 const alerts=[],blobs=[],requests=[];let clicks=0;
 const context={location:{protocol:'https:',hostname:host,origin:new URL((secure?'https://':'http://')+host).origin},localStorage:{getItem:()=>JSON.stringify(session)},window:{},crypto:secure?webcrypto:{},TextEncoder,Uint8Array,Date,Error,Blob,URL:class extends URL{static createObjectURL(b){blobs.push(b);return 'blob:qa'}static revokeObjectURL(){}},setTimeout:()=>0,alert:s=>alerts.push(s),document:{body:{innerText:'build 7e733d390',append(){}},createElement:()=>({click(){clicks++},remove(){}})},fetch:async(url,opts)=>(requests.push({url,opts}),{ok:status===200,status,json:async()=>({name:'qaexport',doc,token:'MUST_NOT_EXPORT',recovery:'MUST_NOT_EXPORT'})})};
 await vm.runInNewContext(source.replace('"__COFFEE_SOURCE_URL__"',()=>JSON.stringify(origin)),context);return {alerts,blobs,requests,clicks,context};
}
// The PostgreSQL round-trip test supplies a synthetic /api/save document.
if (process.argv[2] === '--archive') {
  const {blobs, clicks}=await run({doc: JSON.parse(readFileSync(0, 'utf8'))});
  assert.equal(clicks,1);
  writeFileSync(1,await blobs[0].text());
  process.exit(0);
}
const success=await run();assert.equal(success.clicks,1);assert.equal(success.requests[0].url,'https://source.example.test/api/save');assert.equal(success.requests[0].opts.headers['x-session'],'QA_SECRET');
const raw=await success.blobs[0].text(),archive=JSON.parse(raw);assert.equal(archive.format,'coffee-ro-save');assert.equal(archive.sha256.length,64);assert.ok(!raw.includes('QA_SECRET')&&!raw.includes('MUST_NOT_EXPORT'));assert.equal(success.context.window.__coffeeExporting,false);
for(const input of [{host:'example.invalid'},{session:null},{session:{guest:true,token:'QA_SECRET'}},{status:401},{status:403},{doc:{}}]){const failed=await run(input);assert.equal(failed.clicks,0);assert.equal(failed.blobs.length,0);assert.equal(failed.alerts.length,1);}
console.log('PASS exporter success and 6 rejection cases; no password, token or recovery in archive');

const lan=await run({host:'192.168.10.21:8788',origin:'http://192.168.10.21:8788/game/',secure:false});
assert.equal(lan.clicks,1);assert.equal(lan.requests[0].url,'http://192.168.10.21:8788/game/api/save');
assert.equal(JSON.parse(await lan.blobs[0].text()).sha256,archive.sha256);
const custom=await run({host:'coffee.example.org',origin:'https://coffee.example.org/'});
assert.equal(custom.clicks,1);assert.equal(custom.requests[0].opts.redirect,'error');
console.log('PASS HTTPS and HTTP LAN migration with identical SHA-256');
