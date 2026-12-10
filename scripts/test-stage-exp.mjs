// Stage EXP balance: T3/T4 stage-band monster sync (mobLv/mobExp) + boss eb exemption.
// Verifies the real engine paths (spawnEnemy/payKill) and the per-run EXP ladder
// against the live Zr curve and eb() from the shipped bundle.
import './native-host.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const Zr=rules.ck, eb=rules.cD;
assert.equal(typeof Zr,'function');
assert.equal(typeof eb,'function');

// --- engine bootstrap (same shape as test-gameplay-skills.mjs) ---
const source=fs.readFileSync(resolve(root,'native-engine.mjs'),'utf8').replaceAll('"./client/build/','"../client/build/');
const output=resolve(root,'var/stage-exp-test-engine.mjs');
fs.mkdirSync(resolve(root,'var'),{recursive:true});
fs.writeFileSync(output,source+'\nexport const coffeeGameplayQA={Is,Iw,OI,Oc,yg,be,re,Mn,cg,Uu,Jc,js,io,we,It,pt,Ae,Xe,zu,Wi,RL,IL,sw,VE,GE,Rf,iS,yv,Lp,Al,kn,Zt,na,da,vi,$b,Fc,An};\n');
const engine=await import(pathToFileURL(output)),q=engine.coffeeGameplayQA;
const asset=resolve(root,'client/assets');
function mapFor(name){const base=resolve(asset,'maps',name),m=JSON.parse(fs.readFileSync(resolve(base,'map.json'),'utf8'));return {...m,walk:{w:m.collision.w,h:m.collision.h,mask:new Uint8Array(fs.readFileSync(resolve(base,m.collision.file)))},warps:m.warps??[],fires:m.fires??[],lights:m.lights??[],name,ambient:null};}
const map=mapFor('endless'),manifest=JSON.parse(fs.readFileSync(resolve(asset,'manifest.json'),'utf8')),sheets={};
for(const [key,file] of Object.entries(manifest.sprites))sheets[key]=JSON.parse(fs.readFileSync(resolve(asset,file),'utf8'));
const effects={strs:{},fxTextures:Object.keys(manifest.fxTextures??{})};for(const [key,file] of Object.entries(manifest.str??{}))effects.strs[key]=JSON.parse(fs.readFileSync(resolve(asset,file),'utf8'));
const character=(job,level)=>({...q.OI(job,false),id:'stage-exp-qa',name:'Stage EXP QA',job,slot:0,level,jobLevel:50,jobExp:0,look:{gender:'m',hair:0,hairColor:0,cloth:0},starterGiven:true,record:{runs:0,wins:0,totalKills:0,bestTime:0,bestKills:0,totalTime:0},stagesCleared:[],mvpsDefeated:[],equipped:{},talents:{}});
const document=c=>{const bag={inventory:[],cards:{},kafra:1000000};return {'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify(bag)};};
engine.nativeTower(document(character('mage',99)),'stage-exp-qa',123,map,1,sheets,effects).destroy();
function game(c,stage){
 q.cg(1);q.Uu(document(c));q.sw(12345);q.re.maps.set(q.pt[stage].map,map);
 const app={renderer:new Proxy({},{get:()=>()=>{}}),stage:new q.be,canvas:globalThis.document.createElement('canvas'),ticker:{add(){},remove(){}},screen:{width:1280,height:720}};
 const events=new Proxy({},{get:()=>()=>{}});
 const active=q.js().find(char=>char.id===c.id);assert.ok(active);
 const g=new q.Is(app,q.Oc(active),{},q.yg(active),events,stage);
 // The harness constructor leaves charExp at level 1; the real startRun path
 // rebuilds it from the character, so do the same here.
 g.charExp=new q.Iw(active,{jobCap:g.script.jobCap,jobExp:g.script.jobExp,count:1,charExp:g.script.charExp});
 g.setDifficulty({...q.An});g.god=true;g.expNext=1e12;g.spawnHold=true;return g;
}
function killFor(g,id){
 const m=g.spawnEnemy(id,1,false,{x:g.player.x+45,y:g.player.y});
 assert.ok(m,`${id} should spawn`);
 const before=g.charExp.base;
 g.payKill(m);
 return {mob:m, gained:g.charExp.base-before};
}
let checks=0;
function check(name,fn){fn();checks++;console.log(`ok ${checks} - ${name}`);}

// --- 1. engine: stage-band sync on spawn ---
check('glast_heim orc_skeleton spawns at mobLv 60 with mobExp 17 (24 -> 408)',()=>{
 const g=game(character('mage',51),'glast_heim');
 try{
  const m=g.spawnEnemy('orc_skeleton',1,false,{x:g.player.x+45,y:g.player.y});
  assert.equal(m.level,60);assert.equal(m.exp,24*17);
 }finally{g.destroy()}
});
check('pyramid orc_skeleton spawns at mobLv 50 with mobExp 8 (24 -> 192)',()=>{
 const g=game(character('mage',41),'pyramid');
 try{
  const m=g.spawnEnemy('orc_skeleton',1,false,{x:g.player.x+45,y:g.player.y});
  assert.equal(m.level,50);assert.equal(m.exp,24*8);
 }finally{g.destroy()}
});
check('niflheim orc_skeleton spawns at mobLv 70 with mobExp 50 (24 -> 1200)',()=>{
 const g=game(character('mage',61),'niflheim');
 try{
  const m=g.spawnEnemy('orc_skeleton',1,false,{x:g.player.x+45,y:g.player.y});
  assert.equal(m.level,70);assert.equal(m.exp,24*50);
 }finally{g.destroy()}
});
check('prontera poring is untouched (level 1, exp 1, no mobLv/mobExp)',()=>{
 const g=game(character('mage',5),'prontera');
 try{
  const m=g.spawnEnemy('poring',1,false,{x:g.player.x+45,y:g.player.y});
  assert.equal(m.level,undefined);assert.equal(m.exp,undefined);
  assert.equal(m.def.level,1);assert.equal(m.def.exp,1);
 }finally{g.destroy()}
});
check('bosses keep def level/exp (no mobLv/mobExp applied to baphomet)',()=>{
 const g=game(character('mage',51),'glast_heim');
 try{
  const m=g.spawnEnemy('baphomet',1,false,{x:g.player.x+45,y:g.player.y});
  assert.equal(m.level,undefined);assert.equal(m.exp,undefined);
  assert.equal(m.def.level,1);assert.equal(m.def.exp,1000);
 }finally{g.destroy()}
});

// --- 2. engine: kill EXP through payKill/Iw (eb + exemption) ---
check('Lv51 in glast_heim: orc_skeleton kill pays 408 (eb 1 at band start)',()=>{
 const g=game(character('mage',51),'glast_heim');
 try{assert.equal(killFor(g,'orc_skeleton').gained,408);}
 finally{g.destroy()}
});
check('Lv60 in glast_heim: orc_skeleton kill still pays 408 (eb 1 at band end)',()=>{
 const g=game(character('mage',60),'glast_heim');
 try{assert.equal(killFor(g,'orc_skeleton').gained,408);}
 finally{g.destroy()}
});
check('Lv99 in glast_heim: orc_skeleton kill pays 4.08 (eb 0.01 above the band)',()=>{
 const g=game(character('mage',99),'glast_heim');
 try{assert.ok(Math.abs(killFor(g,'orc_skeleton').gained-4.08)<1e-9);}
 finally{g.destroy()}
});
check('Lv51 in glast_heim: baphomet kill pays 1000 (boss eb exemption)',()=>{
 const g=game(character('mage',51),'glast_heim');
 try{assert.equal(killFor(g,'baphomet').gained,1000);}
 finally{g.destroy()}
});
check('Lv51 in glast_heim: wanderer kill pays 700 (mini eb exemption, no mobExp)',()=>{
 const g=game(character('mage',51),'glast_heim');
 try{assert.equal(killFor(g,'wanderer').gained,700);}
 finally{g.destroy()}
});
check('Lv41 in pyramid: orc_skeleton kill pays 192; Lv61 in niflheim pays 1200',()=>{
 const g1=game(character('mage',41),'pyramid');
 try{assert.equal(killFor(g1,'orc_skeleton').gained,192);}finally{g1.destroy()}
 const g2=game(character('mage',61),'niflheim');
 try{assert.equal(killFor(g2,'orc_skeleton').gained,1200);}finally{g2.destroy()}
});
check('Lv1 in prontera: poring kill pays 1 (unchanged)',()=>{
 const g=game(character('mage',1),'prontera');
 try{assert.equal(killFor(g,'poring').gained,1);}
 finally{g.destroy()}
});

// --- 3. data: per-run EXP ladder from live rules.json + Zr/eb ---
const data=JSON.parse(fs.readFileSync(resolve(root,'client/rules.json'),'utf8'));
const mons=data.monsters;
function estimatePerRun(stageId,playerLevel){
 const st=data.stages[stageId],charExp=st.charExp??1;
 let total=0;
 for(const w of st.waves){
  const dur=w.to-w.from;
  for(const id of w.pool){
   const m=mons[id];
   // engine rule: bosses/minis are eb-exempt and skip mobExp; normal mobs use mobLv/mobExp.
   const effLevel=m.boss?playerLevel:(st.mobLv??m.level);
   const effExp=m.boss?m.exp:m.exp*(st.mobExp??1);
   total+=dur*w.perSecond/w.pool.length*effExp*charExp*eb(playerLevel,effLevel);
  }
 }
 for(const b of st.bosses)total+=mons[b.id].exp*charExp; // bosses: eb-exempt
 return total;
}
// stage metadata (levels field) band starts
const bandStart={geffen:31,goblin_camp:34,pyramid:41,glast_heim:51,niflheim:61};
const perRun={};
for(const [stage,lv] of Object.entries(bandStart))perRun[stage]=estimatePerRun(stage,lv);
console.log('per-run nominal base EXP at band start:',Object.fromEntries(Object.entries(perRun).map(([k,v])=>[k,Math.round(v)])));
console.log('Zr at band start:',Object.fromEntries(Object.entries(bandStart).map(([k,v])=>[k,Zr(v)])));
check('EXP ladder: niflheim > glast_heim > pyramid > goblin_camp > geffen',()=>{
 assert.ok(perRun.niflheim>perRun.glast_heim);
 assert.ok(perRun.glast_heim>perRun.pyramid);
 assert.ok(perRun.pyramid>perRun.goblin_camp);
 assert.ok(perRun.goblin_camp>perRun.geffen);
});
check('pacing: fixed stages give ~1 level per 3 runs at band start (Zr/10 .. Zr)',()=>{
 for(const stage of ['pyramid','glast_heim','niflheim']){
  const need=Zr(bandStart[stage]);
  assert.ok(perRun[stage]>=need/10,`${stage} ${perRun[stage]} < ${need/10}`);
  assert.ok(perRun[stage]<=need,`${stage} ${perRun[stage]} > ${need}`);
 }
});
check('rules.json mirrors the bundle stage fields; untouched stages have no mobLv/mobExp',()=>{
 for(const stage of ['pyramid','glast_heim','niflheim']){
  assert.equal(q.pt[stage].mobLv,data.stages[stage].mobLv);
  assert.equal(q.pt[stage].mobExp,data.stages[stage].mobExp);
 }
 for(const stage of ['geffen','goblin_camp','goblin_throne','prontera']){
  assert.equal(q.pt[stage].mobLv,undefined);
  assert.equal(q.pt[stage].mobExp,undefined);
 }
});
console.log(`PASS test-stage-exp (${checks} checks)`);
