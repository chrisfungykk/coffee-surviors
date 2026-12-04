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
for(let quality=0;quality<6;quality++){
  for(const scope of ['run','kill']){
    const granted=settle({kills:{poring:3},dr:{}},{dropRates:{1202:{rate:100,scope,quality}}},seeded());
    assert.equal(granted.gear.length,scope==='run'?1:3);
    assert.ok(granted.gear.every(i=>i.itemId===1202&&i.quality===quality));
    const gift=nativeTransaction({}, {op:'adminGiftGear',item:1202,quantity:2,quality}).gear;
    assert.ok(gift.every(i=>i.quality===quality&&i.cards.length===granted.gear[0].cards.length));
  }
}
const isolated=settle({kills:{poring:3,fabre:2},dr:{}},{
  equipmentRates:{2254:{poring:{1:100,3:0},fabre:{2:100},'@run':{5:100}}}
},()=>.5);
assert.deepEqual(isolated.gear.map(i=>i.quality).sort(),[1,1,1,2,2,5]);
const blocked=settle({kills:{poring:2},dr:{}},{dropRates:{2254:{scope:'kill',rate:100,quality:1}},equipmentRates:{2254:{poring:{1:0,4:100}}}},()=>.5);
assert.deepEqual(blocked.gear.map(i=>i.quality),[4,4]);
assert.equal(settle({kills:{fabre:2},dr:{}},{equipmentRates:{2254:{poring:{3:100}}}},()=>.5).gear.length,0);
console.log('PASS per-source quality overrides, disabled sources, non-native sources and settlement rewards');
console.log('PASS all six equipment qualities in gifts and per-run / per-kill drops');
console.log('PASS native loot isolation and independent 25% gear/card rolls with no native drops');
process.exit(0);
