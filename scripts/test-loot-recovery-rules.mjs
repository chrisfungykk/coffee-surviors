import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..');mkdirSync(resolve(root,'var'),{recursive:true});
const file=resolve(root,'var/loot-recovery-rules-engine.mjs');
const extra=`
export function partyReceiptQA(late){const previous=se,meta=Ji,lock=up;se={id:1,token:'synthetic'};Ji={rev:0,sent:'',sl:true,runKey:'party-current',gk:'synthetic-group',late};up=true;try{const trip=yB('prontera',{},1,0,{},0,[]);return {trip,late:Kt(se.id).late}}finally{se=previous;Ji=meta;up=lock}}
`;
writeFileSync(file,readFileSync(resolve(root,'native-engine.mjs'),'utf8').replaceAll('"./client/build/','"../client/build/')+extra);
const {partyReceiptQA:build}=await import(pathToFileURL(file));
const pending={at:1,stage:'prontera',rk:{key:'solo-before'},localLootBody:{op:'loot',key:'solo-before',kills:{poring:1},secs:1,disc:0,dr:{poring:[1,0]}}};
assert.deepEqual(build(pending).late,pending);
assert.equal(build(undefined).late,undefined);
assert.equal(build(pending).trip.gk,'synthetic-group');
console.log('PASS: original party settlement builder retains an older solo receipt and creates no phantom queue');
process.exit(0);
