// Each promoted skill has two mutually exclusive paths. Use the authored path and
// row, since the hunter's named nodes do not follow the other jobs' ID scheme.
export function completePromotionTrees(nodes, jobs, skills, trees, jobSkills={}, language=()=>'zh-TW') {
  // Each extra projectile can return, chain, double, or trigger from a basic attack.
  // Retain the unmodified skill at entry and limit the extra volley on its A path.
  for (const id of ['knight.1.s2a1','hunter.2.strafe_count','assassin.2.s2a1','blacksmith.0.s2a1']) {
    nodes[id].maxRank=1;
  }
  const summon=nodes['alchemist.1.s1af'];
  summon.mod={...summon.mod,per:{...summon.mod.per,duration:0.5}};
  const summonDescription=summon.desc;
  summon.desc=rank=>summonDescription(rank).replace('100','50');

  // Replace the former generic bonus; derived MATK, HP, haste and cast time
  // continue to use the same diminishing returns and caps as equipped stats.
  const attributes={
    'wizard.0.p0':['int',2],       // Hellfire: spell power over universal damage.
    'sage.0.p2':['dex',2],         // Wisdom: quicker fields and a chance to repeat.
    'priest.0.p6':['vit',1],       // Devotion: sustain for holding the sanctuary.
    'crusader.1.p0':['vit',1],     // Faith: survivability scales with the character.
    'monk.2.p6':['dex',2],         // Composure: a shorter window before Asura lands.
    'rogue.2.p1':['luk',2],        // Rogue's Luck: trade some evasion for criticals.
    'star_gladiator.1.p3':['agi',2], // Tides: quicker lunar follow-ups.
    'soul_linker.0.p4':['int',2]   // Channeling: reliable magic over random criticals.
  };
  for(const [id,[key,step]] of Object.entries(attributes)){
    const n=nodes[id];
    n.stat=(stats,rank)=>{stats[key]+=step*rank};
    n.desc=rank=>key.toUpperCase()+' +'+step*rank;
  }
  // The short fire spell helps recover after repositioning. The two long fields
  // reward committing to a target area; their existing area-DEX formula applies.
  const spells={
    fire_pillar:{castTime:3,dmgScale:0.9},meteor_storm:{castTime:6.5,dmgScale:1.15},
    magnus_exorcismus:{castTime:6.5,dmgScale:1.12}
  };
  for(const [id,settings] of Object.entries(spells)){
    const create=skills[id].create;
    skills[id].create=(...args)=>Object.assign(create(...args),settings);
  }
  const lightning=skills.lord_of_vermilion.create;
  skills.lord_of_vermilion.create=(...args)=>{
    const w=lightning(...args);
    w.cfg={...w.cfg,tickRadius:62};
    const radii=w.radii;
    w.radii=function(game){
      const result=radii.call(this,game);
      // Growing the scatter disk also grows each strike's footprint proportionally.
      const area=this.cfg.area(this.level);
      result.tr=area>0?result.area*this.cfg.tickRadius/area:this.cfg.tickRadius;
      return result;
    };
    return w;
  };
  // Populate 75-node specialization trees for Extended Class Awakening (ninja_master, gunslinger_master).
  const awakenedSpecs = [
    { id: 'ninja_master', template: 'assassin' },
    { id: 'gunslinger_master', template: 'hunter' },
  ];
  for (const def of awakenedSpecs) {
    if (!Object.values(nodes).some(n => n.job === def.id)) {
      const srcNodes = Object.values(nodes).filter(n => n.job === def.template);
      const remapId = id => id.startsWith(def.template + '.') ? def.id + id.slice(def.template.length) : id;
      for (const n of srcNodes) {
        const newId = remapId(n.id);
        const clone = { ...n, id: newId, job: def.id };
        if (typeof n.req === 'string') clone.req = remapId(n.req);
        else if (Array.isArray(n.req)) clone.req = n.req.map(remapId);
        nodes[newId] = clone;
      }
      // The saved IDs and graph stay stable. expandedTrees replaces the
      // template effects and titles after both trees have been copied.
    }
  }
  // Phase 2: transcendent jobs (rank 3) inherit their 2nd-job tree, then gain
  // a gold branch (branch 3) of new trans skills as learn nodes. The branch
  // draws on the trans job's own talent pool (Job Lv up to 70).
  // Skill ids follow the Phase 2 design doc §3.2 (rAthena Ep 9 + later wave).
  const transcendentSpecs = [
    { id: 'lord_knight', template: 'knight', skills: ['aura_blade','parrying','lk_concentration','tension_relax','frenzy','spiral_pierce','traumatic_blow','vital_strike'] },
    { id: 'paladin', template: 'crusader', skills: ['gloria_domini','martyrs_reckoning','battle_chant','shield_chain'] },
    { id: 'high_wizard', template: 'wizard', skills: ['soul_drain','stave_crasher','mystical_amplification','napalm_vulcan','ganbantein','gravitation_field'] },
    { id: 'professor', template: 'sage', skills: ['indulge','soul_exhale','soul_siphon','mind_breaker','foresight','blinding_mist','fiber_lock','double_casting'] },
    { id: 'sniper', template: 'hunter', skills: ['falcon_eyes','falcon_assault','focused_arrow_strike','wind_walker'] },
    { id: 'clown', template: 'bard', skills: ['vulcan_arrow','sheltering_bliss','marionette_control','hermode','tarot_card'] },
    { id: 'gypsy', template: 'bard', skills: ['vulcan_arrow','sheltering_bliss','marionette_control','hermode','tarot_card'] },
    { id: 'whitesmith', template: 'blacksmith', skills: ['shattering_strike','create_coins','create_nuggets','cart_boost','upgrade_weapon','cart_termination','maximum_power_thrust'] },
    { id: 'creator', template: 'alchemist', skills: ['aid_condensed_potion','full_protection','acid_demonstration'] },
    { id: 'high_priest', template: 'priest', skills: ['assumptio','basilica','meditatio','mana_recharge'] },
    { id: 'champion', template: 'monk', skills: ['raging_palm_strike','glacier_fist','chain_crush_combo','zen'] },
    { id: 'assassin_cross', template: 'assassin', skills: ['advanced_katar_mastery','enchant_deadly_poison','soul_destroyer','meteor_assault','create_deadly_poison'] },
    { id: 'stalker', template: 'rogue', skills: ['stealth','counter_instinct','preserve','divest_all'] },
  ];
  for (const def of transcendentSpecs) {
    if (!Object.values(nodes).some(n => n.job === def.id)) {
      const srcNodes = Object.values(nodes).filter(n => n.job === def.template);
      const remapId = id => id.startsWith(def.template + '.') ? def.id + id.slice(def.template.length) : id;
      for (const n of srcNodes) {
        const newId = remapId(n.id);
        const clone = { ...n, id: newId, job: def.id };
        const name=Object.getOwnPropertyDescriptor(n,'name');
        if(name?.get)Object.defineProperty(clone,'name',name);
        if (typeof n.req === 'string') clone.req = remapId(n.req);
        else if (Array.isArray(n.req)) clone.req = n.req.map(remapId);
        nodes[newId] = clone;
      }
      def.skills.forEach((skillId, i) => {
        const skill = skills[skillId];
        if (!skill) return;
        const id = def.id + '.3.' + skillId;
        nodes[id] = {id,job:def.id,branch:3,row:Math.floor(i/4),col:i%4};
        learn(nodes[id],skillId,skill,skill.maxLevel);
      });
      // Branch titles update when a player switches languages in the panel.
      if (trees && trees[def.template] && !trees[def.id]) {
        const first = skills[def.skills[0]];
        trees[def.id] = [...trees[def.template], {get name(){return text('轉生技能','Transcendent skills')},
          icon:first?.icon??'sm_sword',get desc(){return text('轉生後習得的新主動技能。','Active skills unlocked by rebirth.')}}];
      }
    }
  }
  const text=(zh,en)=>language()==='en'?en:zh;
  if(trees){
    expandedTrees(nodes,trees,skills,jobSkills,text);
    thirdTrees(nodes,trees,jobs,skills,jobSkills,text);
  }
  for (const job of jobs.filter(job => job.rank === 2 || job.rank === 3 || job.rank === 4)) {
    const paths = new Map();
    for (const node of Object.values(nodes).filter(node => node.job === job.id && node.path)) {
      const key = node.branch + ':' + node.path;
      if (!paths.has(key)) paths.set(key, []);
      paths.get(key).push(node);
    }
    for (const path of paths.values()) {
      path.sort((a,b) => a.row-b.row);
      for (let i=1; i<path.length; i++) {
        const parent=path[i-1], child=path[i];
        child.req=parent.id;
        if (i<path.length-1) child.coffeeNeeds={[parent.id]:Math.min(2,parent.maxRank)};
      }
    }
  }
  // Mount node (branch 0, p0) is the row-0 point pool: maxRank 5 lets the
  // row-1 gate (5 points) be reached. The trans clones were made before
  // this patch ran, so their p0 stayed maxRank 1 and no row-1+ node in
  // the trans tree could ever validate — apply it to the clones too.
  for (const job of ['knight','crusader','lord_knight','paladin']) {
    const mount=nodes[job+'.0.p0'], ride=mount.stat, description=mount.desc;
    mount.maxRank=5;
    mount.stat=(stats,rank)=>{ride(stats,rank); stats.vit+=rank};
    mount.desc=rank=>description(rank)+' · VIT +'+rank;
    const dependent=(job==='knight'||job==='lord_knight')?['p1','p2']:['p1','p2','p3'];
    for (const key of dependent) {
      const talent=nodes[job+'.0.'+key];
      talent.req=mount.id;
      talent.coffeeNeeds={[mount.id]:1};
    }
  }
}

// A branch can be chosen for its active pair or the accompanying passives.
// The values are additive to the same stats used by equipment and old trees.
const disciplines=[
  [['damageMult',.01,'sm_bash','傷害','Damage'],['critChance',.005,'ac_owl','暴擊率','Critical chance'],
   ['critMult',.025,'sm_fatalblow','暴擊傷害','Critical damage'],['bossEliteMult',.015,'al_demonbane','首領及菁英傷害','Boss and elite damage']],
  [['dex',1,'ac_concentration','靈巧','DEX'],['speedMult',.01,'al_incagi','移動速度','Move speed'],
   ['haste',.01,'ac_double','加速','Haste'],['luk',1,'tf_steal','幸運','LUK']],
  [['maxHp',6,'sm_endure','生命上限','Max HP'],['vit',1,'al_angelus','體質','VIT'],
   ['flee',.005,'tf_miss','迴避','Dodge'],['agi',1,'tf_backsliding','敏捷','AGI']],
];
function passive(node,def,maxRank,text){
  const [key,step,icon,zh,en]=def;
  node.maxRank=maxRank;
  node.icon=icon;
  Object.defineProperty(node,'name',{configurable:true,enumerable:true,get:()=>text(zh,en)});
  node.stat=(stats,rank)=>{stats[key]+=step*rank};
  node.desc=rank=>node.name+' +'+(step<1?Number((step*rank*100).toFixed(1))+'%':step*rank);
}
function learn(node,skillId,skill,maxRank){
  Object.defineProperty(node,'name',{configurable:true,enumerable:true,get:()=>skill.name});
  Object.assign(node,{learn:skillId,icon:skill.icon,maxRank,desc:rank=>skill.desc(rank)});
}
function expandedTrees(nodes,trees,skills,jobSkills,text){
  const titles={
    ninja_master:[['忍刀','Shinobi'],['風魔','Wind demon'],['遁術','Ninjutsu']],
    gunslinger_master:[['火網','Crossfire'],['破甲','Piercing'],['重砲','Artillery']],
  };
  const labels={dmg:['傷害','Damage'],cd:['冷卻縮減','Cooldown reduction'],duration:['持續時間','Duration'],
    reach:['射程','Reach'],area:['範圍','Area'],speed:['彈速','Projectile speed']};
  for(const [job,branches] of Object.entries(titles)){
    const ids=jobSkills[job];
    if(ids?.length!==6)throw new Error('Invalid expanded skill list for '+job);
    trees[job]=branches.map(([zh,en],branch)=>{
      const pair=ids.slice(branch*2,branch*2+2);
      const paths={};
      const group=Object.values(nodes).filter(n=>n.job===job&&n.branch===branch).sort((a,b)=>a.row-b.row);
      const mapping=new Map(group.filter(n=>n.learn).map((n,i)=>[n.learn,pair[i]]));
      // Each spec must still take all 70 points with one path per skill.
      const stats=[...disciplines[branch],...disciplines[(branch+1)%3].slice(0,3)];
      for(const node of group){
        for(const field of ['stat','mod','gearStat','start','needsShield','weapons'])delete node[field];
        if(node.learn){
          const id=mapping.get(node.learn);
          learn(node,id,skills[id],1);
          continue;
        }
        if(!node.path){passive(node,stats.shift(),8,text);continue}
        const [old,lane]=node.path.split('.');
        const id=mapping.get(old),skill=skills[id],quick=lane==='a';
        node.path=id+'.'+lane;
        const type=skill.type;
        const range=type==='buff'?'duration':type==='single'?'reach':type==='projectile'?'speed':'area';
        const seq=quick?['cd',range,'cd','cd']:[range,type==='buff'?'cd':'dmg',range,type==='buff'?'duration':'dmg'];
        const path=paths[node.path]??={get name(){return quick?text('連發','Rapid'):text('強化','Potency')},
          get desc(){return skill.name+' · '+this.name},count:0};
        const key=seq[path.count++];
        const step=node.row===9?(key==='cd'?.09:.18):(key==='cd'?.03:.055);
        node.icon=skill.icon;
        node.mod={skill:id,per:{[key]:step}};
        Object.defineProperty(node,'name',{configurable:true,enumerable:true,
          get:()=>skill.name+' · '+path.name+' '+text(...labels[key])});
        node.desc=rank=>text(...labels[key])+' +'+Number((step*rank*100).toFixed(1))+'%';
      }
      return {get name(){return text(zh,en)},icon:skills[pair[0]].icon,paths,
        get desc(){return pair.map(id=>skills[id].name).join(' · ')}};
    });
  }
}

function thirdTrees(nodes,trees,jobs,skills,jobSkills,text){
  const labels=[['強攻','Offense'],['機動','Mobility'],['守備','Defense']];
  for(const job of jobs.filter(j=>j.rank===4)){
    const ids=jobSkills[job.id];
    if(!ids?.length)continue;
    // Third-job points can be split freely without changing the old spec.
    // Three short passive tracks also keep jobs with low skill caps playable.
    trees[job.id]=disciplines.map((stats,branch)=>{
      stats.forEach((def,index)=>{
        const id=job.id+'.'+branch+'.p'+index;
        const node=nodes[id]={id,job:job.id,branch,row:index,col:index%2?2:1};
        passive(node,def,5,text);
      });
      return {get name(){return text(...labels[branch])},icon:stats[0][2],
        get desc(){return stats.map(([, , ,zh,en])=>text(zh,en)).join(' · ')}};
    });
    ids.forEach((skillId,i)=>{
      const id=job.id+'.3.'+skillId;
      const node=nodes[id]={id,job:job.id,branch:3,row:Math.floor(i/4),col:i%4,coffeePoints:0};
      const skill=skills[skillId];
      learn(node,skillId,skill,skill.maxLevel);
      if(skill.coffeeRankStep&&skill.maxLevel>1)node.desc=rank=>{
        if(rank===1)return skill.desc(1);
        return text('天賦效果','Talent bonus')+' +'+Math.round(100*skill.coffeeRankStep*(rank-1))+'%';
      };
    });
    trees[job.id].push({get name(){return text('三轉技能','Third job')},icon:job.third.icon,
      get desc(){return text('學習技能後，升級選卡時可選用。','Learn a skill to add it to your level-up choices.')}});
  }
}

export function requiredTalentRank(node,parent) {
  return Math.min(parent.maxRank,node.coffeeNeeds?.[parent.id] ?? parent.maxRank);
}

// Numeric fields are sampled from the original talent definitions, including conditional equipment effects.
function values(fn, rank) {
  const counter = () => new Proxy({}, {get: (obj, key) => obj[key] ?? 0});
  const stats = new Proxy({}, {get:(obj,key)=>obj[key] ?? (key==='pickupRadius'?1:0)});
  stats.ext = counter();
  fn(stats, rank);
  const result = {};
  for (const [key, value] of Object.entries(stats)) {
    if (typeof value === 'number' && Number.isFinite(value))
      result[key] = key==='pickupRadius' ? Number((value-1).toFixed(10)) : value;
  }
  for (const [key, value] of Object.entries(stats.ext)) {
    if (typeof value === 'number' && Number.isFinite(value)) result['ext.'+key] = value;
  }
  return result;
}

export function talentFields(node) {
  const fields = {};
  function add(group, data) {
    for (const [key, value] of Object.entries(data ?? {}))
      if (typeof value === 'number' && Number.isFinite(value)) fields[group+'.'+key] = value;
  }
  if (node.stat) add('stat', values(node.stat,1));
  if (node.gearStat) add('gear', values(node.gearStat.stat,1));
  if (node.learn) add('per',{dmg:0,cd:0,reach:0});
  add('per',node.mod?.per);
  add('own',node.mod?.own);
  if (node.mod?.hit) add('hit',node.mod.hit(1));
  if (node.start) fields['start.level'] = node.start.level;
  return fields;
}

function adjustedStats(original, edits, defaults) {
  return (stats, rank) => {
    const changes = edits.map(([key, value]) => {
      const target = key.startsWith('ext.') ? stats.ext : stats;
      const prop = key.startsWith('ext.') ? key.slice(4) : key;
      return {target, prop, before:target[prop] ?? 0, value, base:defaults[key]};
    });
    original(stats,rank);
    for (const {target,prop,before,value,base} of changes)
      target[prop] = before + (base ? ((target[prop] ?? before)-before)*value/base : value*rank);
  };
}

const talentSnapshots = new WeakMap();
export function applyTalents(nodes, overrides = {}) {
  if(!talentSnapshots.has(nodes))talentSnapshots.set(nodes,new Map());
  const originals=talentSnapshots.get(nodes);
  for (const [id, original] of originals) Object.assign(nodes[id],original);
  originals.clear();
  for (const [id, edit] of Object.entries(overrides)) {
    const n = nodes[id];
    if (!n) continue;
    const original = Object.fromEntries(['maxRank','req','req2','coffeeNeeds','coffeePoints','stat','gearStat','start','mod','desc'].map(k=>[k,n[k]]));
    originals.set(id,original);
    if (edit.maxRank != null) n.maxRank = edit.maxRank;
    if (edit.points != null) n.coffeePoints = edit.points;
    if (edit.requires) {
      [n.req,n.req2] = edit.requires.map(p=>p.id);
      n.coffeeNeeds = Object.fromEntries(edit.requires.map(p=>[p.id,p.rank]));
    }
    if (!edit.values || !Object.keys(edit.values).length) continue;
    const defaults = talentFields(n), groups = {};
    for (const [field,v] of Object.entries(edit.values)) {
      if (!Object.hasOwn(defaults,field)) continue;
      const i=field.indexOf('.'), group=field.slice(0,i), key=field.slice(i+1);
      (groups[group] ??= []).push([key,v]);
    }
    if (groups.stat) n.stat=adjustedStats(original.stat,groups.stat,values(original.stat,1));
    if (groups.gear) n.gearStat={...original.gearStat,stat:adjustedStats(original.gearStat.stat,groups.gear,values(original.gearStat.stat,1))};
    if (groups.start) n.start={...original.start,level:edit.values['start.level']};
    if (groups.per || groups.own || groups.hit) {
      n.mod={...(original.mod ?? {skill:n.learn}),per:{...original.mod?.per,...Object.fromEntries(groups.per ?? [])}};
      if(groups.own)n.mod.own={...original.mod.own,...Object.fromEntries(groups.own)};
      if(groups.hit)n.mod.hit=rank=>{
        const hit={...original.mod.hit(rank)};
        for(const [key,v] of groups.hit){const base=defaults['hit.'+key];hit[key]=base?hit[key]*v/base:v*rank}
        return hit;
      };
    }
    n.desc=rank=>'伺服器設定（每級） '+Object.entries({...defaults,...edit.values}).map(([k,v])=>k+' '+v).join('、');
  }
}
