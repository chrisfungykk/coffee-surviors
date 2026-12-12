// Isolated execution of the shipped skills, talent builds and simulation.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
fs.mkdirSync(resolve(root,'var'),{recursive:true});
const source=fs.readFileSync(resolve(root,'native-engine.mjs'),'utf8').replaceAll('"./client/build/','"../client/build/');
const output=resolve(root,'var/gameplay-test-engine.mjs');
fs.writeFileSync(output,source+'\nexport const coffeeGameplayQA={Is,OI,Oc,yg,be,re,Mn,cg,Uu,Jc,js,io,we,It,pt,Ae,Xe,zu,Wi,RL,IL,sw,VE,GE,Rf,iS,yv,Lp,Al,kn,Zt,na,da,vi,$b,Fc,An};\n');
const engine=await import(pathToFileURL(output)),q=engine.coffeeGameplayQA;
const asset=resolve(root,'client/assets');
function mapFor(name){const base=resolve(asset,'maps',name),m=JSON.parse(fs.readFileSync(resolve(base,'map.json'),'utf8'));return {...m,walk:{w:m.collision.w,h:m.collision.h,mask:new Uint8Array(fs.readFileSync(resolve(base,m.collision.file)))},warps:m.warps??[],fires:m.fires??[],lights:m.lights??[],name,ambient:null};}
const map=mapFor('endless'),manifest=JSON.parse(fs.readFileSync(resolve(asset,'manifest.json'),'utf8')),sheets={};
for(const [key,file] of Object.entries(manifest.sprites))sheets[key]=JSON.parse(fs.readFileSync(resolve(asset,file),'utf8'));

const effects={strs:{},fxTextures:Object.keys(manifest.fxTextures??{})};for(const [key,file] of Object.entries(manifest.str??{}))effects.strs[key]=JSON.parse(fs.readFileSync(resolve(asset,file),'utf8'));
const character=job=>({...q.OI(job,false),id:'gameplay-qa',name:'Gameplay QA',job,slot:0,level:99,jobLevel:50,jobExp:0,look:{gender:'m',hair:0,hairColor:0,cloth:0},starterGiven:true,record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},stagesCleared:[],mvpsDefeated:[],equipped:{},talents:{}});
const starterFixtures=JSON.parse(fs.readFileSync(resolve(root,'var/starter-projections.json'),'utf8'));
const thirdSkillOwner=new Map(rules.c.filter(j=>j.third).flatMap(j=>(rules.L[j.id]??[]).map(id=>[id,j])));
function skillTester(id,rank){
 const job=thirdSkillOwner.get(id);
 if(!job)return character('mage');
 const c=character(job.id);
 c.look.gender=job.third.gender??(job.id==='wanderer'?'f':'m');
 c.localThirdJob={version:1,source:job.base,job:job.id,baseLevel:99,baseJobLevel:70,at:1797000000000};
 c.talents[job.id+'.3.'+id]=rank;
 return c;
}
const document=c=>{const allJobs=[...rules.J,...rules.c];let base=c.job,def=allJobs.find(j=>j.id===base);while(def?.base){base=def.base;def=allJobs.find(j=>j.id===base);}const fixture=starterFixtures.find(f=>f.job===base&&f.gender===c.look.gender),kit=JSON.parse(fixture.after['characters.v1'])[0],bag=JSON.parse(fixture.after['account.v1']);
 c.equipped={...kit.equipped};for(const item of bag.inventory)if(item.owner===kit.id)item.owner=c.id;bag.kafra=1000000;
 return {'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify(bag)};};
// Initialize the shipped map/sheet adapter, then construct ordinary games below.
engine.nativeTower(document(character('mage')),'gameplay-qa',123,map,1,sheets,effects).destroy();
function game(c,stage='prontera'){
 q.cg(1);q.Uu(document(c));q.sw(12345);q.re.maps.set(q.pt[stage].map,map);
 const app={renderer:new Proxy({},{get:()=>()=>{}}),stage:new q.be,canvas:globalThis.document.createElement('canvas'),ticker:{add(){},remove(){}},screen:{width:1280,height:720}};
 const events=new Proxy({},{get:()=>()=>{}});
 const active=q.js().find(char=>char.id===c.id);assert.ok(active);const g=new q.Is(app,q.Oc(active),{},q.yg(active),events,stage);g.setDifficulty({...q.An});g.god=true;g.expNext=1e12;g.spawnHold=true;g.script={...g.script,runLength:1e9};return g;
}
if(process.argv.includes('--damage-audit')){
 const {auditDamage}=await import('./audit-skill-damage.mjs');
 auditDamage({game,character,q,root});
 process.exit(0);
}
if(process.argv.includes('--affinities')){
 const g=game(character('mage')),c=q.js()[0];
 try{
  g.god=false;
  const spawn=id=>{const m=g.spawnEnemy(id,1,false,{x:g.player.x+45,y:g.player.y});m.hp=m.maxHp=100000;return m};
  const orc=spawn('orc_warrior'),highOrc=spawn('high_orc'),rabbit=spawn('lunatic'),poring=spawn('poring');
  const gear=[['weapon',1104,4035],['shield',2102,4066],['garment',2502,4095]];
  for(const [slot,itemId] of gear){
   const uid='qa-'+slot;c.inventory.push({itemId,uid,owner:c.id,cards:[null]});c.equipped[slot]=uid;
  }
  const refresh=()=>{g.loadout=q.yg(c);g.recomputeStats()};
  const dealt=m=>{const hp=m.hp;g.damageEnemy(m,400,{src:'bash',final:true});return hp-m.hp};
  const poison=m=>{m.poisons.clear();g.applyStatus(m,{src:'envenom',poison:10,power:1});return m.poisons.get('envenom').dps};
  const taken=(m,fixed=false,element)=>{g.hp=g.stats.maxHp;g.stats.flee=0;const hp=g.hp;g.hurtPlayer(100,m,fixed,element);return hp-g.hp};
  refresh();const neutral=dealt(rabbit),base=dealt(orc),fire=dealt(highOrc);
  for(const [slot,,card] of gear)c.inventory.find(i=>i.uid===c.equipped[slot]).cards=[card];
  refresh();assert.equal(dealt(orc),Math.round(base*1.05));assert.equal(dealt(rabbit),neutral);
  assert.ok(Math.abs(poison(orc)-poison(rabbit)*1.05)<1e-8);
  assert.equal(g.stats.ext['raceGuard:brute'],.05);assert.equal(g.stats.ext['elementGuard:water'],.05);
  // Remove general armor and damage reduction to isolate the incoming hit formula.
  Object.assign(g.stats,{armor:0,def:0,damageReduction:0,maxHp:1000});
  assert.equal(taken(rabbit),95);assert.equal(taken(poring),95);assert.equal(taken(rabbit,false,'water'),90);
  assert.equal(taken(rabbit,true,'water'),100);
  c.inventory.find(i=>i.uid===c.equipped.weapon).cards=[4049];
  refresh();assert.equal(dealt(orc),base);assert.equal(dealt(highOrc),Math.round(fire*1.05));
  console.log('PASS socketed cards, target race and element, incoming resistance, stacking, fixed damage and card replacement');
 }finally{g.destroy()}
 process.exit(0);
}
if(process.argv.includes('--promotion-balance')){
 const {benchmarkPromotions}=await import('./benchmark-promotions.mjs');
 benchmarkPromotions({rules,game,character,root});
 process.exit(0);
}
fs.writeFileSync(resolve(root,'var/gameplay-economy.json'),JSON.stringify({fragments:q.vi,incense:q.$b.incense,balls:q.Fc,towerUp:q.Rf[0].id}));
fs.writeFileSync(resolve(root,'var/tower-max-upgrades.json'),JSON.stringify(Object.fromEntries(q.Rf.map(d=>[d.id,q.yv(d.id)]))));
const failures=[],coverage=[],builds=[],skillRuns=[];
function attempt(name,fn){try{fn();coverage.push(name)}catch(e){failures.push({name,error:String(e.message),stack:e.stack?.split('\n').slice(0,5)})}}
for(const job of (process.env.COFFEE_SKILL_FILTER?[]:[...rules.J,...rules.c]))for(const branch of new Set(Object.values(q.It).filter(t=>t.job===job.id).map(t=>t.branch)))attempt(`talents:${job.id}:${branch}`,()=>{
 const c=character(job.id);if(job.rank===2){const initial=character(job.base);initial.promotion=job.id;initial.stagesCleared=['prt_castle'];const migrated=engine.nativeTransaction(document(initial),{op:'secondJobsMigrate'});Object.assign(c,JSON.parse(migrated.doc['characters.v1'])[0],{level:99,jobLevel:50});}
 c.jobLevel=q.Wi(c.job);
 if(job.rank>=2&&job.rank<4&&branch!==3)c.spec=branch;
 if(job.id==='gypsy'||job.id==='wanderer')c.look.gender='f';
 if(job.third){
   c.look.gender=job.third.gender??c.look.gender;
   c.localThirdJob={version:1,source:job.base,job:job.id,baseLevel:99,baseJobLevel:70,at:1797000000000};
 }
 const old=structuredClone(c);delete old.spec;old.talents={};
 const nodes=Object.values(q.It).filter(t=>t.job===job.id&&t.branch===branch).sort((a,b)=>a.row-b.row);
 for(let pass=0;pass<100;pass++){let added=false;for(const t of nodes){const rank=c.talents[t.id]??0;if(rank>=t.maxRank)continue;const talents={...c.talents,[t.id]:rank+1};if(!q.IL(c.job,c.jobLevel,talents)&&q.RL(talents)){c.talents=talents;added=true}}if(!added)break;}
 assert.ok(Object.keys(c.talents).length,job.id);engine.nativeTransaction(document(old),{op:'secondJobsValidate',next:document(c)});
 const g=game(c);const learned=g.loadout.learned;const pool=q.VE(job.id,learned).filter(({id})=>{const s=q.we[id],l=g.loadout;return (!s.needsShield||l.shield)&&(!s.weapons||s.weapons.includes(l.weapon?.wtype??''))});assert.ok(Array.isArray(pool));
 for(const s of pool.filter(s=>q.we[s.id]?.create).slice(0,Math.max(0,g.maxSkills-g.slots.length)))g.grantSkills([s.id]);
 for(let frame=0;frame<600;frame++){if(frame%60===0){const mob=g.spawnEnemy('poring',1,false,{x:g.player.x+65,y:g.player.y});if(mob)mob.hp=mob.maxHp=1e8;}g.tick(1/60);assert.ok(Number.isFinite(g.hp)&&Number.isFinite(g.stats.maxHp));}
 builds.push({job:job.id,branch,before:document(old),after:document(c),learned,pool:pool.map(s=>s.id),fixed:[...new Set(g.loadout.starts.map(s=>s.skill))].filter(id=>q.we[id]?.create),max:q.GE(job.rank),stats:g.stats});g.destroy();
});
for(const skill of Object.values(q.we).filter(s=>!process.env.COFFEE_SKILL_FILTER||process.env.COFFEE_SKILL_FILTER.split(',').includes(s.id)))for(const rank of [...new Set([1,skill.maxLevel??1])])attempt(`skill:${skill.id}:${rank}`,()=>{
 const g=game(skillTester(skill.id,rank));g.weapons.forEach(w=>w.destroy?.());g.weapons=[];g.slots=[];
 if(thirdSkillOwner.has(skill.id))assert.equal(g.loadout.thirdRanks[skill.id],rank,skill.id);
 if(skill.create)g.addWeapon(skill.id);else g.grantSkills([skill.id]);
 for(let level=g.skillLevel(skill.id);level<rank;level++){
  const card=g.upgradeChoices().find(c=>c.id===skill.id);assert.ok(card,'Original upgrade builder must offer this owned skill');g.pendingLevelUps=1;g.state='levelup';g.choose(card);
 }
 assert.equal(g.skillLevel(skill.id),rank,'The actual active/passive rank must reach the selected test rank');
 if(['ab_highnessheal','nc_repair'].includes(skill.id))g.hp=g.stats.maxHp*.3;
 for(const [key,value]of Object.entries(g.stats))if(typeof value==='number')assert.ok(Number.isFinite(value),skill.id+' '+key+' must remain finite');
 for(let frame=0;frame<1800;frame++){if(frame%120===0){const mob=g.spawnEnemy('poring',1,false,{x:g.player.x+40+(frame%3)*40,y:g.player.y});if(mob)mob.hp=mob.maxHp=1e9;}g.tick(1/60);assert.ok(Number.isFinite(g.hp)&&g.weapons.every(w=>Number.isFinite(w.timer)));}
 assert.ok(g.time>=29.9,'Simulation must advance the full 30 seconds: '+g.time);if(skill.create){assert.ok(g.weapons[0].rank>=1);const w=g.weapons[0];
 if(['counter_kick','auto_counter'].includes(skill.id)){const mob=g.enemies.find(m=>!m.dead);assert.ok(mob);w.timer=-1;g.god=false;const hp=mob.hp;g.hurtPlayer(1,mob,true);assert.ok(mob.hp<hp,'Reactive counter must damage the attacking enemy');}
 else if(['hp_recovery','potion_pitcher'].includes(skill.id)){g.hp=g.stats.maxHp*.1;const beforeHeal=g.hp;w.timer=-1;for(let i=0;i<120;i++)g.tick(1/60);assert.ok(g.hp>beforeHeal||g.buffValue('regen')>0,'Healing must restore HP or apply the original regeneration buff '+JSON.stringify({state:g.state,hp:g.hp,beforeHeal,dead:g.player.dead,time:g.time,timer:w.timer,waiting:w.waiting,casts:w.casts}));}
 else if(skill.id==='enlarge_weight'){g.hp=g.stats.maxHp*.21;w.timer=-1;g.god=false;g.hurtPlayer(Math.ceil(g.stats.maxHp*.05),g.enemies.find(m=>!m.dead),true);assert.ok(g.buffValue('brace')>0,'Low HP skill must grant its defensive buff');}
 else assert.ok(w.casts>0,skill.id+' must execute at least one real cast');
 }skillRuns.push({id:skill.id,rank,active:!!skill.create,rankReached:g.skillLevel(skill.id),passivePower:g.passives.get(skill.id)??null,casts:g.weapons[0]?.casts??0,damage:[...g.dmgLog].map(([id,v])=>[id,[...v].reduce((sum,[,n])=>sum+n,0)]),buffs:g.activeBuffs().length});g.destroy();
});
for(const stage of (process.env.COFFEE_SKILL_FILTER?[]:Object.keys(q.pt)))attempt(`stage:${stage}`,()=>{const g=game(character('wizard'),stage);for(let i=0;i<120;i++)g.tick(1/60);assert.ok(Number.isFinite(g.time));g.destroy()});
attempt('simulation:level-up',()=>{const g=game(character('mage'));g.expNext=1;g.gainExp(100);assert.ok(g.level>1);g.destroy()});
if(process.argv.includes('--pairs'))for(const build of builds){
 if(build.max-build.fixed.length<2)continue;
 const c=JSON.parse(build.after['characters.v1'])[0],pool=build.pool.filter(id=>q.we[id]?.create&&!build.fixed.includes(id));
 for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)attempt(`pair:${build.job}:${build.branch}:${pool[i]}:${pool[j]}`,()=>{
  const g=game(c);assert.ok(g.slots.length+2<=g.maxSkills,'Only legal pairs with two available slots are counted');
  g.grantSkills([pool[i],pool[j]]);assert.ok(g.slots.includes(pool[i])&&g.slots.includes(pool[j]));
  for(let frame=0;frame<180;frame++){if(frame%60===0){const m=g.spawnEnemy('poring',1,false,{x:g.player.x+60,y:g.player.y});if(m)m.hp=m.maxHp=1e8;}g.tick(1/60);assert.ok(Number.isFinite(g.hp));}
  g.destroy();
 });
}
if(!process.env.COFFEE_SKILL_FILTER)fs.writeFileSync(resolve(root,'var/gameplay-builds.json'),JSON.stringify(builds));
const hashes=Object.fromEntries(['native-engine.mjs','scripts/native-host.mjs','scripts/native-simulation-api.js','scripts/test-gameplay-skills.mjs','client/build/soul_linker-JI7_ZzFw.js'].map(name=>[name,createHash('sha256').update(fs.readFileSync(resolve(root,name))).digest('hex')]));
const report={hashes,builds:builds.length,skills:Object.keys(q.we).length,stages:Object.keys(q.pt).length,passed:coverage.length,coverage,skillRuns,failures};
fs.writeFileSync(resolve(root,process.env.COFFEE_SKILL_FILTER?'var/gameplay-skill-focus-results.json':'var/gameplay-skills-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,coverage:undefined,skillRuns:undefined,failures:failures.slice(0,12)}));
assert.equal(failures.length,0,'Gameplay simulation failures; full detail in var/gameplay-skills-results.json');process.exit(0);
