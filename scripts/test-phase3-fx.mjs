// Drive real weapon casts and STR pose code with the renderer stubbed out.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {coffeeThirdState,cU as audio} from '../client/build/soul_linker-JI7_ZzFw.js';
import {q} from './phase3-fixtures.mjs';
import {initCombat,thirdCharacter,stageRun} from './phase3-combat.mjs';

initCombat(true);
const names=new Map([...q.re.strs].map(([name,fx])=>[fx.data,name]));
const signatures=[
  ['rune_knight','rk_dragonbreath','dragon_breath',['dragon_breath','dragon_breath','dragon_breath']],
  ['ranger','ra_arrowstorm','arrowstorm',['arrowstorm']],
  ['mechanic','nc_armscannon','gunfire',['armscannon_cast','armscannon']],
  ['warlock','wl_tetravortex','wl_tetravortex',['tetra_cast','tetra_fire','tetra_water','tetra_wind','tetra_earth']],
];
const keys=new Set(signatures.flatMap(([, , , effects])=>effects.map(n=>'str_'+n)));
function run(job,id,sound,expected,enabled){
  const character=thirdCharacter(job,{skills:{[id]:1}});
  const g=stageRun('splendide',character,20261212);
  const play=audio.play;
  try{
    g.thirdEffects=enabled;
    g.grantSkills([id]);
    const w=g.weapons.find(o=>o.id===id);
    const queued=[],sounds=[],visuals=[];
    const add=g.addFx.bind(g);
    g.addFx=(effect,...args)=>{
      const key=names.get(effect.data);
      if(keys.has(key))visuals.push({key,effect});
      add(effect,...args);
    };
    audio.play=key=>sounds.push(key);
    coffeeThirdState(g).spheres=4;
    assert.equal(w.fire(g),false);
    assert.equal(visuals.length,0);
    assert.equal(sounds.includes(sound),false);
    const enemies=[70,95,120,145].map(dx=>{
      const m=g.spawnEnemy('spl_pinguicula',1,false,{x:g.player.x+dx,y:g.player.y});
      m.hp=m.maxHp=1e9;
      return m;
    });
    g.rebuildGrid();
    g.schedule=(delay,callback)=>queued.push({delay,callback});
    assert.equal(w.fire(g),true);
    if(job==='warlock'){
      assert.deepEqual(queued.map(x=>x.delay),[.12,.24,.36]);
      const hues=new Set();
      if(enabled)hues.add(visuals[0].effect.view.tint);
      for(const {callback} of queued){
        const before=enemies[0].hp;
        callback();
        assert.ok(enemies[0].hp<before);
        if(enabled)hues.add(visuals[0].effect.view.tint);
      }
      if(enabled)assert.equal(hues.size,4);
    }
    assert.deepEqual(visuals.map(v=>v.key),enabled?expected.map(n=>'str_'+n):[]);
    assert.equal(sounds.filter(k=>k===sound).length,enabled?1:0);
    if(enabled&&job==='ranger'){
      const fx=visuals[0].effect;
      const layer=fx.data.layers[1];
      const sprite={position:{set(x,y){Object.assign(this,{x,y})}},scale:{set(){}},texture:{width:1,height:1}};
      fx.pose(sprite,layer.keys,15,layer.tex);
      assert.equal(sprite.rotation,-Math.PI/2);
      assert.ok(Math.abs(sprite.position.x)<1e-5);
      assert.equal(sprite.position.y,-145);
    }
    if(enabled&&job==='rune_knight'){
      for(const {effect} of visuals){
        const before=effect.anchor.x;
        enemies.find(m=>m.x===before).x+=1;
        assert.equal(effect.anchor.x,before+1);
      }
    }
    for(const {effect} of visuals){
      assert.equal(effect.update(16),false);
      assert.equal(effect.update(2000),true);
    }
    return enemies.map(m=>m.hp);
  }finally{
    audio.play=play;
    g.destroy();
  }
}
for(const args of signatures){
  const on=run(...args,true),off=run(...args,false);
  assert.ok(on.every(hp=>hp<1e9));
  assert.deepEqual(on,off);
  console.log('PASS',args[1],args[2],args[3].join(', '));
}
