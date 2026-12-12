// Reproduce two legal three-skill loadouts per profession on 1 or 3 targets.
// These are stationary damage samples. Survival and healing are separate tests.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {q,nativeTransaction} from './phase3-fixtures.mjs';
import {initCombat,stageRun,thirdCharacter} from './phase3-combat.mjs';

const book=JSON.parse(readFileSync(new URL('../admin/third-skills.json',import.meta.url)));
const sets={
  rune_knight:['123','145'], royal_guard:['124','135'], warlock:['124','235'],
  ranger:['123','145'], arch_bishop:['124','135'], guillotine_cross:['123','145'],
  mechanic:['124','135'], kagerou:['125','134'], oboro:['135','124'],
  rebellion:['123','345'], sura:['123','345'], sorcerer:['124','235'],
  shadow_chaser:['125','234'], geneticist:['124','235'],
  maestro:['123','245'], wanderer:['123','245'],
};
const seconds=60,seed=20261212;
initCombat(true);
function sample(c,ids,count){
  const g=stageRun('splendide',c,seed);
  try{
    g.spawnHold=true;
    g.expNext=1e12;
    g.hurtPlayer=()=>{};
    for(const y of [0,-65,65].slice(0,count)){
      const x=g.player.x+85;
      const target=g.spawnEnemy('spl_pinguicula',1,false,{x,y:g.player.y+y});
      for(const [key,val] of Object.entries({x,y:g.player.y+y,hp:target.maxHp})){
        Object.defineProperty(target,key,{get:()=>val,set:()=>{},configurable:true});
      }
      target.coffeeDummy=true;
    }
    g.spawnEnemy=()=>null;
    g.killEnemy=g.vanishEnemy=()=>{};
    g.rebuildGrid();
    g.grantSkills(ids);
    assert.deepEqual(g.slots,ids);
    for(let i=0;i<Math.round(seconds/q.Is.STEP);i++)g.tick(q.Is.STEP);
    assert.ok(Math.abs(g.time-seconds)<.02);
    assert.equal(g.enemies.length,count);
    const damage=[...g.dmgLog.values()].flatMap(row=>[...row.values()]).reduce((a,b)=>a+b,0);
    assert.ok(Number.isFinite(damage)&&damage>0,c.job);
    return Math.round(damage/seconds);
  }finally{g.destroy()}
}
const rows=['job,build,skills,points,oneDps,threeDps'];
assert.deepEqual(Object.keys(sets).sort(),Object.keys(book.jobs).sort());
for(const [job,pair] of Object.entries(sets)){
  for(const [index,selection] of pair.entries()){
    const ids=Array.from(selection,k=>book.jobs[job][Number(k)-1]);
    const skills=Object.fromEntries(ids.map(k=>[k,book.skills[k].max]));
    const points=Object.values(skills).reduce((a,b)=>a+b,0);
    assert.ok(points<=50);
    const c=thirdCharacter(job,{skills});
    assert.equal(q.hl(c),640);
    assert.ok(nativeTransaction(q.Jc(),{op:'secondJobsValidate',next:q.Jc()}).ok);
    const row=[job,index?'B':'A',ids.join(' '),points,sample(c,ids,1),sample(c,ids,3)].join(',');
    console.log(row);
    rows.push(row);
  }
}
const dir=new URL('../var/phase3-battles/',import.meta.url);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('practice.csv',dir),rows.join('\n')+'\n');
