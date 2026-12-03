// Runs only in the server-side Node process, using the preserved build's rules.
export function nativeRunMonsterPool(stageId) {
  const stage=pt[stageId];if(!stage)throw new Error('bad');
  const pool=new Set([...stage.waves.flatMap(w=>w.pool),...stage.bosses.map(b=>b.id)]);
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
export function nativeTransaction(doc, b, run=null) {
  if(b.op==='adminCatalog'){
    re.manifest={items:b.catalogItems,cards:b.catalogCards};
    return {
      stages:Object.fromEntries(Object.keys(pt).filter(id=>id!=='endless').map(id=>[id,Th(id)])),
      items:Object.fromEntries(Object.keys(Ae).map(id=>[id,kt(Number(id))])),
      cards:Object.fromEntries(Object.keys(Zt).map(id=>[id,jt(Number(id))]))
    };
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
      items.push(authoritative);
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
    const fail=()=>{throw new Error('bad')};
    // Generic starter armor has no jobs restriction. The authority for grants is
    // the shipped per-class starter list, not a client-supplied item or owner.
    const oldInventory=JSON.parse(doc['account.v1']??'{}').inventory??[];
    const nextInventory=JSON.parse(b.next['account.v1']??'{}').inventory??[];
    const oldUids=new Set(oldInventory.map(item=>item.uid));
    const storyGrants=new Map((b.storyItems??[]).map(item=>[item.uid,item]));
    const grants=new Map();
    for(const c of JSON.parse(b.next['characters.v1']??'[]')){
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
    for(const c of JSON.parse(b.next['characters.v1']??'[]')) {
      const old=before.get(c.id),definition=_e(c.job);
      if(definition.id!==c.job)fail();
      if(!old){if(definition.rank>=2||c.promotion||c.localSecondJob)fail();continue;}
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
        if(c.job===old.job&&!b.growth&&(c.jobLevel!==old.jobLevel||c.jobExp!==old.jobExp))fail();
        if(c.spec!==undefined&&(!Number.isInteger(c.spec)||c.spec<0||c.spec>2))fail();
        // Changing a selected specialization requires the paid authoritative op.
        if(old.spec!==undefined&&c.spec!==old.spec)fail();
        for(const [id,rank] of Object.entries(c.talents??{})) {
          const t=It[id];
          if(!t||!ao(c.job).includes(t.job)||!Number.isInteger(rank)||rank<1||rank>t.maxRank||(t.job===c.job&&(c.spec===undefined||c.spec!==t.branch)))fail();
        }
        const baseTalents=talents=>Object.fromEntries(Object.entries(talents??{}).filter(([id])=>It[id]?.job!==c.job));
        // Captured first-job saves may contain legacy prerequisites that the
        // current build no longer accepts. Preserve unchanged inherited nodes;
        // validate all newly allocated second-job nodes under current rules.
        const dependencies=same(baseTalents(c.talents),baseTalents(old.talents))
          ?RL(Object.fromEntries(Object.entries(c.talents).filter(([id])=>It[id]?.job===c.job)))
          :RL(c.talents);
        if(IL(c.job,c.jobLevel,c.talents)||!dependencies)fail();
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
    case 'partyAdmission': {
      const c=character(b.char);
      if(!b.stage)return {gs:Math.round(hl(c))};
      coffeeRules=b.settings;coffeeSelectStage(b.stage);
      const stage=pt[b.stage];
      if(!stage||stage.story||b.stage==='endless')fail();
      let diff=Sn(b.diff);
      if(stage.arena)diff=coffeeFixedDifficulty(diff);
      if(stage.season&&coffeeLimit(b.stage)==null)diff=Sn(BT(diff));
      const blocked=L3(c.id,{stage:b.stage,diff});
      const options={mult:DT(diff),easy:!stage.arena&&diff.easy===1,speed:1,
        t3:stage.arena||xn(b.stage)<Oi?0:kN(diff)};
      return {allowed:!blocked,diff,options};
    }
    case 'partyGrant': {
      a.inventory.push(...b.granted.gear);
      for(const id of b.granted.cards)a.cards[id]=(a.cards[id]??0)+1;
      if(b.granted.eggs.length)z_(null,0,b.granted.eggs);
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
      if(_e(c.job).rank!==2||c.spec===undefined)fail('missing');
      pay(Sb);
      for(const id of Object.keys(c.talents))if(It[id]?.job===c.job)delete c.talents[id];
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
      const monsters=nativeRunMonsterPool(run.stage);
      for(const [mob,count] of Object.entries(kills))if(!monsters.has(mob)||!Number.isSafeInteger(count)||count<0)fail('loot.monster');
      if(typeof counts!=='object'||Array.isArray(counts))fail('loot.drops');
      if(stage.arena){
        if(Object.keys(counts).length)fail('loot.drops');
        result={granted};break;
      }
      const overrides=run.dropRates??{};
      const cardOverrides=run.cardRates??{};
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
        if(!run.groupPool)a.cards[id]=(a.cards[id]??0)+count;
        for(let i=0;i<count;i++)granted.cards.push(id);
      };
      const successes=(rate,count)=>{
        if(rate===100)return count;
        let total=0;
        for(let i=0;i<count;i++)if(Math.random()*100<rate)total++;
        return total;
      };
      const award=(id,boss,keep=true)=>{
        const tier=xn(run.stage),quality=BE(boss==='mvp'?Fr:boss==='mini'?iy:0,!!run.request.easy,run.request.t3??0,tier>=Oi);
        const gear={...Lh(id,ig(id,quality)),quality,affixes:Sh(quality,tier,id,c.job),ilvl:Ch(run.stage),tier,isNew:true};
        if(!keep)return;
        if(!run.groupPool)a.inventory.push(gear);
        granted.gear.push(gear);
      };
      for(const [mob,values] of Object.entries(counts)){
        if(!monsters.has(mob)||!Array.isArray(values)||values.length!==2)fail('loot.drops');
        const k=kills[mob]??0;
        const n=integer(values[0],0,k*Math.max(1,Xe[mob].lootRolls??1),'loot.drops'),ncard=integer(values[1],0,k,'loot.card');
        const boss=!!Xe[mob].boss;
        const pool=(qi[mob]??[]).filter(x=>!Du(x.id));
        for(let i=0;i<n;i++){
          if(!pool.length)fail('loot.drops');
          const weights=pool.map(x=>ry(x.id,x.rate,boss));let roll=Math.random()*weights.reduce((p,v)=>p+v,0),index=0;
          while(index<weights.length-1&&(roll-=weights[index])>=0)index++;
          const id=pool[index].id;
          // Complete the original roll so settings cannot change subsequent native rolls.
          award(id,Xe[mob].boss,!Object.hasOwn(overrides,id));
        }
        const card=dg[mob];if(ncard&&!card)fail('loot.card');
        if(ncard&&!Object.hasOwn(cardOverrides,card))awardCards(card,ncard);
      }
      const owned=Bc().pets;
      for(const [id,killsOfMob] of Object.entries(kills)){
        const pet=$n[id];
        if(!killsOfMob||!pet||pet.secret||pet.from||owned[pet.id])continue;
        const chance=Math.min(1,un(!!Xe[id].boss)*(run.request.mult??1));
        if(Math.random() < -Math.expm1(killsOfMob*Math.log1p(-chance)))granted.eggs.push(pet.egg);
      }
      if(!run.groupPool&&granted.eggs.length)z_(null,0,granted.eggs);
      if(stage.season){
        granted.balls=[];const groups=new Set;
        for(const [mob,n] of Object.entries(kills))if(n>0&&sR[mob]!==undefined){
          const group=Xe[mob]?.group;if(group&&groups.has(group))continue;if(group)groups.add(group);
          const ball=sR[mob],count=group?1:n;a.materials[Fc[ball]]=(a.materials[Fc[ball]]??0)+count;
          for(let i=0;i<count;i++)granted.balls.push(ball);
        }
      }
      if(perKill.size){
        for(const [mob,k] of Object.entries(kills)){
          const pool=(qi[mob]??[]).filter(entry=>!Du(entry.id));
          if(!pool.length||!k)continue;
          const adjusted=new Set([...pool.map(entry=>entry.id).filter(id=>perKill.has(id)),...extra]);
          for(const id of adjusted){
            const rate=perKill.get(id);
            const count=successes(rate,k);
            for(let i=0;i<count;i++)award(id,Xe[mob].boss);
          }
        }
      }
      if(cardRates.kill.size){
        for(const [mob,k] of Object.entries(kills)){
          const source=dg[mob];
          if(!source||!k)continue;
          if(cardRates.kill.has(source))awardCards(source,successes(cardRates.kill.get(source),k));
          for(const id of extraCards)awardCards(id,successes(cardRates.kill.get(id),k));
        }
      }
      if(run.rollSettlement!==false&&Object.values(kills).some(n=>n>0)){
        for(const [id,rate] of perRun)if(successes(rate,1))award(id);
        for(const [id,rate] of cardRates.settlement)awardCards(id,successes(rate,1));
      }
      result={granted};break;
    }
    default:fail('unsupported');
  }
  Yo(a);
  return {doc:Jc(),...result};
}
