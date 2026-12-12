// Headless, fixed-input survival probes. These report real failures too.
// Usage: node scripts/phase3-battles.mjs [job] [--single]
import './native-host.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
import {q,nativeTransaction} from './phase3-fixtures.mjs';
import {thirdCharacter,initCombat,stageRun} from './phase3-combat.mjs';
const book=JSON.parse(readFileSync(new URL('../admin/third-skills.json',import.meta.url)));
const jobs=process.argv[2] && !process.argv[2].startsWith('--')?[process.argv[2]]:['rune_knight','mechanic'];
const single=process.argv.includes('--single');
const pair=process.argv.includes('--pair');
const fresh=process.argv.includes('--fresh');
const survey=process.argv.includes('--roster');
const duet=process.argv.includes('--duet');
const solo=process.argv.includes('--solo-song');
const encore=process.argv.includes('--encore');
const tuned=process.argv.includes('--tuned')||duet||solo||encore;
if(solo)jobs.splice(0,jobs.length,'maestro');
else if(duet||encore)jobs.splice(0,jobs.length,'maestro','wanderer');
else if(tuned)jobs.splice(0,jobs.length,'rebellion','maestro','wanderer');
if(survey)jobs.splice(0,jobs.length,...Object.keys(book.jobs));
const dir=new URL('../var/phase3-battles/',import.meta.url);
mkdirSync(dir,{recursive:true});
initCombat(true);
function probe(job,stage,seed,level,seventh){
  const stats=tuned?{str:1,agi:35,vit:70,int:job==='rebellion'?1:55,dex:92,luk:10}:
    /^(arch_bishop|sorcerer|warlock|oboro)/.test(job)?
    {str:1,agi:50,vit:70,int:75,dex:60,luk:20}:
    {str:75,agi:50,vit:70,int:1,dex:60,luk:20};
  assert.ok(shared.cr(level,stats)>=0);
  const ids=solo?['mi_rush_windmill']:book.jobs[job].filter(id=>!duet||book.skills[id].kind==='song');
  const skills=fresh?{[job==='rune_knight'?'rk_dragonbreath':'nc_armscannon']:1}:
    Object.fromEntries(ids.map(id=>[id,book.skills[id].max]));
  const c=thirdCharacter(job,{level,stats,skills,jobLevel:fresh?1:50});
  assert.equal(q.hl(c),640);
  const before=q.Jc();
  assert.ok(nativeTransaction(before,{op:'secondJobsValidate',next:before}).ok);
  const g=stageRun(stage,c,seed);
  g.updateLootLabels=()=>{};
  let win=false,seventhAt=null,received=0,spent=0,peak=0;
  const split={normal:0,mini:0,mvp:0},jobSplit={...split};
  let offered=[],wave=null,finalBoss=null;
  const pay=g.killEnemy.bind(g);
  g.killEnemy=(mob,...args)=>{
    const base=g.charExp.base,jxp=g.charExp.job;
    const result=pay(mob,...args);
    split[mob.def.boss??'normal']+=g.charExp.base-base;
    jobSplit[mob.def.boss??'normal']+=g.charExp.job-jxp;
    return result;
  };
  const hurt=g.hurtPlayer.bind(g);
  g.hurtPlayer=(...args)=>{
    const hp=g.hp;
    const result=hurt(...args);
    received+=Math.max(0,hp-g.hp);
    return result;
  };
  const priorities=solo?[...ids,'arrow_shower','double_strafe','vulcan_arrow']:tuned?['wm_lerads_dew','wm_severe_rainstorm','wm_great_echo','rl_s_storm','rl_mass_spiral','rl_h_mine',...ids]:
    survey?ids:job==='rune_knight'?
    ['rk_dragonbreath','rk_ignitionbreak','rk_sonicwave','rk_hundredspear','rk_millenniumshield']:
    ['nc_armscannon','nc_axetornado','nc_repair','nc_coldslower','nc_neutralbarrier'];
  const score=card=>{
    const pos=priorities.indexOf(card.id);
    return pos>=0 ? pos-10 : card.isNew&&g.slots.length<7 ? 0 : 1;
  };
  Object.assign(g.events,{
    onLevelUp:choices=>{
      let choice=[...choices].sort((a,b)=>score(a)-score(b))[0];
      if(g.slots.length===6&&choice.isNew){
        offered=choices.filter(x=>x.isNew).map(x=>x.id);
        if(seventh)choice=choices.find(x=>x.isNew&&x.id===seventh)??choice;
      }
      g.choose(choice);
      if(seventhAt===null&&g.slots.length===7)seventhAt=+g.time.toFixed(2);
    },
    onChest:choices=>g.chooseChest(choices[0]),
    onSkillDeity:skills=>g.chooseSkillDeity(skills[0]),
    onDrop:()=>{g.state='playing'},
    onRoulette:(_,done)=>done(),
    onGameOver:won=>win=won,
  });
  const origin={x:g.player.x,y:g.player.y};
  const limit=Math.ceil((g.script.runLength+180)/q.Is.STEP);
  assert.equal(g.god,false);
  try{
    for(let i=0;i<limit&&g.state!=='over';i++){
      const angle=g.time*(tuned?.72:1.2),radius=tuned?240:120;
      const dx=origin.x+Math.cos(angle)*radius-g.player.x;
      const dy=origin.y+Math.sin(angle)*radius-g.player.y;
      const len=Math.max(1,Math.hypot(dx,dy));
      g.touchMove={x:dx/len,y:dy/len};
      const beforeFuel=g.third?.fuel??6;
      g.tick(q.Is.STEP);
      spent+=Math.max(0,beforeFuel-(g.third?.fuel??6));
      peak=Math.max(peak,g.enemies.length);
      if(!wave&&g.time>=480)wave={kills:g.kills,received,spent};
      if(!finalBoss&&g.time>=660)finalBoss={kills:g.kills,received,spent};
    }
    const result={job,stage,seed,level,seconds:+g.time.toFixed(2),win,state:g.state,kills:g.kills,
      bossKills:g.bossKills,slots:[...g.slots],seventh,seventhAt,runLevel:g.level,peak,received,spent,
      base:Math.round(g.charExp.base),jobExp:Math.round(g.charExp.job),
      split:Object.fromEntries(Object.entries(split).map(([key,v])=>[key,Math.round(v)])),
      jobSplit:Object.fromEntries(Object.entries(jobSplit).map(([k,v])=>[k,Math.round(v)])),
      bags:g.runLoot?.length??0,hp:g.hp,offered,wave,finalBoss};
    assert.ok(Number.isFinite(result.base));
    const doc=q.Jc();
    q.Rw(c,{stage,win,time:g.time,level:g.level,kills:g.kills,mvps:g.mvpsKilled,
      baseExp:g.charExp.base,jobExp:g.charExp.job,loot:[],cards:[],eggs:[]});
    result.after={level:c.level,jobLevel:c.jobLevel,exp:c.exp,jobExp:c.jobExp};
    assert.ok(nativeTransaction(doc,{op:'secondJobsValidate',next:q.Jc(),growth:true,growthChar:c.id}).ok);
    return result;
  }finally{g.destroy();}
}
for(const job of jobs){
  const rows=[];
  const out=new URL(job+(pair?'-pairs':fresh?'-job1':survey?'-roster':solo?'-solo-song':duet?'-duet':encore?'-encore':tuned?'-tuned':single?'-smoke':'')+'.json',dir);
  for(const level of pair?[107]:single||fresh||survey||tuned?[99]:[99,107,125]){
    for(const seed of !encore&&(single||fresh||survey||tuned)?[20261212]:[20261212,20261213,20261214]){
      for(const stage of single||fresh||survey||pair||tuned?['splendide']:['splendide','niflheim']){
        const result=probe(job,stage,seed,level,null);
        rows.push(result);
        if(pair){
          const alternative=result.offered.find(id=>id!==result.slots[6]);
          if(alternative){
            const alt=probe(job,stage,seed,level,alternative);
            assert.deepEqual(alt.slots.slice(0,6),result.slots.slice(0,6));
            assert.equal(alt.seventhAt,result.seventhAt);
            assert.equal(alt.slots[6],alternative);
            rows.push(alt);
          }
        }
        console.log(JSON.stringify(result));
        writeFileSync(out,JSON.stringify(rows,null,2));
      }
    }
  }
}
