// Verify real, deterministic T5 equipment budgets, wear checks and pickup receipts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {q,phase3Fixture,nativeTransaction,nativeTower} from './phase3-fixtures.mjs';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const rules=JSON.parse(read('client/rules.json'));
const catalog=JSON.parse(read('admin/item-library.json'));
const jobs=JSON.parse(read('admin/third-jobs.json')).jobs;
const stage='splendide',boss='nidhogg_shadow',script=q.pt[stage];
assert.ok(script.thirdOnly);
assert.equal(q.Ch(stage),100);
assert.deepEqual(q.qi[boss],rules.drops[boss]);
assert.equal(q.dg[boss],rules.cardDrops[boss]);
assert.equal(q.$n[boss].egg,rules.petDrops[boss].egg);
assert.equal(q.$n[boss].egg,catalog.pets[boss].egg);
assert.equal(catalog.cards[q.dg[boss]].tier,5);
assert.ok(read('client/assets/'+catalog.cards[q.dg[boss]].image).length>100);
assert.ok(JSON.parse(read('admin/rewards.json'))['boss.emerald'].stages.includes(stage));

function third(route){
  const f=phase3Fixture(route.source,{tier:4,jobLevel:70,gearScore:640,cleared:true});
  const c=f.character;
  if(route.gender)c.look.gender=route.gender;
  c.localThirdJob={version:1,source:c.job,job:route.id,baseLevel:99,baseJobLevel:70,at:17};
  c.job=route.id;c.jobLevel=1;
  f.doc['characters.v1']=JSON.stringify([c]);
  return {c,doc:f.doc};
}

const sources=[...new Set([...script.waves.flatMap(w=>w.pool),...script.bosses.map(b=>b.id)])];
for(const mob of sources){
  assert.deepEqual(q.qi[mob],rules.drops[mob],mob);
  assert.equal(q.dg[mob],rules.cardDrops[mob],mob);
}
const pool=new Map();
for(const mob of sources)for(const {id,rate} of q.qi[mob]??[]){
  if(!q.Du(id)&&q.ry(id,rate,!!q.Xe[mob].boss)>0&&!pool.has(id))pool.set(id,mob);
}
const slots={head_top:2207,head_mid:2212,head_low:2297,armor:2305,garment:2505,
             shoes:2404,acc1:2605,acc2:2607,shield:2107};

// All classes use the real affix and GS functions. Search legal outcomes up
// to Epic, +3, no socket bonuses. This proves reachability, not drop speed.
function fit(c,weapon){
  const pieces={...slots,weapon};
  if(q.Vo(q.Ae[weapon]))delete pieces.shield;
  let states=new Map([[0,{cost:0,items:[]}]]);
  for(const [slot,itemId] of Object.entries(pieces)){
    const src=pool.get(itemId),def=q.Ae[itemId],uid='t5-'+slot;
    assert.ok(src && q.Ao(c,def,{tier:5}) && q.W5(c.job,def,slot),[c.job,slot,itemId,src].join(' '));
    const choices=new Map(), floor=q.Xe[src].boss==='mvp'?q.Fr:q.Xe[src].boss?q.iy:0;
    for(let quality=floor;quality<=3;quality++)for(let sample=0;sample<6;sample++){
      let index=0,affixes;
      const random=Math.random;
      try{
        Math.random=()=>q.rr(51371,uid+quality,sample,++index);
        affixes=q.Sh(quality,5,itemId,c.job);
      }finally{Math.random=random}
      for(let refine=0;refine<=(q.au(def)?3:0);refine++){
        const item={itemId,src,uid,quality,tier:5,ilvl:100,affixes,
          cards:Array(q.ig(itemId,quality)).fill(null),...(refine?{refine}:{})};
        const score=q.Xo(item,c.job),cost=quality*10+refine;
        if((choices.get(score)?.cost??Infinity)>cost)choices.set(score,{cost,item});
      }
    }
    const next=new Map();
    for(const [score,prev] of states)for(const [delta,choice] of choices){
      const total=score+delta,cost=prev.cost+choice.cost;
      if(total<=800&&(next.get(total)?.cost??Infinity)>cost)
        next.set(total,{cost,items:[...prev.items,choice.item]});
    }
    states=next;
  }
  assert.ok(states.has(800),c.job+' best '+Math.max(...states.keys()));
  return states.get(800).items;
}

for(const route of jobs){
  const {c,doc}=third(route);
  const admit=next=>nativeTransaction(next,{op:'stageAdmission',stage,char:c.id,settings:{}});
  const admission=admit(doc);
  assert.ok(admission.allowed,route.id+' '+admission.missing.join());
  assert.equal(admission.gs,640);
  const account=JSON.parse(doc['account.v1']);
  const weapon=({warlock:1607,shadow_chaser:1218})[route.id]??
    account.inventory.find(item=>item.uid===c.equipped.weapon).itemId;
  const inventory=fit(c,weapon);
  c.equipped=Object.fromEntries(inventory.map(item=>[item.uid.slice(3),item.uid]));
  const next={'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify({...account,inventory})};
  assert.equal(admit(next).gs,800);
  assert.ok(nativeTransaction(next,{op:'secondJobsValidate',next}).ok);
  q.cg(1);q.Uu(next);
  const loaded=q.js()[0];
  assert.equal(q.hl(loaded),800);
  assert.deepEqual(loaded.equipped,c.equipped);
  assert.ok(loaded.inventory.every(i=>i.tier===5&&i.ilvl===100));
  const old=phase3Fixture(route.source,{tier:4,jobLevel:70}).character;
  assert.equal(q.Ao(old,q.Ae[2212],{tier:5}),false);
  assert.equal(q.Ao(old,q.Ae[2212],{tier:4}),true);
  old.equipped={head_mid:'t5-head_mid'};
  const lower={...next,'characters.v1':JSON.stringify([old])};
  assert.throws(()=>nativeTransaction(lower,{op:'secondJobsValidate',next:lower}),
    e=>e.field==='character.equipment');
  console.log(route.id,'T4 GS 640 → T5 GS 800',inventory.length,'pieces',weapon);
}

// Drive the actual pickup code and then settle exactly its pickup report.
const {c,doc}=third(jobs[0]);
const dir='client/assets/maps/endless/',meta=JSON.parse(read(dir+'map.json'));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(read(dir+meta.collision.file))},
  fires:[],warps:[],lights:[]};
const game=nativeTower(doc,c.id,41,map);
const dropEconomy={cardBossRate:1,eggBossRate:1},seed=11;
Object.assign(game,{endless:null,stageId:stage,script,serverDrops:true,dropSeed:seed,
  dropCap:{jewelSeed:17,jewelRate:100,mob:Number.MAX_SAFE_INTEGER,card:Number.MAX_SAFE_INTEGER,
           boss:{[boss]:Number.MAX_SAFE_INTEGER}},coffeeDropEco:dropEconomy,
  pickups:[],noEgg:new Set(),bosses:[],updateLootLabels:()=>{}});
game.setDifficulty({hp:1,damage:1,speed:1,events:1,count:1});
Object.assign(game.player,{x:200,y:200,dead:false});
game.stats.discovery=0;game.stats.pickupRadius=200;
game.killsBy.set(boss,1);
game.mysteryDrop({def:q.Xe[boss],x:200,y:200,elite:false,dead:true},q.dg[boss],1,1);
const run={stage,character_id:c.id,request:{mult:1},dropEconomy,dropSeed:seed,cap:game.dropCap};
const settle=(dr,phase3={})=>nativeTransaction(doc,{op:'loot',kills:{[boss]:1},dr},
  {...run,stageSnapshot:{phase3}});
const empty=settle(game.dropsOut()).granted;
assert.deepEqual([empty.gear,empty.cards,empty.eggs],[[],[],[]]);
assert.equal(Object.values(empty.jewels).reduce((x,y)=>x+y),1);
for(const p of game.pickups)Object.assign(p,{x:200,y:180,magnet:true});
game.updatePickups(.1);game.updatePickups(.1);
const dr=game.dropsOut(), {granted,doc:received}=settle(dr);
assert.equal(granted.gear.length,1);
assert.equal(granted.gear[0].tier,5);
assert.equal(granted.gear[0].ilvl,100);
assert.deepEqual(granted.cards,[300299]);
assert.deepEqual(granted.eggs,[99013]);
assert.throws(()=>settle({[boss]:[1,1]}),e=>e.message==='loot.drops');
assert.throws(()=>settle(dr,{petEggs:false}),e=>e.message==='loot.drops');
const reduced=settle(dr,{t5Gear:false,bossCards:false}).granted;
assert.equal(reduced.gear[0].tier,4);
assert.deepEqual(reduced.cards,[]);
const key=Object.keys(granted.jewels)[0];
const uid=granted.gear[0].uid;
const socket=nativeTransaction(received,{op:'jset',uid,key,hole:0});
assert.equal(JSON.parse(socket.doc['account.v1']).inventory.find(i=>i.uid===uid).jewels[0],key);
assert.ok(q.ub(5,granted.gear[0].quality)>0);
console.log('T5 pickups, award authority, emerald socket, card/egg and feature gates OK');
