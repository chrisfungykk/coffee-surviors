import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeTransaction,nativeTower} from '../native-engine.mjs';

const char={id:'emerald-qa',name:'Emerald',job:'mage',slot:0,level:40,jobLevel:20,
  look:{gender:'m',cloth:0,hair:0,hairColor:0},equipped:{},talents:{}};
const doc={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0})};
const root=new URL('../client/',import.meta.url);
const {monsters,stages}=JSON.parse(readFileSync(new URL('rules.json',root)));
const mapDir=new URL('assets/maps/endless/',root),meta=JSON.parse(readFileSync(new URL('map.json',mapDir)));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(new URL(meta.collision.file,mapDir)))},warps:[],fires:[],lights:[]};
const game=nativeTower(doc,char.id,123,map);
function simulate(stage,mobs,{seed=123,easy=false,percent,solo=false}={}){
  game.stageId=stage;game.serverDrops=true;game.dropCap={jewelSeed:seed,jewelRate:percent,mob:0,card:0,boss:{}};
  game.difficulty={easy:Number(easy)};game.stats.discovery=1.75;game.killsBy.clear();game.dropsBy.clear();
  game.player.dead=true;game.bosses=[];game.pickups=[];
  if(solo){
    game.endless=null;game.script=stages[stage];
    const enemies=mobs.map(id=>game.spawnEnemy(id,0,false,{x:100,y:100}));
    for(const enemy of enemies)game.killEnemy(enemy);
  }else for(const id of mobs){
    const enemy={def:monsters[id],x:20,y:24};
    game.payKill(enemy);game.payKill(enemy); // duplicate network notification
  }
  const body={op:'loot',kills:Object.fromEntries(game.killsBy),dr:game.dropsOut(),disc:0};
  const run={stage,character_id:char.id,request:{easy},cap:game.dropCap};
  const result=nativeTransaction(doc,body,run);
  const visual={};
  for(const p of game.pickups){
    if(!p.jewel)continue;
    assert.equal(p.value,2);assert.equal(p.quality,Number(p.jewel.split('.').at(-1)));
    visual[p.jewel]=(visual[p.jewel]??0)+1;
  }
  assert.deepEqual(result.granted.jewels??{},visual);
  assert.deepEqual(JSON.parse(result.doc['account.v1']).jewels??{},visual);
  return Object.values(visual).reduce((a,b)=>a+b,0);
}
assert.equal(simulate('geffen',['gef_argiope','kobold_mace','kobold_hammer','kobold_axe','kobold_leader']),3);
assert.equal(simulate('geffen',['kobold_axe','kobold_mace']),0);
assert.equal(simulate('goblin_camp',['goblin_leader','goblin_king']),2);
assert.equal(simulate('goblin_throne',['goblin_king_t']),3);
assert.equal(simulate('prontera',['mastering']),0);
assert.equal(simulate('goblin_camp',['goblin_1']),0);
for(const easy of [true,false]){
  assert.equal(simulate('goblin_throne',['goblin_king_t'],{easy,percent:0}),0);
  assert.equal(simulate('goblin_throne',['goblin_king_t'],{easy,percent:100}),3);
}
let hits=0;
for(let seed=1;seed<=100;seed++){
  const opts={seed,easy:true},n=simulate('goblin_throne',['goblin_king_t'],opts);
  assert.equal(simulate('goblin_throne',['goblin_king_t'],{...opts,percent:33}),n);
  hits+=n;
}
assert.ok(hits>60&&hits<140,hits);
assert.equal(simulate('geffen',['gef_argiope','kobold_mace','kobold_hammer','kobold_axe','kobold_leader'],{solo:true}),3);
assert.equal(simulate('goblin_camp',['goblin_leader','goblin_king'],{solo:true}),2);
assert.equal(simulate('goblin_throne',['goblin_king_t'],{solo:true}),3);
console.log('PASS Geffen ground pickups, settlement and jewel bag match across all three stages, grouped bosses, normal/easy and rate overrides');
process.exit(0);
