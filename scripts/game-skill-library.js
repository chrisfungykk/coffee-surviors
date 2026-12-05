// Live ES imports must always point back to the official definitions between callbacks.
var coffeePristine;
function coffeeCloneBook(book){
  return Object.fromEntries(Object.entries(book).map(([key,item])=>
    [key,Object.create(Object.getPrototypeOf(item),Object.getOwnPropertyDescriptors(item))]));
}
function coffeeCapturePristine(){
  coffeePristine??={nodes:coffeeCloneBook(It),skills:coffeeCloneBook(we)};
}
function coffeeWithTrial(room,fn){
  if(!room?.registry)return fn();
  const icons=re.icons;
  re.icons=room.registry.icons;
  try{return coffeeTrialContext(room.registry,fn)}finally{re.icons=icons}
}
function coffeeTrialBook(settings){
  coffeeCapturePristine();
  const registry={nodes:coffeeCloneBook(coffeePristine.nodes),skills:coffeeCloneBook(coffeePristine.skills),icons:new Map(re.icons)};
  coffeeWithTrial({registry},()=>{
    coffeeApplyTalents(It,settings.talents);
    applySkillLibrary(It,we,settings.skillLibrary,settings.skillSlots,re.icons,settings.treeLayout);
    coffeeLoadSkillEffects(settings.skillLibrary);
  });
  return registry;
}
// A promoted job uses global defaults plus its own overlay, never its parent's overlay.
var coffeeSkillSource,coffeeActiveJob,coffeeJobBooks;
function coffeeJobSnapshot(source,job){
  const scope=source?.$jobSkills?.[job];
  if(!scope)return source;
  const result={...source};
  for(const [group,field] of [['talents',null],['skillLibrary','$skills'],['skillSlots','$slots'],['treeLayout','$layout']]){
    if(!scope[group])continue;
    const target=field?(result[field]={...source[field]}):result;
    for(const [id,value] of Object.entries(scope[group])){
      if(value==null)delete target[id];else target[id]=value;
    }
  }
  return result;
}
function coffeeUseJob(job){
  const previous=coffeeActiveJob;
  if(previous===job)return;
  coffeeActiveJob=job;
  if(coffeeSkillSource?.$jobSkills?.[job]||coffeeSkillSource?.$jobSkills?.[previous])
    coffeeConfigure(coffeeSkillSource);
}
// Loading the roster normalizes ALL characters. Resolve each with its own tree
// without changing the active combat registry or another character's points.
function coffeeReadJob(job,read){
  const scopes=coffeeSkillSource?.$jobSkills;
  if(job===coffeeActiveJob||(!scopes?.[job]&&!scopes?.[coffeeActiveJob]))return read();
  const key=scopes[job]?job:'';
  if(!coffeeJobBooks.has(key)){
    const s=coffeeJobSnapshot(coffeeSkillSource,job);
    coffeeJobBooks.set(key,coffeeTrialBook({talents:s,skillLibrary:s.$skills,skillSlots:s.$slots,treeLayout:s.$layout}));
  }
  return coffeeWithTrial({registry:coffeeJobBooks.get(key)},read);
}
function coffeeConfigure(settings={}){
  if(coffeeSkillSource!==settings)coffeeJobBooks=new Map();
  coffeeSkillSource=settings;
  settings=coffeeJobSnapshot(settings,coffeeActiveJob);
  for(const k of re.icons.keys())if(typeof k==='string'&&k.startsWith('coffee_icon_'))re.icons.delete(k);
  coffeeCapturePristine();
  coffeeSetItems(settings.$gear,settings.$cards,settings.$gradeCounts);coffeeSetCreatures(settings.$monsters,settings.$pets);
  clearSkillLibrary(It,we);
  coffeeApplyTalents(It,settings);
  applySkillLibrary(It,we,settings.$skills,settings.$slots,re.icons,settings.$layout);
  coffeeLoadSkillEffects(settings.$skills);
}
function coffeeLoadSkillEffects(skills){
  for(const def of Object.values(skills??{})){
    if(!def.fx||typeof Image==='undefined')continue;
    if(re.strs.has(def.fx))re.str(def.fx);
    else if(def.fx.startsWith('fx_')&&re.sheets.has(def.fx))void re.loadSheets([def.fx]).catch(()=>{});
    else if(def.fx.startsWith('data:')||def.fx.startsWith('tex_'))coffeeTexture(def.fx);
  }
}
// A standalone deity has no ordinary base skill to upgrade. Explicit level
// rows opt that skill into upgrade cards only while its deity is equipped.
function coffeeBlocksUpgrade(g,id){
  const def=we[id];
  return def?.coffeeKind==='deity'&&(
    g.runItems.skillDeity()?.item!==id||!Object.keys(def.coffeeDefinition?.levels??{}).length||
    g.skillLevel(id)>=def.maxLevel);
}
function coffeeEligible(g){return eligibleSkillIds(g,we,VE(g.classDef.id,g.loadout.learned))}
function coffeeDeities(g,ordinary){return divineChoices(g,we,ordinary,coffeeEligible(g))}
function coffeeActivateDeity(g,id){
  const def=we[id];
  const skill=id.startsWith('coffee_deity_')?def.coffeeBase:id;
  if(!g.skillLevel(skill)&&def.coffeeKind==='deity'){
    if(we[skill].create)g.addWeapon(skill,false);
    else {g.passives.set(skill,1);g.passiveRank.set(skill,1);coffeePassiveLearn(g,skill)}
  }
  if(id.startsWith('coffee_deity_')){
    const w=g.weapons.find(w=>w.id===skill),rule=def.coffeeDefinition;
    if(w&&rule?.levels){
      w.coffeeMaxLevel=we[skill].maxLevel;
      const levels={...we[skill].coffeeDefinition?.levels};
      for(const [rank,edits] of Object.entries(rule.levels))levels[rank]={...levels[rank],...edits};
      applyWeaponLevels(w,levels);
    }
    if(w&&rule?.cooldown!=null)w.cdBase=rule.cooldown;
    if(w&&rule?.castTime!=null){w.castTime=rule.castTime;w.castByLevel=undefined;w.castOffset=0}
  }
  return skill;
}
function coffeePassiveLearn(game,id){
  const def=we[id],base=def?.coffeeBase??id;
  if(base==='homunculus'&&!game.weapons.some(w=>w.id==='call_homunculus'))game.addWeapon('call_homunculus',false);
  if(def?.coffeeDefinition?.fx)coffeePlayImpact(game,game.player,def.coffeeDefinition.fx);
}
function coffeeCompanionStats(stats,id,power){
  const source=we[id]?.coffeeBase??id;
  if(source==='peco'){
    stats.ext.pecoRide=Math.max(stats.ext.pecoRide??0,1);
    stats.ext.pecoTrample=(stats.ext.pecoTrample??0)+4*power;
  }else if(source==='homunculus')stats.ext.homunHaste=(stats.ext.homunHaste??0)+.1*power;
}
function coffeeEffects(game,id){
  const base=we[id]?.coffeeDefinition;if(!base&&!we['coffee_deity_'+id])return;
  const choice=game.runItems?.skillDeity()?.item;
  const divine=choice===id?we['coffee_deity_'+id]:null;
  return divine?.coffeeKind==='deity'?{...base,...divine.coffeeDefinition,mods:{...base?.mods,...divine.coffeeDefinition.mods},hit:{...base?.hit,...divine.coffeeDefinition.hit}}:base;
}
function coffeeSkillDescription(game,weapon,def,mod){
  const alias=we['coffee_deity_'+weapon.id];
  const divine=alias?.coffeeKind==='deity'&&game.runItems?.skillDeity()?.item===weapon.id;
  if(!def.coffeeDefinition&&!divine)return def.desc(weapon.level,mod);
  const rank=Math.min(def.maxLevel,Math.max(weapon.rank,weapon.level));
  const text=def.desc(rank,mod);
  if(!divine)return text;
  const edit=alias.coffeeDefinition;
  return [text,'神祇 · '+alias.name,edit.description,skillEditsText(edit,rank)].filter(Boolean).join(' ／ ');
}
const coffeeTextures=new Map();
function coffeeTexture(fx){
  const existing=re.fxTextures.get(fx);if(existing||typeof Image==='undefined')return existing;
  const url=fx.startsWith('data:')?fx:'./assets/fxtex/'+fx+'.png';
  if(!coffeeTextures.has(url)){
    const img=new Image();coffeeTextures.set(url,null);
    img.onload=()=>coffeeTextures.set(url,Mn.from(img));img.onerror=()=>coffeeTextures.delete(url);img.src=url;
  }
  return coffeeTextures.get(url);
}
function coffeePlayImpact(game,target,fx){
  if(!fx||!game.fxRoom())return;
  if(fx.startsWith('str_')||fx.startsWith('fx_')){
    const anim=re.strs.has(fx)?xt(fx,target.x,target.y,1):ze(fx,target.x,target.y);
    if(anim)game.addFx(anim);return;
  }
  const texture=coffeeTexture(fx);
  if(!texture)return;
  const view=new ja(texture);view.anchor.set(.5);view.width=view.height=72;view.position.set(target.x,target.y-16);
  let elapsed=0;game.addFx({view,update(ms){elapsed+=ms;view.alpha=Math.max(0,1-elapsed/360);return elapsed>=360}});
}
const coffeeUtilitySkills=new Set(['provoke','frost_diver','detecting','sandman','lullaby','lokis_veil','divest_weapon','venom_dust']);
function coffeeUtility(skill){
  return skill?.type==='buff'||coffeeUtilitySkills.has(we[skill?.id]?.coffeeBase??skill?.id);
}
function coffeeRankEffects(mods,labels,node,points){
  const skill=we[node.learn];
  const id=skill.coffeeKind==='deity'&&node.learn.startsWith('coffee_deity_')?skill.coffeeBase:node.learn;
  const rank=Math.min(points,node.maxRank);
  const values=((mods[id]??=sc()).coffeeRanks??={});
  for(const [key,n] of Object.entries(node.coffeeGrowth.per??{})){
    if(key!=='critChance')values[key]=(values[key]??0)+n*rank;
  }
  (labels[id]??=[]).push({name:node.name,text:node.desc(rank)});
}
function coffeePassive(game,id,rank=game.passiveRank.get(id)??1){
  const def=we[id],rule=coffeeEffects(game,id);
  const scale=(1+(game.loadout.mods[id]?.coffeeRanks?.passivePower??0))*(rule?.passivePower??1)*(game.coffeeRewards['skill.'+id]?.passivePower??1);
  return (stats,power)=>def.passive(stats,power*scale,rank);
}
function coffeeTrigger(rule,skill){return rule?.trigger??(coffeeUtility(skill)?'cast':'hit')}
function coffeePrimaryHit(game,hit){
  if(hit.coffeeExtra||hit.coffeeUtility||!hit.src)return hit;
  const primary=(we[hit.src]?.coffeeBase??hit.src)==='abracadabra'&&['Meteoros','Hielo','Rayos'].includes(hit.part);
  if(hit.part&&!primary)return hit.coffeePrimary?{...hit,coffeePrimary:false}:hit;
  const custom=coffeeEffects(game,hit.src)?.hit;
  if(!custom)return hit;
  const result={...hit,...custom};
  if(primary)result.coffeePrimary=true;
  if(hit.drag&&hit.knock===0)result.knock=0;
  if(result.knock&&result.fromX==null){
    result.fromX=game.player.x;
    result.fromY=game.player.y;
  }
  return result;
}
function coffeeSkillCast(game,weapon,aim){
  const rankDamage=game.loadout.mods[weapon.id]?.coffeeRanks?.dmg;
  const rule=coffeeEffects(game,weapon.id)??(rankDamage?{}:null);
  if(!rule||(!coffeeUtility(weapon)&&coffeeTrigger(rule,weapon)!=='cast'))return;
  const target=aim?.e??game.nearestEnemy(rule.radius??500)??game.player;
  const amount=20*(1+weapon.mod(game).dmg)*(rule.damage??1);
  if(coffeeUtility(weapon)&&target!==game.player){
    const base=we[weapon.id]?.coffeeBase??weapon.id;
    const nativeHit=base==='provoke'||base==='frost_diver';
    const rank=Math.min(weapon.coffeeMaxLevel??Infinity,Math.max(weapon.rank,weapon.level));
    const offensive=rankDamage>0||rule.damage!=null||rule.mods?.dmg!=null||rule.levels?.[rank]?.damageScale!=null||
      we[weapon.id]?.coffeeDefinition?.levels?.[rank]?.damageScale!=null;
    if(offensive||(!nativeHit&&Object.keys(rule.hit??{}).length)){
      const effects={...rule.hit};
      if(base==='sandman'||base==='lullaby'){delete effects.stun;delete effects.stunChance}
      game.damageEnemy(target,offensive?amount:0,{src:weapon.id,coffeeUtility:true,fromX:game.player.x,fromY:game.player.y,...effects});
    }
  }
  if(coffeeTrigger(rule,weapon)==='cast')coffeeImpact(game,target,amount,{src:weapon.id},true);
}
function coffeeImpact(game,target,amount,hit,onCast=false){
  const rule=coffeeEffects(game,hit.src);
  if(!rule||onCast!==(coffeeTrigger(rule,we[hit.src])==='cast'))return;
  coffeePlayImpact(game,target,rule.fx);
  if(hit.coffeeExtra||amount<=0)return;
  const strike=(enemy,part)=>{
    if(!enemy.dead&&!enemy.removed)game.damageEnemy(enemy,amount,{src:hit.src,part,coffeeExtra:true});
  };
  if(rule.bounces){
    const visited=new Set([target]);let from=target;
    for(let n=0;n<rule.bounces;n++){
      const near=game.enemiesInRadius(from.x,from.y,rule.radius??160).filter(e=>!visited.has(e)&&!e.dead&&!e.removed&&!(e.hiddenUntil>game.time));
      const next=near.sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y))[0];
      if(!next)break;visited.add(next);from=next;game.schedule(.07*(n+1),()=>strike(next,'彈射'));
    }
  }
  if(rule.pulses){
    const {x,y}=target;
    for(let n=1;n<=rule.pulses;n++)game.schedule((rule.interval??.4)*n,()=>{
      for(const enemy of game.enemiesInRadius(x,y,rule.radius??100))strike(enemy,'脈衝');
    });
  }
}
function coffeeModifySkill(game,id,mod){
  const ranks=game.loadout?.mods?.[id]?.coffeeRanks;
  const rule=coffeeEffects(game,id)??(ranks?{}:null);if(!rule)return mod;
  const result={...mod,hit:{...mod.hit}};
  for(const group of [rule.mods,ranks])if(group)
    for(const [key,value] of Object.entries(group))result[key]=(result[key]??0)+value;
  if(ranks?.areaRun)result.area+=ranks.areaRun;
  // The engine splits total area into permanent area and the run's share.
  if(rule.mods?.areaRun)result.area+=rule.mods.areaRun;
  Object.assign(result.hit,rule.hit);
  // Vortex and explicit knock/drag cannot own the same projectile motion.
  const rank=Math.min(we[id]?.maxLevel??Infinity,game.skillLevel(id));
  const levelKnock=rule.levels?.[rank]?.['hit.knock']??we[id]?.coffeeDefinition?.levels?.[rank]?.['hit.knock'];
  if(rule.hit?.drag!=null||rule.hit?.knock!=null||levelKnock!=null){
    delete result.hit.vortex;
    if(levelKnock!=null&&rule.hit?.drag==null)delete result.hit.drag;
  }
  return result;
}

