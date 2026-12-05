import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const controlsWithDamage=new Set(['decrease_agi','demoralizing_shout']);
const attackProcs=new Set(['hindsight','enchant_poison']);
const reactions=new Set(['counter_kick','auto_counter','enlarge_weight']);
function role(s){
  if(s.id==='peco')return 'mount';
  if(!s.create)return 'passive';
  if(attackProcs.has(s.id))return 'proc';
  if(s.id==='frost_diver'||s.type==='buff'||(s.type==='control'&&!controlsWithDamage.has(s.id)))return 'utility';
  return 'attack';
}
function writeSummary(ctx,rows,failures){
  const csv=[['技能 ID','遊戲名稱','類型','等級上限','已驗證等級與目標組合','群怪一級歸屬傷害','MVP 場次一級歸屬傷害（含召喚怪）','神祇一級歸屬傷害','結果']];
  const labels={attack:'攻擊',proc:'命中追擊',mount:'騎乘踐踏',utility:'輔助或控制',passive:'被動'};
  for(const s of Object.values(ctx.q.we)){
    const tested=rows.filter(r=>r.id===s.id),first=tested.find(r=>r.rank===1&&r.enemy==='lunatic');
    const boss=tested.find(r=>r.rank===1&&r.enemy==='mastering');
    csv.push([s.id,s.name,s.id==='homunculus'?'召喚物識別':labels[role(s)],s.maxLevel??1,tested.length,
      first?.own,boss?.own,first?.deityOwn,failures.some(f=>f.id===s.id)?'失敗':'通過']);
  }
  const quoted=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  writeFileSync(resolve(ctx.root,'var/skill-damage-summary.csv'),'\uFEFF'+csv.map(row=>row.map(quoted).join(',')).join('\r\n')+'\r\n');
}
function equip(g,s,rank){
  if(s.create)g.addWeapon(s.id);else g.grantSkills([s.id]);
  for(let level=g.skillLevel(s.id);level<rank;level++){
    const card=g.upgradeChoices().find(c=>c.id===s.id);
    assert.ok(card,'Missing upgrade');
    g.pendingLevelUps=1;g.state='levelup';g.choose(card);
  }
  assert.equal(g.skillLevel(s.id),rank);
}
function measure(ctx,s,rank,enemy,scale,deity=false){
  const kind=role(s),owner=Object.values(ctx.q.It).find(n=>n.learn===s.id)?.job;
  const c=ctx.character(s.id==='peco'?'knight':owner??'mage');
  if(kind==='mount'){c.spec=0;c.talents={'knight.0.s1':1,'knight.0.p0':4,'knight.0.p1':1}}
  const g=ctx.game(c);
  try{
    g.weapons.forEach(w=>w.destroy?.());g.weapons=[];g.slots=[];
    if(s.tags?.includes('basic'))g.basicAttack=s.id;
    if(scale!==null)g.coffeeRewards={...g.coffeeRewards,['skill.'+s.id]:{damage:scale}};
    const before={...g.stats};
    equip(g,s,rank);
    if(s.passive){
      const expected={...before};s.passive(expected,g.passives.get(s.id));
      const changed=Object.keys(before).filter(key=>expected[key]!==before[key]);
      assert.ok(changed.length,'Missing passive stat effect');
      for(const key of changed)assert.equal(Math.sign(g.stats[key]-before[key]),Math.sign(expected[key]-before[key]),'Passive stat '+key);
    }
    if(kind==='proc')g.addWeapon('atk_sword');
    const w=g.weapons.find(w=>w.id===s.id);
    const hasDeity=g.skillDeitySkills().includes(s.id);
    if(deity){assert.ok(hasDeity);g.setTowerDeity(s.id);assert.ok(g.runItems.deityLevel(s.id)>0)}
    // Include adds summoned by the MVP after the encounter starts.
    const targets=[];
    const spawn=g.spawnEnemy.bind(g);
    g.spawnEnemy=(...args)=>{
      const mob=spawn(...args);
      if(mob){mob.hp=mob.maxHp=1e8;targets.push(mob)}
      return mob;
    };
    const points=enemy==='lunatic'?[[20,0],[65,14],[-50,-20],[105,5]]:[[32,0]];
    const mobs=points.map(([dx,dy])=>{
      const mob=g.spawnEnemy(enemy,1,false,{x:g.player.x+dx,y:g.player.y+dy});
      return mob;
    });
    const x=g.player.x,y=g.player.y;
    let firstRaw=null,firstPoison=null;
    const elements=new Set();
    const hit=g.damageEnemy.bind(g);
    g.damageEnemy=(mob,amount,info)=>{
      assert.ok(Number.isFinite(amount),'Non-finite hit '+info.src);
      if(firstRaw===null&&info.src===s.id&&amount>0)firstRaw=amount;
      if(info.src==='hindsight')elements.add(info.element);
      return hit(mob,amount,info);
    };
    const addPoison=g.addPoison.bind(g);
    g.addPoison=(mob,src,part,dps,...rest)=>{
      if(src===s.id&&firstPoison===null)firstPoison=dps;
      return addPoison(mob,src,part,dps,...rest);
    };
    let triggered=false;
    const heal=g.healPlayer.bind(g);
    g.healPlayer=(...args)=>{const before=g.hp;const result=heal(...args);triggered||=g.hp>before;return result};
    const frames=s.id==='abracadabra'?5400:900;
    for(let frame=0;frame<frames;frame++){
      // Hold targets inside the encounter, including the range of orbiting attacks.
      for(const [i,m] of mobs.entries()){
        const orbit=w?.cfg?.radius;
        m.x=g.player.x+(enemy!=='lunatic'&&s.type==='orbit'&&orbit?orbit:points[i][0]);m.y=g.player.y+points[i][1];
      }
      if(kind==='mount'&&frame%12===0)g.moveTo(x+(frame%24===0?60:-60),y);
      if(frame%60===0){
        g.hp=g.stats.maxHp*.24;
        if(reactions.has(s.id)){g.god=false;g.hurtPlayer(g.stats.maxHp*.08,mobs[0],true);g.god=true}
      }
      g.tick(1/30);
      triggered||=g.activeBuffs().some(b=>b.skill===s.id)||mobs.some(m=>['markUntil','weakUntil','blindUntil','sleepUntil','freezeUntil','stunUntil'].some(k=>m[k]>g.time));
    }
    assert.ok(g.time>=29.9,'Incomplete encounter');
    const logs=Object.fromEntries([...g.dmgLog].map(([id,parts])=>[id,[...parts.values()].reduce((a,b)=>a+b,0)]));
    const hpLost=targets.reduce((n,m)=>n+m.maxHp-m.hp,0);
    const logged=Object.values(logs).reduce((a,b)=>a+b,0);
    return {hpLost,primaryLoss:mobs.reduce((n,m)=>n+m.maxHp-m.hp,0),logged,own:logs[s.id]??0,firstRaw,firstPoison,elements:[...elements],casts:w?.casts??0,triggered,hasDeity,passive:g.passives.get(s.id)??null,other:Object.keys(logs).filter(id=>id!==s.id)};
  }finally{g.destroy()}
}
export function auditDamage(ctx){
  const rows=[],failures=[],filter=process.env.COFFEE_SKILL_FILTER?.split(',');
  for(const s of Object.values(ctx.q.we).filter(s=>!filter||filter.includes(s.id))){
    const kind=role(s);
    for(let rank=1;rank<=(s.maxLevel??1);rank++)for(const enemy of ['lunatic','mastering']){
      try{
        const result=measure(ctx,s,rank,enemy,null);
        const row={id:s.id,kind,rank,enemy,...result};rows.push(row);
        if(Math.abs(row.hpLost-row.logged)>.01)failures.push({...row,issue:'HP total differs from damage ledger'});
        if(['mount','attack','proc'].includes(kind)&&!(row.own>0))failures.push({...row,issue:'No attributed damage'});
        if(['mount','attack'].includes(kind)&&row.primaryLoss<=0)failures.push({...row,issue:'Primary target took no damage'});
        if(kind==='utility'&&row.own!==0)failures.push({...row,issue:'Unexpected direct damage'});
        if(kind==='utility'&&enemy==='lunatic'&&(!row.casts||!row.triggered))failures.push({...row,issue:'Missing utility cast or effect'});
        if(kind==='passive'&&s.passive&&!(row.passive>0))failures.push({...row,issue:'Passive did not apply'});
        if(row.hasDeity&&rank===1&&enemy==='lunatic'){
          const bonus=measure(ctx,s,rank,enemy,null,true);row.deityHpLost=bonus.hpLost;row.deityOwn=bonus.own;
          if(bonus.hpLost!==bonus.logged||kind==='attack'&&bonus.own<=0)failures.push({...row,issue:'Deity damage mismatch'});
          if(bonus.own>0){
            const silent=measure(ctx,s,rank,enemy,0,true);row.zeroDeity=silent.own;
            if(silent.own>0)failures.push({...row,issue:'Zero setting retains deity damage'});
          }
        }
        if(enemy==='lunatic'&&rank===1&&['attack','proc'].includes(kind)){
          const zero=measure(ctx,s,rank,enemy,0);row.zeroDamage=zero.own;
          if(zero.own>0)failures.push({...row,issue:'Zero damage setting still damages targets'});
          const doubled=measure(ctx,s,rank,enemy,2*s.create().dmgScale);
          for(const component of ['firstRaw','firstPoison'])if(row[component]!==null){
            if(Math.abs(doubled[component]-2*row[component])>1e-6)failures.push({...row,component,actual:doubled[component],issue:'Double setting does not double base hit or poison DPS'});
          }
        }
      }catch(e){failures.push({id:s.id,rank,enemy,issue:String(e.message),stack:e.stack?.split('\n').slice(1,3)})}
    }
  }
  if(!filter||filter.includes('hindsight'))assert.deepEqual([...new Set(rows.filter(r=>r.id==='hindsight').flatMap(r=>r.elements))].sort(),['fire','water','wind']);
  const report={skills:new Set(rows.map(r=>r.id)).size,rows,failures};
  if(!filter)writeSummary(ctx,rows,failures);
  writeFileSync(resolve(ctx.root,filter?'var/skill-damage-focus.json':'var/skill-damage-audit.json'),JSON.stringify(report,null,2));
  console.log(report.skills,'skills,',rows.length,'rank/target cases,',failures.length,'failures');
  for(const f of failures.slice(0,25))console.log(f.id,f.rank,f.enemy,f.issue,f.hpLost,f.logged,f.own);
  assert.equal(failures.length,0);
}
