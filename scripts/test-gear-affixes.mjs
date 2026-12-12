import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configureTalents,nativeTransaction as tx,preservedRules} from '../native-engine.mjs';
import {coffeeCompleteGear,coffeeAffixCount,cv,bn} from '../client/build/soul_linker-JI7_ZzFw.js';
const book=JSON.parse(readFileSync('admin/item-library.json')),expected=[0,1,2,4,5,5];
const char={id:'rolls',name:'QA',job:'mage',level:50,jobLevel:50,slot:0,talents:{},equipped:{},starterGiven:true,look:{gender:'m',hair:1}};
const doc={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})};
const run={stage:'prontera',character_id:char.id,request:{mult:1}};
let rows=0,partial=0,overrides=0;
function good(a,n){assert.equal(a.length,n);assert.equal(bn(a).length,n);for(const x of a)assert.ok(Number.isFinite(x.value))}
for(const id of Object.keys(book.gear).map(Number)){
 for(let q=0;q<6;q++)for(let t=1;t<=5;t++){
   const n=expected[q],a=cv(q,t,id,'mage');
   assert.equal(coffeeAffixCount(id,q),n);good(a,n);
   const item={uid:'qa',itemId:id,quality:q,tier:t,refine:6,cards:[4001],jewels:['g.dmg.0'],safe:true,affixes:a};
   assert.deepEqual(coffeeCompleteGear(item,t,'mage'),item);
   for(let i=0;i<n;i++){
     const keep=a.filter((_,idx)=>idx!==i);
     const next=coffeeCompleteGear({...item,affixes:keep,unid:true},t,'mage');
     good(next.affixes,n);
     assert.deepEqual(next.affixes.slice(0,-1),keep);
     assert.deepEqual({...next,affixes:a},item);
     if(q>=4)assert.equal(next.affixes.filter(r=>['skill','basic'].includes(r.stat)).length,1);
     partial++;
   }
   rows++;
 }
}
const roll=v=>({min:v,max:v,weight:1}),pool={dex:roll(1.25),basic:roll(.03),'skill:firebolt':roll(.2)};
const all=Object.keys(book.gear),rules={};
for(const id of all)rules[id]={affixes:Object.fromEntries(expected.map((_,q)=>[q,{count:3,pool}]))};
configureTalents({$gear:rules});
for(const item of all.map(Number))for(let quality=0;quality<6;quality++){
  const x=tx({},{op:'adminGiftGear',item,quality,quantity:1}).gear[0];
  good(x.affixes,3);assert.equal(x.coffeeAffixCount,3);
  assert.ok(x.affixes.some(a=>a.skill==='firebolt'&&a.value===.2));
  overrides++;
}
configureTalents({});
// One exact-rate drop per item and quality, taking the server's actual monster path.
const equipmentRates=Object.fromEntries(all.map(id=>[id,{poring:Object.fromEntries(expected.map((_,i)=>[i,100]))}]));
const body={op:'loot',kills:{poring:1},dr:{}};
const result=tx(doc,body,{...run,equipmentRates});
assert.equal(result.granted.gear.length,all.length*6);
for(const it of result.granted.gear)good(it.affixes,expected[it.quality]);
const sources=Object.entries(preservedRules.drops).filter(([mob,rs])=>preservedRules.monsters[mob]&&rs.some(r=>book.gear[r.id]));
const kills={},dr={};
for(const [mob] of sources){kills[mob]=1;dr[mob]=[1,0]}
const natural=tx(doc,{op:'loot',kills,dr},{...run,extra_monsters:Object.keys(kills),groupPool:true});
assert.equal(natural.granted.gear.length,sources.length);
for(const it of natural.granted.gear)good(it.affixes,expected[it.quality]);
const old={itemId:1101,quality:5,uid:'prior',tier:2,affixes:[{stat:'dex',value:2.25}],cards:[],safe:true,unid:true};
const grant=tx(doc,{op:'partyGrant',granted:{gear:[old],cards:[],eggs:[]}});
good(grant.gear[0].affixes,5);assert.equal(grant.gear[0].affixes[0].value,2.25);
assert.deepEqual(JSON.parse(grant.doc['account.v1']).inventory.find(g=>g.uid==='prior'),grant.gear[0]);
configureTalents({$gear:{1101:{affixes:{5:{count:0,pool:{}},1:{count:3,pool}}}}});
const custom=tx(doc,body,{...run,equipmentRates:{1101:{poring:{1:100,5:100}}}}).granted.gear;
assert.deepEqual(custom.map(it=>it.affixes.length),[3,0]);
configureTalents({});
for(const it of custom)assert.deepEqual(coffeeCompleteGear(it,it.tier),it);
let counted=0;
for(let n=0;n<=15;n++){
  configureTalents({$gradeCounts:Object.fromEntries(expected.map((_,i)=>[i,n]))});
  for(const id of all.map(Number))for(let q=0;q<6;q++)for(let t=1;t<=5;t++){
    const piece=coffeeCompleteGear({uid:'count',itemId:id,quality:q},t,'mage');
    assert.equal(coffeeAffixCount(id,q),n);
    assert.equal(piece.coffeeAffixCount,n);
    good(piece.affixes,n);
    assert.equal(new Set(piece.affixes.map(a=>a.stat)).size,n);
    if(n>5 && q===0 && t===1){
      const keep=piece.affixes.slice(0,-1);
      const fixed=coffeeCompleteGear({...piece,affixes:keep},t,'mage');
      assert.deepEqual(fixed.affixes.slice(0,-1),keep);
      assert.equal(new Set(fixed.affixes.map(a=>a.stat)).size,n);
    }
    counted++;
  }
}
configureTalents({$gradeCounts:{0:3,5:8},$gear:{1101:{affixes:{0:{count:1}}}}});
const drops=tx(doc,body,{...run,equipmentRates:{1101:{poring:{0:100,5:100}}}}).granted.gear;
assert.deepEqual(drops.map(d=>d.affixes.length),[1,8]);
configureTalents({});
for(const d of drops)assert.deepEqual(coffeeCompleteGear(d,d.tier),d);
// Phase 2: Niflheim is Tier 4 — gear dropped there rolls tier 4 (stage tier),
// and the Lord of Death drops his card (300298) via cardDrops.
const t4run={...run,stage:'niflheim'};
const t4=tx(doc,{op:'loot',kills:{zombie:1},dr:{}},{...t4run,equipmentRates:{1202:{zombie:{0:100}}}});
assert.ok(t4.granted.gear.length>=1);
for(const g of t4.granted.gear)assert.equal(g.tier,4);
const t4card=tx(doc,{op:'loot',kills:{lord_of_death:1},dr:{}},{...t4run,cardRates:{300298:{scope:'kill',rate:100}}});
assert.ok(t4card.granted.cards.includes(300298));
console.log({rows,partial,overrides,counted,monsterGrades:result.granted.gear.length,natural:sources.length});
process.exit(0);
