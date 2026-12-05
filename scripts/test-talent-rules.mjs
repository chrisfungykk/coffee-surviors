import './native-host.mjs';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {configureTalents,nativeTower,nativeRunMonsterPool,nativeTransaction} from '../native-engine.mjs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';

const nodes=shared.d, parent='mage.1.coldbolt_bolts', skill='mage.1.coldbolt_dmg';
const defaults=nodes[skill].maxRank;
const rules={[skill]:{maxRank:8,requires:[{id:parent,rank:2}],values:{'per.dmg':0.25}}};
const character={id:'skill-qa',name:'TalentQA',job:'mage',level:40,jobLevel:40,jobExp:0,exp:0,slot:0,equipped:{},look:{gender:'m',hair:0,hairColor:0,cloth:0}};
const doc=talents=>({'characters.v1':JSON.stringify([{...character,talents}]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0})});
const validate=(previous,next)=>nativeTransaction(doc(previous),{op:'secondJobsValidate',next:doc(next)});
const gameAssets=process.env.COFFEE_TEST_ASSETS || fileURLToPath(new URL('../client/assets/',import.meta.url));
const mapPath=path.join(gameAssets,'maps','endless');
const meta=JSON.parse(readFileSync(path.join(mapPath,'map.json')));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(path.join(mapPath,meta.collision.file)))},warps:meta.warps??[],fires:[],lights:[],name:'endless',ambient:null};
function damage(){
  const game=nativeTower(doc({[parent]:2,[skill]:2}),character.id,141,map);
  return game.loadout.mods[nodes[skill].mod.skill].dmg;
}
// Drive a library entry through its actual tree, reward picker, deity picker and combat clock.
const learned=parent,originalName=nodes[learned].name;
const custom='custom_tidal',libraryRule={kind:'deity',template:'coldbolt',name:'潮湧',damage:2,bounces:1,pulses:2,radius:140,mods:{targets:2},hit:{slow:2}};
for(const kind of ['deity','normal']){
  configureTalents({$skills:{[custom]:{...libraryRule,kind}},$slots:{[learned]:custom}});
  assert.equal(nodes[learned].name,'潮湧');
  const g=nativeTower(doc({[learned]:1}),character.id,141,map);g.endless=null;
  const normal=g.freshChoices().some(c=>c.id===custom);
  assert.equal(normal,kind==='normal');assert.equal(g.skillDeitySkills().includes(custom),kind==='deity');
  if(normal)g.choose(g.freshChoices().find(c=>c.id===custom));else {g.level=50;g.setSkillDeity(custom)}
  assert.equal(g.weapons.filter(w=>w.id===custom).length,1);
  if(kind==='deity')assert.ok(!g.upgradeChoices().some(c=>c.id===custom));
  else assert.ok(!g.skillDeitySkills().includes(custom));
  assert.ok(g.skillMod(custom).targets>=2);
  const targets=[0,30,60].map(dx=>g.spawnEnemy('poring',1,false,{x:g.player.x+80+dx,y:g.player.y}));
  for(const mob of targets)mob.hp=mob.maxHp=100000;
  g.rebuildGrid();const [first,second,third]=targets;
  g.damageEnemy(first,100,{src:custom});assert.ok(first.hp<100000);
  const tasks=g.scheduled.filter(s=>[.07,.4,.8].includes(s.t));
  assert.deepEqual(tasks.map(s=>s.t),[.07,.4,.8]);tasks[0].fn();
  assert.ok(second.hp<100000);assert.equal(third.hp,100000);
  tasks[1].fn();assert.ok(third.hp<100000);
  const after=third.hp;tasks[2].fn();assert.ok(third.hp<after);
  assert.equal(g.scheduled.filter(s=>[.07,.4,.8].includes(s.t)).length,3);
  g.destroy();
}
configureTalents({$skills:{custom_blank:{template:'basic_hit',kind:'normal',name:'單體測試',trigger:'cast',pulses:2}},$slots:{[learned]:'custom_blank'}});
{
  const g=nativeTower(doc({[learned]:1}),character.id,141,map);g.endless=null;g.addWeapon('custom_blank');
  const mob=g.spawnEnemy('poring',1,false,{x:g.player.x+70,y:g.player.y});
  mob.maxHp=mob.hp=10000;g.rebuildGrid();
  assert.ok(g.weapons.at(-1).release(g));assert.ok(mob.hp<10000);assert.ok(g.dmgLog.has('custom_blank'));
  assert.equal(g.scheduled.filter(t=>[.4,.8].includes(t.t)).length,2);g.destroy();
}
// Native deities may become normal rewards; a normal unlock may become deity-only.
for(const [id,kind] of [['coffee_deity_coldbolt','normal'],['coldbolt','deity']]){
  configureTalents({$skills:{[id]:{kind}},$slots:{[learned]:id}});
  const g=nativeTower(doc({[learned]:1}),character.id,141,map);g.endless=null;
  if(kind==='normal'){
    assert.ok(g.freshChoices().some(c=>c.id===id));g.addWeapon('coldbolt');
    assert.ok(!g.skillDeitySkills().includes('coldbolt'));g.addWeapon(id);
    assert.ok(g.runItems.deityMod(g.weapons.find(w=>w.id===id)));
  }else{
    assert.ok(!g.freshChoices().some(c=>c.id===id));assert.ok(g.skillDeitySkills().includes(id));
    g.setSkillDeity(id);assert.equal(g.skillLevel(id),1);
  }
  g.destroy();
}
configureTalents({$slots:{[learned]:'-'}});assert.ok(nodes[learned].coffeeRemoved);
configureTalents({});assert.equal(nodes[learned].name,originalName);assert.equal(shared.g[custom],undefined);
const baseline=damage();
configureTalents(rules);
assert.equal(nodes[skill].maxRank,8);
assert.equal(shared.v(nodes[skill],{[parent]:1}),false);
assert.equal(shared.v(nodes[skill],{[parent]:2}),true);
assert.equal(shared.w(nodes[skill],'mage',40,{[parent]:2,[skill]:7}),true);
assert.equal(shared.w(nodes[skill],'mage',40,{[parent]:2,[skill]:8}),false);
assert.throws(()=>validate({[parent]:1},{[parent]:1,[skill]:1}),/bad/);
assert.ok(validate({[parent]:2},{[parent]:2,[skill]:1}).ok);
assert.ok(validate({[skill]:1},{[skill]:1}).ok);
assert.ok(Math.abs(damage()-0.5)<1e-9);
configureTalents({});
assert.equal(nodes[skill].maxRank,defaults);
assert.equal(damage(),baseline);
const stages=JSON.parse(readFileSync(new URL('../client/rules.json',import.meta.url))).stages;
const context=vm.createContext({pt:stages});
vm.runInContext(readFileSync(new URL('./game-environment.js',import.meta.url),'utf8'),context);
const localChars=[{id:'a',name:'Affected',talents:{x:2},spec:1},{id:'b',name:'Other',talents:{x:1}}];
let dialogs=0,acknowledged=0;
Object.assign(context,{window:{dispatchEvent:()=>true},Event,W:null,se:{id:7},Tn:()=>localChars,sd:()=>{},
  qe:(title,message,buttons)=>{assert.match(message,/請重新配置技能樹/);dialogs++;buttons[0].run()},
  et:async(method,path,body)=>{
    if(body.skillAck){acknowledged=body.skillAck;return {ok:true}}
    return {skillResets:acknowledged?{}:{a:{revision:9,name:'Affected',talents:{},spec:null}}};
  }});
await context.coffeeCheckReset();await context.coffeeCheckReset();
assert.equal(dialogs,1);assert.equal(acknowledged,9);assert.deepEqual(localChars[0].talents,{});
assert.equal(localChars[0].spec,undefined);assert.deepEqual(localChars[1].talents,{x:1});
context.coffeeRunSpawn={stage:'prontera',ids:['zombie']};
const waves=context.coffeeSpawnScript('prontera').waves;
assert.ok(waves.every(w=>w.pool.includes('zombie')));
assert.ok(stages.prontera.waves.every(w=>!w.pool.includes('zombie')));
assert.ok(!nativeRunMonsterPool('prontera').has('zombie'));
assert.ok(nativeRunMonsterPool('prontera',['zombie']).has('zombie'));
function promoted(job,spec,talents) {
  return {...doc({}),'characters.v1':JSON.stringify([{...character,job,spec,talents,levelRules:5}])};
}
for (const job of ['knight','crusader']) {
  function ride(rank) {
    const talents=rank?{[job+'.0.p0']:rank}:{};
    const g=nativeTower(promoted(job,0,talents),character.id,141,map);
    const result={vit:g.stats.vit,speed:g.stats.speedMult,ride:g.stats.ext.pecoRide};
    g.destroy();return result;
  }
  const noMount=ride(0),first=ride(1),max=ride(5);
  assert.equal(first.ride,1);assert.equal(max.ride,1);
  assert.equal(max.speed,first.speed);assert.ok(first.speed>noMount.speed);
  assert.equal(first.vit-noMount.vit,1);assert.equal(max.vit-noMount.vit,5);
}
const legal={'mage.1.coldbolt_dmg':1,'wizard.0.p0':5,'wizard.0.p1':5,'wizard.0.p2':5};
const orphan={...legal,'wizard.0.s1a2':2};
const legacy=promoted('wizard',0,orphan);
const normalized=nativeTransaction(legacy,{op:'normalizeLoad'}).doc;
assert.deepEqual(JSON.parse(normalized['characters.v1'])[0].talents,legal);
assert.equal(nativeTransaction(normalized,{op:'normalizeLoad'}).doc['characters.v1'],normalized['characters.v1']);
assert.ok(nativeTransaction(legacy,{op:'secondJobsValidate',next:normalized}).ok);
assert.throws(()=>nativeTransaction(normalized,{op:'secondJobsValidate',next:legacy}),/bad/);
for(const id of ['rogue.0.p4','blacksmith.2.p1']){
  const n=nodes[id],apply=()=>{const stats={pickupRadius:130};n.stat(stats,5);return stats.pickupRadius};
  assert.ok(Math.abs(apply()-169)<1e-8);
  configureTalents({[id]:{values:{'stat.pickupRadius':0.12}}});
  assert.ok(Math.abs(apply()-208)<1e-8,id);
  configureTalents({});
}
const volley={'hunter.2.beast_strafing':1,'hunter.2.beast_bane':4,'hunter.2.strafe_count':2};
const hunter=nativeTransaction(promoted('hunter',2,volley),{op:'normalizeLoad'}).doc;
assert.deepEqual(JSON.parse(hunter['characters.v1'])[0].talents,{...volley,'hunter.2.strafe_count':1});
const caster=nativeTower(promoted('wizard',0,{}),character.id,141,map);
for(const [id,raw] of [['meteor_storm',6.5],['fire_pillar',3],['magnus_exorcismus',6.5]]){
  const spell=shared.g[id].create();
  assert.equal(spell.castTime,raw);
  caster.stats.castHaste=0;
  for(const dex of [30,50,150]){
    caster.stats.dex=dex;
    assert.ok(Math.abs(spell.finalCastTime(caster)-raw*(1-dex/150))<1e-8);
  }
}
const lightning=shared.g.lord_of_vermilion.create();
const ratios=[0,0.3].map(area=>{
  lightning.mod=()=>({area});
  const {tr,area:radius}=lightning.radii(caster);
  return tr/radius;
});
assert.ok(Math.abs(ratios[0]-ratios[1])<1e-10);
const extra='mage.0.extra_0000000000000001';
const laidOut={$layout:{[extra]:{row:10,col:2,skill:'coldbolt'}},$skills:{
  coldbolt:{kind:'normal',levels:{'1':{'cfg.dmg':43,'hit.slow':2},'3':{'cfg.count':8}}},
  sword_mastery:{kind:'normal',levels:{'1':{'stat.damageMult':.2}}},
  heal:{kind:'normal',levels:{'1':{'effect.heal':60}}}
}};
configureTalents(laidOut);
assert.equal(nodes[extra].learn,'coldbolt');assert.equal(nodes[extra].coffeePosition.row,10);
assert.ok(validate({}, {[extra]:1}).ok);
const firstTier=Object.values(nodes).find(n=>n.job==='mage'&&n.branch===0&&n.row===0&&n.id!==extra).id;
const locked={...laidOut,$layout:{[extra]:{...laidOut.$layout[extra],tier:2,requires:[{id:firstTier,rank:1}]}}};
configureTalents(locked);assert.equal(nodes[extra].req,firstTier);assert.throws(()=>validate({}, {[extra]:1}));configureTalents(laidOut);
const adjusted=shared.g.coldbolt.create();adjusted.level=1;assert.equal(adjusted.cfg.dmg(1),43);assert.equal(adjusted.cfg.hit(1,adjusted).slow,2);
adjusted.level=2;assert.notEqual(adjusted.cfg.dmg(2),43);adjusted.level=3;assert.equal(adjusted.cfg.count(3,adjusted),8);
const passiveStats={damageMult:1};shared.g.sword_mastery.passive(passiveStats,1);assert.equal(passiveStats.damageMult,1.2);
assert.equal(shared.g.heal.create().effects[0].base,60);
configureTalents({...laidOut,$slots:{[extra]:'-'}});assert.ok(nodes[extra].coffeeRemoved);
configureTalents({});assert.equal(nodes[extra],undefined);assert.notEqual(shared.g.coldbolt.create().cfg.dmg(1),43);
caster.destroy();
configureTalents({$skills:{
  coldbolt:{kind:'normal',levels:{'2':{'cfg.dmg':137}}},
  coffee_deity_coldbolt:{kind:'deity',cooldown:1.7,castTime:.2,levels:{'2':{'cfg.count':5}}}
}});
const resumed=nativeTower(doc({}),character.id,141,map);
resumed.endless=null;resumed.level=10;
resumed.setSkillDeity('coffee_deity_coldbolt');
let bolt=resumed.weapons.find(w=>w.id==='coldbolt');
bolt.applyUpgrade({aspect:'dmg',amount:.1,rarity:0});
resumed.restore(resumed.snapshot());
bolt=resumed.weapons.find(w=>w.id==='coldbolt');
assert.equal(bolt.rank,2);
assert.equal(bolt.cfg.dmg(1),137);
assert.equal(bolt.cfg.count(1,bolt),5);
assert.equal(bolt.castTime,.2);
assert.equal(bolt.cdBase,1.7);
resumed.destroy();
configureTalents({});
console.log('PASS gameplay loadout damage, rank caps, prerequisite ranks, save validation, default restoration and dungeon wave pools.');
process.exit(0);
