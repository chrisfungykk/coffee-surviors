// Exercise the actual generated equipment functions, not a separate implementation.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
mkdirSync(resolve(root,'var'),{recursive:true});
const modulePath=resolve(root,'var/item-modifiers-engine.mjs');
const source=readFileSync(resolve(root,'native-engine.mjs'),'utf8')
  .replaceAll('"./client/build/','"'+pathToFileURL(resolve(root,'client/build')).href+'/');
writeFileSync(modulePath,source+'\nexport const equipmentQA={yg,kn,vb,LE,RI:OI,js:js,io:io,G5:X5,lI:hI,Ao:Ao,Lo:Lo,H5:W5,rI:uI,Eh:Lh,tg:ig,ng:cg,Fu:Uu,Wc:Jc,jw:_w};\n');
const {equipmentQA:p,preservedRules,nativeTower}=await import(pathToFileURL(modulePath));
const jobs=[...rules.J,...rules.c],definitions=Object.values(preservedRules.items);
const data=JSON.parse(readFileSync(resolve(root,'admin/item-library.json')));
const assets=resolve(root,'client/assets/maps/endless');
const map=JSON.parse(readFileSync(resolve(assets,'map.json')));
Object.assign(map,{walk:{...map.collision,mask:new Uint8Array(readFileSync(resolve(assets,map.collision.file)))},
  name:'endless',warps:map.warps??[],fires:[],lights:[],ambient:null});
const sample={...p.RI('mage',false),id:'qa',job:'mage',name:'Audit',slot:0,look:{gender:'m',hair:0,hairColor:0,cloth:0},starterGiven:true};
const game=nativeTower({'characters.v1':JSON.stringify([sample]),'account.v1':'{}'},'qa',141,map);
const empty=structuredClone(game.stats);
game.destroy();
const failures=[];
const statKeys={crit:'critChance',pierce:'pierceChance',cd:'haste',area:'areaMult',hp:'maxHp',spd:'speedMult'};
let items=0,bonuses=0,affixes=0,pairs=0,statsChecked=0,basesChecked=0,rollsChecked=0,bonusesChecked=0;
function applied(character){
  const stats=structuredClone(empty);
  p.yg(character).applyStats(stats);
  return stats;
}
function equip(def,cardId){
  const gear={...p.Eh(def.id,1),uid:'item-audit',quality:2,affixes:[],tier:2,ilvl:1,cards:[cardId??null]};
  for(const job of jobs){
    const c={...p.RI(job.id,false),id:'qa',job:job.id,starterGiven:true,inventory:[gear],
      look:{gender:def.gender??'m',hair:0,hairColor:0,cloth:0},equipped:{}};
    if(!p.Ao(c,def))continue;
    p.G5(c,gear.uid);
    if(Object.values(c.equipped).includes(gear.uid))return c;
  }
  throw Error('cannot equip '+def.id);
}
for(const card of [false,true]){
  const table=card?rules.bG:rules.bg,book=card?data.cards:data.gear;
  for(const [key,meta] of Object.entries(book)){
    for(const clone of [false,true]){
      const id=clone?80990001:Number(key),original=table[key];
      const rule={...(clone?{template:key}:{}),name:'Audit '+key,description:'測試說明',icon:'icon-'+key,tier:2};
      const set=extra=>{
        const edits={[id]:{...rule,...extra}};
        rules.coffeeSetItems(card?{}:edits,card?edits:{});
      };
      try{
        set({});
        const def=table[id];
        assert.equal((card?rules.c$:rules.d0)(id),rule.name);
        assert.equal((card?rules.cZ:rules.c_)(id),rule.icon);
        assert.equal(def.bonuses.at(-1).text(1),rule.description);
        const slot=({accessory:'acc',headgear:'head_top'})[def.compound]??def.compound;
        const char=card?equip(definitions.find(d=>!d.starter&&d.slot===slot),id):equip(def);
        const before=applied(char);
        for(const v of [-10000,0,.12345,10000000]){
          set({stats:Object.fromEntries(data.affixes.map(stat=>[stat,v]))});
          const actual=applied(char);
          for(const stat of data.affixes){
            const key=statKeys[stat]??stat,delta=actual[key]-before[key];
            assert.ok(Math.abs(delta-v)<1e-7,stat+' '+delta+' vs '+v);
            statsChecked++;
          }
        }
        for(const stat of data.affixes){
          set({stats:{[stat]:1}});
          const key=statKeys[stat]??stat,actual=applied(char);
          assert.ok(Math.abs(actual[key]-before[key]-1)<1e-8,stat);
          affixes++;
        }
        for(const [index,bonus] of meta.bonuses.entries()){
          if(!bonus.value)continue;
          set({bonuses:{[index]:0}});
          const off=applied(char);
          set({bonuses:{[index]:bonus.value*2}});
          assert.notDeepEqual(applied(char),off,'bonus '+index);
          const expected=structuredClone(empty),edited=structuredClone(empty);
          original.bonuses[index].apply(expected,2);
          table[id].bonuses[index].apply(edited,1);
          assert.deepEqual(edited,expected);
          assert.equal(table[id].bonuses[index].text(1),original.bonuses[index].text(2));
          for(const v of bonus.integer?[1,9,100]:[-10000,.12345,10000000]){
            set({bonuses:{[index]:v}});
            const originalBonus=original.bonuses[index],newBonus=table[id].bonuses[index];
            const reference=structuredClone(empty),out=structuredClone(empty);
            originalBonus.apply(reference,v/bonus.value);newBonus.apply(out,1);
            const primary=['str','agi','vit','int','dex','luk'][originalBonus.group.id-35];
            if(primary&&!Number.isInteger(v)){
              reference[primary]=empty[primary]+v;
              assert.ok(newBonus.text(1).replace(',','.').includes(String(Math.round(v*100)/100)));
            }
            if(originalBonus.group.id===42&&v>1)assert.ok(newBonus.text(1).includes(String(v)));
            assert.deepEqual(reference,out);
            assert.ok(!/NaN|Infinity/.test(newBonus.text(1)));
            bonusesChecked++;
          }
          bonuses++;
        }
        if(card){
          assert.equal(def.tier,2);
          set({variants:{4001:1,4002:1}});
          assert.equal(rules.coffeeDropCard(id,()=>0),4001);
          assert.equal(rules.coffeeDropCard(id,()=>.99),4002);
        }else{
          for(const v of [0,.6789,10000000]){
            set({base:{atk:v,matk:v,def:v}});
            assert.deepEqual(p.kn(char.inventory[0]),{atk:Math.round(v),matk:Math.round(v),def:Math.round(v*10)/10});
            basesChecked+=3;
          }
          const base={atk:66,matk:78,def:4.5};
          set({base});
          assert.deepEqual(p.kn(char.inventory[0]),base);
          const after=applied(char);
          set({base:{atk:0,matk:0,def:0}});
          const cleared=applied(char);
          for(const field of Object.keys(base))assert.equal(after[field]-cleared[field],base[field]);
          for(let grade=0;grade<data.qualities.length;grade++){
            for(const [min,max] of [[.00005,.00009],[.1234,.1248],[100000,100000],[0,0]]){
              const pool=Object.fromEntries(data.affixes.map(s=>[s,{min,max,weight:.001}]));
              set({affixes:{[grade]:{count:data.affixes.length,pool}}});
              const rolls=rules.cv(grade,2,id);
              assert.equal(new Set(rolls.map(r=>r.stat)).size,data.affixes.length);
              for(const r of rolls){assert.ok(r.value>=min&&r.value<=max);rollsChecked++}
            }
            const pool={str:{min:2,max:8,weight:1},dex:{min:4,max:9,weight:2}};
            set({weights:data.qualities.map((_,i)=>Number(i===grade)),affixes:{[grade]:{count:2,pool}}});
            assert.equal(rules.coffeeDropGrade(id,0,0,false,false),grade);
            const draws=rules.cv(grade,2,id);
            assert.equal(new Set(draws.map(a=>a.stat)).size,2);
            for(const a of draws)assert.ok(a.value>=pool[a.stat].min&&a.value<=pool[a.stat].max);
          }
          assert.deepEqual(rules.bm(id,2),rules.bm(Number(key),2));
        }
        set({disabled:true});
        assert.equal(card?rules.coffeeDropCard(id):rules.coffeeDropGrade(id,1,0,false,false),null);
        assert.deepEqual(applied(char),before);
        items++;
      }catch(e){failures.push([key,clone,e.message.slice(0,80)])}
      finally{rules.coffeeSetItems();assert.equal(table[key],original);if(clone)assert.equal(table[id],undefined)}
    }
  }
}
// Every job × compatible equipment × matching card, with both custom IDs.
const gearEdits={},cardEdits={};
for(const [id] of Object.entries(data.gear))gearEdits[80000000+Number(id)]={template:id,stats:{dex:7}};
for(const [id] of Object.entries(data.cards))cardEdits[90000000+Number(id)]={template:id,stats:{dex:9}};
rules.coffeeSetItems(gearEdits,cardEdits);
for(const job of jobs){
  for(const base of definitions){
    const id=80000000+base.id,def=rules.bg[id];
    const c={...p.RI(job.id,false),id:'qa',job:job.id,starterGiven:true,
      look:{gender:def.gender??'m',hair:0,hairColor:0,cloth:0},equipped:{},cards:{}};
    if(!p.Ao(c,def)||!p.tg(id,4))continue;
    const gear={...p.Eh(id,p.tg(id,4)),uid:'pair',quality:4,affixes:[],tier:2,ilvl:1};
    c.inventory=[gear];p.G5(c,gear.uid);
    assert.ok(Object.values(c.equipped).includes(gear.uid));
    const before=applied(c);
    for(const key of Object.keys(cardEdits)){
      const card=rules.bG[key];
      if(card.compound!==p.LE(def.slot))continue;
      c.cards[key]=1;
      p.vb(c,gear.uid,0,Number(key));
      assert.equal(gear.cards[0],Number(key));
      const expected=structuredClone(before);
      for(const b of rules.bG[cardEdits[key].template].bonuses)b.apply(expected,1);
      expected.dex+=9;
      assert.deepEqual(applied(c),expected,job.id+' '+id+' '+key);
      gear.cards[0]=null;pairs++;
    }
  }
}
rules.coffeeSetItems();
assert.ok(pairs>0);
console.log(JSON.stringify({items,bonuses,affixes,pairs,statsChecked,basesChecked,rollsChecked,bonusesChecked,errors:failures.length,examples:failures.slice(0,8)}));
process.exit(failures.length?1:0);
