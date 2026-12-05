import './native-host.mjs';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {configureTalents,nativeTower} from '../native-engine.mjs';
const character={id:'skill-qa',name:'TalentQA',job:'mage',level:40,jobLevel:40,jobExp:0,exp:0,slot:0,equipped:{},look:{gender:'m',hair:0,hairColor:0,cloth:0}};
const doc=talents=>({'characters.v1':JSON.stringify([{...character,talents}]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0})});
const gameAssets=process.env.COFFEE_TEST_ASSETS || fileURLToPath(new URL('../client/assets/',import.meta.url));
const mapPath=path.join(gameAssets,'maps','endless');
const meta=JSON.parse(readFileSync(path.join(mapPath,'map.json')));
const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(readFileSync(path.join(mapPath,meta.collision.file)))},warps:meta.warps??[],fires:[],lights:[],name:'endless',ambient:null};
const slot='mage.1.coldbolt_bolts',id='custom_combat';
const manifest=JSON.parse(readFileSync(path.join(gameAssets,'manifest.json')));
const effects={strs:{},fxTextures:Object.keys(manifest.fxTextures)};
for(const [key,file] of Object.entries(manifest.str))effects.strs[key]=JSON.parse(readFileSync(path.join(gameAssets,file)));
nativeTower(doc({}),character.id,141,map,1,{},effects).destroy();
function run(rule,opts,kind,per,rank=1){
  const template=opts.template??'basic_hit';
  configureTalents({$skills:{[id]:{name:'Combat',template,kind,...rule}},$slots:{[slot]:id},$layout:per?{[slot]:{row:0,col:3,growth:{maxRank:5,per}}}:{}});
  const g=nativeTower(doc({[slot]:rank}),character.id,141,map);
  try{
    g.endless=null;
    g.spawnHold=true;
    g.zeny=100;
    if(kind==='normal')g.choose(g.freshChoices().find(c=>c.id===id));
    else {g.level=10;g.setSkillDeity(id)}
    const w=g.weapons.find(w=>w.id===id);
    // Isolate the selected skill from auto-attacks. Use the real cast clock and hit pipeline.
    for(const other of g.weapons)if(other!==w)other.timer=600;
    const enemies=(opts.positions??[[55,0],[105,0],[155,0]]).map(([x,y])=>{
      const e=g.spawnEnemy(opts.mob??'lunatic',1,false,{x:g.player.x+x,y:g.player.y+y});
      e.hp=e.maxHp=opts.hp??1e6;
      if(opts.prepare)g.applyStatus(e,opts.prepare);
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
    for(let i=0;i<(opts.frames??70);i++)g.tick(1/60);
    const e=enemies[0],poison=e.poisons.values().next().value;
    return {casts:w.casts,cd:w.cdTotal,first,hits,knock,pulse,damage:e.maxHp-e.hp,other:enemies[1]?.maxHp-enemies[1]?.hp,
      bleed:e.bleedDps,burn:e.burnUntil,blind:e.blindUntil,slow:e.slowUntil,stun:e.stunUntil,freeze:e.freezeUntil,
      nova:enemies[1]?.freezeUntil,mark:e.markSum(g.time),markTime:e.markUntil,weak:e.weak,weakenTime:e.weakUntil,
      poison:poison?.dps??0,poisonTime:e.poisonUntil,ward:g.buffValue('soulWard'),zeny:g.zeny,zenyMark:e.zenyMarkUntil,
      buff:Math.max(0,...[...g.buffs.values()].map(b=>b.total)),x:e.x};
  }finally{g.destroy()}
}
const checked=new Set(),failures=[];
function check(key,value,metric,opts={},base={},direction=1){
  const [group,field]=key.split('.');
  const changed=field?{...base,[group]:{...base[group],[field]:value}}:{...base,[key]:value};
  try{
    for(const kind of ['normal','deity']){
      const before=run(base,opts,kind)[metric],after=run(changed,opts,kind)[metric];
      assert.ok(Number.isFinite(before)&&Number.isFinite(after)&&direction*(after-before)>0,
        kind+' '+metric+' '+before+' -> '+after);
      if(group==='mods'){
        const rank=['targets','bolts','count'].includes(field)?1:5;
        const grown=run(base,opts,kind,{[field]:value/rank},rank)[metric];
        assert.ok(Math.abs(grown-after)<1e-8,kind+' rank bonus '+field+' '+grown+' vs '+after);
      }
      console.log(key,kind,opts.template??'basic_hit',metric,before,'->',after);
    }
    checked.add(key);
  }catch(error){failures.push(key+': '+error.message)}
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
check('mods.cast',1,'first',bolt,{},-1);
check('mods.double',1,'hits');
check('mods.targets',2,'hits');
check('mods.count',1,'hits',bolt);
check('mods.bolts',2,'hits',bolt);
check('mods.reach',1,'hits',{positions:[[700,0]]});
check('mods.cone',.5,'other',sword);
check('mods.splash',.5,'other',sword,{mods:{splashR:5}});
check('mods.splashR',5,'other',sword,{mods:{splash:.5}});
for(const key of ['area','areaRun'])check('mods.'+key,2,'other',{...sword,positions:[[55,0],[145,0]]},{mods:{splash:.5,splashR:1}});
check('mods.duration',1,'buff',{template:'concentration'});
check('mods.speed',1,'first',{template:'shuriken',positions:[[260,0]]},{},-1);
check('mods.pierce',3,'hits',{template:'shuriken',positions:Array.from({length:10},(_,i)=>[55+45*i,0])});
for(const [field,value,metric] of [
  ['bleed',.5,'bleed'],['burn',.5,'burn'],['blind',2,'blind'],['slow',2,'slow'],['knock',30,'knock'],
  ['freeze',2,'freeze'],['freezeNova',4,'nova'],['stun',2,'stun'],['mark',.2,'mark'],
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
check('hit.zenyVuln',1,'damage',{prepare:{zenyMark:5}});
check('hit.zenyBonus',1,'damage',{prepare:{zenyMark:5}},{hit:{zenyVuln:1}});
check('hit.zenyCost',5,'zeny',{template:'mammonite'},{},-1);
check('hit.drag',1,'x',{template:'shuriken'});
console.log(checked.size+'/52',failures);
const catalog=JSON.parse(readFileSync(new URL('../admin/skill-library.json',import.meta.url)));
const expected=['damage','cooldown','castTime','bounces','pulses','radius','interval','trigger',
  ...catalog.mods.map(k=>'mods.'+k),...catalog.hit.map(k=>'hit.'+k)];
assert.deepEqual(checked,new Set(expected));
for(const rank of [1,5]){
  configureTalents({$skills:{[id]:{name:'Passive',kind:'normal',template:'energy_coat'}},
    $slots:{[slot]:id},$layout:{[slot]:{row:0,col:3,growth:{maxRank:5,per:{passivePower:.04,critChance:.01}}}}});
  const blank=nativeTower(doc({}),character.id,141,map);
  const baseCrit=blank.stats.critChance;blank.destroy();
  const g=nativeTower(doc({[slot]:rank}),character.id,141,map);
  const before=g.stats.damageReduction;
  g.choose(g.freshChoices().find(c=>c.id===id));
  assert.ok(Math.abs(g.stats.damageReduction-before-.06*(1+.04*rank))<1e-8,'passive growth '+g.stats.damageReduction);
  assert.ok(Math.abs(g.stats.critChance-baseCrit-rank*.01)<1e-8,'crit growth');
  g.destroy();
}
let passives=0;
for(const [template,meta] of Object.entries(catalog.skills)){
  if(meta.active)continue;
  for(const mode of ['native','custom','deity']){
    const key=mode==='native'?template:id;
    function stats(per,power){
      configureTalents({$skills:{[key]:{name:'Passive',kind:mode==='deity'?'deity':'normal',template,passivePower:power}},
        $slots:{[slot]:key},$layout:{[slot]:{row:0,col:3,growth:{maxRank:5,per}}}});
      const g=nativeTower(doc({[slot]:5}),character.id,141,map);g.endless=null;
      try{
        if(mode==='deity'){g.level=10;g.setSkillDeity(key)}
        else if(!g.skillLevel(key))g.choose(g.freshChoices().find(c=>c.id===key));
        g.recomputeStats();
        return JSON.stringify(g.stats);
      }finally{g.destroy()}
    }
    const boosted=stats({passivePower:.2},1);
    assert.notEqual(boosted,stats({},1),template+' '+mode+' no effect');
    assert.equal(boosted,stats({},2),template+' '+mode+' wrong multiplier');
    passives++;
  }
}
console.log('PASS '+passives+' passive growth paths');
console.log('PASS 16 active growth fields on normal and deity skills, passive power and character critical chance');
process.exit(failures.length?1:0);
