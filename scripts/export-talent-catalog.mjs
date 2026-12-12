import './native-host.mjs';
import { writeFileSync,readFileSync } from 'node:fs';
import * as game from '../client/build/soul_linker-JI7_ZzFw.js';
import {requiredTalentRank,talentFields} from '../client/build/coffee-talents.mjs';
game.s({lang:'zh-TW'});
const manifest=JSON.parse(readFileSync(new URL('../client/assets/manifest.json',import.meta.url)));
const jobs=[...game.J,...game.c].map(j=>{
  const icons=[j.third?.icon,'job_'+j.id,'job_'+j.base,game.g[game.L[j.id]?.[0]]?.icon,game.g[j.start]?.icon];
  const icon=icons.find(key=>manifest.icons[key]);
  if(!icon)throw new Error('Missing job icon for '+j.id);
  return {
    id:j.id,skills:[...new Set([j.start,...game.f2(j.id).map(s=>s.id),...j.third?game.L[j.id]??[]:[]])],
    base:j.base??null,name:j.name,rank:j.rank??1,icon,
    baseLevelCap:game.coffeeBaseCap({job:j.id}),jobLevelCap:game.coffeeJobCap(j.id),
    ...(j.third?{wave:j.third.wave,release:j.third.release,skillCapacity:game.eI(j.rank)}:{}),
  };
});
const nodes=Object.fromEntries(Object.values(game.d).map(n=>[n.id,{
  skills:[...new Set([n.learn,n.start?.skill,n.mod?.skill,...(n.mod?.also??[])].filter(Boolean))],job:n.job,name:n.name,icon:n.icon,branch:n.branch,row:n.row,col:n.col,maxRank:n.maxRank,
  points:n.coffeePoints??n.row*game.P,requires:game.r(n).map(id=>({id,rank:requiredTalentRank(n,game.d[id])})),
  ...(n.coffeeNeeds ? {fixedPrerequisiteRanks:n.coffeeNeeds} : {}),
  learn:n.learn,values:talentFields(n),description:n.desc(1),path:n.path??null
}]));
// Sample the same level functions used by the weapon. Call only functions whose
// native arguments are skill level and weapon; world/target callbacks stay dynamic.
const levelFields=new Set(['range','area','radius','dmg','count','burst','cells','ticks','duration','pierce','volleys','splash','bossMain','bossExtra']);
function scalarFields(target,object,prefix=''){
  for(const [key,value] of Object.entries(object??{})){
    if(typeof value==='number'&&Number.isFinite(value)||typeof value==='boolean')target[prefix+key]=value;
    else if(value&&Object.getPrototypeOf(value)===Object.prototype)scalarFields(target,value,prefix+key+'.');
  }
}
function supportedMods(w){
  const cfg=w.cfg??{},keys=new Set(['cd','dmg',...w.aspects()]);
  const counter=['counter_kick','auto_counter'].includes(w.id);
  if(!counter&&!cfg.uptime)keys.add('cast');
  if(!counter&&!w.noRepeat&&!['buff','orbit'].includes(w.type))keys.add('double');
  if(w.targets||w.targetCount)for(const k of ['count','targets','splash','splashR','area'])keys.add(k);
  if(w.reach||cfg.melee||cfg.reach)keys.add('reach');
  if((w.reach||cfg.melee)&&w.id!=='arrow_shower'&&!(cfg.cone?.pct>=1))keys.add('cone');
  if(w.targetCount&&cfg.burst)keys.add('bolts');
  if(w.pierceChance){keys.add('speed');if(!w.piercesAll())keys.add('pierce')}
  if(cfg.flight)keys.add('speed');
  if(cfg.uptime||cfg.duration)keys.add('duration');
  if(cfg.ticks||cfg.cells||w.id==='heal')keys.add('count');
  if(cfg.fixedCount||['signum_crucis','aqua_benedicta'].includes(w.id))keys.delete('count');
  if(['vending','shadowstep'].includes(w.id))keys.add('duration');
  if(w.id==='crazy_uproar')keys.add('count');
  if(['charge_attack','bowling_bash'].includes(w.id))keys.add('reach');
  if(w.id==='bowling_bash')keys.add('area');
  if(w.id==='lokis_veil')keys.add('duration');
  if(['safety_wall','kaupe','potion_pitcher'].includes(w.id))keys.delete('duration');
  if(['arrow_shower','asura_strike'].includes(w.id))keys.delete('reach');
  if(w.id==='double_strafe')for(const key of ['splash','splashR','area'])keys.delete(key);
  if(keys.has('area'))keys.add('areaRun');
  return [...keys];
}
function originalSkill(id,s){
  const weapon=s.create?.(),rows=[],deity=[];
  const result={name:s.name,icon:s.icon,description:s.desc(1),active:!!weapon,maxLevel:s.maxLevel,rows};
  if(weapon){
    result.mods=supportedMods(weapon);
    result.projectile=!!weapon.pierceChance;
    result.type=weapon.type;
    result.element=weapon.element;
    result.castKind=weapon.castKind;
    result.effects=(weapon.effects??[]).map(e=>({key:e.key,name:game.t(e.label),base:e.base,step:e.step,format:e.fmt}));
    if(game.d6(id)||game.f3(id)){
      for(let rank=1;rank<=10;rank++)deity.push(game.dk.deityTexts(weapon,rank));
      result.deity=deity;
    }
  }
  for(let level=1;level<=s.maxLevel;level++){
    const row={description:s.desc(level)};rows.push(row);
    if(!weapon){
      if(s.passive){
        const stats=new Proxy({},{get:(obj,key)=>obj[key]??0});
        s.passive(stats,level);scalarFields(row,stats,'stat.');
      }
      continue;
    }
    weapon.level=level;
    row.cooldown=weapon.cdBase??weapon.cooldown();
    row.castTime=weapon.castByLevel?.(level)??weapon.castTime;
    if(weapon.castOffset)row.castOffset=weapon.castOffset;
    row.damageScale=weapon.dmgScale;
    for(const effect of weapon.effects??[])row['effect.'+effect.key]=effect.base;
    const cfg=weapon.cfg??{};
    scalarFields(row,cfg,'cfg.');
    for(const k of levelFields)if(typeof cfg[k]==='function'){
      const value=cfg[k](level,weapon);
      if(Number.isFinite(value))row['cfg.'+k]=value;
    }
    if(typeof cfg.hit==='function')scalarFields(row,cfg.hit(level,weapon),'hit.');
  }
  return result;
}
const skills=Object.fromEntries(Object.entries(game.g).map(([id,s])=>[id,originalSkill(id,s)]));
// A learn node can grant additional stats only if its weapon uses them.
for(const node of Object.values(nodes)){
  if(node.learn&&!skills[node.learn].mods?.includes('reach')&&node.values['per.reach']===0)
    delete node.values['per.reach'];
}
const animations={...Object.fromEntries(Object.entries(manifest.sprites).filter(([key])=>key.startsWith('fx_'))),...manifest.str};
writeFileSync(new URL('../admin/skill-library.json',import.meta.url),JSON.stringify({skills,mods:Object.keys(game.b_()).filter(k=>k!=='hit'),hit:[...new Set(Object.values(game.d).flatMap(n=>Object.keys(n.mod?.hit?.(1)??{})))].sort(),textures:manifest.fxTextures,animations}));
writeFileSync(new URL('../admin/talents.json',import.meta.url),JSON.stringify({jobs,nodes}));
