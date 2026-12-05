import '../scripts/native-host.mjs';
import {strict as assert} from 'node:assert';
import {mkdirSync,readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {configureTalents,nativeTower} from '../native-engine.mjs';
const character={id:'skill-qa',name:'TalentQA',job:'mage',level:40,jobLevel:40,jobExp:0,exp:0,slot:0,starterGiven:true,equipped:{shield:'shield-qa'},look:{gender:'m',hair:0,hairColor:0,cloth:0}};
const doc=talents=>({'characters.v1':JSON.stringify([{...character,talents}]),'account.v1':JSON.stringify({inventory:[{itemId:2101,uid:'shield-qa',quality:0,affixes:[],ilvl:1,tier:1,refine:0,cards:[]}],cards:{},materials:{},unlocks:[],kafra:0})});
const gameAssets=process.env.COFFEE_TEST_ASSETS || fileURLToPath(new URL('../client/assets/',import.meta.url));
const mapPath=path.join(gameAssets,'maps','endless');
const meta=JSON.parse(readFileSync(path.join(mapPath,'map.json')));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(path.join(mapPath,meta.collision.file)))},warps:meta.warps??[],fires:[],lights:[],name:'endless',ambient:null};
const slot='mage.1.coldbolt_bolts',id='custom_combat';
const manifest=JSON.parse(readFileSync(path.join(gameAssets,'manifest.json')));
const effects={strs:{},fxTextures:Object.keys(manifest.fxTextures)};
for(const [key,file] of Object.entries(manifest.str))effects.strs[key]=JSON.parse(readFileSync(path.join(gameAssets,file)));
const book=JSON.parse(readFileSync('admin/skill-library.json','utf8')),sheets={};
for(const [key,file] of Object.entries(manifest.sprites))sheets[key]=JSON.parse(readFileSync(path.join(gameAssets,file)));
nativeTower(doc({}),character.id,141,map,1,{},effects).destroy();
const growth=process.argv.includes('--growth');
function run(rule,opts,kind){
  // Cosmetic projectile scheduling uses Math.random outside the replay RNG.
  let random=opts.seed??141;
  Math.random=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296);
  const template=opts.template??'basic_hit';
  const melee=template==='holy_smite';
  const slot=melee?'acolyte.0.angelus':'mage.1.coldbolt_bolts';
  const save=doc({[slot]:growth?5:1});
  if(melee){
   const c=JSON.parse(save['characters.v1'])[0],a=JSON.parse(save['account.v1']);
   c.job='acolyte';c.equipped.weapon='mace';a.inventory.push({...a.inventory[0],uid:'mace',itemId:1501});
   save['characters.v1']=JSON.stringify([c]);save['account.v1']=JSON.stringify(a);
  }
  const native=process.argv[3]==='native'&&template!=='basic_hit';
  const id=native?template:'custom_combat';
  const entry=native&&kind==='deity'?'coffee_deity_'+id:id;
  let layout={};
  if(growth){
    const per=Object.fromEntries(Object.entries(rule.mods??{}).map(([k,v])=>[k,['count','targets','bolts'].includes(k)?v:v/5]));
    layout[slot]={row:0,col:3,growth:{maxRank:5,per}};
    const {mods,...rest}=rule;rule=rest;
  }
  configureTalents({$layout:layout,$monsters:{lunatic:{stats:{speed:1}},zombie:{stats:{speed:1}}},$skills:{[entry]:{name:'Combat',template,kind,...rule}},$slots:{[slot]:entry}});
  const g=nativeTower(save,character.id,opts.seed??141,map,1,sheets);
  try{
    g.endless=null;
    g.spawnHold=true;g.closeAt=1000;
    if(opts.fountain)g.stats.ext.fountain=1;g.zeny=100;g.hp=g.stats.maxHp*(template==='enlarge_weight'?.15:.45);
    if(kind==='normal'){
      const choice=g.freshChoices().find(c=>c.id===id);
      if(choice)g.choose(choice);
      else if(native&&!g.weapons.some(w=>w.id===id))g.addWeapon(id);
    }
    else {g.level=10;g.setSkillDeity(entry)}
    const w=g.weapons.find(w=>w.id===id);
    if(opts.project){
      const mod=g.skillMod(id),cooldown=w.finalCooldown(g);
      assert.ok(Number.isFinite(cooldown)&&cooldown>=0,template+' cooldown '+cooldown);
      return {mod,cd:w.cdBase,cast:w.castTime};
    }
    if(opts.fountain)g.stats.ext.fountain=1;
    // Isolate the selected skill from auto-attacks. Use the real cast clock and hit pipeline.
    for(const other of g.weapons)if(other!==w)other.timer=600;
    const enemies=(opts.positions??[[55,0],[105,0],[155,0]]).map(([x,y])=>{
      const e=g.spawnEnemy(opts.mob??'lunatic',1,false,{x:g.player.x+x,y:g.player.y+y});
      e.hp=e.maxHp=opts.hp??1e6;
      if(opts.prepare&&!(x===18&&opts.prepare.freeze))g.applyStatus(e,opts.prepare);
      return e;
    });
    g.rebuildGrid();
    let first=null,hits=0,knock=0,pulse=null;
    const original=g.damageEnemy;
    g.damageEnemy=function(e,t,s){
      const hp=e.hp;
      original.call(this,e,t,s);
      if(s.src===id&&e.hp<hp){
        first??=g.time;
        if(s.part==='脈衝')pulse??=g.time;
        hits++;
        knock=Math.max(knock,Math.hypot(e.kx,e.ky));
      }
    };
    let repeats=0;
    for(let i=0;i<(opts.frames??70);i++){g.tick(1/60);if(w.echo)repeats++}
    const e=enemies[0],poison=e.poisons.values().next().value;
    return {summons:g.fx.filter(v=>v.anchor?.alive).length,casts:w.casts,cd:w.cdTotal,first,hits,knock,pulse,damage:e.maxHp-e.hp,other:enemies[1]?enemies[1].maxHp-enemies[1].hp:0,
      bleed:e.bleedDps,burn:e.burnUntil,blind:e.blindUntil,slow:e.slowUntil,stun:e.stunUntil,freeze:e.freezeUntil,
      nova:enemies[1]?.freezeUntil,mark:e.markSum(g.time),markTime:e.markUntil,weak:e.weak,weakenTime:e.weakUntil,
      poison:poison?.dps??0,poisonTime:e.poisonUntil,ward:g.buffValue('soulWard'),zeny:g.zeny,zenyMark:e.zenyMarkUntil,
      buff:Math.max(0,...[...g.buffs.values()].map(b=>b.total)),angle:w.angle,
      timers:Object.entries(g).flatMap(([key,v])=>Array.isArray(v)&&!['enemies','weapons','effects','numbers','fx'].includes(key)?v.slice(0,30).flatMap(x=>x&&typeof x==='object'?['until','life','left','radius','r','duration','expires'].map(k=>Number.isFinite(x[k])?x[k]:null).filter(k=>k!=null):[]):[]),
      schedule:g.scheduled.map(task=>task.t), zones:w.zones?.map(z=>z.until??z.end), repeats,
      x:e.x,reach:typeof w.reach==='function'?w.reach(g):undefined,damageAll:enemies.map(x=>[x.maxHp-x.hp,x.bleedDps,x.burnUntil,x.blindUntil,x.stunUntil,x.slowUntil,x.freezeUntil,x.markUntil,x.weakUntil,x.poisonUntil,x.zenyMarkUntil,x.x]),hp:g.hp,active:w.activeLeft};
  }finally{g.destroy()}
}
const cases=[];
function check(key,value,metric,opts={},base={},direction=1){
  const [group,field]=key.split('.');
  const changed=field?{...base,[group]:{...base[group],[field]:value}}:{...base,[key]:value};
  cases.push({key,base,changed,opts,metric});
}
const bolt={template:'coldbolt',frames:240},sword={template:'bash'};
check('damage',2,'damage');
check('cooldown',.2,'casts');
check('castTime',.4,'first');
check('bounces',2,'hits');
check('pulses',1,'hits');
check('radius',200,'hits',{}, {radius:1,bounces:2});
check('interval',.5,'pulse',{}, {interval:.1,pulses:1});
check('trigger','hit','pulse',bolt,{trigger:'cast',pulses:1,interval:.1});
check('mods.dmg',1,'damage');
check('mods.cd',1,'cd',{}, {},-1);
check('mods.cast',1,'first',bolt,{castTime:1.2},-1);
check('mods.double',1,'hits');
check('mods.targets',2,'hits');
check('mods.count',1,'hits',bolt);
check('mods.bolts',2,'hits',bolt);
check('mods.reach',5,'hits',{positions:[[420,0]]});
check('mods.cone',.5,'other',sword);
check('mods.splash',.5,'other',sword,{mods:{splashR:5}});
check('mods.splashR',5,'other',sword,{mods:{splash:.5}});
for(const key of ['area','areaRun'])check('mods.'+key,2,'other',{...sword,positions:[[55,0],[145,0]]},{mods:{splash:.5,splashR:1}});
check('mods.duration',1,'buff',{template:'concentration'});
check('mods.speed',1,'first',{template:'shuriken',positions:[[260,0]]},{},-1);
check('mods.pierce',3,'hits',{template:'shuriken',positions:Array.from({length:10},(_,i)=>[55+45*i,0])});
for(const [field,value,metric] of [
  ['bleed',.5,'bleed'],['burn',.5,'burn'],['blind',2,'blind'],['slow',2,'slow'],['knock',30,'knock'],
  ['freeze',2,'freeze'],['freezeNova',4,'nova'],['stun',2,'stun'],['mark',.52,'mark'],
  ['weaken',.4,'weak'],['poison',5,'poison'],['soulSplit',.5,'other'],['zenyMark',3,'zenyMark']
])check('hit.'+field,value,metric);
for(const [field,value,metric,hit] of [
  ['critBonus',1,'damage',{critBonus:0}],['critDmg',1,'damage',{critBonus:1}],
  ['freezeChance',1,'freeze',{freeze:2,freezeChance:0}],['stunChance',1,'stun',{stun:2,stunChance:0}],
  ['markTime',8,'markTime',{mark:.2}],['weakenTime',9,'weakenTime',{weaken:.2}],
  ['poisonMult',1,'poison',{poison:5}],['poisonTime',3,'poisonTime',{poison:5}]
])check('hit.'+field,value,metric,{}, {hit});
check('hit.frozenBonus',1,'damage',{prepare:{freeze:5}});
check('hit.undeadMult',2,'damage',{mob:'zombie'});
check('hit.soulWard',.1,'ward',{hp:1});
check('hit.zenyVuln',1,'damage',{prepare:{zenyMark:5}},{hit:{zenyVuln:0}});
check('hit.zenyBonus',1,'damage',{prepare:{zenyMark:5}},{hit:{zenyVuln:1}});
check('hit.zenyCost',5,'zeny',{template:'mammonite'},{},-1);
check('hit.drag',1,'x',{template:'shuriken'});

// Each pair differs in one operator value. Repeat with another battlefield
// for range, low-probability states, summons, counters and conditional procs.
const kind=process.argv[2]??'normal',origin=process.argv[3]??'custom';
assert.ok(['normal','deity'].includes(kind)&&['custom','native'].includes(origin));
assert.equal(cases.length,52);
mkdirSync('var',{recursive:true});
if(process.argv[4]==='--bounds'){
 let projections=0,values=0;
 for(const [template,meta] of Object.entries({basic_hit:{active:true,mods:['cd','dmg','cast','double','reach','targets']},...book.skills})){
   if(!meta.active||origin==='native'&&template==='basic_hit')continue;
   const opts={template,project:true},before=run({},opts,kind);
   for(const t of [0,.12345,1]){
     const rule={cooldown:.05+(600-.05)*t,mods:{},hit:{}};
     if(meta.mods.includes('cast'))rule.castTime=60*t;
     for(const k of meta.mods)rule.mods[k]=['count','bolts','targets'].includes(k)?Math.round(100*t):1000*t;
     for(const k of book.hit){
       if(k==='drag'&&!meta.projectile||k==='zenyCost'&&template!=='mammonite')continue;
       rule.hit[k]=k==='zenyVuln'?Math.round(t):k==='zenyCost'?Math.round(1000*t):['stunChance','freezeChance'].includes(k)?t:1000*t;
     }
     const after=run(rule,opts,kind);
     const check=(a,b,key)=>{assert.ok(Math.abs(a-b)<1e-7,template+' '+key+' '+a+' vs '+b);values++};
     check(after.cd,rule.cooldown,'cooldown');
     if(rule.castTime!=null)check(after.cast,rule.castTime,'cast');
     for(const [k,v] of Object.entries(rule.hit))check(after.mod.hit[k],v,'hit.'+k);
     for(const [k,v] of Object.entries(rule.mods))check(after.mod[k],(before.mod[k]??0)+v+(k==='area'?(rule.mods.areaRun??0):0),'mods.'+k);
     projections++;
   }
 }
 console.log({origin,kind,projections,values});
 process.exit(0);
}
const file='var/skill-effects-'+origin+'-'+kind+(growth?'-growth':process.argv[4]?'-focus':'')+'.jsonl';
writeFileSync(file,'');
let passed=0,unsupported=0,errors=0;
for(const [template,meta] of Object.entries({basic_hit:{active:true,mods:['cd','dmg','cast','double','reach','targets']},...book.skills})){
 if(!meta.active||process.argv[4]&&process.argv[4]!=='--growth'&&!process.argv[4].split(',').includes(template))continue;
 if(origin==='native'&&template==='basic_hit')continue;
 const cached=new Map(),results={};
 const utility=meta.type==='buff'||['provoke','frost_diver','detecting','sandman','lullaby','lokis_veil','divest_weapon','venom_dust'].includes(template);
 for(const {key,base,changed,opts} of cases){
  if(growth&&!key.startsWith('mods.'))continue;
  if(key.startsWith('mods.')&&!meta.mods.includes(key.slice(5))||key==='hit.drag'&&!meta.projectile||
     key==='hit.zenyCost'&&template!=='mammonite'||key==='castTime'&&!meta.mods.includes('cast')){
    unsupported++;continue;
  }
  for(const seed of [141,12,31,528,71]){
   let positions=structuredClone(opts.positions??[[55,0],[95,0],[145,0],[0,80],[0,-165],[230,40]]);
   const extra=utility?{damage:1.2}:{};
   let seconds=template==='call_spirits'?15:5;
   if(seed!==141){
    seconds=seed===31?16:seed===71?25:4;
    positions=Array.from({length:16},(_,i)=>[45+42*i,(i%2)*37]);
    if(key==='mods.reach')positions.splice(0,seed===12?3:seed===31?6:seed===528?11:14);
    if(key==='hit.knock')extra.hit={stun:0,freeze:0,freezeChance:0,drag:0};
    if(key==='hit.drag')extra.hit={knock:0};
    if(template==='frost_diver')extra.levels={'1':{'cfg.dmg':28}};
    if(template==='abracadabra')extra.cooldown=.8;
    if(['call_homunculus','summon_flora'].includes(template)){
      extra.cooldown=50;
      if(key.startsWith('mods.area'))positions=[[270,0]];
      if(key==='mods.duration')seconds=22;
    }
    if(template==='heal'&&key==='mods.count')positions=[[195,0],[-195,0],[0,275],[0,-275]];
    if(key==='bounces'||key==='pulses')extra.radius=350;
    if(key==='trigger'){
      if(utility&&seed===12)delete extra.damage;
      if(meta.mods.includes('targets'))extra.mods={targets:2};
    }
   }
   if(template==='auto_counter'||template==='counter_kick')positions[0]=[18,0];
   const options={...opts,template,seed,positions,fountain:template==='heal'&&key==='mods.count',
     frames:Math.ceil(60*(seconds+(meta.rows?.[0]?.castTime??0)))};
   if(opts.prepare)options.prepare=Object.fromEntries(Object.keys(opts.prepare).map(k=>[k,45]));
   const trial=v=>{
    const combined={...extra,...v,hit:{...extra.hit,...v.hit}};
    if(seed===528&&key==='hit.knock')combined.hit.knock=v.hit?.knock?600:0;
    if(seed===528&&['hit.freeze','hit.stun','hit.blind'].includes(key))combined.hit[key.slice(4)]=v.hit?.[key.slice(4)]?25:0;
    const signature=JSON.stringify([options,combined]);
    if(!cached.has(signature)){
      const value=run(combined,options,kind);
      assert.deepEqual(run(combined,options,kind),value,template+' '+key+' unstable');
      for(const [field,v] of Object.entries(value))if(typeof v==='number')assert.ok(Number.isFinite(v),template+' '+key+' '+field);
      cached.set(signature,value);
    }
    return cached.get(signature);
   };
   const before=trial(base),after=trial(changed);
   const field=Object.keys(before).find(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
   if(field){results[key]={seed,field,before:before[field],after:after[field]};passed++;break}
  }
  if(!results[key]){errors++;console.log('NO EFFECT',origin,kind,template,key)}
 }
 appendFileSync(file,JSON.stringify({template,results})+'\n');
}
console.log({origin,kind,passed,unsupported,errors});
process.exit(errors?1:0);
