// Runs only in the server-side Node process, using the preserved build's rules.
export function nativeRunMonsterPool(stageId, extra=[]) {
  const stage=pt[stageId];if(!stage)throw new Error('bad');
  const pool=new Set([...extra,...stage.waves.flatMap(w=>w.pool),...stage.bosses.map(b=>b.id),...(stage.rare?.id?[stage.rare.id]:[])]);
  // Summon targets are registered by the original skill constructors (Kt/Lg).
  // Iterate the closure so summons that summon other monsters are also covered.
  for(const mob of pool) {
    const hatch=Xe[mob]?.hatch?.id;
    if(hatch)pool.add(hatch);
    // Argiope's skill registers the egg, then summons the hatchling in its timer callback.
    if(mob==='argiope_egg')pool.add('argiope_spawn');
    for(const action of [...Ec[mob]??[],...QF[mob]??[],...S1[mob]??[]]) {
      const targets=Dh.get(action.run);
      for(const target of Array.isArray(targets)?targets:targets?[targets]:[]) {
        if(!Xe[target])throw new Error('bad');
        pool.add(target);
      }
    }
  }
  return pool;
}
export function nativeSecondJobLoadout(doc,id) {
  cg(1);Uu(doc);
  const c=js().find(c=>c.id===id);if(!c)throw new Error('missing');
  const loadout=yg(c);
  return {job:c.job,classId:Oc(c).id,rank:Oc(c).rank,learned:loadout.learned,starts:loadout.starts,jobLevel:c.jobLevel,castle:Ym(c,We.findIndex(s=>s.id==='prt_castle'),1e6)};
}
export function nativeSecondJobCastleSettlement(doc,id,job) {
  cg(1);Uu(doc);const c=js().find(c=>c.id===id);
  if(!Aw(c,job)||c.job!==_e(job).base)throw new Error('bad');
  const result=Rw(c,{stage:'prt_castle',win:true,mvps:['high_orc'],time:90,kills:1,level:1,baseExp:0,jobExp:100,loot:[],cards:[],eggs:[]});
  return {doc:Jc(),result};
}
export function configureDungeonRewards(settings){coffeeRules={...coffeeRules,rewardRules:settings}}
let configuredJobs = new Set();
export function configureTalents(settings) {
  coffeeConfigure(settings);
  if (settings.economyRules || settings.stageRules) coffeeApplyEconomyAndStages(settings);
  settings=coffeeJobSnapshot(settings,coffeeActiveJob);
  configuredJobs = new Set([...Object.keys(settings ?? {}),...Object.keys(settings?.$slots??{}),...Object.keys(settings?.$layout??{})].map(id => It[id]?.job).filter(Boolean));
}
function validConfiguredAllocation(character, previous) {
  const next = character.talents ?? {}, before = previous?.talents ?? {};
  const valid = (node, tree) => s5(node,tree) && GP(node,tree) && !a5(node,tree);
  for (const [id,rank] of Object.entries(next)) {
    const node = It[id], oldRank = before[id] ?? 0;
    if (!node || node.coffeeRemoved || !ao(character.job).includes(node.job) || !Number.isInteger(rank) || rank < 1) return false;
    if (rank > node.maxRank && rank > oldRank) return false;
    if (!valid(node,next) && (rank > oldRank || valid(node,before))) return false;
  }
  return !IL(character.job,character.jobLevel,next);
}

function validThirdJob(character, definition) {
  const stamp=character.localThirdJob;
  if(definition.rank!==4)return stamp===undefined;
  const route=definition.third;
  return !!route && stamp?.version===1 &&
    stamp.source===route.source && stamp.job===route.id &&
    stamp.baseLevel===99 && stamp.baseJobLevel===70 &&
    Number.isSafeInteger(stamp.at) && stamp.at>0 &&
    (!route.gender || (character.look?.gender??'m')===route.gender) &&
    Number.isInteger(character.level) && character.level>=stamp.baseLevel &&
    Number.isFinite(character.exp) && character.exp>=0;
}

function equippedOwners(roster) {
  const owners=new Map();
  for(const c of roster)for(const uid of Object.values(c.equipped??{}))if(uid!=null)
    owners.set(uid,owners.has(uid)?null:c.id);
  return owners;
}

// Character equipment is stored as slot → inventory UID. Use the actual
// client predicates for class, gender, binding, slot and two-handed weapons.
function validThirdGear(character, inventory, equippedBy) {
  if(!character.look)return false;
  const used=new Set();
  for(const [slot,uid] of Object.entries(character.equipped??{})) {
    if(uid==null)continue;
    const item=inventory.get(uid), def=item&&Ae[item.itemId];
    if(!def || !Ao(character,def,item) || !Lo(character,item) || !W5(character.job,def,slot))return false;
    if(used.has(uid) || equippedBy.get(uid)!==character.id)return false;
    if(slot==='weapon' && Vo(def) && character.equipped.shield)return false;
    used.add(uid);
  }
  return true;
}

// Resolve the saved items before js() can repair a stale or duplicate slot.
// Ym and hl are also used by the stage cards. Difficulty checks use the same
// bit mask as the run request, so a solo player cannot skip the extra GS.
function expeditionAdmission(doc,b,diff) {
  const index=We.findIndex(entry=>entry.id===b.stage),entry=We[index];
  if(!entry)throw new Error('bad');
  const roster=JSON.parse(doc['characters.v1']??'[]');
  const inventory=JSON.parse(doc['account.v1']??'{}').inventory??[];
  const saved=roster.find(c=>c.id===b.char);
  if(!saved)throw new Error('missing');
  const c={...saved,inventory,equipped:saved.equipped??{}};
  const job=_e(c.job),missing=[];
  if(!coffeeStageOpen(b.stage))missing.push('disabled');
  const items=new Map(inventory.map(i=>[i.uid,i]));
  if(items.size!==inventory.length||!validThirdGear(c,items,equippedOwners(roster)))missing.push('equipment');
  const score=hl(c),state=Ym(c,index,score);
  if(b.stage==='splendide'){
    if(!state.thirdOk||job.rank!==4||!validThirdJob(c,job))missing.push('thirdJob');
    if(!state.niflheimOk)missing.push('niflheim');
  }else{
    if(!state.transOk||!state.noviceOk||!validThirdJob(c,job))missing.push('trans');
    if(!state.mvpOk)missing.push('mvp');
  }
  if(!state.jobOk)missing.push('jobLevel');
  if(!state.storyOk)missing.push('story');
  const requiredGs=Eu(entry.gsMin,Cu(diff));
  if(!state.gsOk||score<requiredGs)missing.push('gs');
  return {allowed:missing.length===0,missing,gs:Math.floor(score),requiredGs};
}
// Store only encounter counts and discovery in party reports. The server
// derives the jewel from the recipient's seed when the trip is settled.
function nativeJewelReport(stage,kills,counts){
  const bosses={};
  if(!coffeeJewelStage(stage))return bosses;
  for(const [mob,n] of Object.entries(kills)){
    if(!n||!Xe[mob].boss||Xe[mob].t3)continue;
    const members=coffeeJewelBosses(stage,mob);
    if(members[0]!==mob)continue;
    const completed=Math.min(...members.map(id=>kills[id]??0));
    const entry=counts[mob];
    const discs=Array.isArray(entry)&&Array.isArray(entry[0])?(entry[3]??{}):(entry?.[2]??{});
    if(completed)bosses[mob]={count:completed,discs};
  }
  return bosses;
}
function nativeBossJewels(seed,easy,bosses,discovery,percent){
  const jewels={};
  for(const [mob,{count,discs}] of Object.entries(bosses)){
    const rolls=Math.max(1,Xe[mob].lootRolls??1);
    for(let kill=1;kill<=count;kill++)for(let r=0;r<rolls;r++){
      const jewel=coffeeJewelRoll(seed,mob,(kill-1)*rolls+r+1,discs[kill]??discovery,easy,percent);
      if(jewel)jewels[jewel.key]=(jewels[jewel.key]??0)+1;
    }
  }
  return jewels;
}
function creditBossJewels(account,jewels){
  for(const [key,count] of Object.entries(jewels)){
    account.jewels??={};
    account.jewels[key]=(account.jewels[key]??0)+count;
  }
}
export function nativeTransaction(doc, b, run=null) {
  if(b.char&&coffeeSkillSource?.$jobSkills)coffeeUseJob(JSON.parse(doc['characters.v1']??'[]').find(c=>c.id===b.char)?.job);
  if(b.op==='repairGear'){
    // Batch the affected items only. Never normalize an entire player document here.
    return {gear:b.entries.map(({item,job})=>coffeeCompleteGear(item,En(item),job))};
  }
  if(b.op==='adminCatalog'){
    re.manifest={items:b.catalogItems,cards:b.catalogCards};
    const sources={};
    for(const [mob,entries] of Object.entries(qi)){
      const monster=Xe[mob];if(!monster)continue;
      const boss=!!monster.boss;
      const trigger=1-entries.reduce((none,e)=>none*(1-Math.min(1,ry(e.id,e.rate,boss))),1);
      const pool=entries.filter(e=>!Du(e.id)),total=pool.reduce((sum,e)=>sum+ry(e.id,e.rate,boss),0);
      for(const entry of pool){
        const source=(sources[entry.id]??={})[mob]??={chance:0,rolls:Math.max(1,monster.lootRolls??1)};
        source.chance+=trigger*ry(entry.id,entry.rate,boss)/total;
      }
    }
    return {
      difficultyDefault:MN,partyDifficultyDefault:Number(DT(Object.fromEntries(Fi.map(axis=>[axis.key,axis.max]))).toFixed(3)),
      jobDefaults:Object.fromEntries([...Wt,...za].map(job=>[job.id,job.rank===4?'三轉時開放':job.rank===3?'轉生時開放':job.rank===2?'轉職時開放':'開放建立'])),
      stageDefaults:Object.fromEntries(Object.entries(pt).map(([id,s])=>[id,s.story||s.arena?1:s.season?Number(DT(BT(An)).toFixed(3)):MN])),
      cardSources:Object.fromEntries(Object.entries(dg).map(([mob,id])=>[mob,{id,rate:100*(Xe[mob]?.boss?kl.boss:kl.mob)}])),
      equipmentSources:sources,qualityWeights:Ue.map(q=>q.weight),relicTier:Oi,
      monsterQualityFloor:Object.fromEntries(Object.entries(Xe).map(([id,m])=>[id,m.boss==='mvp'?Fr:m.boss==='mini'?iy:0])),
      qualities:Ue.map(q=>d(q.name)),
      monsters:Object.fromEntries(Object.entries(Xe).map(([id,m])=>[id,d(m.name)])),
      stages:Object.fromEntries(Object.keys(pt).filter(id=>id!=='endless').map(id=>[id,Th(id)])),
      items:Object.fromEntries(Object.keys(Ae).map(id=>[id,kt(Number(id))])),
      cards:Object.fromEntries(Object.keys(Zt).map(id=>[id,jt(Number(id))]))
    };
  }
  if(b.op==='adminGiftGear'){
    const {item,quality,quantity}=b;
    if(!Ae[item]||!Number.isInteger(quality)||!Ue[quality]||!Number.isInteger(quantity)||quantity<1||quantity>100)throw Error('bad');
    const tier=coffeeItemRule(false,item)?.tier??1;
    return {gear:Array.from({length:quantity},()=>coffeeCompleteGear({...Lh(item,ig(item,quality)),quality,ilvl:1,isNew:true},tier))};
  }
  if(b.op==='normalizeLoad'){
    const input={...doc};
    if(input['account.v1']){
      const bag=JSON.parse(input['account.v1']);
      for(const [key,empty] of Object.entries({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]})){
        if(bag[key]===null)bag[key]=empty;
      }
      for(const item of bag.inventory??[])if(item.cards==null)item.cards=[];
      input['account.v1']=JSON.stringify(bag);
    }
    cg(1);Uu(input);js();
    const stored=Jc(),next={...doc};
    for(const key of ['characters.v1','account.v1']){
      if(stored[key]!==undefined&&JSON.stringify(JSON.parse(stored[key]))!==JSON.stringify(JSON.parse(doc[key]??'null')))next[key]=stored[key];
    }
    return {doc:next};
  }
  if(b.op==='storyOffers') {
    cg(1);Uu(doc);const character=st(b.char),stage=pt[b.stage];
    if(!character||!stage?.story)throw new Error('bad');
    if(stage.storyOnly&&_e(character.job).rank<2&&character.jobLevel<50)throw new Error('bad');
    if(b.skip&&!P3(b.char,b.stage))throw new Error('bad');
    return {version:1,offers:R3(character,b.stage)};
  }
  if(b.op==='storyValidate') {
    const fail=()=>{throw new Error('bad')};
    const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
    const same=(a,c)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(c));
    const oldChars=JSON.parse(doc['characters.v1']??'[]'),nextChars=JSON.parse(b.next['characters.v1']??'[]');
    const old=oldChars.find(c=>c.id===b.char),next=nextChars.find(c=>c.id===b.char),stage=pt[b.stage];
    if(!old||!next||!stage?.story||b.offer?.version!==1||!Array.isArray(b.offer.offers))fail();
    const account=JSON.parse(b.next['account.v1']??'{}'),oldUids=new Set(JSON.parse(doc['account.v1']??'{}').inventory?.map(i=>i.uid)??[]);
    const previousChars=new Map(oldChars.map(c=>[c.id,c]));
    const initialKits=new Set(nextChars.filter(c=>!previousChars.has(c.id)||
      (!previousChars.get(c.id).starterGiven&&c.starterGiven===true)).map(c=>c.id));
    const added=(account.inventory??[]).filter(i=>!oldUids.has(i.uid)&&!(Ae[i.itemId]?.starter&&initialKits.has(i.owner)));
    const firstClear=!(old.stagesCleared??[]).includes(b.stage)&&(next.stagesCleared??[]).includes(b.stage);
    const beforeRecord=old.record??{},afterRecord=next.record??{};
    // Older clients also flagged a clear when an unfinished closing scene
    // was settled as a loss. Keep its run statistics without granting a win.
    const unfinished=firstClear&&!b.skip&&!added.length&&
      (afterRecord.runs??0)-(beforeRecord.runs??0)===1&&(afterRecord.wins??0)===(beforeRecord.wins??0)&&
      next.job===old.job&&next.promotion===old.promotion&&next.storyWeapon===old.storyWeapon&&
      same(next.storyWeaponIds,old.storyWeaponIds);
    const won=firstClear&&!unfinished;
    const expected=won&&b.offer.offers.length?1:0;
    if(added.length!==expected||added.length&&b.consumed)fail();
    const duration=(afterRecord.totalTime??0)-(beforeRecord.totalTime??0),kills=(afterRecord.totalKills??0)-(beforeRecord.totalKills??0);
    if(!Number.isFinite(b.elapsed)||b.elapsed<0||!Number.isSafeInteger(duration)||duration<0||duration>b.elapsed+8||!Number.isSafeInteger(kills)||kills<0||kills>Math.max(60,b.elapsed*90))fail();
    if(won&&((afterRecord.runs??0)-(beforeRecord.runs??0)!==(b.skip?0:1)||(afterRecord.wins??0)-(beforeRecord.wins??0)!==(b.skip?0:1)))fail();
    if(won&&!b.skip&&(duration<1||kills<1))fail();
    if(b.skip&&duration!==0)fail();
    const items=[];
    for(const item of added) {
      const offered=b.offer.offers.find(candidate=>candidate.id===item.itemId);if(!offered)fail();
      if(typeof item.uid!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(item.uid))fail();
      const fields=new Set(['uid','itemId','cards','quality','affixes','ilvl','tier','isNew','safe','unid']);
      if(Object.keys(item).some(key=>!fields.has(key)))fail();
      for(const field of ['isNew','safe'])if(Object.hasOwn(item,field)&&typeof item[field]!=='boolean')fail();
      const authoritative={...Lh(offered.id,ig(offered.id,offered.quality)),uid:item.uid,quality:offered.quality,affixes:offered.affixes,ilvl:offered.ilvl,tier:offered.tier,...offered.unid?{unid:true}:{},...Object.hasOwn(item,'isNew')?{isNew:item.isNew}:{},...Object.hasOwn(item,'safe')?{safe:item.safe}:{}};
      // Old clients generated their own random affixes before this protocol.
      // Preserve the selected item/uid, replace its attributes from the server.
      if(!b.offer.legacy&&!same(item,authoritative))fail();
      items.push(coffeeCompleteGear(authoritative,offered.tier,old.job));
    }
    const result=structuredClone(b.next);
    let unfinishedStory;
    if(unfinished){
      next.stagesCleared=next.stagesCleared.filter(id=>id!==b.stage);
      result['characters.v1']=JSON.stringify(nextChars);
      const unlocks=JSON.parse(result['achievements.v1']??'{}');
      const removeAchievement=!(JSON.parse(doc['achievements.v1']??'{}').stages??[]).includes(b.stage)&&
        !nextChars.some(c=>c.stagesCleared?.includes(b.stage));
      if(removeAchievement&&unlocks.stages?.includes(b.stage)){
        unlocks.stages=unlocks.stages.filter(id=>id!==b.stage);
        result['achievements.v1']=JSON.stringify(unlocks);
      }
      unfinishedStory={character:b.char,stage:b.stage,removeAchievement};
    }
    if(items.length){const byUid=new Map(items.map(item=>[item.uid,item]));account.inventory=account.inventory.map(item=>byUid.get(item.uid)??item);result['account.v1']=JSON.stringify(account);}
    return {doc:result,items,storyGrantsVersion:1,...unfinishedStory?{unfinishedStory}:{}};
  }
  if(b.op==='secondJobsMigrate') {
    const next=structuredClone(doc),chars=JSON.parse(next['characters.v1']??'[]'),changed=[];
    for(const c of chars)if(localActivateSecond(c))changed.push(c.id);
    if(changed.length)next['characters.v1']=JSON.stringify(chars);
    return {doc:next,changed};
  }
  if(b.op==='secondJobsValidate') {
    const before=new Map(JSON.parse(doc['characters.v1']??'[]').map(c=>[c.id,c]));
    const canonical=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
    const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
    let field='character.inventory';
    const fail=()=>{throw Object.assign(new Error('bad'),{field})};
    // Generic starter armor has no jobs restriction. The authority for grants is
    // the shipped per-class starter list, not a client-supplied item or owner.
    const oldInventory=JSON.parse(doc['account.v1']??'{}').inventory??[];
    const nextInventory=JSON.parse(b.next['account.v1']??'{}').inventory??[];
    const roster=JSON.parse(b.next['characters.v1']??'[]'), seen=new Set();
    const equippedBy=equippedOwners(roster);
    const inventory=new Map(nextInventory.map(item=>[item.uid,item]));
    for(const c of roster){
      if(seen.has(c.id))fail();
      seen.add(c.id);
    }
    const oldUids=new Set(oldInventory.map(item=>item.uid));
    const storyGrants=new Map((b.storyItems??[]).map(item=>[item.uid,item]));
    const grants=new Map();
    for(const c of roster){
      const previous=before.get(c.id);
      if(previous&&(previous.starterGiven||c.starterGiven!==true))continue;
      const remaining=new Map();
      for(const id of zu[c.job]??zu[_e(c.job).base]??[])remaining.set(id,(remaining.get(id)??0)+1);
      for(const item of oldInventory)if(item.owner===c.id&&remaining.has(item.itemId))remaining.set(item.itemId,Math.max(0,remaining.get(item.itemId)-1));
      grants.set(c.id,remaining);
    }
    for(const item of nextInventory)if(!oldUids.has(item.uid)){
      if(storyGrants.has(item.uid)){if(!same(item,storyGrants.get(item.uid)))fail();continue;}
      const definition=Ae[item.itemId];
      const candidates=item.owner===undefined?[...grants.values()]:[grants.get(item.owner)].filter(Boolean);
      const allowance=candidates.find(remaining=>(remaining.get(item.itemId)??0)>0);
      if(!definition?.starter||!allowance)fail();
      if(!Array.isArray(item.cards)||item.cards.length!==(definition.cardSlots??0)||item.cards.some(card=>card!==null))fail();
      if((item.quality??0)!==0||(item.refine??0)!==0||![0,1].includes(item.tier??1)||(item.ilvl??1)!==1||!Array.isArray(item.affixes??[])||(item.affixes??[]).length)fail();
      const fields=new Set(['uid','itemId','cards','owner','quality','refine','tier','ilvl','affixes','isNew','safe']);
      if(Object.keys(item).some(key=>!fields.has(key)))fail();
      allowance.set(item.itemId,allowance.get(item.itemId)-1);
    }
    for(const c of roster) {
      field='character.job';
      if(coffeeSkillSource?.$jobSkills&&Object.keys(coffeeSkillSource.$jobSkills).length){
        coffeeActiveJob=c.job;configureTalents(coffeeSkillSource);
      }
      const old=before.get(c.id),definition=_e(c.job);
      if(definition.id!==c.job)fail();
      // Mentors are the sole writers of advancement records. A normal save
      // may carry an existing rank 4 character even with its wave disabled.
      if(!same(c.localThirdJob,old?.localThirdJob) || !same(c.localRebirth,old?.localRebirth) ||
          !validThirdJob(c,definition) || c.promotion&&_e(c.promotion).rank===4 ||
          definition.rank===4&&old?.job!==c.job){
        field='character.advancement';fail();
      }
      const wearsT5=Object.values(c.equipped??{}).some(uid=>inventory.get(uid)?.tier===5);
      if((definition.rank===4 || wearsT5) && !validThirdGear(c,inventory,equippedBy)){
        field='character.equipment';fail();
      }
      if(old && c.job===old.job && (definition.rank===4 || b.growthChar!=null) &&
          (!b.growth || b.growthChar!=null&&b.growthChar!==c.id) &&
          ((c.level??1)!==(old.level??1) || (c.exp??0)!==(old.exp??0) ||
           (c.jobLevel??1)!==(old.jobLevel??1) || (c.jobExp??0)!==(old.jobExp??0))){
        field='character.growth';fail();
      }
      if(c.level!==undefined&&(!Number.isInteger(c.level)||c.level<1||c.level>coffeeBaseCap(c))){
        field='character.level';fail();
      }
      if(b.jobRules?.[c.job]===false && c.job!==old?.job && c.job!==old?.promotion)fail();
      if(c.promotion && b.jobRules?.[c.promotion]===false && c.promotion!==old?.promotion)fail();
      const configured=ao(c.job).some(job=>configuredJobs.has(job));
      const changedTalents=!same(c.talents??{},old?.talents??{});
      if(configured&&changedTalents&&!validConfiguredAllocation(c,old)){field='character.talents';fail()}
      if(!old){if(definition.rank>=2||c.job==='high_novice'||c.promotion||c.localSecondJob)fail();continue;}
      if(old.starterGiven===true&&c.starterGiven!==true)fail();
      if((old.stagesCleared??[]).some(stage=>pt[stage]?.story&&!(c.stagesCleared??[]).includes(stage)))fail();
      if(old.storyWeapon===true&&c.storyWeapon!==true||old.storyWeaponIds?.length&&!same(old.storyWeaponIds,c.storyWeaponIds))fail();
      if(c.job!==old.job) {
        const expected=structuredClone(old);
        if(!expected.promotion){
          if(!b.castle||definition.base!==old.job||!c.stagesCleared?.includes('prt_castle'))fail();
          expected.promotion=c.job;
        }
        if(!localActivateSecond(expected)||!same(c.localSecondJob,expected.localSecondJob)||c.job!==expected.job||c.jobLevel!==1||c.jobExp!==0||!same(c.talents,old.talents))fail();
      }else if(!same(c.localSecondJob,old.localSecondJob))fail();
      if(c.promotion!==old.promotion&&c.promotion)fail();
      if(definition.rank>=2) {
        if(c.promotion||!Number.isInteger(c.jobLevel)||c.jobLevel<1||c.jobLevel>Wi(c.job)||!Number.isFinite(c.jobExp)||c.jobExp<0)fail();
        if(c.job===old.job&&!b.growth&&(c.jobLevel!==old.jobLevel||c.jobExp!==old.jobExp)){field='character.growth';fail()}
        field='character.specialization';
        if(c.spec!==undefined&&(!Number.isInteger(c.spec)||c.spec<0||c.spec>2))fail();
        // Changing a selected specialization requires the paid authoritative op.
        if(old.spec!==undefined&&c.spec!==old.spec)fail();
        // XP and loot settlements can carry a build accepted before a balance
        // change. Only a change to that allocation or its budget needs rechecking.
        if(c.job===old.job&&!changedTalents&&c.spec===old.spec&&c.jobLevel>=old.jobLevel)continue;
        field='character.talents';
        for(const [id,rank] of Object.entries(c.talents??{})) {
          const t=It[id];
          const inherited=t?.job!==c.job&&old.job===c.job;
          if(!t||!ao(c.job).includes(t.job)||!Number.isInteger(rank)||rank<1||rank>t.maxRank&&(!(configured||inherited)||rank>(old.talents?.[id]??0))||(t.job===coffeeSpecJob(c.job)&&t.branch!==3&&(c.spec===undefined||c.spec!==t.branch)))fail();
        }
        const baseTalents=talents=>Object.fromEntries(Object.entries(talents??{}).filter(([id])=>It[id]?.job!==c.job));
        // Captured first-job saves may contain legacy prerequisites that the
        // current build no longer accepts. Preserve unchanged inherited nodes;
        // validate all newly allocated second-job nodes under current rules.
        const dependencies=same(baseTalents(c.talents),baseTalents(old.talents))
          ?RL(Object.fromEntries(Object.entries(c.talents??{}).filter(([id])=>It[id]?.job===c.job)))
          :RL(c.talents);
        if(!configured&&(IL(c.job,c.jobLevel,c.talents??{})||!dependencies))fail();
      }
    }
    return {ok:true,starterGrantsVersion:1};
  }
  cg(1);Uu(doc);
  const a=Pt(), chars=js();
  const fail=(code='bad')=>{throw new Error(code)};
  const integer=(v,min,max,code)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail(code);
  const character=id=>chars.find(c=>c.id===id)||fail('missing');
  const item=uid=>a.inventory.find(x=>x.uid===uid)||fail('missing');
  const pay=amount=>{if(!Number.isSafeInteger(amount)||amount<0||a.kafra<amount)fail('missing');a.kafra-=amount;};
  let result={};
  switch(b.op){
    case 'stageAdmission':
    case 'partyAdmission': {
      const c=character(b.char);
      if(!b.stage)return {gs:Math.round(hl(c))};
      coffeeRules=b.settings;coffeeSelectStage(b.stage);
      coffeeApplyEconomyAndStages(b.settings);
      const stage=pt[b.stage];
      if(!stage||stage.story||b.stage==='endless')fail();
      const solo=b.op==='stageAdmission';
      let diff=Sn(solo?{bossUp:b.t3&1,revenge:b.t3>>1&1,totem:b.t3>>2&1,caster:b.t3>>3&1}:b.diff,solo);
      if(stage.arena)diff=coffeeFixedDifficulty(diff);
      if(stage.season&&coffeeLimit(b.stage)==null)diff=Sn(BT(diff));
      const admission=b.stage==='niflheim'||b.stage==='splendide'
        ?expeditionAdmission(doc,b,diff)
        :{allowed:!L3(c.id,{stage:b.stage,diff})};
      if(solo)return admission;
      const options={mult:DT(diff),easy:!stage.arena&&diff.easy===1,speed:1,
        t3:stage.arena||xn(b.stage)<Oi?0:kN(diff)};
      return {...admission,diff,options};
    }
    case 'partyGrant': {
      const gear=b.granted.gear.map(x=>coffeeCompleteGear(x,En(x),chars[0]?.job));
      a.inventory.push(...gear);
      result.gear=gear;
      for(const id of b.granted.cards)a.cards[id]=(a.cards[id]??0)+1;
      if(b.granted.eggs.length)z_(null,0,b.granted.eggs);
      if(b.jewelRoll){
        const {seed,easy,bosses,discovery,mail}=b.jewelRoll;
        const jewels=nativeBossJewels(seed,easy,bosses,discovery,b.jewelRoll.percent);
        if(!mail)creditBossJewels(a,jewels);
        result.jewels=jewels;
      }
      break;
    }
    case 'petAccessory': {
      if(typeof b.pet!=='string'||!$n[b.pet]||yb(b.pet))fail('missing');
      pay(Wn);
      if(!H_(b.pet))fail('missing');
      break;
    }
    case 'secondSpecReset': {
      const c=character(b.char);
      const specJob=coffeeSpecJob(c.job);
      if(![2,3].includes(_e(specJob).rank)||c.spec===undefined)fail('missing');
      pay(Sb);
      for(const id of Object.keys(c.talents)){
        const node=It[id];
        if(node?.job===specJob && node.branch!==3)delete c.talents[id];
      }
      delete c.spec;io(c);break;
    }
    case 'towerInfo': {
      const c=character(b.char);result={progress:Xn(c),max:Wc(c),eligible:Pu(c),verified:{level:c.level,jobLevel:c.jobLevel,mvps:c.mvpsDefeated??[],promotion:c.promotion??null}};break;
    }
    case 'towerUpgrade':case 'towerSkills':case 'towerReset': {
      const c=character(b.char);if(!Pu(c))fail('missing');const p=Xn(c);
      if(b.op==='towerUpgrade'){
        const definition=Rf.find(x=>x.id===b.id);if(!definition)fail();const level=p.ups[b.id]??0,cost=iS(definition,level);
        if(level>=yv(b.id)||Lp(p)<cost)fail('missing');p.ups[b.id]=level+1;p.spent+=cost;
      }else if(b.op==='towerSkills'){
        const loadout=yg(c),pool=VE(Oc(c).id,loadout.learned).filter(({id})=>{const skill=we[id];return (!skill.needsShield||loadout.shield)&&(!skill.weapons||skill.weapons.includes(loadout.weapon?.wtype??''))}).map(x=>x.id),fixed=[...new Set(loadout.starts.map(x=>x.skill))].filter(id=>we[id]?.create);
        if(!Array.isArray(b.skills)||new Set(b.skills).size!==b.skills.length||b.skills.length+fixed.length>GE(Oc(c).rank)||b.skills.some(x=>!pool.includes(x)||fixed.includes(x)))fail();p.skills=b.skills;
      }else{pay(Al);p.ups={};p.spent=0;}
      c.endless=p;io(c);result={progress:p};break;
    }
    case 'buy': {
      const ore=integer(b.ore,1,1000000),count=integer(b.count,1,100);
      if(!Object.hasOwn(hb,ore))fail();
      pay(hb[ore]*count);a.materials[ore]=(a.materials[ore]??0)+count;break;
    }
    case 'buyWeapon': {
      const c=character(b.char),id=integer(b.id,1,1000000),def=Ae[id];
      if(!def?.starter||def.slot!=='weapon'||!Ao(c,def))fail();
      pay(Ml);a.inventory.push({...Lh(id,def.cardSlots),owner:c.id,isNew:true});break;
    }
    case 'refine': {
      const x=item(b.uid),type=au(Ae[x.itemId]);
      if(!type||(x.refine??0)>=zs)fail();
      const ore=pb(type,(x.refine??0)+1);
      if(!(a.materials[ore]>0))fail('missing');
      if(--a.materials[ore]===0)delete a.materials[ore];
      const ok=D_(x,run?.refineRates?.[(x.refine??0)+1]);result={ok};
      if(!ok){
        a.inventory=a.inventory.filter(y=>y.uid!==x.uid);
        for(const c of chars){for(const [slot,uid] of Object.entries(c.equipped))if(uid===x.uid)delete c.equipped[slot];io(c);}
      }
      break;
    }
    case 'discard': {
      const x=item(b.uid);
      if(x.safe||Zm().has(x.uid))fail('missing');
      for(const card of x.cards??[])if(card)a.cards[card]=(a.cards[card]??0)+1;
      a.inventory=a.inventory.filter(y=>y.uid!==x.uid);
      result={discarded:x.uid};break;
    }
    case 'sell': {
      if(!Array.isArray(b.uids)||!Array.isArray(b.cards)||b.uids.length>500||b.cards.length>500)fail();
      const selected=new Set(b.uids),equipped=Zm();let gained=0;
      if(selected.size!==b.uids.length)fail();
      for(const uid of selected){const x=item(uid);if(equipped.has(uid)||x.safe)fail('missing');}
      a.inventory=a.inventory.filter(x=>{
        if(!selected.has(x.uid))return true;
        gained+=Kd(x);for(const card of x.cards)if(card)a.cards[card]=(a.cards[card]??0)+1;
        return false;
      });
      const seen=new Set;
      for(const pair of b.cards){
        if(!Array.isArray(pair)||pair.length!==2||seen.has(pair[0]))fail();
        const id=integer(Number(pair[0]),1,1000000),count=integer(pair[1],1,1000000);seen.add(pair[0]);
        if((a.cards[id]??0)<count)fail('missing');
        gained+=Vd(id)*count;a.cards[id]-=count;if(!a.cards[id])delete a.cards[id];
      }
      a.kafra+=gained;result={gained};break;
    }
    case 'jcraft': {
      if(typeof b.spec!=='string'||!na(b.spec+'.0'))fail();
      if((a.dust??0)<Tr)fail('missing');pay(Ar);a.dust-=Tr;
      let n=Math.random()*A5.reduce((s,v)=>s+v,0),quality=0;
      while(quality<A5.length-1&&(n-=A5[quality])>=0)quality++;
      const key=b.spec+'.'+quality;if(!na(key))fail();
      a.jewels??={};a.jewels[key]=(a.jewels[key]??0)+1;result={key};break;
    }
    case 'jbreak': {
      if(!Array.isArray(b.jewels)||b.jewels.length>1000)fail();
      a.jewels??={};let dust=0;const seen=new Set;
      for(const [key,count] of b.jewels){const j=na(key);if(!j||seen.has(key))fail();seen.add(key);integer(count,1,1000000);if((a.jewels[key]??0)<count)fail('missing');dust+=Ul[j.quality]*count;a.jewels[key]-=count;if(!a.jewels[key])delete a.jewels[key];}
      a.dust=(a.dust??0)+dust;result={dust};break;
    }
    case 'jset':case 'junset': {
      const x=item(b.uid),def=Ae[x.itemId],holes=ub(x.tier,x.quality),hole=integer(b.hole,0,Math.max(0,holes-1));
      if(!holes||x.unid||x.owner||!def)fail();
      const slots=Array.from({length:holes},(_,i)=>x.jewels?.[i]??null);
      if(b.op==='jset'){
        const j=na(b.key);if(!j||!(a.jewels?.[b.key]>0)||h_[j.color]&&!h_[j.color].includes(def.slot))fail('missing');
        if(--a.jewels[b.key]===0)delete a.jewels[b.key];slots[hole]=b.key;
      }else{if(!slots[hole])fail('missing');slots[hole]=null;}
      x.jewels=slots;break;
    }
    case 'gacha': {
      const status=()=>({balls:Fc.map(id=>a.materials[id]??0),incense:a.materials[ku]??0});
      if(b.ball===undefined){result={gacha:status()};break;}
      character(b.char);const ball=integer(b.ball,0,2),count=integer(b.count??1,1,100),currency=Fc[ball];
      if((a.materials[currency]??0)<count)fail('missing');a.materials[currency]-=count;
      if(!a.materials[currency])delete a.materials[currency];
      const got=[],owned=Jv(),pool=dx(ball);
      for(let i=0;i<count;i++){
        if(Math.random()<.001){const card=oR[ball][Math.floor(Math.random()*oR[ball].length)];a.cards[card]=(a.cards[card]??0)+1;got.push({kind:'card',id:card});}
        else{
          const id=pool[Math.floor(Math.random()*pool.length)],dup=owned.has(id);
          if(dup)a.materials[vi[ball]]=(a.materials[vi[ball]]??0)+1;
          else owned.add(id);
          got.push({kind:'cosmetic',id,dup});
        }
      }
      const cosmetic=JSON.parse(Jc()['cosmetics.v1']??'{"owned":[],"worn":{}}');cosmetic.owned=[...owned];ds.setItem(xa('ro-survivors.cosmetics.v1'),JSON.stringify(cosmetic));
      result={...status(),frags:vi.map(id=>a.materials[id]??0),got};break;
    }
    case 'runIncense': {
      const count=a.materials[ku]??0;if(!Number.isSafeInteger(count)||count<0)fail();
      if(count>0){a.materials[ku]=count-1;if(!a.materials[ku])delete a.materials[ku];}
      result={used:count>0?1:0,inc:Math.max(0,count-1)};break;
    }
    case 'incense': {
      const ball=integer(b.ball,0,2),count=integer(b.count??1,1,100),cost=$b.incense[ball]*count,id=vi[ball];
      if((a.materials[id]??0)<cost)fail('missing');a.materials[id]-=cost;if(!a.materials[id])delete a.materials[id];
      a.materials[ku]=(a.materials[ku]??0)+count;result={incense:a.materials[ku],frags:vi.map(id=>a.materials[id]??0)};break;
    }
    case 'loot': {
      if(!run)fail();const stage=pt[run.stage],c=character(run.character_id);
      const kills=b.kills??{},counts=b.dr??{},granted={gear:[],cards:[],eggs:[]};
      const monsters=nativeRunMonsterPool(run.stage,run.extra_monsters);
      for(const [mob,count] of Object.entries(kills))if(!monsters.has(mob)||!Number.isSafeInteger(count)||count<0)fail('loot.monster');
      if(typeof counts!=='object'||Array.isArray(counts))fail('loot.drops');
      if(stage.arena){
        if(Object.keys(counts).length)fail('loot.drops');
        result={granted};break;
      }
      const overrides=run.dropRates??{};
      const cardOverrides=run.cardRates??{},equipmentRates=run.equipmentRates??{};
      const splitRates=settings=>{
        const kill=new Map(),settlement=new Map();
        for(const [id,rule] of Object.entries(settings)){
          const rate=typeof rule==='number'?rule:rule.rate;
          if(rate>0)(rule.scope==='kill'?kill:settlement).set(Number(id),rate);
        }
        return {kill,settlement};
      };
      const {kill:perKill,settlement:perRun}=splitRates(overrides);
      const cardRates=splitRates(cardOverrides);
      const natural=perKill.size?new Set(Object.values(qi).flat().filter(entry=>!Du(entry.id)).map(entry=>entry.id)):new Set();
      const extra=[...perKill.keys()].filter(id=>!natural.has(id));
      const nativeCards=new Set(Object.values(dg));
      const extraCards=[...cardRates.kill.keys()].filter(id=>!nativeCards.has(id));
      const awardCards=(id,count)=>{
        if(!count)return;
        for(let i=0;i<count;i++){
          const rolled=coffeeRollCard(id,undefined,run.stageSnapshot);
          if(rolled===null)continue;
          if(!run.groupPool)a.cards[rolled]=(a.cards[rolled]??0)+1;
          granted.cards.push(rolled);
        }
      };
      const successes=(rate,count)=>{
        if(!rate||!count)return 0;
        if(rate===100)return count;
        let total=0;
        for(let i=0;i<count;i++)if(Math.random()*100<rate)total++;
        return total;
      };
      const award=(id,boss,keep=true,qualityOverride,source)=>{
        const stageTier=xn(run.stage),tier=coffeeLootTier(id,stageTier,run.stageSnapshot),floor=boss==='mvp'?Fr:boss==='mini'?iy:0;
        const nativeGrade=qualityOverride??BE(floor,!!run.request.easy,run.request.t3??0,stageTier>=Oi);
        const quality=coffeeDropGrade(id,nativeGrade,floor,stageTier>=Oi,qualityOverride!=null);
        if(quality===null)return;
        const gear=coffeeCompleteGear({...Lh(id,ig(id,quality)),quality,ilvl:Ch(run.stage),isNew:true},tier,c.job);
        if(!keep||source!==undefined&&Object.hasOwn(equipmentRates[id]?.[source]??{},quality))return;
        if(!run.groupPool)a.inventory.push(gear);
        granted.gear.push(gear);
      };
      const dropSeed=Number.isInteger(run.dropSeed)&&run.dropSeed>0?run.dropSeed:null;
      const countValues=Object.values(counts);
      const hasLegacyCounts=countValues.some(v=>Array.isArray(v)&&typeof v[0]==='number');
      const hasSeededCounts=countValues.some(v=>Array.isArray(v)&&Array.isArray(v[0]));
      if(hasLegacyCounts&&hasSeededCounts)fail('loot.drops');
      if(stage.thirdOnly&&(dropSeed===null||hasLegacyCounts))fail('loot.drops');
      const useSeeded=dropSeed!==null&&!hasLegacyCounts;
      const awardSeededGear=(id,boss,quality,keep=true,source)=>{
        if(quality===null)return;
        const tier=coffeeLootTier(id,xn(run.stage),run.stageSnapshot);
        const gear=coffeeCompleteGear({...Lh(id,ig(id,quality)),quality,ilvl:Ch(run.stage),isNew:true},tier,c.job);
        if(!keep||source!==undefined&&Object.hasOwn(equipmentRates[id]?.[source]??{},quality))return;
        if(!run.groupPool)a.inventory.push(gear);
        granted.gear.push(gear);
      };
      if(useSeeded){
        const eco=run.dropEconomy??{};
        const qualityWeights=Array.isArray(eco.qualityWeights)&&eco.qualityWeights.length===6?eco.qualityWeights:Ue.map(q=>q.weight);
        const cardMobRate=eco.cardMobRate??kl.mob;
        const cardBossRate=eco.cardBossRate??kl.boss;
        const eggMobRate=eco.eggMobRate??coffeeEggMobRate;
        const eggBossRate=eco.eggBossRate??coffeeEggBossRate;
        const mult=run.request.mult??1;
        const easy=!!run.request.easy;
        const t3n=run.request.t3??0;
        const stageTier=xn(run.stage);
        const t3Loot=stageTier>=Oi;
        const maxDisc=Math.round(vP*1000);
        const owned=Bc().pets;
        const grantedEggs=new Set();
        for(const [mob,values] of Object.entries(counts)){
          if(!monsters.has(mob)||!Array.isArray(values)||values.length<3||values.length>6)fail('loot.drops');
          const k=kills[mob]??0;
          const mobDef=Xe[mob];
          const boss=!!mobDef.boss;
          const rolls=boss?Math.max(1,mobDef.lootRolls??1):1;
          const maxGearIdx=k*rolls;
          const gearIdx=values[0],cardIdx=values[1],gearDiscs=values[2];
          if(!Array.isArray(gearIdx)||!Array.isArray(cardIdx)||!Array.isArray(gearDiscs)||gearDiscs.length!==gearIdx.length)fail('loot.drops');
          if(values.length>=4&&values[3]!=null){
            const discs=values[3];
            if(typeof discs!=='object'||Array.isArray(discs))fail('loot.drops');
            const discEntries=Object.entries(discs);
            if(discEntries.length){
              if(!run.cap?.jewelSeed||!coffeeJewelStage(run.stage)||!boss)fail('loot.drops');
              for(const [index,disc] of discEntries){
                if(!/^[1-9]\d*$/.test(index)||Number(index)>k)fail('loot.drops');
                integer(disc,0,maxDisc,'loot.drops');
              }
            }
          }
          if(gearIdx.length>maxGearIdx)fail('loot.drops');
          if(gearIdx.length){
            let noDrop=1;
            for(const g of qi[mob]??[])noDrop*=1-Math.min(1,ry(g.id,g.rate,boss)*mult);
            const m=1-noDrop;
            const pool=(qi[mob]??[]).filter(x=>!Du(x.id)).map(x=>[x.id,ry(x.id,x.rate,boss)]);
            if(m<=0||!pool.length)fail('loot.drops');
            const floor=mobDef.boss==='mvp'?Fr:mobDef.boss==='mini'?iy:0;
            let prev=0;
            for(let i=0;i<gearIdx.length;i++){
              const idx=integer(gearIdx[i],1,maxGearIdx,'loot.drops');
              if(idx<=prev)fail('loot.drops');
              prev=idx;
              const disc=integer(gearDiscs[i],0,maxDisc,'loot.drops');
              if(rr(dropSeed,mob,idx,0)>=m)fail('loot.drops');
              const itemId=bP(rr(dropSeed,mob,idx,2),pool);
              if(itemId===null)fail('loot.drops');
              // Keep the original seeded weight intervals for old snapshots.
              // Orc Hero's legacy ID 1363 has no catalog entry to deliver.
              if(!Ae[itemId])continue;
              const nativeGrade=jk(rr(dropSeed,mob,idx,3),qualityWeights,floor,disc/1000,easy,t3n,t3Loot);
              const quality=coffeeDropGrade(itemId,nativeGrade,floor,t3Loot,false,()=>rr(dropSeed,mob,idx,7));
              awardSeededGear(itemId,mobDef.boss,quality,!Object.hasOwn(overrides,itemId),mob);
            }
          }
          if(cardIdx.length>k)fail('loot.card');
          if(cardIdx.length){
            const card=dg[mob];
            if(!card||(boss&&easy)||(boss&&stage.season))fail('loot.card');
            const cardRate=(boss?cardBossRate:easy?cardMobRate*Lk:cardMobRate)*mult;
            let prev=0;
            for(let i=0;i<cardIdx.length;i++){
              const idx=integer(cardIdx[i],1,k,'loot.card');
              if(idx<=prev)fail('loot.card');
              prev=idx;
              if(rr(dropSeed,mob,idx,1)>=cardRate)fail('loot.card');
              if(Object.hasOwn(cardOverrides,card))continue;
              const rolled=coffeeRollCard(card,()=>rr(dropSeed,mob,idx,7),run.stageSnapshot);
              if(rolled===null)continue;
              if(!run.groupPool)a.cards[rolled]=(a.cards[rolled]??0)+1;
              granted.cards.push(rolled);
            }
          }
          if(values.length>=5&&values[4]!=null){
            const eggObj=values[4];
            if(typeof eggObj!=='object'||Array.isArray(eggObj))fail('loot.drops');
            for(const key of Object.keys(eggObj))if(key!=='mob'&&key!=='princess')fail('loot.drops');
            if(Object.hasOwn(eggObj,'mob')){
              const idx=integer(eggObj.mob,1,k,'loot.drops');
              const pet=$n[mob];
              if(!pet||coffeePetEdits[pet.id]?.disabled||pet.from||!coffeeEggUnlocked(pet,run.stageSnapshot)||owned[pet.id]||grantedEggs.has(pet.id))fail('loot.drops');
              const chance=Math.min(1,(boss?eggBossRate:eggMobRate)*mult);
              if(rr(dropSeed,mob,idx,8)>=chance)fail('loot.drops');
              grantedEggs.add(pet.id);
              granted.eggs.push(pet.egg);
            }
            if(Object.hasOwn(eggObj,'princess')){
              const idx=integer(eggObj.princess,1,k,'loot.drops');
              const princess=$n.npc_princess;
              if(mobDef.boss!=='mvp'||!princess||coffeePetEdits.npc_princess?.disabled||owned.npc_princess||grantedEggs.has('npc_princess'))fail('loot.drops');
              const chance=Math.min(1,0.005*mult);
              if(rr(dropSeed,mob,idx,9)>=chance)fail('loot.drops');
              grantedEggs.add('npc_princess');
              granted.eggs.push(princess.egg);
            }
          }
          if(values.length>=6&&values[5]!=null){
            const ovList=values[5];
            if(!Array.isArray(ovList))fail('loot.drops');
            const poolIds=new Set((qi[mob]??[]).filter(entry=>!Du(entry.id)).map(entry=>entry.id));
            const floor=mobDef.boss==='mvp'?Fr:mobDef.boss==='mini'?iy:0;
            const seenOv=new Set();
            for(const entry of ovList){
              if(!Array.isArray(entry)||entry.length!==4)fail('loot.drops');
              const [type,rawId,rawIdx,rawArg]=entry;
              const id=integer(rawId,1,999999999,'loot.drops');
              const idx=integer(rawIdx,1,k,'loot.drops');
              const dedupKey=`${type}:${id}:${idx}:${rawArg}`;
              if(seenOv.has(dedupKey))fail('loot.drops');
              seenOv.add(dedupKey);
              if(type==='kg'){
                if(!poolIds.size||!perKill.has(id)||(!poolIds.has(id)&&!extra.includes(id)))fail('loot.drops');
                const disc=integer(rawArg,0,maxDisc,'loot.drops');
                const rate=perKill.get(id);
                if(rr(dropSeed,mob,idx,'kg:'+id)*100>=rate)fail('loot.drops');
                const explicitQ=overrides[id]?.quality;
                const nativeGrade=explicitQ??jk(rr(dropSeed,mob,idx,'kgq:'+id),qualityWeights,floor,disc/1000,easy,t3n,t3Loot);
                const quality=coffeeDropGrade(id,nativeGrade,floor,t3Loot,explicitQ!=null,()=>rr(dropSeed,mob,idx,'kgg:'+id));
                awardSeededGear(id,mobDef.boss,quality,true,mob);
              }else if(type==='kc'){
                const source=dg[mob];
                if(!source||!cardRates.kill.has(id)||(source!==id&&!extraCards.includes(id)))fail('loot.card');
                const rate=cardRates.kill.get(id);
                if(rr(dropSeed,mob,idx,'kc:'+id)*100>=rate)fail('loot.card');
                const rolled=coffeeRollCard(id,()=>rr(dropSeed,mob,idx,'kcv:'+id),run.stageSnapshot);
                if(rolled===null)continue;
                if(!run.groupPool)a.cards[rolled]=(a.cards[rolled]??0)+1;
                granted.cards.push(rolled);
              }else if(type==='ke'){
                const grade=integer(rawArg,0,Ue.length-1,'loot.drops');
                const rate=equipmentRates[id]?.[mob]?.[grade];
                if(!rate||rate<=0)fail('loot.drops');
                if(rr(dropSeed,mob,idx,'ke:'+id+':'+grade)*100>=rate)fail('loot.drops');
                const quality=coffeeDropGrade(id,grade,floor,t3Loot,true,()=>rr(dropSeed,mob,idx,'keg:'+id+':'+grade));
                awardSeededGear(id,mobDef.boss,quality,true);
              }else fail('loot.drops');
            }
          }
        }
        if(!run.groupPool&&granted.eggs.length)z_(null,0,granted.eggs);
      }else{
        for(const [mob,values] of Object.entries(counts)){
          if(!monsters.has(mob)||!Array.isArray(values)||![2,3].includes(values.length))fail('loot.drops');
          const k=kills[mob]??0;
          if(values.length===3){
            const discs=values[2];
            if(!run.cap?.jewelSeed||!coffeeJewelStage(run.stage)||!Xe[mob].boss||!discs||typeof discs!=='object'||Array.isArray(discs))fail('loot.drops');
            for(const [index,disc] of Object.entries(discs)){
              if(!/^[1-9]\d*$/.test(index)||Number(index)>k)fail('loot.drops');
              integer(disc,0,Math.round(vP*1000),'loot.drops');
            }
          }
          const n=integer(values[0],0,k*Math.max(1,Xe[mob].lootRolls??1),'loot.drops'),ncard=integer(values[1],0,k,'loot.card');
          const boss=!!Xe[mob].boss;
          const pool=(qi[mob]??[]).filter(x=>Ae[x.id]&&!Du(x.id));
          for(let i=0;i<n;i++){
            if(!pool.length)fail('loot.drops');
            const weights=pool.map(x=>ry(x.id,x.rate,boss));let roll=Math.random()*weights.reduce((p,v)=>p+v,0),index=0;
            while(index<weights.length-1&&(roll-=weights[index])>=0)index++;
            const id=pool[index].id;
            // Complete the original roll so settings cannot change subsequent native rolls.
            award(id,Xe[mob].boss,!Object.hasOwn(overrides,id),undefined,mob);
          }
          const card=dg[mob];if(ncard&&!card)fail('loot.card');
          if(ncard&&!Object.hasOwn(cardOverrides,card))awardCards(card,ncard);
        }
        const owned=Bc().pets;
        let mvpKills=0;
        for(const [id,killsOfMob] of Object.entries(kills)){
          if(killsOfMob&&Xe[id]?.boss==='mvp')mvpKills+=killsOfMob;
          const pet=$n[id];
          if(!killsOfMob||!pet||coffeePetEdits[pet.id]?.disabled||!coffeeEggUnlocked(pet,run.stageSnapshot)||pet.from||owned[pet.id])continue;
          const chance=Math.min(1,un(!!Xe[id].boss)*(run.request.mult??1));
          if(Math.random() < -Math.expm1(killsOfMob*Math.log1p(-chance)))granted.eggs.push(pet.egg);
        }
        const princess=$n.npc_princess;
        if(mvpKills&&princess&&!coffeePetEdits.npc_princess?.disabled&&!owned.npc_princess){
          const chance=Math.min(1,0.005*(run.request.mult??1));
          if(Math.random() < -Math.expm1(mvpKills*Math.log1p(-chance)))granted.eggs.push(princess.egg);
        }
        if(!run.groupPool&&granted.eggs.length)z_(null,0,granted.eggs);
      }
      if(stage.season){
        granted.balls=[];const groups=new Set;
        for(const [mob,n] of Object.entries(kills))if(n>0&&sR[mob]!==undefined){
          const group=Xe[mob]?.group;if(group&&groups.has(group))continue;if(group)groups.add(group);
          const ball=sR[mob],count=group?1:n;a.materials[Fc[ball]]=(a.materials[Fc[ball]]??0)+count;
          for(let i=0;i<count;i++)granted.balls.push(ball);
        }
      }
      if(!useSeeded&&perKill.size){
        for(const [mob,k] of Object.entries(kills)){
          const pool=(qi[mob]??[]).filter(entry=>!Du(entry.id));
          if(!pool.length||!k)continue;
          const adjusted=new Set([...pool.map(entry=>entry.id).filter(id=>perKill.has(id)),...extra]);
          for(const id of adjusted){
            const rate=perKill.get(id);
            const count=successes(rate,k);
            for(let i=0;i<count;i++)award(id,Xe[mob].boss,true,overrides[id]?.quality,mob);
          }
        }
      }
      if(!useSeeded&&cardRates.kill.size){
        for(const [mob,k] of Object.entries(kills)){
          const source=dg[mob];
          if(!source||!k)continue;
          if(cardRates.kill.has(source))awardCards(source,successes(cardRates.kill.get(source),k));
          for(const id of extraCards)awardCards(id,successes(cardRates.kill.get(id),k));
        }
      }
      if(run.rollSettlement!==false&&Object.values(kills).some(n=>n>0)){
        for(const [id,rate] of perRun)if(successes(rate,1))award(id,undefined,true,overrides[id]?.quality,'@run');
        for(const [id,rate] of cardRates.settlement)awardCards(id,successes(rate,1));
      }
      for(const [item,sources] of Object.entries(equipmentRates)){
        for(const [source,grades] of Object.entries(sources)){
          if(useSeeded&&source!=='@run')continue;
          const opportunities=source==='@run' ? Number(run.rollSettlement!==false&&Object.values(kills).some(n=>n>0)) : kills[source]??0;
          if(!opportunities)continue;
          for(const [grade,rate] of Object.entries(grades)){
            const count=successes(rate,opportunities);
            for(let n=0;n<count;n++)award(Number(item),Xe[source]?.boss,true,Number(grade));
          }
        }
      }
      result={granted};
      if(run.cap?.jewelSeed&&coffeeJewelStage(run.stage)){
        const bosses=nativeJewelReport(run.stage,kills,counts);
        const discovery=Math.round(1000*Math.min(vP,Math.max(0,Number.isFinite(b.disc)?b.disc:0)));
        if(run.groupPool)result.jewelReport={bosses,discovery};
        else{
          const jewels=nativeBossJewels(run.cap.jewelSeed,!!run.request.easy,bosses,discovery,run.cap.jewelRate);
          if(Object.keys(jewels).length){creditBossJewels(a,jewels);granted.jewels=jewels}
        }
      }
      break;
    }
    default:fail('unsupported');
  }
  Yo(a);
  return {doc:Jc(),...result};
}
