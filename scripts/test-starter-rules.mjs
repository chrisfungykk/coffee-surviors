// Derive fixtures from the original creator initialization and validate actual grants.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
mkdirSync(resolve(root,'var'),{recursive:true});
const source=readFileSync(resolve(root,'native-engine.mjs'),'utf8').replaceAll('"./client/build/','"'+pathToFileURL(resolve(root,'client/build')).href+'/');
const modulePath=resolve(root,'var/starter-engine.mjs');
writeFileSync(modulePath,source+'\nexport const starterQA={RI:OI,js:js,ng:cg,Fu:Uu,Wc:Jc};\n');
const {starterQA:p,nativeTransaction}=await import(pathToFileURL(modulePath));
const fixtures=[];
for(const job of rules.J)for(const gender of ['m','f']){
  const c={...p.RI(job.id,false),id:'starter-'+job.id+'-'+gender,name:'Starter QA',job:job.id,slot:0,
    look:{gender,hair:1,hairColor:0,cloth:0},starterGiven:false};
  const before={},initial={'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({inventory:[],cards:{},kafra:0,materials:{},unlocks:[]})};
  p.ng(1);p.Fu(initial);p.js();const after=p.Wc();
  const items=JSON.parse(after['account.v1']).inventory;
  assert.ok(items.length);assert.ok(items.every(item=>item.owner===c.id));
  assert.equal(nativeTransaction(before,{op:'secondJobsValidate',next:after}).ok,true,job.id+'/'+gender);
  fixtures.push({job:job.id,gender,before,after});
}
assert.equal(fixtures.length,18);
writeFileSync(resolve(root,'var/starter-projections.json'),JSON.stringify(fixtures));
console.log('PASS: actual starter initialization and grant validation for 9 jobs x 2 genders; fixtures generated');
process.exit(0);
