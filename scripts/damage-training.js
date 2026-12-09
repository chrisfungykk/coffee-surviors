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
  qe('轉職尚未開放','此職業目前沒有開放的二轉路線，請稍後再向隊長報名。',[{label:'確定',primary:true}]);return true;
}
function coffeeTrainingScript(){
  return {...pt.prontera,map:'endless',waves:[{...pt.prontera.waves[0],to:1e12,pool:['poring'],perSecond:0,maxAlive:10}],bosses:[],runLength:1e12};
}
const coffeeTrainingPresets={
  swarm:{label:'群怪（10× 波利）',mobs:Array(10).fill('poring')},
  mvp_neutral:{label:'單體 MVP — 無屬性（波利之王）',mobs:['mastering']},
  mvp_undead:{label:'單體 MVP — 不死／暗（俄塞里斯）',mobs:['osiris']},
  mvp_demon:{label:'單體 MVP — 惡魔／大型（巴風特）',mobs:['baphomet']},
  t3_pack:{label:'T3 菁英群（5× 犬妖 + 犬妖首領）',mobs:['kobold','kobold','kobold','kobold','kobold','kobold_leader']},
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
  if(!best)throw Error('地圖沒有足夠空間放置測試目標');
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
  if(!button){button=coffeeButton('傷害測試副本',null);button.id='coffee-training-entry';va('stg-close').before(button)}
  button.onclick=()=>{if(ce?.inParty()){qe('傷害測試副本','請先離開隊伍再進入單人測試。',[{label:'確定'}]);return}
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
    if(!room.account)throw Error('請先登入再進入傷害測試副本');
    await Ys();if(ih())throw Error('角色進度仍在同步，請稍後再進入');
    const reply=await et('POST','training/open',{char:id});
    if(se!==room.account)throw Error('帳號已切換');
    room.ticket=reply.ticket;coffeeUseJob(reply.job);Qo(se.id,reply.rev,reply.doc);
    room.original=structuredClone(st(id));room.draft=structuredClone(room.original);
    if(room.draft.job!==reply.job)throw Error('進場職業已變更，請重新進場');
    room.perks=_I();
    room.referenceScript=coffeeSpawnScript('prontera');
    room.rewardSettings=structuredClone(coffeeRules?.rewardRules??{});
    const c=room.draft;
    document.querySelector('#loading .loading-text').textContent='進入傷害測試副本…';gt('loading');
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
        room.meter.textContent='總傷害 '+Math.round(damage).toLocaleString()+'　DPS '+Math.round(damage/elapsed).toLocaleString();
        room.nextRead=game.time+.25;
      }
    };
    Es.ticker.add(room.tick);
  }catch(error){
    await coffeeLeaveRoom(room,true);qe('無法進入傷害測試副本',cW(error.message),[{label:'確定',primary:true}]);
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
  const hud=room.hud=coffeeElement('section',null,'coffee-training-hud');hud.setAttribute('aria-label','傷害測試副本');
  room.meter=coffeeElement('output','總傷害 0　DPS 0');room.meter.setAttribute('aria-live','off');
  room.levelReadout=coffeeElement('strong','Lv.'+room.level,'coffee-level-readout');
  hud.append(room.levelReadout,room.meter,
    coffeeButton('重置傷害統計',()=>{if(!room.game)return;room.game.dmgLog.clear();room.meterStart=room.game.time;room.meter.textContent='總傷害 0　DPS 0';}),
    coffeeButton('技能 DPS 明細',()=>coffeeDpsBreakdown(room)),
    coffeeButton('測試目標設定',()=>coffeeTargetPresetDialog(room)),
    coffeeButton('試裝寵物',()=>coffeePetTrialDialog(room)),
    coffeeButton('副本等級與選擇',()=>coffeeRunEditor(room)),
    coffeeButton('裝備與精鍊',()=>coffeeEditor(room)),
    coffeeButton('離開副本',()=>coffeeExitPrompt(room)));
  const dialog=room.dialog=coffeeElement('dialog',null,'coffee-training-dialog');
  hud.append(coffeeButton('模擬受擊',()=>{if(!room.paused)room.game.trainingHit()}));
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
  const panel=coffeeDialog(room,'離開傷害測試副本');
  const info=coffeeElement('p');
  const message=coffeeElement('p');message.setAttribute('role','alert');
  info.textContent='離開後會丟棄本場試配。正式角色資料保持原樣。';
  panel.append(info,coffeeButton('不儲存離開',()=>coffeeLeaveRoom(room,true)),coffeeButton('繼續測試',()=>coffeeResume(room)),message);
}
function coffeeEditor(room){
  const panel=coffeeDialog(room,'裝備與精鍊'),edit=structuredClone(room.draft);
  const body=coffeeElement('div'),actions=coffeeElement('div',null,'coffee-training-actions');
  const message=coffeeElement('p');message.setAttribute('role','status');
  function draw(){
      body.replaceChildren();message.textContent='';
      body.append(coffeeElement('p','選擇現有裝備來試穿或調整精鍊。只有穿戴中的裝備會影響傷害。'));
      const items=edit.inventory.filter(i=>Ae[i.itemId]&&Lo(edit,i)&&Ao(edit,Ae[i.itemId])&&au(Ae[i.itemId]));
      items.sort((a,b)=>Number(Jn(edit,b.uid))-Number(Jn(edit,a.uid)));
      for(const item of items){
        const row=coffeeElement('div',null,'coffee-gear-row'),name=ea(item),label=coffeeElement('label',name+' · '+(Jn(edit,item.uid)?'穿戴中':'背包'));
        const select=coffeeElement('select');select.setAttribute('aria-label',name+' 精鍊度');
        for(let rank=0;rank<=zs;rank++)select.add(new Option('+'+rank,rank));
        select.value=String(item.refine??0);select.onchange=()=>{item.refine=Number(select.value)};
        label.append(select);row.append(label);
        if(!Jn(edit,item.uid))row.append(coffeeButton('試穿',()=>{X5(edit,item.uid);draw()}));body.append(row);
      }
      if(!items.length)body.append(coffeeElement('p','目前沒有可供此職業測試的精鍊裝備。'));return;
    }
  const apply=coffeeButton('套用並測試',async()=>{
    if(room.busy)return;room.busy=true;apply.disabled=true;
    try{
      const sheets=await Ta(Cn(edit),edit.look,Qs(edit));
      room.game.destroy();room.game=null;room.draft=edit;room.sheets=sheets;coffeeMakeGame(room);
      await room.game.world3d.whenReady();room.nextRead=0;coffeeResume(room);
    }catch(error){message.textContent='無法套用測試配置：'+error.message;if(!room.game){await coffeeLeaveRoom(room,true);qe('無法建立測試場',cW(error.message),[{label:'確定'}])}}
    finally{room.busy=false;apply.disabled=false}
  });
  actions.append(apply,coffeeButton('取消',()=>{if(!room.busy)coffeeResume(room)}));
  panel.append(body,coffeeElement('p','套用裝備會保留測試等級，重新計算副本選擇與傷害。'),message,actions);draw();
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
  const panel=coffeeDialog(room,'副本等級與選擇');
  const levelLabel=coffeeElement('label','副本等級'),input=coffeeElement('input');
  input.type='number';input.min=String(room.startLevel);input.step='1';input.value=String(room.level);
  levelLabel.append(input);
  const message=coffeeElement('p');message.setAttribute('role','status');
  const picks=coffeeElement('div',null,'coffee-run-picks'),controls=coffeeElement('div',null,'coffee-run-controls');
  const limits=coffeeElement('dl',null,'coffee-run-balance'),owned=coffeeElement('ul',null,'coffee-run-loadout');
  limits.setAttribute('aria-label','本場選擇額度');
  function balance(label,amount){
    const cell=coffeeElement('div');
    cell.append(coffeeElement('dt',label),coffeeElement('dd',amount));
    return cell;
  }
  async function rebuild(level){
    if(room.busy)return;
    room.busy=true;panel.inert=true;
    try{await coffeeRebuildRun(room,level);draw()}
    catch(error){await coffeeLeaveRoom(room,true);qe('無法建立測試場',cW(error.message),[{label:'確定'}])}
    finally{room.busy=false;panel.inert=false}
  }
  const change=coffeeButton('套用等級',async()=>{
    const target=input.valueAsNumber;
    if(!Number.isSafeInteger(target)||target<room.startLevel||!Number.isSafeInteger(ay(target))){message.textContent='請輸入有效的副本整數等級。';return}
    if(target<room.level){await rebuild(target);return}
    coffeeTrainingLevel(room,target);draw();
  });
  const levelRow=coffeeElement('div',null,'coffee-run-controls');levelRow.append(levelLabel,change);
  function draw(){
    const g=room.game;input.value=String(g.level);message.textContent='';
    const free=g.level-room.startLevel-room.skillPicks,boxes=Math.max(0,room.credit.chests-g.chestsOpened-room.emptyChests);
    const deity=g.runItems.slots.get('skill');
    const nextDeity=deity?Hu.level+WE(g.level)*Hu.every:Hu.level;
    limits.replaceChildren(balance('剩餘技能選擇',free+' / '+(g.level-room.startLevel)),
      balance('剩餘寶箱',boxes+' / '+room.credit.chests),balance('持有 Zeny',Math.floor(g.zeny).toLocaleString()),
      balance('技能神祇',deity?'Lv.'+WE(g.level):g.level<Hu.level?'Lv.'+Hu.level+' 開放':g.needsSkillDeity()?'可選擇':'尚無適用技能'));
    const names=g.slots.map(id=>g.skillDef(id).name+' Lv.'+g.skillLevel(id));
    for(const [slot,it] of g.runItems.slots)names.push(g.runItemName(slot,it.item)+' ×'+it.vals.length);
    owned.replaceChildren(...(names.length?names:['尚未選擇']).map(name=>coffeeElement('li',name)));
    const spell=coffeeButton('選擇升級技能',()=>{room.offer={type:'skill',cards:g.rollChoices()};draw()});
    const chest=coffeeButton('開寶箱（'+g.chestCost()+' Zeny）',()=>{
      if(boxes<=0||g.zeny<g.chestCost()||room.offer)return;
      const pickup={dead:false};g.tryOpenChest(pickup);
      if(pickup.dead&&!room.offer)room.emptyChests++;
      draw();
    });
    const divine=coffeeButton(deity?'神祇 Lv.'+g.runItems.deityLevel(deity.item):'選擇技能神祇',()=>{
      room.offer={type:'deity',cards:g.skillDeitySkills()};draw();
    });
    spell.disabled=!!room.offer||free<=0;
    chest.disabled=!!room.offer||boxes<=0||g.zeny<g.chestCost();
    divine.disabled=!!room.offer||!g.needsSkillDeity();
    change.disabled=!!room.offer;
    controls.replaceChildren(spell,chest,divine);
    if(deity)controls.append(coffeeElement('small','下次神祇提升 Lv.'+nextDeity));
    picks.replaceChildren();
    if(!room.offer)return;
    const {type,cards}=room.offer;
    message.textContent='完成這次選擇後可繼續調整等級。';
    picks.append(coffeeElement('h3',({skill:'選擇升級技能',chest:'選擇寶箱獎勵',deity:'選擇技能神祇'})[type]));
    for(const card of cards){
      let label,icon;
      if(type==='deity'){label=bL(card);icon=nl(g,card)}
      else if(type==='chest'){
        const existing=g.runItems.slots.get(card.slot);
        const lines=cf(g,card.slot,card.item,existing?.item===card.item?existing.vals:[],card.value);
        label=[g.runItemName(card.slot,card.item),Ue[card.quality].name,...lines].join(' · ');icon=Li(card.slot,card.item);
      }else if(card.id==='potion'){label=d('Carne');icon=re.icons.get('meat')}
      else{
        label=[g.skillDef(card.id).name,card.isNew?'習得':'Lv.'+card.rank,c4(g,card)].filter(Boolean).join(' · ');
        icon=nl(g,card.id);
      }
      const option=coffeeButton(label,()=>{
        if(room.offer?.cards!==cards)return;
        room.offer=null;
        if(type==='skill'){g.pendingLevelUps=1;g.choose(card);room.skillPicks++}
        if(type==='chest')g.chooseChest(card);
        if(type==='deity')g.chooseSkillDeity(card);
        g.state='playing';draw();
      });
      if(icon){const img=coffeeElement('img');img.src=icon;img.alt='';option.prepend(img)}
      picks.append(option);
    }
    if(type==='skill'||type==='chest'){
      const reroll=coffeeButton('重抽候選（剩餘 '+g.perksLeft.reroll+'）',()=>{
        if(room.offer?.cards!==cards)return;
        const next=type==='skill'?g.rerollDeck(cards):g.rerollChest(cards);
        if(next?.length)room.offer={type,cards:next};
        draw();
      });
      reroll.disabled=g.perksLeft.reroll<=0;picks.append(reroll);
    }
  }
  const actions=coffeeElement('div',null,'coffee-training-actions');
  actions.append(coffeeButton('重置副本選擇',()=>rebuild(room.level)),coffeeButton('返回測試',()=>{if(!room.busy){room.game.state='playing';coffeeResume(room)}}));
  const rules=coffeeElement('details');rules.append(coffeeElement('summary','額度如何計算'),
    coffeeElement('p','每升一級可選一次技能。技能神祇從 Lv.'+Hu.level+' 開放，之後每 '+Hu.every+' 級提升。寶箱與 Zeny 依普隆德拉一般波次的擊殺掉落估算，開箱使用本場實際價格。'));
  panel.append(levelRow,limits,controls,picks,coffeeElement('h3','目前配置'),owned,rules,coffeeElement('p','降低等級或重置會清除本場選擇，並還原該等級的測試資源。'),message,actions);draw();
}

function coffeeDpsBreakdown(room){
  const panel=coffeeDialog(room,'技能 DPS 明細');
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
  table.innerHTML='<thead><tr><th>技能 / 來源</th><th>總傷害</th><th>DPS</th><th>佔比</th></tr></thead><tbody></tbody>';
  const tb=table.querySelector('tbody');
  if(!rows.length){
    const tr=document.createElement('tr');tr.innerHTML='<td colspan="4">尚無傷害紀錄</td>';tb.append(tr);
  }else{
    for(const r of rows){
      const tr=document.createElement('tr');
      const label=we[r.src]?.name??r.src;
      const pct=total>0?(r.sum/total*100).toFixed(1)+'%':'0%';
      tr.innerHTML=`<td>${Hs(String(label))}</td><td>${Math.round(r.sum).toLocaleString()}</td><td>${Math.round(r.sum/elapsed).toLocaleString()}</td><td>${pct}</td>`;
      tb.append(tr);
    }
  }
  panel.append(table,coffeeButton('重置統計',()=>{game?.dmgLog.clear();room.meterStart=game?.time??0;coffeeDpsBreakdown(room)}),coffeeButton('返回測試',()=>coffeeResume(room)));
}
function coffeeTargetPresetDialog(room){
  const panel=coffeeDialog(room,'測試目標設定');
  const cur=room.targetPreset??'swarm';
  panel.append(coffeeElement('p','切換測試目標以驗證種族、屬性與體型增傷卡片效果。'));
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
  panel.append(coffeeButton('返回測試',()=>coffeeResume(room)));
}
function coffeePetTrialDialog(room){
  const panel=coffeeDialog(room,'試裝寵物（離開後復原）');
  const cur=room.draft.pet??'';
  panel.append(coffeeElement('p','選擇任意寵物進行試裝測試，不影響正式存檔。'));
  const noneBtn=coffeeButton((!cur?'✓ ':'')+'不攜帶寵物',async()=>{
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
  panel.append(coffeeButton('返回測試',()=>coffeeResume(room)));
}
