// Compare the real settlement engine with identical native rolls.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {nativeTransaction} from '../native-engine.mjs';
import {eh as seedQualityRolls} from '../client/build/soul_linker-JI7_ZzFw.js';

const char={id:'rates-test',name:'Rates',job:'swordsman',level:1,exp:0,jobLevel:1,jobExp:0,slot:0,
  talents:{},equipped:{},look:{gender:'m',hair:0,hairColor:0,cloth:0}};
const doc={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})};
const run={stage:'prontera',character_id:char.id,request:{mult:1}};
const originalRandom=Math.random;
function settle(body,settings,random){
  seedQualityRolls(541);
  Math.random=random;
  try{return nativeTransaction(doc,{op:'loot',...body},{...run,...settings}).granted}
  finally{Math.random=originalRandom}
}
function seeded(){
  let state=173;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
}
function gearExcept(granted,id){
  return granted.gear.filter(item=>item.itemId!==id).map(({uid,...other})=>other);
}

const report={kills:{poring:80,fabre:20},dr:{poring:[80,2],fabre:[20,3]}};
const baseline=settle(report,{},seeded());
assert.ok(baseline.gear.some(item=>item.itemId===1202));
assert.ok(gearExcept(baseline,1202).length>0);
for(const scope of ['run','kill']){
  const modified=settle(report,{dropRates:{1202:{rate:100,scope}},cardRates:{4001:{rate:0,scope}}},seeded());
  assert.deepEqual(gearExcept(modified,1202),gearExcept(baseline,1202));
  assert.deepEqual(modified.cards,baseline.cards.filter(id=>id!==4001));
  assert.deepEqual(modified.eggs,baseline.eggs);
}
for(const [random,expected] of [[0.24999,1],[0.25,0]]){
  const body={kills:{poring:3},dr:{}};
  const rate={scope:'run',rate:25};
  const granted=settle(body,{dropRates:{2254:rate},cardRates:{4001:rate}},()=>random);
  assert.equal(granted.cards.length,expected);
  assert.equal(granted.gear.length,expected);
}
console.log('PASS native loot isolation and independent 25% gear/card rolls with no native drops');
process.exit(0);
