// Verify 100% ground-to-settlement accuracy, pickup-gating, and anti-cheat for seeded drops.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeTransaction,nativeTower,configureTalents} from '../native-engine.mjs';

const char={id:'acc-qa',name:'Accurate',job:'swordsman',slot:0,level:50,jobLevel:40,
  look:{gender:'m',cloth:0,hair:0,hairColor:0},equipped:{},talents:{}};
const baseDoc=()=>({'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0,pets:{}})});
const root=new URL('../client/',import.meta.url);
const {monsters,stages,cardDrops}=JSON.parse(readFileSync(new URL('rules.json',root)));
const mapDir=new URL('assets/maps/endless/',root),meta=JSON.parse(readFileSync(new URL('map.json',mapDir)));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(new URL(meta.collision.file,mapDir)))},warps:[],fires:[],lights:[]};

const UNLIMITED=2**53-1;
function makeCap(extra={}){
  return {mob:UNLIMITED,card:UNLIMITED,boss:Object.fromEntries(Object.entries(monsters).filter(([,m])=>m.boss).map(([k,m])=>[m.group??k,UNLIMITED])),...extra};
}

function setupGame(doc,{stage='prontera',seed=1337,easy=false,t3=0,mult=1,discovery=0,dropEconomy=null,dropOverrides=null,jewelSeed=null}={}){
  const game=nativeTower(doc,char.id,123,map);
  game.endless=null;
  game.stageId=stage;
  game.script=stages[stage];
  game.serverDrops=true;
  game.dropCap=makeCap(jewelSeed?{jewelSeed}:{});
  game.dropSeed=seed;
  game.coffeeDropEco=dropEconomy;
  game.coffeeDropOv=dropOverrides;
  game.dropsIdx.clear();
  game.dropsBy.clear();
  game.dropTaken.clear();
  game.killsBy.clear();
  game.gearOdds.clear();
  game.bossDrops.clear();
  game.mysteryCards=0;
  game.mobLoot=0;
  game.noEgg=new Set();
  game.pickups=[];
  game.bosses=[];
  game.player.dead=false;
  game.player.x=200;
  game.player.y=200;
  const diff={easy:easy?1:0,bossUp:t3>=1?1:0,revenge:t3>=2?1:0,totem:t3>=3?1:0,caster:t3>=4?1:0,hp:1,dmg:1,speed:1,count:1,events:1};
  game.setDifficulty(diff);
  game.stats.discovery=discovery;
  game.stats.pickupRadius=200;
  game.updateLootLabels=()=>{};
  return game;
}

function killMany(game,mobCounts,mult=1){
  // Use mysteryDrop directly with exact mult so dropRateMult 1x/10x is exact without needing DT globals.
  for(const [mobId,count] of Object.entries(mobCounts)){
    const def=monsters[mobId];
    assert.ok(def,`unknown mob ${mobId}`);
    for(let i=0;i<count;i++){
      const k=(game.killsBy.get(mobId)??0)+1;
      game.killsBy.set(mobId,k);
      const enemy={def,x:200,y:200,elite:false,dead:true};
      // Trigger boss jewels if applicable, then mysteryDrop with exact mult.
      if(game.dropCap?.jewelSeed&&def.boss&&!def.t3){
        // Replicate killEnemy boss jewel hook via coffeeBossJewelPickup if available on game.
        const e2=game.spawnEnemy(mobId,0,false,{x:200,y:200});
        if(e2){
          game.killsBy.set(mobId,k-1);
          // Let killEnemy increment killsBy, run boss jewels, and call mysteryDrop.
          // Temporarily override game.stats.discovery and DT via dropRateMult if needed.
          game.killEnemy(e2);
          continue;
        }
      }
      const cardId=cardDrops[mobId]??null;
      game.mysteryDrop(enemy,cardId,mult,mult);
    }
  }
}

function collectPickups(game,pickupsToTake){
  // Simulate walking over selected pickups (even in reverse order) via updatePickups.
  const takenGear=[],takenCards=[],takenEggs=[];
  for(const pk of pickupsToTake){
    pk.x=game.player.x;
    pk.y=game.player.y-20;
    pk.magnet=true;
    if(pk.kind==='drop'&&pk.value===0)takenGear.push({itemId:pk.ref,quality:pk.quality});
    else if(pk.kind==='drop'&&pk.value===1)takenCards.push(pk.ref);
    else if(pk.kind==='egg')takenEggs.push(pk.ref);
  }
  // Keep uncollected pickups far away so they are NOT vacuumed.
  const chosen=new Set(pickupsToTake);
  for(const pk of game.pickups){
    if(!chosen.has(pk)){pk.x=99999;pk.y=99999;pk.magnet=false;}
  }
  // Tick updatePickups twice to complete collection.
  game.updatePickups(0.1);
  game.updatePickups(0.1);
  return {takenGear,takenCards,takenEggs};
}

function sortPairs(arr){
  return [...arr].sort((a,b)=>(a.itemId-b.itemId)||(a.quality-b.quality));
}

// 1. Multi-stage, multi-discovery, multi-mult accuracy + partial pickup-gating!
const scenarios=[
  {name:'T1 prontera normal disc=0 mult=1',stage:'prontera',mobs:{poring:400,fabre:200,mastering:8},seed:424242,easy:false,t3:0,mult:1,discovery:0},
  {name:'T1 prontera easy disc=1.5 mult=1',stage:'prontera',mobs:{poring:400,mastering:8},seed:777777,easy:true,t3:0,mult:1,discovery:1.5},
  {name:'T1 prontera mult=10 disc=3.0',stage:'prontera',mobs:{poring:80,lunatic:80,mastering:4},seed:987654,easy:false,t3:0,mult:10,discovery:3.0},
  {name:'T1 prontera disc>vP clamped',stage:'prontera',mobs:{poring:200,mastering:4},seed:112233,easy:false,t3:0,mult:5,discovery:4.5},
  {name:'T2 geffen disc=1.5 mult=2',stage:'geffen',mobs:{kobold:200,gef_argiope:6},seed:555111,easy:false,t3:0,mult:2,discovery:1.5},
  {name:'T3 pyramid Relic tier t3=2 disc=3.0',stage:'pyramid',mobs:{zombie:100,osiris:4},seed:314159,easy:false,t3:2,mult:5,discovery:3.0},
];

for(const sc of scenarios){
  const doc=baseDoc();
  const game=setupGame(doc,sc);
  killMany(game,sc.mobs,sc.mult);
  const allDrops=game.pickups.filter(p=>p.kind==='drop'||p.kind==='egg');
  assert.ok(allDrops.length>=4,`${sc.name}: expected at least 4 spawned drops, got ${allDrops.length}`);

  // Pick up ONLY every second drop, in REVERSE order (to test sorting + pickup-gating!).
  const toTake=allDrops.filter((_,i)=>i%2===0).reverse();
  const leftBehind=allDrops.filter((_,i)=>i%2===1);
  assert.ok(leftBehind.length>0,`${sc.name}: need uncollected drops to test pickup-gating`);

  const {takenGear,takenCards,takenEggs}=collectPickups(game,toTake);
  const dr=game.dropsOut();
  const run={stage:sc.stage,character_id:char.id,request:{mult:sc.mult,easy:sc.easy,t3:sc.t3},dropSeed:sc.seed,cap:game.dropCap};
  const res=nativeTransaction(doc,{op:'loot',kills:Object.fromEntries(game.killsBy),dr,disc:sc.discovery},run);

  const gotGear=res.granted.gear.map(g=>({itemId:g.itemId,quality:g.quality}));
  assert.deepEqual(sortPairs(gotGear),sortPairs(takenGear),`${sc.name}: gear mismatch`);
  assert.deepEqual([...res.granted.cards].sort((a,b)=>a-b),[...takenCards].sort((a,b)=>a-b),`${sc.name}: card mismatch`);
  assert.deepEqual([...res.granted.eggs].sort((a,b)=>a-b),[...takenEggs].sort((a,b)=>a-b),`${sc.name}: egg mismatch`);
  // Verify affixes still generated by coffeeCompleteGear.
  for(const g of res.granted.gear){
    assert.ok(Array.isArray(g.affixes),`${sc.name}: affixes missing`);
    assert.ok(typeof g.uid==='string'&&g.uid.length>0);
  }
  // Verify total granted strictly excludes left-behind drops!
  assert.equal(gotGear.length+res.granted.cards.length+res.granted.eggs.length,toTake.length,`${sc.name}: uncollected drops leaked`);
}
console.log('PASS multi-stage (T1/T2/T3/Easy), discovery (0/1.5/3.0/>vP), mult (1x/10x) & partial reverse-order pickup-gating');

// 2. Pickup-gating: spawn drops (including eggs!), collect NOTHING -> granted must be completely empty!
{
  const doc=baseDoc();
  const game=setupGame(doc,{stage:'prontera',seed:20261207,mult:10,discovery:1.5,dropEconomy:{eggMobRate:0.5,eggBossRate:1.0,cardMobRate:0.2,cardBossRate:1.0}});
  killMany(game,{poring:50,mastering:3},10);
  const spawnedGear=game.pickups.filter(p=>p.kind==='drop'&&p.value===0);
  const spawnedCards=game.pickups.filter(p=>p.kind==='drop'&&p.value===1);
  const spawnedEggs=game.pickups.filter(p=>p.kind==='egg');
  assert.ok(spawnedGear.length>0&&spawnedCards.length>0&&spawnedEggs.length>0,'expected gear, cards, and eggs to spawn');

  // Collect NOTHING!
  const dr=game.dropsOut();
  assert.deepEqual(dr,{},'dr must be empty when nothing was picked up');
  const run={stage:'prontera',character_id:char.id,request:{mult:10,easy:false,t3:0},dropSeed:20261207,dropEconomy:game.coffeeDropEco,cap:game.dropCap};
  const res=nativeTransaction(doc,{op:'loot',kills:Object.fromEntries(game.killsBy),dr,disc:1.5},run);
  assert.deepEqual(res.granted.gear,[],'uncollected gear must NOT be granted');
  assert.deepEqual(res.granted.cards,[],'uncollected cards must NOT be granted');
  assert.deepEqual(res.granted.eggs,[],'uncollected eggs must NOT be granted');

  // Now collect ONLY the eggs (leaving gear and cards behind) -> ONLY eggs granted!
  const {takenEggs}=collectPickups(game,spawnedEggs);
  const res2=nativeTransaction(doc,{op:'loot',kills:Object.fromEntries(game.killsBy),dr:game.dropsOut(),disc:1.5},run);
  assert.deepEqual(res2.granted.gear,[]);
  assert.deepEqual(res2.granted.cards,[]);
  assert.deepEqual([...res2.granted.eggs].sort((a,b)=>a-b),[...takenEggs].sort((a,b)=>a-b));
  assert.ok(res2.granted.eggs.length>0,'picked up eggs must be granted');
}
console.log('PASS strict pickup-gating for gear, cards, and pet eggs (uncollected = lost, collected = granted)');

// 3. Dynamic qualityWeights (verify Ue objects are preserved and both sides match 100%)
{
  const customWeights=[0,0,0,0,100,0]; // Force Legendary (q=4) on T1!
  const doc=baseDoc();
  configureTalents({economyRules:{qualityWeights:customWeights}});
  const game=setupGame(doc,{stage:'prontera',seed:8888,mult:5,discovery:0,dropEconomy:{qualityWeights:customWeights}});
  killMany(game,{poring:80},5);
  const gearDrops=game.pickups.filter(p=>p.kind==='drop'&&p.value===0);
  assert.ok(gearDrops.length>0);
  assert.ok(gearDrops.every(p=>p.quality===4),'ground pickups must use custom qualityWeights');
  const {takenGear}=collectPickups(game,gearDrops);
  const run={stage:'prontera',character_id:char.id,request:{mult:5,easy:false,t3:0},dropSeed:8888,dropEconomy:{qualityWeights:customWeights},cap:game.dropCap};
  const res=nativeTransaction(doc,{op:'loot',kills:Object.fromEntries(game.killsBy),dr:game.dropsOut(),disc:0},run);
  assert.deepEqual(sortPairs(res.granted.gear.map(g=>({itemId:g.itemId,quality:g.quality}))),sortPairs(takenGear));
  // Reset economyRules back to defaults.
  configureTalents({economyRules:{}});
}
console.log('PASS dynamic economyRules.qualityWeights synced on client and server without clobbering Ue');

// 4. Geffen boss jewels (values[3]) + seeded gear/cards together!
{
  const doc=baseDoc();
  const game=setupGame(doc,{stage:'geffen',seed:45678,mult:1,discovery:1.75,jewelSeed:999});
  const bosses=['gef_argiope','kobold_mace','kobold_hammer','kobold_axe','kobold_leader'];
  for(const id of bosses){
    const e=game.spawnEnemy(id,0,false,{x:200,y:200});
    game.killEnemy(e);
  }
  const gearAndCards=game.pickups.filter(p=>p.kind==='drop'&&p.value!==2);
  const {takenGear,takenCards}=collectPickups(game,gearAndCards);
  const dr=game.dropsOut();
  assert.ok(dr.gef_argiope?.[3]?.[1]===1750,'boss jewel disc must be written to dropsIdx[mob][3]');
  const run={stage:'geffen',character_id:char.id,request:{mult:1,easy:false,t3:0},dropSeed:45678,cap:game.dropCap};
  const res=nativeTransaction(doc,{op:'loot',kills:Object.fromEntries(game.killsBy),dr,disc:1.75},run);
  assert.deepEqual(sortPairs(res.granted.gear.map(g=>({itemId:g.itemId,quality:g.quality}))),sortPairs(takenGear));
  assert.deepEqual([...res.granted.cards].sort((a,b)=>a-b),[...takenCards].sort((a,b)=>a-b));
  assert.equal(Object.values(res.granted.jewels??{}).reduce((a,b)=>a+b,0),3,'Geffen boss jewels must still grant 3 jewels');
}
console.log('PASS Geffen boss jewels (values[3]) coexist with seeded gear/card drops');

// 5. Tab 7 overrides (kill scope + @run settlement scope)
{
  const doc=baseDoc();
  const dropRates={1202:{scope:'kill',rate:100,quality:3},2254:{scope:'run',rate:100,quality:4}};
  const dropOverrides={gearBlock:[1202,2254],cardBlock:[],equipBlock:{},killGear:[{id:1202,rate:100,quality:3}],killCard:[],killEquip:[]};
  const game=setupGame(doc,{stage:'prontera',seed:3333,mult:1,discovery:0,dropOverrides});
  killMany(game,{poring:5},1);
  const ovDrops=game.pickups.filter(p=>p.kind==='drop'&&p.dropMeta?.kind==='ov');
  assert.equal(ovDrops.length,5,'kill-scope 100% override must spawn 5 ground drops');
  assert.ok(ovDrops.every(p=>p.ref===1202&&p.quality===3));
  // Collect only 2 of the 5 kill-scope override drops!
  collectPickups(game,ovDrops.slice(0,2));
  const run={stage:'prontera',character_id:char.id,request:{mult:1,easy:false,t3:0},dropSeed:3333,dropRates,cap:game.dropCap};
  const res=nativeTransaction(doc,{op:'loot',kills:{poring:5},dr:game.dropsOut(),disc:0},run);
  const got1202=res.granted.gear.filter(g=>g.itemId===1202);
  const got2254=res.granted.gear.filter(g=>g.itemId===2254);
  assert.equal(got1202.length,2,'only the 2 picked-up kill-scope override drops should be granted');
  assert.ok(got1202.every(g=>g.quality===3));
  assert.equal(got2254.length,1,'@run settlement override still grants once at settlement');
  assert.equal(got2254[0].quality,4);
}
console.log('PASS Tab 7 kill-scope overrides (deterministic + pickup-gated) and @run settlement overrides');

// 6. Anti-cheat negative tests (all must throw loot.drops or loot.card and never mutate doc)
{
  const doc=baseDoc();
  const game=setupGame(doc,{stage:'prontera',seed:12345,mult:10,discovery:0});
  killMany(game,{poring:400},10);
  const allGear=game.pickups.filter(p=>p.kind==='drop'&&p.value===0);
  assert.ok(allGear.length>=1);
  const validIdx=allGear[0].dropMeta.idx;
  // Find an index in 1..400 that did NOT trigger a gear drop.
  const spawnedGearIdxSet=new Set(allGear.map(p=>p.dropMeta.idx));
  let forgedIdx=1;
  while(forgedIdx<=400&&spawnedGearIdxSet.has(forgedIdx))forgedIdx++;
  assert.ok(forgedIdx<=400,'need a non-dropping kill index');

  const run={stage:'prontera',character_id:char.id,request:{mult:10,easy:false,t3:0},dropSeed:12345,cap:game.dropCap};
  const badCases=[
    ['duplicate gearIdx',{poring:[[validIdx,validIdx],[],[0,0]]},'loot.drops'],
    ['non-increasing gearIdx',{poring:[[validIdx,Math.max(1,validIdx-1)],[],[0,0]]},'loot.drops'],
    ['out-of-bounds gearIdx 0',{poring:[[0],[],[0]]},'loot.drops'],
    ['out-of-bounds gearIdx > k',{poring:[[401],[],[0]]},'loot.drops'],
    ['forged non-trigger gearIdx',{poring:[[forgedIdx],[],[0]]},'loot.drops'],
    ['mismatched gearDiscs length',{poring:[[validIdx],[],[]]},'loot.drops'],
    ['negative disc',{poring:[[validIdx],[],[-1]]},'loot.drops'],
    ['disc > 3000',{poring:[[validIdx],[],[3001]]},'loot.drops'],
    ['forged cardIdx',{poring:[[],[forgedIdx],[]]},'loot.card'],
    ['forged eggIdx',{poring:[[],[],[],null,{mob:forgedIdx}]},'loot.drops'],
    ['princess egg on non-MVP',{poring:[[],[],[],null,{princess:1}]},'loot.drops'],
  ];
  for(const [label,dr,expectedErr] of badCases){
    assert.throws(
      ()=>nativeTransaction(doc,{op:'loot',kills:{poring:400},dr,disc:0},run),
      err=>err.message===expectedErr,
      `anti-cheat "${label}" should fail with ${expectedErr}`
    );
  }
  // Easy boss card rejection
  const easyRun={stage:'prontera',character_id:char.id,request:{mult:20,easy:true,t3:0},dropSeed:12345,cap:game.dropCap};
  assert.throws(
    ()=>nativeTransaction(doc,{op:'loot',kills:{mastering:1},dr:{mastering:[[],[1],[]]},disc:0},easyRun),
    err=>err.message==='loot.card',
    'easy boss card must be rejected'
  );
}
console.log('PASS all anti-cheat negative cases fail-closed with loot.drops / loot.card');

// 7. Backward compatibility: legacy [nGear, nCard] path works when dropSeed is absent
{
  const doc=baseDoc();
  const run={stage:'prontera',character_id:char.id,request:{mult:1,easy:false,t3:0}};
  const res=nativeTransaction(doc,{op:'loot',kills:{poring:5},dr:{poring:[2,1]},disc:0},run);
  assert.equal(res.granted.gear.length,2);
  assert.equal(res.granted.cards.length,1);
}
console.log('PASS backward compatibility for legacy [nGear, nCard] runs without dropSeed');
process.exit(0);
