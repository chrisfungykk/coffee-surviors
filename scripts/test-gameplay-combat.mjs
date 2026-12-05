// Shared combat behavior: real preserved methods with controlled synthetic state.
import './native-host.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash}from'node:crypto';
const moduleURL=new URL('../var/gameplay-combat-engine.mjs',import.meta.url),nativeURL=new URL('../native-engine.mjs',import.meta.url);fs.writeFileSync(moduleURL,fs.readFileSync(nativeURL,'utf8').replaceAll('"./client/build/','"../client/build/')+'\nexport const coffeeCombatQA={ut,pt,sw,qk,jr,bA,coffeePlaceTargets};\n');const engine=await import(moduleURL),q=engine.coffeeCombatQA;
const assets=new URL('../client/assets/',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',assets),'utf8')),sheets={},effects={strs:{},fxTextures:Object.keys(manifest.fxTextures??{})};for(const[k,p]of Object.entries(manifest.sprites))sheets[k]=JSON.parse(fs.readFileSync(new URL(p,assets),'utf8'));for(const[k,p]of Object.entries(manifest.str??{}))effects.strs[k]=JSON.parse(fs.readFileSync(new URL(p,assets),'utf8'));const base=new URL('maps/endless/',assets),m=JSON.parse(fs.readFileSync(new URL('map.json',base),'utf8')),map={...m,walk:{w:m.collision.w,h:m.collision.h,mask:new Uint8Array(fs.readFileSync(new URL(m.collision.file,base)))},warps:m.warps??[],fires:[],lights:[],name:'endless',ambient:null};
const fixture=JSON.parse(fs.readFileSync(new URL('../var/gameplay-builds.json',import.meta.url),'utf8')).find(b=>b.job==='wizard'&&b.branch===0).after;
function game(){const g=engine.nativeTower(fixture,'gameplay-qa',12345,map,1,sheets,effects);g.endless=null;g.god=true;g.expNext=1e12;g.spawnHold=true;g.script={...g.script,runLength:1e9,bosses:[{id:'baphomet',t:1e9}]};g.weapons.forEach(w=>w.destroy?.());g.weapons=[];g.slots=[];return g}
const passed=[],failures=[];function check(name,fn){const g=game();try{fn(g);passed.push(name)}catch(e){failures.push({name,error:e.message,stack:e.stack?.split('\n').slice(0,5)})}finally{g.destroy()}}
check('pause-resume',g=>{const t=g.time;g.state='paused';for(let i=0;i<120;i++)g.tick(1/60);assert.equal(g.time,t);g.state='playing';g.tick(1/60);assert.ok(g.time>t)});
check('keyboard-move-release',g=>{const x=g.player.x;g.keys.add('arrowright');for(let i=0;i<30;i++)g.tick(1/60);assert.ok(g.player.x>x);g.releaseKeys();const stopped=g.player.x;for(let i=0;i<30;i++)g.tick(1/60);assert.equal(g.player.x,stopped)});
check('touch-vector-move-release',g=>{const y=g.player.y;g.touchMove.y=1;for(let i=0;i<30;i++)g.tick(1/60);assert.ok(g.player.y>y);g.touchMove.x=g.touchMove.y=0;const stopped=g.player.y;for(let i=0;i<30;i++)g.tick(1/60);assert.equal(g.player.y,stopped)});
check('click-path-move',g=>{const x=g.player.x+45,y=g.player.y+30,old=Math.hypot(x-g.player.x,y-g.player.y);g.moveTo(x,y);for(let i=0;i<120;i++)g.tick(1/60);assert.ok(Math.hypot(x-g.player.x,y-g.player.y)<old/2)});
check('zoom-bounds',g=>{g.zoomBy(q.qk(100));assert.equal(q.ut.targetZoom,1);g.zoomBy(q.qk(-100));assert.equal(q.ut.targetZoom,0)});
check('poison-damage-expiry',g=>{const e=g.spawnEnemy('poring',1,false,{x:g.player.x+60,y:g.player.y});e.hp=e.maxHp=100000;g.addPoison(e,'envenom','QA poison',100,1);for(let i=0;i<120;i++)g.tick(1/60);assert.ok(e.hp<100000);assert.equal(g.activePoisons(e).length,0)});
check('poison-lethal-ticks-count-once',g=>{
 const enemy=g.spawnEnemy('poring',1,false,{x:g.player.x+80,y:g.player.y});
 enemy.hp=1;
 const before=g.kills;
 g.addPoison(enemy,'envenom','QA poison',100,5);
 for(let i=0;i<360;i++)g.tick(1/60);
 assert.ok(enemy.hp<=0);assert.equal(g.kills,before+1);
});
check('normal-control-and-boss-immunity',g=>{const e=g.spawnEnemy('poring',1,false,{x:g.player.x+80,y:g.player.y}),b=g.spawnBoss('eclipse',g.player.x+200,g.player.y);g.applyStatus(e,{stun:2,freeze:2,slow:2});g.applyStatus(b,{stun:2,freeze:2,slow:2});assert.ok(e.stunUntil>g.time&&e.freezeUntil>g.time);assert.ok(b.stunUntil<=g.time&&b.freezeUntil<=g.time);assert.ok(b.slowUntil<e.slowUntil)});
check('element-table-finite-and-fire-relation',g=>{const types=Object.keys(q.bA),targets=Object.keys(q.jr);for(const a of types){g.hitElem.set('firebolt',a);for(const b of targets){const value=g.hitElementMult('firebolt',b);assert.ok(Number.isFinite(value)&&value>=0,a+'/'+b)}}g.hitElem.set('firebolt','fire');assert.ok(g.hitElementMult('firebolt',Object.keys(q.jr).find(id=>q.jr[id].element==='earth'))>g.hitElementMult('firebolt',Object.keys(q.jr).find(id=>q.jr[id].element==='water')));assert.equal(g.hitElementMult(undefined,'water'),1)});
check('ink-summons-and-training-counter',g=>{
 for(const [id,size] of [['ink_snake','small'],['ink_serpent','large']])assert.deepEqual(q.jr[id],{race:'brute',element:'ghost',size});
 g.god=false;q.coffeePlaceTargets(g);const enemy=g.enemies.find(e=>e.coffeeDummy);
 g.stats.flee=0;g.stats.maxHp=g.hp=1000;
 const before=g.hp;g.hurtPlayer(100,enemy);assert.equal(g.hp,before);
 g.addWeapon('auto_counter');g.weapons.at(-1).timer=-1;g.trainingHit();
 assert.ok(g.dmgLog.has('auto_counter'));
});
for(const factor of [0,1,2])check('endure-reflect-'+factor,g=>{
 g.god=false;g.stats.maxHp=g.hp=1000;g.stats.endureReflect=.5;
 g.coffeeRewards['skill.endure']={damage:factor};g.addWeapon('endure');g.addBuff('reduction',.1,10,'endure');
 const m=g.spawnEnemy('lunatic',1,false,{x:g.player.x+30,y:g.player.y});m.maxHp=m.hp=1000;
 g.hurtPlayer(100,m,true);assert.equal(1000-m.hp,50*factor);
});
check('autocast-bolt-element-and-cold-status',g=>{
 const target=g.spawnEnemy('poring',1,false,{x:g.player.x+40,y:g.player.y});
 target.hp=target.maxHp=100000;
 // A water monster resists cold, takes normal fire and is weak to wind.
 for(const [element,expected] of [['water',75],['fire',100],['wind',150]]){
  const hp=target.hp;
  g.damageEnemy(target,100,{src:'hindsight',element,final:true,part:'Bolt',slow:element==='water'?1:0});
  assert.equal(hp-target.hp,expected,element);
 }
 assert.ok(target.chillUntil>g.time);
 assert.equal(g.dmgLog.get('hindsight').get('Bolt'),325);
});
for(const factor of [0,1])check('unlearned-deity-followups-'+factor,g=>{
 const ids=['coldbolt','arrow_shower','arrow_rain','arrow_repel'];
 if(factor===0)for(const id of ids)g.coffeeRewards['skill.'+id]={damage:0};
 const target=g.spawnEnemy('lunatic',1,false,{x:g.player.x+45,y:g.player.y});
 target.maxHp=target.hp=1e8;
 for(let i=0;i<600;i++){
  target.x=g.player.x+45;target.y=g.player.y;g.tick(1/30);
  if(i%45===1){g.frostDiverBolt(target);g.siegeEcho({id:ids[1+Math.floor(i/45)%3]})}
 }
 assert.ok(g.looseColdBolt&&g.looseSiege.size===3);
 assert.equal(g.weapons.length,0);
 for(const id of ids)assert.equal(g.dmgLog.has(id),!!factor,id);
 assert.equal(target.hp<target.maxHp,!!factor);
});
check('revival-one-charge-then-death',g=>{g.god=false;g.stats.revives=1;g.hurtPlayer(g.stats.maxHp*5,undefined,true);assert.equal(g.revivesUsed,1);assert.equal(g.player.dead,false);assert.equal(g.hp,g.stats.maxHp);g.pickShieldUntil=0;g.buffs.clear();g.hurtPlayer(g.stats.maxHp*5,undefined,true);assert.equal(g.revivesUsed,1);assert.equal(g.player.dead,true)});
check('reroll-and-banish-real-options',g=>{g.perksLeft.reroll=2;g.perksLeft.banish=2;const hand=g.rollChoices(),rolled=g.rerollDeck(hand);assert.ok(rolled?.length);assert.equal(g.perksLeft.reroll,1);const selected=rolled.find(c=>c.id!=='potion');assert.ok(selected);g.banishCard(selected,rolled);assert.equal(g.perksLeft.banish,1);assert.ok(g.banished.has(selected.id));assert.ok(g.rollChoices().every(c=>c.id!==selected.id));g.perksLeft.reroll=0;assert.equal(g.rerollDeck(),null)});
const bosses=[...new Set(Object.values(q.pt).flatMap(s=>s.bosses.map(b=>b.id)))];for(const id of bosses)check('boss-phases:'+id,g=>{const e=g.spawnBoss(id,g.player.x+150,g.player.y);assert.ok(e,id);e.hp=e.maxHp=1e8;for(let i=0;i<1800;i++){if(i===900)e.hp=e.maxHp*.15;g.tick(1/60);assert.ok(Number.isFinite(g.hp)&&Number.isFinite(e.hp),id)}});
const report={nativeHash:createHash('sha256').update(fs.readFileSync(nativeURL)).digest('hex'),passed:passed.length,coverage:passed,failures};fs.writeFileSync(new URL('../var/gameplay-combat-results.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,coverage:undefined,failures:failures.slice(0,8)}));assert.equal(failures.length,0,'Shared combat failures');process.exit(0);
