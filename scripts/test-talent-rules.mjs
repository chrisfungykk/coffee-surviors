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
console.log('PASS gameplay loadout damage, rank caps, prerequisite ranks, save validation, default restoration and dungeon wave pools.');
process.exit(0);
