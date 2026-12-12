// Exercise native casts, the actual T5 map and the same restore used in play.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
import {q,nativeTransaction} from './phase3-fixtures.mjs';
import {thirdCharacter,initCombat,stageRun} from './phase3-combat.mjs';
const book=JSON.parse(readFileSync(new URL('../admin/third-skills.json',import.meta.url)));
const {coffeeThirdState:state,coffeeThirdSpeed:speed,coffeeThirdToggle:toggle}=shared;
initCombat(true);
const seed=20261212;
function encounter(job,skills={},opts={}){
  const c=thirdCharacter(job,{skills,...opts});
  assert.equal(q.hl(c),640);
  assert.ok(q.Ym(c,q.We.findIndex(stage=>stage.id==='splendide')).unlocked);
  assert.ok(nativeTransaction(q.Jc(),{op:'secondJobsValidate',next:q.Jc()}).ok);
  const g=stageRun('splendide',c,seed);
  for(const key of ['powerMelee','powerMagic','powerRanged','basicExpBonus','maxHp']){
    assert.ok(Number.isFinite(g.stats[key]),job+' '+key);
  }
  const before=g.stats.maxHp;
  g.recomputeStats();
  assert.equal(g.stats.maxHp,before);
  g.spawnHold=true;
  g.expNext=1e12;
  return g;
}
function target(g,dx=70,dy=0){
  const m=g.spawnEnemy('spl_pinguicula',1,false,{x:g.player.x+dx,y:g.player.y+dy});
  m.hp=m.maxHp=1e9;
  return m;
}
function signature(job,id,rank) {
  const g=encounter(job,{[id]:rank});
  try {
    const pool=g.freshChoices().map(skill=>skill.id);
    assert.equal(pool.includes(id),rank>0);
    if(!rank)return;
    assert.ok(g.rollChoices().some(card=>card.id===id), 'single invested move offered on first draft');
    g.grantSkills([id]);
    const w=g.weapons.find(weapon=>weapon.id===id);
    assert.ok(w);
    assert.equal(w.level,1);
    const savedFuel=state(g).fuel;
    assert.equal(w.fire(g),false);
    assert.equal(savedFuel,state(g).fuel);
    const first=target(g),beside=target(g,125,45),behind=target(g,-130,0);
    g.rebuildGrid();
    assert.equal(w.fire(g),true);
    assert.ok(first.hp<1e9&&beside.hp<1e9, JSON.stringify({job,x:g.player.x,y:g.player.y,
      count:g.enemiesInRadius(g.player.x,g.player.y,300).length,near:[first,beside,behind].map(m=>[m.x,m.y,m.hp])}));
    assert.equal(behind.hp,1e9);
    const damage=1e9-first.hp;
    assert.ok(Number.isFinite(damage));
    if(job==='rune_knight'){
      assert.equal(state(g).runes,1);
      assert.equal(speed(g),1.16);
    }else{
      assert.equal(state(g).fuel,savedFuel-1);
      g.hp=5;
      g.receiveParty({src:'ab_highnessheal',heal:42},g.player.x,g.player.y);
      assert.equal(g.hp,5);
      g.healPlayer(12);
      assert.equal(g.hp,17);
      assert.equal(toggle(g),true);
      assert.equal(toggle(g),false);
      g.receiveParty({src:'ab_highnessheal',heal:42},g.player.x,g.player.y);
      assert.equal(g.hp,59);
      assert.equal(w.fire(g),false);
      assert.equal(state(g).fuel,savedFuel-1);
      g.time+=2;
      assert.equal(toggle(g),true);
      assert.equal(speed(g),.94);
    }
    const saved=g.snapshot();
    state(g).fuel=0;
    state(g).runes=2;
    g.restore(saved);
    assert.equal(state(g).fuel,savedFuel-(job==='mechanic'?1:0));
    assert.equal(state(g).runes,job==='rune_knight'?1:0);
    if(job==='mechanic'){
      state(g).fuel=0;
      target(g);
      assert.equal(w.fire(g),false);
      assert.equal(state(g).fuel,0);
    }
    return damage;
  } finally {g.destroy()}
}
for(const [job,id] of [['rune_knight','rk_dragonbreath'],['mechanic','nc_armscannon']]){
  signature(job,id,0);
  const first=signature(job,id,1),full=signature(job,id,book.skills[id].max);
  assert.ok(full>first,job+' fully invested');
  console.log({job,first,full});
}
for(const level of [99,107,125,149]){
  const g=encounter('rune_knight',{}, {level});
  try{
    const mob=target(g);
    assert.equal(mob.level,100);
    g.payKill(mob);
    assert.equal(g.charExp.base,q.Xe.spl_pinguicula.exp*275);
    assert.ok(g.charExp.job>0);
  }finally{g.destroy()}
}
for(const [job,ids] of Object.entries(book.jobs)){
  const g=encounter(job,Object.fromEntries(ids.map(id=>[id,1])));
  try{
    const pool=g.freshChoices().map(s=>s.id);
    for(const id of ids)assert.ok(pool.includes(id),job+' '+id);
    g.grantSkills(ids);
    for(const id of ids)assert.ok(g.skillLevel(id)>0,job+' '+id);
    g.hp=Math.round(g.stats.maxHp*.5);
    for(let i=0;i<60*12;i++){
      if(i%60===0)target(g);
      g.tick(q.Is.STEP);
    }
    assert.ok(g.weapons.every(w=>Number.isFinite(w.timer)));
    assert.ok(Number.isFinite(g.hp));
  }finally{g.destroy()}
}
function castTest(job,ids,check){
  const g=encounter(job,Object.fromEntries(ids.filter(id=>book.skills[id]).map(id=>[id,1])));
  try{
    g.grantSkills(ids);
    const mob=target(g);
    g.rebuildGrid();
    check(g,id=>g.weapons.find(w=>w.id===id).fire(g),mob);
  }finally{g.destroy()}
}
castTest('mechanic',['create_nuggets','create_coins'],(g,fire)=>{
  const take=()=>{const before=g.zeny;g.collect({kind:'zeny',value:100});return g.zeny-before};
  assert.equal(take(),100);
  assert.ok(fire('create_nuggets'));
  assert.equal(g.buffValue('pickup'),.1);
  assert.equal(take(),100);
  assert.ok(fire('create_coins'));
  assert.equal(take(),110);
  assert.equal(g.buffValue('pickup'),.1);
  g.time+=60;
  assert.equal(take(),100);
});
castTest('warlock',['wl_tetravortex'],(g,fire)=>{
  const elements=[],damage=g.damageEnemy.bind(g);
  g.damageEnemy=(m,v,h)=>{if(h?.src==='wl_tetravortex')elements.push(h.element);return damage(m,v,h)};
  state(g).spheres=3;
  assert.equal(fire('wl_tetravortex'),false);
  state(g).spheres=4;
  assert.equal(fire('wl_tetravortex'),true);
  assert.equal(state(g).spheres,0);
  for(let i=0;i<30;i++)g.tick(q.Is.STEP);
  assert.deepEqual(elements,['fire','water','wind','earth']);
});
castTest('guillotine_cross',['gc_rollingcutter','gc_crossripperslasher','gc_venompressure'],(g,fire,m)=>{
  fire('gc_rollingcutter');
  assert.equal(state(g).blades,1);
  fire('gc_crossripperslasher');
  assert.equal(state(g).blades,0);
  fire('gc_venompressure');
  assert.ok(m.poisonUntil>0);
});
castTest('sorcerer',['so_summon_agni','so_summon_aqua'],(g,fire)=>{
  fire('so_summon_agni');
  assert.ok(g.buffValue('morale')>0);
  fire('so_summon_aqua');
  assert.equal(g.buffValue('morale'),0);
  assert.ok(g.buffValue('reduction')>0);
});
console.log('PASS · 16 job kits, T5 EXP, cone direction, talent scaling, healing, catalyst, currency, elements, poison, summons and restore');
