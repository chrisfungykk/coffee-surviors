import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
const json=file=>JSON.parse(read(file));
const code=read('native-engine.mjs','utf8').replaceAll('"./client/build/','"../client/build/');
writeFileSync('var/loadout-engine.mjs',code+'\nexport {ua,ig,ub,na,fw,LE,Vo,zo,X5,vb,yg,Ao,Jc,Uu,js,io,cg,ed,Ri,hl,LM,o4};');
const q=await import('../var/loadout-engine.mjs');
const builds=json('var/gameplay-builds.json'),items=json('admin/item-library.json');
const dir='client/assets/maps/endless/',map=json(dir+'map.json');
Object.assign(map,{name:'endless',walk:{...map.collision,mask:new Uint8Array(read(dir+map.collision.file))},warps:map.warps??[],fires:[],lights:[],ambient:null});
shared.s({lang:'zh-TW'});
const cards=Object.values(shared.bG),equipment=Object.values(shared.bg);
const seen=new Set(),seenCards=new Set(),slotCounts=new Set(),samples={};
const totals={builds:0,gear:0,sockets:0,jewels:0,reloads:0,casts:0};
const counts={};
function pick(pool,group){
  // Prefer the least used legal definition for this slot.
  const count=d=>counts[group+d.id]??0;
  const selected=pool.reduce((x,y)=>count(y)<count(x)?y:x);
  counts[group+selected.id]=count(selected)+1;
  return selected;
}
for(const {job,branch,after} of builds)for(const gender of ['m','f'])for(let quality=0;quality<6;quality++){
 q.configureTalents({});
 const c=JSON.parse(after['characters.v1'])[0],bag=JSON.parse(after['account.v1']);
 c.look.gender=gender;c.look.hair=1;c.equipped={};bag.inventory=[];bag.cards={};
 let two=false;
 const settings={$gear:{},$cards:{}},slots={};
 const ordered=q.ua.slice().sort((a,b)=>Number(b.id==='weapon')-Number(a.id==='weapon'));
 for(const {id:slot,gear:type} of ordered){
   if(two&&slot==='shield')continue;
   const pool=equipment.filter(d=>d.slot===type&&q.Ao(c,d));
   if(!pool.length)continue;
   const def=pick(pool,'gear');
   if(slot==='weapon')two=q.Vo(def);
   const id=80000000+def.id,tier=quality%3+1,refine=[0,1,4,7,9,10][quality];
   seen.add(def.id);
   settings.$gear[id]={template:String(def.id),name:'配裝'+def.id,base:{atk:17,matk:29,def:3.4},stats:{dex:2.125,crit:.0125}};
   const inst={itemId:id,uid:'slot-'+slot,quality,refine,tier,ilvl:99,cards:[],affixes:[{stat:'int',value:3},{stat:'area',value:.04}]};
   for(let i=0;i<q.ig(def.id,quality);i++){
      const card=pick(cards.filter(d=>d.compound===q.LE(def.slot)),'card');
      const key=90000000+card.id;
      settings.$cards[key]={template:String(card.id),name:'插卡'+card.id,stats:{dex:3.125,hp:5.25}};
      seenCards.add(card.id);inst.cards.push(key);totals.sockets++;
   }
   if(q.ub(tier,quality)){
     inst.jewels=[];
     for(let i=0;i<q.ub(tier,quality);i++){
       const color=['g','o','b'][(totals.jewels+i)%3];
       const jewel=[color,q.fw[color][totals.jewels%q.fw[color].length],totals.jewels%5].join('.');
       assert.ok(q.na(jewel));inst.jewels.push(jewel);totals.jewels++;
     }
   }
   totals.gear++;
   slots[slot]=inst.uid;bag.inventory.push(inst);
 }
 q.configureTalents(settings);
 const doc={...after,'characters.v1':JSON.stringify([c]),'account.v1':JSON.stringify(bag)};
 q.cg(1);q.Uu(doc);
 const active=q.js()[0];
 for(const [slot,uid] of Object.entries(slots))q.X5(active,uid,slot);
 assert.deepEqual(active.equipped,slots);
 assert.equal(q.zo(active).length,bag.inventory.length);slotCounts.add(bag.inventory.length);
 q.io(active);
 const saved=q.Jc();
 q.nativeTransaction(doc,{op:'secondJobsValidate',next:saved});
 const multiplier=[.125,.875,1,1.375,2.125,3.75][quality];
 settings.$skills={custom_full:{kind:'normal',template:'basic_hit',name:'全套技能',damage:multiplier,
   cooldown:.275,mods:{dmg:.375,targets:1},hit:{mark:.25,markTime:2}}};
 q.configureTalents(settings);
 const game=q.nativeTower(saved,c.id,141,map);
 const stats=structuredClone(game.stats);
 const before=q.zo(active).map(({inst})=>[inst.uid,inst.cards,inst.jewels,Array.from(q.LM(inst),([k,x])=>[k,x.v])]);
 game.destroy();
 const normalized=q.nativeTransaction(saved,{op:'normalizeLoad'}).doc??saved;
 const again=q.nativeTower(normalized,c.id,141,map);
 const loaded=q.js()[0];
 assert.deepEqual(again.stats,stats);
 assert.deepEqual(q.zo(loaded).map(({inst})=>[inst.uid,inst.cards,inst.jewels,Array.from(q.LM(inst),([k,x])=>[k,x.v])]),before);
 assert.deepEqual(loaded.equipped,slots);
 assert.ok(Number.isFinite(q.hl(loaded)));
 for(const [k,v] of Object.entries(stats))if(typeof v==='number')assert.ok(Number.isFinite(v),k);
 const projection=()=>{const target=structuredClone(stats);q.yg(loaded).applyStats(target);return target};
 const edited=projection();
 const neutral=structuredClone(settings);
 for(const rule of [...Object.values(neutral.$gear),...Object.values(neutral.$cards)])delete rule.stats;
 // Exercise a real targeted cast under the loaded build, with combat hooks and native logging.
 again.addWeapon('custom_full',false);
 const w=again.weapons.find(w=>w.id==='custom_full');
 const enemy=again.spawnEnemy('lunatic',1,false,{x:again.player.x+45,y:again.player.y});
 enemy.hp=enemy.maxHp=1e9;
 assert.ok(w.fire(again,{e:enemy,all:[enemy]}));
 const logged=[...again.dmgLog.get("custom_full").values()].reduce((a,b)=>a+b,0);
 assert.ok(Number.isFinite(logged)&&logged>0&&enemy.hp<enemy.maxHp,job+' full cast');
 const tip=q.o4(again,w.id);
 assert.ok(tip.includes('全套技能')&&tip.includes(String(multiplier))&&!tip.includes('NaN'),job+' tooltip');
 totals.casts++;
 again.destroy();
 q.configureTalents(neutral);
 const unedited=projection();
 let delta=0;
 for(const {inst} of q.zo(loaded)){
   delta+=inst.cards.length*3.125;
   const contribution=structuredClone(stats);
   shared.coffeeCreatureBonuses({bonuses:[]},{stats:{dex:2.125}})[0].apply(contribution,q.ed(inst.refine));
   delta+=contribution.dex-stats.dex;
 }
 assert.ok(Math.abs(edited.dex-unedited.dex-delta)<1e-8,job+' '+quality+' '+(edited.dex-unedited.dex)+' vs '+delta);
 totals.builds++;totals.reloads++;
 if(branch===0&&gender==='m'&&quality===5){
   q.configureTalents(settings);
   samples[job]={doc:saved,settings,score:Math.round(q.hl(loaded)),slots};
 }
}
writeFileSync('var/full-build-party.json',JSON.stringify(samples));
console.log({...totals,slots:[...slotCounts],equipment:seen.size,cards:seenCards.size});
assert.equal(seen.size,equipment.length);assert.equal(seenCards.size,cards.length);
process.exit(0);
