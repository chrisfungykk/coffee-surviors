// Run after test-gameplay-skills.mjs --pairs (writes validated branch builds).
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
import {talentFields} from '../client/build/coffee-talents.mjs';
const json=file=>JSON.parse(read(file));
const code=read('native-engine.mjs','utf8').replaceAll('"./client/build/','"../client/build/');
writeFileSync('var/interaction-engine.mjs',code+'\nexport {o4,coffeeEligible,coffeePassive,yg,OI,X5,Ao,Lh,cg,Uu,sw,re,pt,be,js,Is,Oc};');
const qa=await import('../var/interaction-engine.mjs');
const configure=qa.configureTalents;
const book=json('admin/skill-library.json').skills,trees=json('admin/talents.json'),items=json('admin/item-library.json');
const builds=json('var/gameplay-builds.json');
// Transcendent and third jobs have a common skills branch. High Novice has none.
const branchKey=({job,branch})=>job+'.'+branch;
const expected=new Set(Object.values(trees.nodes).map(branchKey));
assert.equal(builds.length,expected.size);
assert.deepEqual(new Set(builds.map(branchKey)),expected);
const dir='client/assets/maps/endless/',map=json(dir+'map.json');
Object.assign(map,{name:'endless',walk:{...map.collision,mask:new Uint8Array(read(dir+map.collision.file))},warps:map.warps??[],fires:[],lights:[],ambient:null});
shared.s({lang:'zh-TW'});
const close=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-7,message+' '+a+' != '+b);
let talents=0,levels=0,fields=0,combinations=0,restricted=0,hits=0,passives=0;
const edges=process.argv.includes('--bounds');
const sample=process.argv.includes('--sample');
const scenarios=edges?['min','max','interior']:['standard'];
const choose=(caseId,min,max,example,normal)=>({min,max,interior:example,standard:normal})[caseId];
for(const which of scenarios)for(const [id,node] of Object.entries(trees.nodes)){
 const values=Object.fromEntries(Object.entries(node.values).map(([k,v])=>{
   const integer=['start.level','per.targets','per.count','per.bolts','stat.revives','hit.zenyCost','hit.zenyVuln'].includes(k);
   const chance=['hit.stunChance','hit.freezeChance'].includes(k);
   const low=k==='start.level'?1:integer||chance?0:-10000;
   const high=k==='start.level'?8:chance||k==='hit.zenyVuln'?1:k==='hit.zenyCost'?1000:integer?100:10000;
   return [k,choose(which,low,high,integer?Math.min(high,3):.12345,Math.min(high,v===0?1:2*v))];
 }));
 configure({[id]:{values}});
 const result=talentFields(shared.d[id]);
 for(const [k,v] of Object.entries(values)){
   close(result[k],v,id+' '+k);talents++;
 }
}
configure({});
const configKeys=new Set(['dmg','count','range','radius','cells','ticks','duration','tick','pierce','volleys','area','burst','interval','speed','splash']);
const counts=['cfg.count','cfg.burst','cfg.cells','cfg.ticks','cfg.pierce','cfg.volleys','stat.extraProjectiles'];
for(const which of scenarios)for(const [template,meta] of Object.entries(book)){
 for(const custom of [true,false]){
  const id=custom?'custom_level':template,edits={};
  for(const [i,row] of meta.rows.entries()){
    edits[i+1]=Object.fromEntries(Object.entries(row).filter(([k,v])=>typeof v==='number'&&
      (k==='damageScale'||/^(effect|stat|hit)\./.test(k)||k.startsWith('cfg.')&&configKeys.has(k.slice(4))))
      .map(([k,v])=>{
        const discrete=counts.includes(k);
        const min=discrete&&!['cfg.pierce','stat.extraProjectiles'].includes(k)?1:
          ['cfg.tick','cfg.interval','cfg.speed'].includes(k)&&v>0?.01:k.startsWith('stat.')?Math.min(v,0):0;
        const high=discrete?100:['hit.stunChance','hit.freezeChance'].includes(k)?1:100000;
        return [k,choose(which,min,high,discrete?i+2:high===1?.12345:.12345+i,Math.min(high,Math.abs(v)+i+1))];
      }));
  }
  configure({$skills:{[id]:{template,kind:'normal',levels:edits}}});
  const def=shared.g[id],w=def.create?.();
  for(let rank=1;rank<=meta.maxLevel;rank++){
   const stats=new Proxy({},{get:(obj,k)=>obj[k]??0});
   if(w&&rank>1)w.applyUpgrade({aspect:'dmg',amount:.1,rarity:0});
   if(def.passive)def.passive(stats,rank*2,rank);
   for(const [key,target] of Object.entries(edits[rank])){
    let actual;
    const [type,k]=key.split('.');
    if(type==='cfg')actual=typeof w.cfg[k]==='function'?w.cfg[k](w.level,w):w.cfg[k];
    if(type==='hit')actual=w.cfg.hit(w.level,w)[k];
    if(type==='stat')actual=stats[k]/2;
    if(type==='effect')actual=w.effects.find(e=>e.key===k).base;
    if(type==='damageScale')actual=w.dmgScale;
    close(actual,target,template+' #'+rank+' '+key);
    assert.ok(def.desc(rank).includes(String(target)),id+' '+key);
    fields++;
   }
   levels++;
  }
 }
}
configure({});
if(edges){console.log('numeric boundaries',{talents,levels,fields});process.exit(0)}
const fullBuilds=process.argv.includes('--full')?json('var/full-build-party.json'):null;
const cloneCard=90001000,cloneGear=80001000;
const gear={itemId:cloneGear,uid:'qa-combo',quality:2,affixes:[],tier:1,ilvl:1,refine:0,cards:[cloneCard]};
for(const {job,branch,after} of builds){
 if(sample&&!new Set(['ninja_master.0','gunslinger_master.2','lord_knight.3','rune_knight.3',
   'mechanic.0','kagerou.3','oboro.3','rebellion.3','sura.3','wanderer.3']).has(job+'.'+branch))continue;
 const c=JSON.parse(after['characters.v1'])[0],bag=JSON.parse(after['account.v1']);
 const nodes=Object.keys(c.talents).filter(k=>k.startsWith(job+'.'+branch+'.'));
 const node=nodes.find(k=>shared.d[k].start)??nodes[0];
 assert.ok(node);
 const armor=Object.values(shared.bg).find(d=>d.slot==='armor'&&!d.starter&&qa.Ao(c,d));
 c.equipped.armor=gear.uid;bag.inventory.push(gear);
 let doc={...after,'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify(bag)};
 let equip={$gear:{[cloneGear]:{template:armor.id,name:'測試裝備',stats:{dex:7}}},
   $cards:{[cloneCard]:{template:'4001',name:'測試卡片',stats:{dex:9}}}};
 if(fullBuilds){
   const outfit=fullBuilds[job],source=JSON.parse(outfit.doc['characters.v1'])[0];
   doc={...outfit.doc,'characters.v1':JSON.stringify([{...c,look:source.look,equipped:source.equipped}])};
   equip=outfit.settings;
 }
 const variants={};
 for(const [template,meta] of Object.entries(book)){
   if(sample&&!['bash','sword_mastery','coldbolt','rk_dragonbreath','nc_armscannon','ab_highnessheal'].includes(template))continue;
   variants['custom_'+template]={template,name:'測試'+template,kind:'normal',
     ...(meta.active?{damage:1.75,mods:{dmg:.125}}:{passivePower:1.75})};
 }
 // Exercise actual equip, skill selection, rank, template talent inheritance and tooltip.
 // Each test replaces one invested node, keeping every other talent in the build.
 for(const [id,edit] of Object.entries(variants)){
  configure({...equip,$skills:{[id]:edit},$slots:{[node]:id}});
  if(!combinations)qa.nativeTower(doc,c.id,141,map).destroy();
  qa.cg(1);qa.Uu(doc);qa.sw(141);qa.re.maps.set(qa.pt.prontera.map,map);
  const active=qa.js()[0],app={stage:new qa.be,canvas:document.createElement('canvas'),screen:{width:1280,height:720}};
  const g=new qa.Is(app,qa.Oc(active),{},qa.yg(active),new Proxy({},{get:()=>()=>{}}),'prontera');
  try {
   g.endless=null;
   const def=shared.g[id];
   const legal=(!def.needsShield||g.loadout.shield)&&(!def.weapons||def.weapons.includes(g.loadout.weapon?.wtype??''));
   assert.equal(qa.coffeeEligible(g).includes(id),!!legal,job+' '+id);
   if(!legal){restricted++;continue}
   const stats=structuredClone(g.stats);
   g.loadout.applyStats(stats);
   if(fullBuilds){
     assert.deepEqual(active.equipped,fullBuilds[job].slots);
     assert.ok(Number.isFinite(stats.dex)&&stats.dex>g.stats.dex);
   }else{
     const blank=structuredClone(g.stats);
     const naked={...c,inventory:bag.inventory,equipped:{...c.equipped}};
     delete naked.equipped.armor;
     qa.yg(naked).applyStats(blank);
     close(stats.dex-blank.dex,16,job+' '+id+' gear + socket');
   }
   assert.ok(g.slots.length<g.maxSkills,job+' '+branch+' '+g.slots);
   const card=g.freshChoices().find(c=>c.id===id);
   assert.ok(card,job+' '+id);
   g.choose(card);
   assert.equal(g.skillLevel(id),1,id);
   if(def.create){
     assert.ok(Number.isFinite(g.weapons.find(w=>w.id===id).finalCooldown(g)));
     const inherited=g.loadout.mods[edit.template]?.dmg??0;
     assert.ok(g.skillMod(id).dmg>=inherited+.125-1e-8,id);
     const base=400*(1+g.weapons.find(w=>w.id===id).mod(g).dmg);
     const strike=scaled=>{
       const e=g.spawnEnemy('lunatic',1,false,{x:g.player.x+62,y:g.player.y});
       e.hp=e.maxHp=1e9;
       // No critical roll or spread. These are the real damage and log handlers.
       const logged=()=>g.dmgLog.get(id)?.get('Golpe')??0;
       const before=logged();
       g.damageEnemy(e,base,{src:id,final:true,coffeeExtra:!scaled});
       assert.ok(e.hp<e.maxHp,job+' '+id+' HP');
       return logged()-before;
     };
     const ordinary=strike(false),scaled=strike(true);
     assert.ok(ordinary>0&&Math.abs(scaled-ordinary*1.75)<=2,job+' '+id+' '+ordinary+' '+scaled);
     hits++;
   }else if(def.passive){
     const expected=structuredClone(g.stats),actual=structuredClone(g.stats);
     shared.g[edit.template].passive(expected,1.75);
     qa.coffeePassive(g,id)(actual,1);
     assert.deepEqual(actual,expected,job+' '+id);
     passives++;
   }else if(edit.template==='peco'){
     assert.ok(g.stats.ext.pecoRide>=1&&g.stats.ext.pecoTrample>=7);
   }else{
     assert.equal(edit.template,'homunculus');
     assert.ok(g.stats.ext.homunHaste>=.175&&g.weapons.some(w=>w.id==='call_homunculus'));
   }
   const tip=qa.o4(g,id);
   assert.ok(tip.includes(edit.name)&&tip.includes('1.75')&&!tip.includes('NaN'),job+' '+id);
   combinations++;
  } finally {g.destroy()}
 }
 configure({});
}
console.log({talents,levels,fields,combinations,restricted,hits,passives});
process.exit(0);
