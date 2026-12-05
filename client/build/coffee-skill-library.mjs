// Capture property descriptors so restoring an override also restores localized getters.
const registries=new WeakMap();
function registryState(registry){
  if(!registries.has(registry)) registries.set(registry,{originals:new Map(),added:[]});
  return registries.get(registry);
}
function restore(registry){
  const state=registryState(registry);
  for(const id of state.added)delete registry[id];
  for(const [obj,fields] of state.originals){
    for(const [key,descriptor] of fields){
      if(descriptor)Object.defineProperty(obj,key,descriptor);
      else delete obj[key];
    }
  }
  state.originals.clear();state.added=[];
  return state;
}
function assign(state,obj,fields){
  if(!state.originals.has(obj))state.originals.set(obj,new Map());
  const originals=state.originals.get(obj);
  for(const [key,value] of Object.entries(fields)){
    if(!originals.has(key))originals.set(key,Object.getOwnPropertyDescriptor(obj,key));
    Object.defineProperty(obj,key,{value,writable:true,enumerable:true,configurable:true});
  }
}
// Keep native callbacks for untouched levels and other instances of this skill.
const appliedLevels=new WeakMap();
export function applyWeaponLevels(weapon,levels){
  if(!levels||appliedLevels.get(weapon)===levels)return;
  appliedLevels.set(weapon,levels);
  const keys=new Set(Object.values(levels).flatMap(Object.keys));
  // Upgrade cards advance rank while native formulas keep their own level.
  const row=()=>levels[Math.min(weapon.coffeeMaxLevel??Infinity,Math.max(weapon.rank??1,weapon.level??1))];
  const read=key=>row()?.[key];
  const property=(obj,key,field)=>{
    const original=obj[key];
    if(typeof original==='function')obj[key]=function(...args){return read(field)??original.apply(this,args)};
    else Object.defineProperty(obj,key,{configurable:true,enumerable:true,get:()=>read(field)??original});
  };
  if(keys.has('damageScale')){
    let original=weapon.dmgScale;
    const baseline=weapon.coffeeBaseScale??=original;
    let independent=weapon.independentDamageScale;
    Object.defineProperty(weapon,'independentDamageScale',{configurable:true,
      get:()=>read('damageScale')==null?independent:read('damageScale')/(baseline||1),
      set:v=>{independent=v}});
    Object.defineProperty(weapon,'dmgScale',{configurable:true,enumerable:true,get:()=>read('damageScale')??original,set:v=>{original=v}});
  }
  if(weapon.cfg){
    const cfg=weapon.cfg={...weapon.cfg};
    for(const key of keys)if(key.startsWith('cfg.'))property(cfg,key.slice(4),key);
    // Visible/cluster pickers normally ignore the range stored in their template.
    // Respect an explicit radius without changing unedited native targeting.
    if(keys.has('cfg.range')&&weapon.pick&&cfg.target!=='nearest'&&!weapon.isBolt){
      const pick=weapon.pick;
      weapon.pick=function(game,count){
        const range=read('cfg.range');
        if(range==null)return pick.call(this,game,count);
        const radius=range*(1+this.mod(game).reach);
        return pick.call(this,game,game.enemies.length).filter(e=>
          Math.hypot(e.x-game.player.x,e.y-game.player.y)<=radius).slice(0,count);
      };
    }
    if(keys.has('cfg.pierce'))cfg.coffeePierce=()=>read('cfg.pierce');
    if([...keys].some(k=>k.startsWith('hit.'))){
      const original=cfg.hit;
      cfg.hit=function(...args){
        const hit={...original?.apply(this,args)};
        for(const [key,value] of Object.entries(row()??{}))if(key.startsWith('hit.'))hit[key.slice(4)]=value;
        if(read("hit.knock")>0)hit.coffeeRankKnock=true;
        return hit;
      };
    }
  }
  if(weapon.effects)weapon.effects=weapon.effects.map(effect=>{
    const field='effect.'+effect.key;if(!keys.has(field))return effect;
    const copy={...effect};property(copy,'base',field);return copy;
  });
}
export function clearSkillLibrary(nodes,skills){restore(nodes);restore(skills)}
export function applySkillLibrary(nodes,skills,definitions={},slots={},icons,layout={}){
  const ss=registryState(skills),ns=registryState(nodes);
  // All templates refer to pristine native implementations, even when also edited.
  const templates={...skills};
  // A blank skill uses the native weapon clock, targeting and hit pipeline.
  const single={...skills.bash,name:'單體命中',desc:()=>'',weapons:undefined,needsShield:false};
  const createSingle=skills.bash.create;
  single.create=()=>{
    const w=createSingle();w.cdBase=3;w.castTime=0;w.castByLevel=undefined;w.castOffset=0;w.dmgScale=1;
    w.cfg={...w.cfg,range:500,dmg:()=>20};
    w.reach=g=>500*(1+w.mod(g).reach);
    w.aim=function(g){
      const mod=this.mod(g),targets=g.priorityEnemies(Math.max(1,Math.floor(1+mod.targets)),500*(1+mod.reach));
      return targets.length?{kind:'enemy',e:targets[0],all:targets}:null;
    };
    w.fire=function(g,aim){
      const chosen=aim??this.aim(g);if(!chosen)return false;
      const mod=this.mod(g);
      for(const e of chosen.all??[chosen.e])if(e&&!e.dead)g.damageEnemy(e,20*(1+mod.dmg),{...mod.hit,src:this.id});
      return true;
    };
    return w;
  };
  templates.basic_hit=single;
  for(const id of Object.keys(definitions))if(skills[id])templates[id]={...skills[id]};
  const bindings={...Object.fromEntries(Object.entries(layout).filter(([id])=>!nodes[id]).map(([id,cell])=>[id,cell.skill])),...slots};
  const ids=new Set([...Object.keys(definitions),...[...Object.values(bindings),...Object.values(layout).map(c=>c.skill)].filter(id=>id?.startsWith('coffee_deity_'))]);
  for(const id of ids){
    const edit=definitions[id]??{},baseId=edit.template??id.replace(/^coffee_deity_/,''),base=templates[baseId];
    if(!base)continue;
    if(!skills[id]){skills[id]={...base,id};ss.added.push(id)}
    const fields={coffeeDefinition:edit,coffeeBase:baseId,coffeeKind:edit.kind??(id.startsWith('coffee_deity_')?'deity':'normal')};
    if(edit.name)fields.name=edit.name;
    const description=base.desc;
    fields.desc=(rank=1,...args)=>{
      const text=edit.description??description?.(rank,...args)??'';
      const summary=skillEditsText(edit,rank);
      return summary?[text&&!edit.description?'範本 · '+text:text,summary].filter(Boolean).join(' ／ '):text;
    };
    if(edit.icon){fields.icon='coffee_icon_'+id;icons?.set(fields.icon,edit.icon)}
    if(base.passive&&edit.levels){
      fields.passive=(stats,level,actualRank=level)=>{
        const rank=Math.max(1,Math.min(base.maxLevel,Math.round(actualRank))),row=edit.levels[rank];
        if(!row)return base.passive(stats,level);
        const fields=Object.entries(row).filter(([k])=>k.startsWith('stat.')).map(([k,v])=>[k.slice(5),v,stats[k.slice(5)]??0]);
        base.passive(stats,level);
        for(const [key,value,before] of fields)stats[key]=before+value*level/rank;
      };
    }
    if(base.create){
      fields.create=(...args)=>{
        const w=base.create(...args);w.id=id;w.coffeeMaxLevel=base.maxLevel;
        if(edit.cooldown!=null)w.cdBase=edit.cooldown;
        if(edit.castTime!=null){w.castTime=edit.castTime;w.castByLevel=undefined;w.castOffset=0}
        applyWeaponLevels(w,edit.levels);
        return w;
      };
    }
    assign(ss,skills[id],fields);
  }
  for(const [id,cell] of Object.entries(layout)){
    if(!nodes[id]){
      const [job,branch]=id.split('.'),skill=skills[cell.skill];if(!skill)continue;
      nodes[id]={id,job,branch:Number(branch),row:cell.tier??0,col:cell.col,maxRank:1,coffeePoints:cell.points??0,req:cell.requires?.[0]?.id,req2:cell.requires?.[1]?.id,coffeeNeeds:Object.fromEntries((cell.requires??[]).map(p=>[p.id,p.rank])),name:skill.name,icon:skill.icon,desc:skill.desc,learn:cell.skill};
      ns.added.push(id);
    }
    assign(ns,nodes[id],{coffeePosition:cell});
  }
  for(const [id,node] of Object.entries(nodes)){
    const slot=bindings[id];
    if(slot==='-'){
      assign(ns,node,{coffeeRemoved:true,learn:undefined,start:undefined,stat:undefined,gearStat:undefined,mod:undefined,name:'空技能格',desc:()=>''});
    }else if(slot&&skills[slot]){
      const skill=skills[slot];
      const cell=layout[id],growth=cell?.skill&&slots[id]?cell.replacement:cell?.growth;
      const per=growth?.per??{},maxRank=growth?.maxRank??1;
      const description=rank=>{
        const label=skill.coffeeDefinition?.unlock==='default'?'不點天賦也能抽到':'投 1 點解鎖';
        const bonuses=Object.entries(per).map(([key,v])=>{
          const pct=!['count','targets','bolts','splashR'].includes(key);
          const n=Number((v*rank*(pct?100:1)).toPrecision(10));
          return (({passivePower:'被動強度',critChance:'角色暴擊率',pierce:'穿透機率'}[key])??extraLabels[key]??mechanismNames[key]??key)+' +'+n+(pct?'%':'');
        });
        return [skill.desc(1),skill.id.startsWith('custom_')?label:'',growth?'天賦 '+rank+'/'+maxRank:'',...bonuses].filter(Boolean).join(' ／ ');
      };
      assign(ns,node,{learn:slot,start:undefined,gearStat:undefined,mod:undefined,weapons:undefined,needsShield:undefined,
        stat:per.critChance?(s,r)=>{s.critChance+=per.critChance*Math.min(r,maxRank)}:undefined,
        coffeeGrowth:growth,icon:skill.icon,name:skill.name,desc:description,maxRank});
    }else if(node.learn&&definitions[node.learn]){
      const skill=skills[node.learn],edit=definitions[node.learn],fields={};
      if(edit.name)fields.name=skill.name;
      if(edit.description||skillEditsText(edit,1)||edit.levels)fields.desc=r=>skill.desc(r);
      if(edit.icon)fields.icon=skill.icon;
      assign(ns,node,fields);
    }
  }
  for(const node of Object.values(nodes)){
    if(nodes[node.req]?.coffeeRemoved)assign(ns,node,{req:undefined});
    if(nodes[node.req2]?.coffeeRemoved)assign(ns,node,{req2:undefined});
  }
}
export function eligibleSkillIds(game,skills,nativePool){
  const learned=game.loadout.learned??[];
  return [...new Set([...nativePool.map(s=>s.id),...learned.filter(id=>skills[id]),...Object.keys(skills).filter(id=>{
    const skill=skills[id],rule=skill.coffeeDefinition;
    if(id.startsWith('custom_'))return rule?.unlock==='default'&&!!rule.job&&rule.job===game.classDef?.id;
    return id.startsWith('coffee_deity_')&&skill.coffeeKind==='normal'&&nativePool.some(s=>s.id===skill.coffeeBase)
  })])].filter(id=>{
    const rule=skills[id]?.coffeeDefinition;
    if(!rule?.job)return true; // Legacy skills keep their original talent bindings.
    return rule.job===game.classDef?.id&&(rule.unlock==='default'||learned.includes(id));
  }).filter(id=>!skills[id].needsShield||game.loadout.shield).filter(id=>!skills[id].weapons||skills[id].weapons.includes(game.loadout.weapon?.wtype??''));
}
const extraLabels={damage:'傷害倍率',passivePower:'被動倍率',cooldown:'基礎冷卻（秒）',castTime:'詠唱（秒）',
  bounces:'彈射目標',pulses:'脈衝次數',interval:'脈衝間隔（秒）',radius:'彈射／脈衝半徑',
  trigger:'觸發時機',speed:'投射物速度',drag:'投射物拖行',cone:'扇形傷害比例',poisonTime:'額外中毒秒數'};
const ratios=new Set(['dmg','cd','cast','double','area','areaRun','reach','speed','duration','splash','cone',
  'mark','weaken','bleed','burn','critBonus','critDmg','freezeChance','stunChance','frozenBonus','poisonMult','soulSplit','soulWard','zenyBonus']);
export function skillEditsText(edit,rank=1){
  if(!edit)return '';
  const parts=[];
  function add(group,key,value){
    const name=extraLabels[key]??originalStatLabels[key]??mechanismNames[key]??
      (key.startsWith('effect.')?effectLabels[key.slice(7)]:undefined)??
      (key.startsWith('hit.')?mechanismNames[key.slice(4)]:undefined)??key;
    let shown=String(value);
    if(key==='trigger')shown=value==='cast'?'施放':'命中';
    else if(group&&ratios.has(key))shown=Number((100*value).toPrecision(12))+'%';
    parts.push(name+' '+(group==='mods'?'+':'')+shown);
  }
  for(const key of ['damage','passivePower','cooldown','castTime','trigger','bounces','pulses','radius','interval'])
    if(edit[key]!=null)add('',key,edit[key]);
  for(const [key,value] of Object.entries(edit.levels?.[rank]??{}))add('level',key,value);
  for(const group of ['mods','hit'])for(const [key,value] of Object.entries(edit[group]??{}))add(group,key,value);
  return parts.length?'設定 · '+parts.join('、'):'';
}
const effectLabels={agiDex:'AGI 與 DEX',blind:'致盲機率',block:'格擋機率',cast:'詠唱速度',
  dmg:'傷害',fervor:'受祝福的普通攻擊',flee:'迴避',freeze:'冰凍機率',haste:'冷卻縮減',
  heal:'治療',holy:'神聖易傷',lure:'引怪數量',mark:'標記增傷',markTime:'標記秒數',
  maxSplash:'濺射傷害',poison:'毒傷害',reduction:'減傷',secs:'設置秒數',sleep:'睡眠',
  slow:'緩速',speed:'移動速度',stormChance:'齊射機率',stormDmg:'齊射傷害',stun:'暈眩',
  time:'持續秒數',weaken:'虛弱'};
export function divineChoices(game,skills,native,eligible){
  const choices=[];
  for(const id of native){
    if(id.startsWith('coffee_deity_')||id.startsWith('custom_')&&skills[id].coffeeKind!=='deity')continue;
    const alias='coffee_deity_'+id;
    if(skills[id]?.coffeeKind==='deity')choices.push(id);
    else if(!skills[alias])choices.push(id);
    else if(skills[alias].coffeeKind==='deity')choices.push(alias);
  }
  for(const id of eligible)if(skills[id].coffeeKind==='deity')choices.push(id);
  return [...new Set(choices)];
}

const mechanismNames={dmg:'傷害加成',cd:'冷卻縮減',count:'數量',cast:'詠唱加速',double:'雙重施放',bolts:'箭數',targets:'目標數',area:'範圍',areaRun:'副本範圍',reach:'射程',pierce:'穿透',speed:'移動速度',duration:'持續時間',splash:'濺射',splashR:'濺射半徑',cone:'扇形角度',stun:'暈眩',stunChance:'暈眩機率',mark:'標記',markTime:'標記時間',weaken:'虛弱',slow:'緩速',drag:'拉近',burn:'燃燒',freezeChance:'冰凍機率',freeze:'冰凍時間',frozenBonus:'對冰凍目標加成',freezeNova:'冰霜新星',soulSplit:'靈魂分裂',soulWard:'靈魂護盾',critBonus:'暴擊機率',critDmg:'暴擊傷害',poisonMult:'中毒倍率',poisonTime:'中毒時間',blind:'致盲',zenyMark:'金幣標記',zenyVuln:'金幣易傷',zenyBonus:'金幣增傷',zenyCost:'金幣消耗',poison:'中毒',knock:'擊退',bleed:'出血',weakenTime:'虛弱時間',undeadMult:'對不死增傷'};
const originalStatLabels={
  cooldown:'基礎冷卻（秒）',castTime:'基礎詠唱（秒）',castOffset:'詠唱時間偏移（秒）',damageScale:'技能內建傷害倍率',
  'hit.slow':'命中 · 緩速（秒）','cfg.pulse.every':'脈衝間隔（秒）','cfg.wave.every':'波動間隔（秒）','cfg.maxTicks':'最多作用次數','cfg.maxVolleys':'最多連射輪數','cfg.repeatHit':'重複命中','cfg.hitCd':'重複命中間隔（秒）','cfg.width':'寬度','cfg.angle':'角度','cfg.life':'存在時間（秒）','cfg.windup':'起手時間（秒）','cfg.bossMain':'頭目主目標係數','cfg.bossExtra':'頭目額外命中係數',
  'cfg.dmg':'基礎傷害（套用倍率前）','cfg.count':'基礎數量','cfg.burst':'每輪連發數','cfg.range':'施放距離','cfg.radius':'半徑',
  'cfg.duration':'持續時間（秒）','cfg.ticks':'作用次數','cfg.tick':'作用間隔（秒）','cfg.area':'作用範圍','cfg.cells':'火焰格數','cfg.volleys':'連射輪數',
  'cfg.speed':'投射物速度','cfg.pierce':'穿透數','cfg.delay':'延遲（秒）','cfg.targetStep':'目標增量','cfg.tickRadius':'每段命中半徑','cfg.interval':'間隔（秒）',
  'cfg.slam.r':'重擊半徑','cfg.splash':'濺射範圍','cfg.gap':'間距','cfg.cellRadius':'單格半徑','cfg.burstGap':'連發間隔','cfg.grow':'成長量',
  'stat.damageMult':'傷害加成','stat.areaMult':'範圍加成','stat.lowHpDamage':'低血量傷害加成','stat.haste':'冷卻縮減','stat.damageReduction':'減傷',
  'stat.petrifyChance':'石化機率','stat.critChance':'暴擊率','stat.projSpeedMult':'投射物速度加成','stat.extraProjectiles':'額外投射物',
  'stat.speedMult':'移動速度加成','stat.armor':'護甲','stat.maxHp':'最大 HP','stat.bossUndeadMult':'對頭目及不死增傷','stat.doubleChance':'雙重攻擊機率',
  'stat.flee':'迴避','stat.extraGemChance':'額外寶石機率','stat.expMult':'經驗加成','stat.potionMult':'藥水效果加成','stat.potionDropMult':'藥水掉落加成','stat.regenStill':'靜止恢復'
};
