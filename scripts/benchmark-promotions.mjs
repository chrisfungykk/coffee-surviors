import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Swap two stat values without changing their allocation cost.
const profiles={
  knight:['str/vit','str/dex','str/vit'],crusader:['str/vit','str/dex','vit/str'],
  wizard:['int/dex','int/dex','int/dex'],sage:['int/dex','int/dex','int/dex'],
  hunter:['dex/luk','dex/int','dex/agi'],bard:['dex/agi','vit/dex','vit/agi'],
  priest:['int/dex','int/dex','vit/int'],monk:['str/dex','str/agi','str/dex'],
  assassin:['str/agi','int/str','str/agi'],rogue:['str/agi','str/dex','dex/luk'],
  blacksmith:['str/agi','str/vit','str/luk'],alchemist:['str/dex','str/dex','vit/int'],
  star_gladiator:['str/agi','str/dex','str/luk'],soul_linker:['int/dex','int/vit','vit/int']
};

function allocate(rules,c,branch,path){
  const nodes=Object.values(rules.d).filter(n=>n.job===c.job&&n.branch===branch&&(!n.path||n.path.endsWith('.'+path))).sort((a,b)=>a.row-b.row);
  let added;
  do{
    added=false;
    for(const node of nodes){
      if(!rules.w(node,c.job,c.jobLevel,c.talents,branch))continue;
      c.talents[node.id]=(c.talents[node.id]??0)+1;
      added=true;
    }
  }while(added);
  assert.equal(Object.values(c.talents).reduce((a,b)=>a+b,0),c.jobLevel);
  return nodes.filter(n=>n.learn&&c.talents[n.id]).map(n=>n.learn);
}

function measure(game,c,ids,scene){
  const g=game(c),fps=30,seconds=60,start={x:g.player.x,y:g.player.y};
  try{
    assert.ok(ids.every(id=>g.loadout.learned.includes(id)));
    g.grantSkills(ids);
    assert.ok(ids.every(id=>g.slots.includes(id)),c.job+' '+ids);
    // Keep the normal basic attack and its interactions, including buff-only jobs.
    const count=scene==='three'?3:1;
    const mobs=Array.from({length:count},(_,i)=>{
      const m=g.spawnEnemy(scene==='boss'?'eclipse':'lunatic',1,false,{x:start.x+42,y:start.y+i*12});
      m.hp=m.maxHp=1e8;
      return m;
    });
    let heal=0,damageTaken=0,buffSeconds=0,controlledTargetSeconds=0,hits=0;
    const healPlayer=g.healPlayer.bind(g),logDamage=g.logDamage.bind(g);
    g.healPlayer=n=>{const before=g.hp;healPlayer(n);heal+=g.hp-before};
    g.logDamage=(...args)=>{if(args[2]>0)hits++;return logDamage(...args)};
    const weapons=g.weapons.filter(w=>ids.includes(w.id));
    const castSeconds=Object.fromEntries(weapons.map(w=>[w.id,w.finalCastTime(g)]));
    for(let frame=0;frame<fps*seconds;frame++){
      for(const [i,m] of mobs.entries()){
        const angle=scene==='boss'?Math.floor(frame/(4*fps))*Math.PI/2:0;
        m.x=start.x+42*Math.cos(angle);m.y=start.y+42*Math.sin(angle)+i*12;
      }
      if(frame%(2*fps)===0){
        // A periodic wound makes heals measurable and exercises reactive skills.
        g.hp=g.stats.maxHp*.45;const before=g.hp;
        g.god=false;g.hurtPlayer(35,mobs[0],true);g.god=true;
        damageTaken+=Math.max(0,before-g.hp);
      }
      g.tick(1/fps);
      if(g.activeBuffs().some(b=>ids.includes(b.skill)))buffSeconds+=1/fps;
      controlledTargetSeconds+=mobs.filter(m=>['stunUntil','sleepUntil','freezeUntil','rootUntil','slowUntil','weakUntil','blindUntil'].some(k=>m[k]>g.time)).length/fps;
    }
    assert.ok(g.time>=seconds-.05&&!g.player.dead,c.job);
    const damage=Object.fromEntries([...g.dmgLog].map(([id,v])=>[id,[...v.values()].reduce((a,b)=>a+b,0)]));
    const hpLost=mobs.reduce((sum,m)=>sum+m.maxHp-m.hp,0);
    assert.equal(Object.values(damage).reduce((sum,n)=>sum+n,0),hpLost,c.job+' '+scene+' monster HP');
    assert.ok(hpLost>0,c.job+' '+scene+' dealt no damage');
    const casts=Object.fromEntries(weapons.map(w=>[w.id,w.casts]));
    return {damage,hpLost,casts,castSeconds,hits,healing:Math.round(heal),damageTaken:Math.round(damageTaken),
      buffSeconds:+buffSeconds.toFixed(1),controlledTargetSeconds:+controlledTargetSeconds.toFixed(1),
      maxHp:g.stats.maxHp};
  }finally{g.destroy()}
}

export function benchmarkPromotions({rules,game,character,root}){
  const rows=[];
  for(const job of rules.c.filter(j=>j.rank===2))for(let branch=0;branch<3;branch++)for(const [path,budget] of [['a',50],['b',50],['a',10]]){
    const c=character(job.id);c.spec=branch;c.jobLevel=budget;
    const ids=allocate(rules,c,branch,path);
    const [main,sub]=profiles[job.id][branch].split('/');
    for(const swap of (main==='int'&&sub==='dex'?[false,true]:[false])){
      c.stats[main]=swap?30:50;c.stats[sub]=swap?50:30;
      for(const scene of ['single','three','boss']){
        rows.push({job:job.id,branch,path,budget,profile:swap?'DEX':'standard',scene,...measure(game,c,ids,scene)});
      }
    }
  }
  writeFileSync(resolve(root,'var/promotion-balance.json'),JSON.stringify(rows,null,2));
  console.log('PASS',rows.length,'60-second promotion encounters');
}
