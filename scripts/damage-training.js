// The training combat, inventory and character are independent of the live run and save.
const coffeeTrainingId='coffee_damage_test';
let coffeeTraining=null;
function coffeeJobGate(job){
  // Phase 2: High Novice and transcendent jobs are never creatable directly
  // (rebirth only, via the Valkyrie + server op). Without this, ox() would
  // return undefined for them and the creation screen would list them.
  if(job.id==="high_novice"||(job.rank??1)>=3)return false;
  const policy=coffeeRules?.jobs?.[job.id];
  if(policy===false)return false;
  if(policy===true||job.rank===2||job.tier==='extended')return undefined;
  return ox(job.id);
}
function coffeePromotionOptions(base){return sr(base).filter(job=>coffeeJobGate(job)===undefined)}
function coffeeCastleLocked(stage,c){
  if(stage!=='prt_castle'||!c||localSecondJobId(c)||!sr(c.job).length||coffeePromotionOptions(c.job).length)return false;
  qe(d('轉職尚未開放','Job change unavailable'),d('此職業目前沒有開放的二轉路線，請稍後再向隊長報名。','No second job is available for this class yet. Speak to the captain again later.'),[{label:d('確定','OK'),primary:true}]);return true;
}
function coffeeTrainingScript(){
  return {...pt.prontera,map:'endless',waves:[{...pt.prontera.waves[0],to:1e12,pool:['poring'],perSecond:0,maxAlive:10}],bosses:[],runLength:1e12};
}
const coffeeTrainingPresets={
  swarm:{get label(){return d('群怪（10× 波利）','Group of 10 Porings')},mobs:Array(10).fill('poring')},
  mvp_neutral:{get label(){return d('單體 MVP — 無屬性（波利之王）','Single MVP · Mastering (Neutral)')},mobs:['mastering']},
  mvp_undead:{get label(){return d('單體 MVP — 不死／暗（俄塞里斯）','Single MVP · Osiris (Undead / Shadow)')},mobs:['osiris']},
  mvp_demon:{get label(){return d('單體 MVP — 惡魔／大型（巴風特）','Single MVP · Baphomet (Demon / Large)')},mobs:['baphomet']},
  t3_pack:{get label(){return d('T3 菁英群（5× 犬妖 + 犬妖首領）','T3 elites · 5 Kobolds and a Kobold Leader')},mobs:['kobold','kobold','kobold','kobold','kobold','kobold_leader']},
};
function coffeePlaceTargets(game,presetKey='swarm'){
  const gap=42, bounds=game.bounds,midX=(bounds.x0+bounds.x1)/2,midY=(bounds.y0+bounds.y1)/2;
  const valid=(x,y)=>x>=bounds.x0&&x<=bounds.x1&&y>=bounds.y0&&y<=bounds.y1&&(!game.walk||game.walk.walkable(x,y));
  let best=null,distance=Infinity;
  for(let y=bounds.y0+20;y<bounds.y1-60;y+=20){
    for(let x=bounds.x0+gap*4.5;x<bounds.x1-gap*4.5;x+=20){
      const score=(midX-x)**2+(midY-y)**2;
      if(score>=distance||!valid(x,y+42))continue;
      if(Array.from({length:19},(_,i)=>valid(x+(i-9)*gap/2,y)).every(Boolean)){best={x,y};distance=score}
    }
  }
  if(!best)throw Error(d('地圖沒有足夠空間放置測試目標','Not enough room for the training targets.'));
  game.player.x=best.x;game.player.y=best.y+42;
  game.spawn=()=>{};
  const receiveHit=game.hurtPlayer.bind(game);
  game.hurtPlayer=()=>{};
  game.trainingHit=()=>{
    const attacker=game.enemies.find(enemy=>enemy.coffeeDummy);
    if(!attacker||game.player.dead)return;
    if(game.hp<=game.stats.maxHp*.1)game.healPlayer(game.stats.maxHp);
    receiveHit(Math.max(1,Math.floor(game.stats.maxHp*.08)),attacker);
  };
  const preset=coffeeTrainingPresets[presetKey]??coffeeTrainingPresets.swarm;
  const mobs=preset.mobs;
  const half=(mobs.length-1)/2;
  for(let i=0;i<mobs.length;i++){
    const mobId=Xe[mobs[i]]?mobs[i]:'poring';
    const x=best.x+(i-half)*gap,y=best.y,enemy=game.spawnEnemy(mobId,1,false,{x,y});
    if(!enemy)continue;
    enemy.coffeeDummy=true;
    // Keep ordinary maximum health for percentage-based skills, but never consume hit points.
    for(const [key,value] of Object.entries({x,y,hp:enemy.maxHp})){
      Object.defineProperty(enemy,key,{get:()=>value,set:()=>{},configurable:true});
    }
  }
  game.killEnemy=()=>{};game.vanishEnemy=()=>{};game.spawnEnemy=()=>null;
}
function coffeeElement(tag,text,cls){
  const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
}
function coffeeButton(text,fn){
  const btn=coffeeElement('button',text,'ro-btn');btn.type='button';btn.onclick=fn;return btn;
}
function coffeeTrainingEntry(c){
  let button=document.getElementById('coffee-training-entry');
  if(!button){button=coffeeButton('',null);button.id='coffee-training-entry';va('stg-close').before(button)}
  button.textContent=d('傷害測試副本','Training room');
  button.onclick=()=>{if(ce?.inParty()){qe(d('傷害測試副本','Training room'),d('請先離開隊伍再進入單人測試。','Leave your party before starting solo training.'),[{label:d('確定','OK')}]);return}
    ve('stages');void coffeeEnterTraining(c.id)};
}
function coffeeMakeGame(room){
  const c=room.draft;
  const game=new Is(Es,Oc(c),room.sheets,yg(c),room.events,coffeeTrainingId);
  room.game=game;
  game.look={look:c.look,equip:Qs(c),promotion:c.promotion};
  game.perksLeft={...room.perks};game.perksMax={...room.perks};
  game.charExp=new Iw(c,{count:1});game.recomputeStats();game.hp=game.stats.maxHp;
  coffeePlaceTargets(game,room.targetPreset??'swarm');
  room.meterStart=0;
  room.startLevel=game.level;
  room.level=Math.max(room.startLevel,room.level??game.level);
  room.skillPicks=0;room.emptyChests=0;room.offer=null;room.credit=null;
  game.gainExp=()=>{}; // The practice level is controlled by the player.
  room.economy=coffeeTrainingEconomy(game,room.seed,room.referenceScript);
  coffeeTrainingLevel(room,room.level);
}
async function coffeeEnterTraining(id){
  if(coffeeTraining)return;
  const room={id,account:se,seed:crypto.getRandomValues(new Uint32Array(1))[0],paused:true,game:null,events:{onBosses(){},onAnnounce(){},onLoot(){},onDrop(){},onGameOver(){},onLevelUp(){},onChest(cards){room.offer={type:'chest',cards}},onRoulette(){}}};
  coffeeTraining=room;
  try{
    if(!room.account)throw Error(d('請先登入再進入傷害測試副本','Sign in before entering the training room.'));
    await Ys();if(ih())throw Error(d('角色進度仍在同步，請稍後再進入','Character progress is still syncing. Try again shortly.'));
    const reply=await et('POST','training/open',{char:id});
    if(se!==room.account)throw Error(d('帳號已切換','The account has changed.'));
    room.ticket=reply.ticket;coffeeUseJob(reply.job);Qo(se.id,reply.rev,reply.doc);
    room.original=structuredClone(st(id));room.draft=structuredClone(room.original);
    if(room.draft.job!==reply.job)throw Error(d('進場職業已變更，請重新進場','Your job has changed. Please re-enter the training room.'));
    room.perks=_I();
    room.referenceScript=coffeeSpawnScript('prontera');
    room.rewardSettings=structuredClone(coffeeRules?.rewardRules??{});
    const c=room.draft;
    document.querySelector('#loading .loading-text').textContent=d('進入傷害測試副本…','Entering the training room…');gt('loading');
    Ws();Gt.hide();re.releaseScene(['endless',Hf]);re.parkMap(Hf);
    const pet=Zn(c);
    [room.sheets]=await Promise.all([Ta(Cn(c),c.look,Qs(c)),re.loadMap('endless'),
      re.loadSheets([...eW(coffeeTrainingScript()),'fx_angelwing','fx_angelfeather',...(pet?[Wo(oo(pet))]:[])])]);
    coffeeMakeGame(room);await room.game.world3d.whenReady();
    coffeeTrainingHud(room);room.paused=false;ve('loading');
    room.tick=ticker=>{
      if(room.paused||!room.game)return;
      room.game.advance(ticker.deltaMS/1000);room.game.renderWorld();
      if((room.nextRead??0)<=room.game.time){
        const game=room.game;let damage=0;
        for(const parts of game.dmgLog.values())for(const amount of parts.values())damage+=amount;
        const elapsed=Math.max(.01,game.time-(room.meterStart??0));
        room.meter.textContent=d('總傷害 ','Damage ')+Math.round(damage).toLocaleString()+'　DPS '+Math.round(damage/elapsed).toLocaleString();
        room.nextRead=game.time+.25;
      }
    };
    Es.ticker.add(room.tick);
  }catch(error){
    await coffeeLeaveRoom(room,true);qe(d('無法進入傷害測試副本','Could not enter the training room'),cW(error.message),[{label:d('確定','OK'),primary:true}]);
  }
}
async function coffeeLeaveRoom(room,closeTicket){
  if(room.tick)Es.ticker.remove(room.tick);
  if(room.escape)document.removeEventListener('keydown',room.escape,true);
  room.dialog?.remove();room.hud?.remove();
  room.game?.destroy();room.game=null;coffeeTraining=null;ve('loading');
  if(closeTicket&&room.ticket&&se===room.account)void et('POST','training/close',{ticket:room.ticket}).catch(()=>{});
  await Promise.resolve();
  if(se===room.account)await os(room.id);
}
function coffeeTrainingHud(room){
  const hud=room.hud=coffeeElement('section',null,'coffee-training-hud');hud.setAttribute('aria-label',d('傷害測試副本','Training room'));
  room.meter=coffeeElement('output',d('總傷害 0　DPS 0','Damage 0 · DPS 0'));room.meter.setAttribute('aria-live','off');
  room.levelReadout=coffeeElement('strong','Lv.'+room.level,'coffee-level-readout');
  hud.append(room.levelReadout,room.meter,
    coffeeButton(d('重置傷害統計','Reset damage'),()=>{if(!room.game)return;room.game.dmgLog.clear();room.meterStart=room.game.time;room.meter.textContent=d('總傷害 0　DPS 0','Damage 0 · DPS 0');}),
    coffeeButton(d('技能 DPS 明細','DPS by skill'),()=>coffeeDpsBreakdown(room)),
    coffeeButton(d('測試目標設定','Targets'),()=>coffeeTargetPresetDialog(room)),
    coffeeButton(d('試裝寵物','Try pets'),()=>coffeePetTrialDialog(room)),
    coffeeButton(d('副本等級與選擇','Training loadout'),()=>coffeeRunEditor(room)),
    coffeeButton(d('裝備與精鍊','Equipment and refining'),()=>coffeeEditor(room)),
    coffeeButton(d('離開副本','Leave'),()=>coffeeExitPrompt(room)));
  const dialog=room.dialog=coffeeElement('dialog',null,'coffee-training-dialog');
  hud.append(coffeeButton(d('模擬受擊','Take a hit'),()=>{if(!room.paused)room.game.trainingHit()}));
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!room.busy){dialog.close();coffeeResume(room)}});
  room.escape=event=>{
    if(event.key==='Escape'&&!dialog.open){event.preventDefault();event.stopImmediatePropagation();coffeeExitPrompt(room)}
  };
  document.addEventListener('keydown',room.escape,true);document.body.append(hud,dialog);
}
function coffeeResume(room){
  room.game?.releaseKeys();room.dialog.close();room.paused=false;
}
function coffeeDialog(room,title){
  room.paused=true;room.game.releaseKeys();const panel=room.dialog;
  panel.replaceChildren(coffeeElement('h2',title));if(!panel.open)panel.showModal();return panel;
}
function coffeeExitPrompt(room){
  const panel=coffeeDialog(room,d('離開傷害測試副本','Leave training?'));
  const info=coffeeElement('p');
  const message=coffeeElement('p');message.setAttribute('role','alert');
  info.textContent=d('離開後會丟棄本場試配。正式角色資料保持原樣。','Leaving discards your trial setup. Your saved character stays the same.');
  panel.append(info,coffeeButton(d('不儲存離開','Leave without saving'),()=>coffeeLeaveRoom(room,true)),coffeeButton(d('繼續測試','Keep training'),()=>coffeeResume(room)),message);
}
function coffeeEditor(room){
  const panel=coffeeDialog(room,d('裝備與精鍊','Equipment and refining')),edit=structuredClone(room.draft);
  const body=coffeeElement('div'),actions=coffeeElement('div',null,'coffee-training-actions');
  const message=coffeeElement('p');message.setAttribute('role','status');
  function draw(){
      body.replaceChildren();message.textContent='';
      body.append(coffeeElement('p',d('選擇現有裝備來試穿或調整精鍊。只有穿戴中的裝備會影響傷害。','Try gear from your inventory and adjust its refine level. Only equipped gear affects damage.')));
      const items=edit.inventory.filter(i=>Ae[i.itemId]&&Lo(edit,i)&&Ao(edit,Ae[i.itemId])&&au(Ae[i.itemId]));
      items.sort((a,b)=>Number(Jn(edit,b.uid))-Number(Jn(edit,a.uid)));
      for(const item of items){
        const row=coffeeElement('div',null,'coffee-gear-row'),name=ea(item),label=coffeeElement('label',name+' · '+(Jn(edit,item.uid)?d('穿戴中','Equipped'):d('背包','Inventory')));
        const select=coffeeElement('select');select.setAttribute('aria-label',name+d(' 精鍊度',' refine level'));
        for(let rank=0;rank<=zs;rank++)select.add(new Option('+'+rank,rank));
        select.value=String(item.refine??0);select.onchange=()=>{item.refine=Number(select.value)};
        label.append(select);row.append(label);
        if(!Jn(edit,item.uid))row.append(coffeeButton(d('試穿','Try on'),()=>{X5(edit,item.uid);draw()}));body.append(row);
      }
      if(!items.length)body.append(coffeeElement('p',d('目前沒有可供此職業測試的精鍊裝備。','No refinable gear is available for this job.')));return;
    }
  const apply=coffeeButton(d('套用並測試','Apply and test'),async()=>{
    if(room.busy)return;room.busy=true;apply.disabled=true;
    try{
      const sheets=await Ta(Cn(edit),edit.look,Qs(edit));
      room.game.destroy();room.game=null;room.draft=edit;room.sheets=sheets;coffeeMakeGame(room);
      await room.game.world3d.whenReady();room.nextRead=0;coffeeResume(room);
    }catch(error){message.textContent=d('無法套用測試配置：','Could not apply this setup. ')+error.message;if(!room.game){await coffeeLeaveRoom(room,true);qe(d('無法建立測試場','Could not start training'),cW(error.message),[{label:d('確定','OK')}])}}
    finally{room.busy=false;apply.disabled=false}
  });
  actions.append(apply,coffeeButton(d('取消','Cancel'),()=>{if(!room.busy)coffeeResume(room)}));
  panel.append(body,coffeeElement('p',d('套用裝備會保留測試等級，重新計算副本選擇與傷害。','Applying gear keeps your training level and recalculates your choices and damage.')),message,actions);draw();
}

// Cache one seeded reference run so changing the level cannot reroll its dropped resources.
function coffeeTrainingEconomy(game,seed,script){
  const waves=script.waves;
  const mixed=[...new Set(waves.flatMap(w=>w.pool))].filter(id=>Xe[id]&&(!Xe[id].boss||script.coffeeExtra?.includes(id)));
  const meanExp=waves.map(w=>{
    const mobs=w.pool.map(id=>Xe[id]).filter(m=>m&&!m.boss);
    return mobs.reduce((sum,m)=>sum+m.exp,0)/Math.max(1,mobs.length);
  });
  let state=seed,elapsed=0,nextElite=game.nextEliteAt,wave=0,level=game.level,xp=0,gold=0,chests=0;
  const results=new Map([[level,{gold,chests}]]);
  const expMult=game.stats.expMult;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
  const field={
    stats:{extraGemChance:game.stats.extraGemChance},partyZeny:()=>1,dropMeat(){},
    dropGem(x,y,amount){xp+=amount*expMult},
    dropPickup(kind,x,y,amount){if(kind==='chest')chests++;if(kind==='zeny')gold+=amount}
  };
  return target=>{
    if(results.has(target))return results.get(target);
    // Resources stop at the end of the reference dungeon; skill and deity progression
    // still use the chosen run level, including levels beyond a typical single clear.
    while(level<target&&elapsed<script.runLength){
      while(wave<waves.length-1&&elapsed>=waves[wave].to)wave++;
      const w=waves[wave];
      if(!w.perSecond){elapsed=wave===waves.length-1?script.runLength:w.to;continue}
      elapsed+=1/w.perSecond;
      const def=Xe[mixed[Math.floor(random()*mixed.length)]];
      if(!def||def.boss)continue;
      const elite=elapsed>=nextElite;
      if(elite)nextElite+=game.eliteEvery;
      const gemMult=qj(script,elapsed).gems*(script.gemExp??1)*(def.exp>0?meanExp[wave]/def.exp:1);
      coffeeSampleMobResources.call(field,{x:0,y:0,def,gemMult,elite},random);
      while(xp>=ay(level)){
        xp-=ay(level);level++;results.set(level,{gold,chests});
      }
    }
    return results.get(target)??{gold,chests};
  };
}
function coffeeTrainingLevel(room,level){
  const g=room.game,next=room.economy(level),previous=room.credit;
  g.zeny+=next.gold-(previous?.gold??0);room.credit=next;room.level=level;
  g.level=level;g.exp=0;g.expNext=ay(level);g.recomputeStats();g.hp=g.stats.maxHp;
  if(room.levelReadout)room.levelReadout.textContent='Lv.'+level;
}
async function coffeeRebuildRun(room,level){
  room.level=level;room.game.destroy();room.game=null;
  coffeeMakeGame(room);await room.game.world3d.whenReady();room.nextRead=0;
}
function coffeeRunEditor(room){
  const panel=coffeeDialog(room,d('副本等級與選擇','Training loadout'));
  const levelLabel=coffeeElement('label',d('副本等級','Run level')),input=coffeeElement('input');
  input.type='number';input.min=String(room.startLevel);input.step='1';input.value=String(room.level);
  levelLabel.append(input);
  const message=coffeeElement('p');message.setAttribute('role','status');
  const picks=coffeeElement('div',null,'coffee-run-picks'),controls=coffeeElement('div',null,'coffee-run-controls');
  const limits=coffeeElement('dl',null,'coffee-run-balance'),owned=coffeeElement('ul',null,'coffee-run-loadout');
  const weapon=coffeeElement('p',null,'coffee-run-basic');
  const capacity=coffeeElement('h3',null,'coffee-run-capacity');
  const extras=coffeeElement('ul',null,'coffee-run-loadout');
  limits.setAttribute('aria-label',d('本場選擇額度','Remaining picks'));
  function balance(label,amount){
    const cell=coffeeElement('div');
    cell.append(coffeeElement('dt',label),coffeeElement('dd',amount));
    return cell;
  }
  async function rebuild(level){
    if(room.busy)return;
    room.busy=true;panel.inert=true;
    try{await coffeeRebuildRun(room,level);draw()}
    catch(error){await coffeeLeaveRoom(room,true);qe(d('無法建立測試場','Could not start training'),cW(error.message),[{label:d('確定','OK')}])}
    finally{room.busy=false;panel.inert=false}
  }
  const change=coffeeButton(d('套用等級','Apply level'),async()=>{
    const target=input.valueAsNumber;
    if(!Number.isSafeInteger(target)||target<room.startLevel||!Number.isSafeInteger(ay(target))){message.textContent=d('請輸入有效的副本整數等級。','Enter a valid whole number for the run level.');return}
    if(target<room.level){await rebuild(target);return}
    coffeeTrainingLevel(room,target);draw();
  });
  const levelRow=coffeeElement('div',null,'coffee-run-controls');levelRow.append(levelLabel,change);
  function draw(){
    const g=room.game;input.value=String(g.level);message.textContent='';
    const free=g.level-room.startLevel-room.skillPicks,boxes=Math.max(0,room.credit.chests-g.chestsOpened-room.emptyChests);
    const deity=g.runItems.slots.get('skill');
    const nextDeity=deity?Hu.level+WE(g.level)*Hu.every:Hu.level;
    limits.replaceChildren(balance(d('剩餘技能選擇','Skill picks left'),free+' / '+(g.level-room.startLevel)),
      balance(d('剩餘寶箱','Chests left'),boxes+' / '+room.credit.chests),balance('Zeny',Math.floor(g.zeny).toLocaleString()),
      balance(d('技能神祇','Skill deity'),deity?'Lv.'+WE(g.level):g.level<Hu.level?d('Lv.'+Hu.level+' 開放','Unlocks at Lv.'+Hu.level):g.needsSkillDeity()?d('可選擇','Available'):d('尚無適用技能','Unavailable')));
    weapon.hidden=!g.basicAttack;
    weapon.textContent=g.basicAttack?d('普通攻擊','Basic attack')+' · '+g.skillDef(g.basicAttack).name:'';
    capacity.textContent=d('自動技能','Auto skills')+' '+g.slots.length+'/'+g.maxSkills+
      (g.slots.length>=g.maxSkills?d(' · 只可強化',' · Upgrades only'):'');
    owned.replaceChildren(...Array.from({length:g.maxSkills},(_,index)=>{
      const id=g.slots[index];
      const cell=coffeeElement('li',id?g.skillDef(id).name+' Lv.'+g.skillLevel(id):d('空格','Free')+' '+(index+1));
      if(id){
        const image=coffeeElement('img');
        image.alt='';image.src=nl(g,id);cell.prepend(image);
      }else cell.className='empty';
      return cell;
    }));
    extras.replaceChildren(...Array.from(g.runItems.slots,([slot,it])=>coffeeElement('li',g.runItemName(slot,it.item)+' ×'+it.vals.length)));
    const spell=coffeeButton(d('選擇升級技能','Pick a skill'),()=>{room.offer={type:'skill',cards:g.rollChoices()};draw()});
    const chest=coffeeButton(d('開寶箱','Open chest')+' ('+g.chestCost()+' Zeny)',()=>{
      if(boxes<=0||g.zeny<g.chestCost()||room.offer)return;
      const pickup={dead:false};g.tryOpenChest(pickup);
      if(pickup.dead&&!room.offer)room.emptyChests++;
      draw();
    });
    const divine=coffeeButton(deity?d('神祇 Lv.','Deity Lv.')+g.runItems.deityLevel(deity.item):d('選擇技能神祇','Pick a skill deity'),()=>{
      room.offer={type:'deity',cards:g.skillDeitySkills()};draw();
    });
    spell.disabled=!!room.offer||free<=0;
    chest.disabled=!!room.offer||boxes<=0||g.zeny<g.chestCost();
    divine.disabled=!!room.offer||!g.needsSkillDeity();
    change.disabled=!!room.offer;
    controls.replaceChildren(spell,chest,divine);
    if(deity)controls.append(coffeeElement('small',d('下次神祇提升 Lv.','Next deity upgrade at Lv.')+nextDeity));
    picks.replaceChildren();
    if(!room.offer)return;
    const {type,cards}=room.offer;
    message.textContent=d('完成這次選擇後可繼續調整等級。','Finish this pick before changing the run level.');
    picks.append(coffeeElement('h3',({skill:d('選擇升級技能','Pick a skill'),chest:d('選擇寶箱獎勵','Choose a chest reward'),deity:d('選擇技能神祇','Pick a skill deity')})[type]));
    for(const card of cards){
      let label,icon;
      if(type==='deity'){label=bL(card);icon=nl(g,card)}
      else if(type==='chest'){
        const existing=g.runItems.slots.get(card.slot);
        const lines=cf(g,card.slot,card.item,existing?.item===card.item?existing.vals:[],card.value);
        label=[g.runItemName(card.slot,card.item),Ue[card.quality].name,...lines].join(' · ');icon=Li(card.slot,card.item);
      }else if(card.id==='potion'){label=d('Carne');icon=re.icons.get('meat')}
      else{
        label=[g.skillDef(card.id).name,card.isNew?d('習得','Learn'):'Lv.'+card.rank,c4(g,card)].filter(Boolean).join(' · ');
        icon=nl(g,card.id);
      }
      const option=coffeeButton(label,()=>{
        if(room.offer?.cards!==cards)return;
        room.offer=null;
        if(type==='skill'){g.pendingLevelUps=1;if(g.choose(card)!==false)room.skillPicks++}
        if(type==='chest')g.chooseChest(card);
        if(type==='deity')g.chooseSkillDeity(card);
        g.state='playing';draw();
      });
      if(icon){const img=coffeeElement('img');img.src=icon;img.alt='';option.prepend(img)}
      picks.append(option);
    }
    if(type==='skill'||type==='chest'){
      const reroll=coffeeButton(d('重抽候選（剩餘 '+g.perksLeft.reroll+'）','Reroll ('+g.perksLeft.reroll+' left)'),()=>{
        if(room.offer?.cards!==cards)return;
        const next=type==='skill'?g.rerollDeck(cards):g.rerollChest(cards);
        if(next?.length)room.offer={type,cards:next};
        draw();
      });
      reroll.disabled=g.perksLeft.reroll<=0;picks.append(reroll);
    }
  }
  const actions=coffeeElement('div',null,'coffee-training-actions');
  actions.append(coffeeButton(d('重置副本選擇','Reset picks'),()=>rebuild(room.level)),coffeeButton(d('返回測試','Resume'),()=>{if(!room.busy){room.game.state='playing';coffeeResume(room)}}));
  const rules=coffeeElement('details');rules.append(coffeeElement('summary',d('額度如何計算','How picks work')),
    coffeeElement('p',d('每升一級可選一次技能。技能神祇從 Lv.'+Hu.level+' 開放，之後每 '+Hu.every+' 級提升。寶箱與 Zeny 依普隆德拉一般波次的擊殺掉落估算，開箱使用本場實際價格。',
      'Pick one skill per level. Skill deities unlock at Lv.'+Hu.level+' and improve every '+Hu.every+' levels. Chests and Zeny follow estimated Prontera drops. Chests cost the current run price.')));
  panel.append(levelRow,limits,controls,picks,weapon,capacity,owned,extras,rules,coffeeElement('p',d('降低等級或重置會清除本場選擇，並還原該等級的測試資源。','Lowering the level or resetting clears your picks and restores resources for that level.')),message,actions);draw();
}

function coffeeDpsBreakdown(room){
  const panel=coffeeDialog(room,d('技能 DPS 明細','DPS by skill'));
  const game=room.game;
  const elapsed=Math.max(.01,(game?.time??0)-(room.meterStart??0));
  const rows=[];let total=0;
  if(game?.dmgLog){
    for(const [src,parts] of game.dmgLog.entries()){
      let sum=0;for(const v of parts.values())sum+=v;
      if(sum>0){rows.push({src,sum});total+=sum;}
    }
  }
  rows.sort((a,b)=>b.sum-a.sum);
  const table=document.createElement('table');table.className='coffee-dps-table';
  table.innerHTML='<thead><tr><th>'+d('技能 / 來源','Skill / source')+'</th><th>'+d('總傷害','Damage')+'</th><th>DPS</th><th>'+d('佔比','Share')+'</th></tr></thead><tbody></tbody>';
  const tb=table.querySelector('tbody');
  if(!rows.length){
    const tr=document.createElement('tr');tr.innerHTML='<td colspan="4">'+d('尚無傷害紀錄','No damage recorded yet')+'</td>';tb.append(tr);
  }else{
    for(const r of rows){
      const tr=document.createElement('tr');
      const label=we[r.src]?.name??r.src;
      const pct=total>0?(r.sum/total*100).toFixed(1)+'%':'0%';
      tr.innerHTML=`<td>${Hs(String(label))}</td><td>${Math.round(r.sum).toLocaleString()}</td><td>${Math.round(r.sum/elapsed).toLocaleString()}</td><td>${pct}</td>`;
      tb.append(tr);
    }
  }
  panel.append(table,coffeeButton(d('重置統計','Reset stats'),()=>{game?.dmgLog.clear();room.meterStart=game?.time??0;coffeeDpsBreakdown(room)}),coffeeButton(d('返回測試','Resume'),()=>coffeeResume(room)));
}
function coffeeTargetPresetDialog(room){
  const panel=coffeeDialog(room,d('測試目標設定','Targets'));
  const cur=room.targetPreset??'swarm';
  panel.append(coffeeElement('p',d('切換測試目標以驗證種族、屬性與體型增傷卡片效果。','Switch targets to test card bonuses against different races, elements and sizes.')));
  for(const [key,preset] of Object.entries(coffeeTrainingPresets)){
    const btn=coffeeButton((key===cur?'✓ ':'')+preset.label,async()=>{
      room.targetPreset=key;
      try{
        const mobSprites=[...new Set(preset.mobs.map(id=>Xe[id]?.sprite??id))];
        await re.loadSheets(mobSprites);
      }catch{}
      room.game?.destroy();
      coffeeMakeGame(room);
      await room.game.world3d.whenReady();
      coffeeResume(room);
    });
    panel.append(btn);
  }
  panel.append(coffeeButton(d('返回測試','Resume'),()=>coffeeResume(room)));
}
function coffeePetTrialDialog(room){
  const panel=coffeeDialog(room,d('試裝寵物（離開後復原）','Try a pet during training'));
  const cur=room.draft.pet??'';
  panel.append(coffeeElement('p',d('選擇任意寵物進行試裝測試，不影響正式存檔。','Try any pet. Your saved pet returns when you leave.')));
  const noneBtn=coffeeButton((!cur?'✓ ':'')+d('不攜帶寵物','No pet'),async()=>{
    delete room.draft.pet;
    room.game?.destroy();coffeeMakeGame(room);await room.game.world3d.whenReady();coffeeResume(room);
  });
  panel.append(noneBtn);
  for(const pet of Fo){
    const btn=coffeeButton((cur===pet.id?'✓ ':'')+(Aa(pet.id)||pet.id),async()=>{
      room.draft.pet=pet.id;
      room.game?.destroy();coffeeMakeGame(room);await room.game.world3d.whenReady();coffeeResume(room);
    });
    panel.append(btn);
  }
  panel.append(coffeeButton(d('返回測試','Resume'),()=>coffeeResume(room)));
}
