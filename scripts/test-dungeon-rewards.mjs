import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
import {nativeTower,configureDungeonRewards} from '../native-engine.mjs';
const base=new URL('../client/assets/maps/endless/',import.meta.url),meta=JSON.parse(readFileSync(new URL('map.json',base)));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(new URL(meta.collision.file,base)))},warps:meta.warps??[],fires:[],lights:[],name:'endless',ambient:null};
const character={id:'reward-qa',job:'mage',name:'Rewards',slot:0,look:{gender:'m',cloth:0,hair:0,hairColor:0},jobLevel:20,level:40,talents:{},equipped:{}};
const doc={'characters.v1':JSON.stringify([character]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0})};
function game(rules){configureDungeonRewards(rules);return nativeTower(doc,character.id,241,map)}
const normal=game({}),rawChest=normal.chestCost();normal.addWeapon('firebolt');const original=normal.weapons.find(w=>w.id==='firebolt');
normal.setSkillDeity('firebolt');const names=shared.dk.deityTexts(original,2);
const rules={'*':{'item.p_armor':{low:10,high:10},'item.g_bulwark':{low:30,high:30},'skill.firebolt':{damage:2.75,cooldown:4},'deity.firebolt':{ranks:2},'chest.price':{base:11},'skill.sword_mastery':{passivePower:3}},endless:{'skill.firebolt':{cooldown:2}}};
const g=game(rules);assert.notEqual(rawChest,g.chestCost());assert.equal(g.chestCost(),11);
g.addWeapon('firebolt');const w=g.weapons.find(w=>w.id==='firebolt');assert.equal(w.dmgScale,2.75);assert.equal(w.cdBase,2);
g.setSkillDeity('firebolt');g.runItems.slots.get('skill').vals=[1];assert.deepEqual(shared.dk.deityTexts(w,1),names);assert.equal(g.runItems.deityLevel(w.id),2);
for(const [slot,id,value] of [['deity','g_bulwark',30],['potion','p_armor',10]]){
  const banished=new Set(Object.keys(shared.dj).filter(k=>k!==id));
  const choice=g.runItems.rollSlot(slot,[],{banished});assert.equal(choice.item,id);assert.equal(choice.value,value);
  g.chooseChest(choice);assert.deepEqual(g.runItems.slots.get(slot).vals,[value]);
}
const basePower=g.stats.damageMult;g.passives.set('sword_mastery',1);g.recomputeStats();
const unchanged=game({});const defaultPower=unchanged.stats.damageMult;unchanged.passives.set('sword_mastery',1);unchanged.recomputeStats();
assert.ok(Math.abs((g.stats.damageMult-basePower)/(unchanged.stats.damageMult-defaultPower)-3)<1e-6);
unchanged.addWeapon('firebolt');assert.equal(unchanged.weapons.find(i=>i.id==='firebolt').cdBase,original.cdBase);
assert.notDeepEqual(shared.dj.g_bulwark.range,[30,30]);
console.log('PASS actual chest and artifact rolls/choices, passive effect, skill damage/cooldown, deity effect ranks and texts, stage precedence and reset');
process.exit(0);
