// Same brain, hit tests, ground decals, combat stats and Splendide collision
// mesh as a real run. Advance gates exactly at the millisecond boundaries.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {initCombat,stageRun,thirdCharacter} from './phase3-combat.mjs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';

initCombat(false);
const id='nidhogg_shadow', seed=20261212;
const patterns=[
  {kind:'rect',ms:2250,mult:1.85},
  {kind:'ring',ms:2600,mult:2.2},
  {kind:'circle',ms:2350,mult:2},
];
const results=[];
function trial(job,index,action){
  const g=stageRun('splendide',thirdCharacter(job),seed);
  g.stats.flee=0; // Measure damage with random evasion removed. Keep armor and damage reduction.
  const p=g.player, origin={x:p.x,y:p.y};
  const boss=g.spawnBoss(id,p.x+180,p.y), brain=g.bossBrains.get(boss);
  const marks=[],hits=[],damage=g.hurtPlayer.bind(g), decal=g.zoneDecal.bind(g);
  const pattern=patterns[index];
  g.zoneDecal=(kind,inner)=>{
    const mark=decal(kind,inner);
    marks.push({mark,kind,inner});
    return mark;
  };
  g.hurtPlayer=(amount,enemy,...args)=>{
    const before=g.hp;
    damage(amount,enemy,...args);
    hits.push({amount,loss:before-g.hp});
    assert.equal(enemy,boss);
  };
  const advance=ms=>{g.time+=ms/1000;g.updateFxList(ms)};
  try{
    assert.equal(brain.skills.length,3);
    assert.ok(brain.skills[0].can(g,boss));
    assert.ok(!brain.skills[1].can(g,boss));
    // Cast through the co-op index entry point with a fixed target snapshot.
    brain.cast(g,index,g.bossTarget(boss));
    const [danger,safe]=marks;
    assert.equal(danger.kind,pattern.kind);
    assert.equal(safe.kind,'ring');
    const destination={x:safe.mark.x,y:safe.mark.y};
    assert.ok(g.walk.walkable(destination.x,destination.y));
    assert.ok(g.walk.lineClear(origin.x,origin.y,destination.x,destination.y));
    assert.ok(Math.hypot(destination.x-origin.x,destination.y-origin.y)<200);
    assert.ok(boss.busyUntil>=pattern.ms/1000+1);
    if(action==='avoid')Object.assign(p,destination);
    if(action==='hit'&&index===1)p.x+=166;
    if(action==='cancel'){boss.setState('dead');assert.ok(boss.dead)}
    advance(pattern.ms-1);
    assert.deepEqual(hits,[]);
    if(action!=='cancel')assert.ok(danger.mark.progress>.99&&danger.mark.progress<1);
    advance(1);
    if(action==='hit'){
      assert.equal(hits.length,1);
      assert.ok(Math.abs(hits[0].amount-boss.damage*pattern.mult)<1e-6);
      assert.ok(hits[0].loss>0&&g.hp>0,job+' should survive one hit');
      results.push({job,kind:pattern.kind,windup:pattern.ms,damage:hits[0].loss});
    }else assert.deepEqual(hits,[]);
    advance(2399);
    assert.ok(brain.skills.every(skill=>!skill.can(g,boss)));
    advance(2);
    assert.equal(hits.length,action==='hit'?1:0,'a single impact');
    assert.ok(brain.skills[(index+1)%3].can(g,boss));
  }finally{g.destroy()}
}
for(const job of ['rune_knight','mechanic']){
  shared.s({lang:job==='mechanic'?'en':'zh-TW'});
  for(let i=0;i<3;i++)for(const action of ['hit','avoid','cancel'])trial(job,i,action);
}

// The real brain chooses a repeatable rotation even when enrage and cooldown
// modifiers accelerate other bosses. No hard-coded cast index in this trial.
const game=stageRun('splendide',thirdCharacter('mechanic'),seed);
try{
  const boss=game.spawnBoss(id,game.player.x-150,game.player.y);
  const brain=game.bossBrains.get(boss), cast=brain.cast.bind(brain);
  brain.cadence=2;
  const history=[];
  brain.cast=(g,index,target)=>{history.push({index,time:g.time});return cast(g,index,target)};
  for(let i=0;i<600&&history.length<4;i++){
    game.time+=.05;brain.update(game,.05);game.updateFxList(50);
  }
  assert.deepEqual(history.map(h=>h.index),[0,1,2,0]);
  for(let i=1;i<history.length;i++){
    const interval=history[i].time-history[i-1].time;
    assert.ok(interval>=patterns[i-1].ms/1000+2.4-1e-6);
  }
}finally{game.destroy()}
console.log('PASS Splendide MVP hit, evasion, cancellation and cooldown',results);
process.exit(0);
