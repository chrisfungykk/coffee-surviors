// Seeded deterministic ground drops and pickup-gating helpers.
// Used by both the browser client and native-engine.mjs.
function coffeeQualityWeights(game){
  const w=game?.coffeeDropEco?.qualityWeights;
  if(Array.isArray(w)&&w.length===6)return w;
  return Ue.map(q=>q.weight);
}
function coffeeDropRates(game){
  const eco=game?.coffeeDropEco;
  return {
    cardMob:eco?.cardMobRate??kl.mob,
    cardBoss:eco?.cardBossRate??kl.boss,
    eggMob:eco?.eggMobRate??coffeeEggMobRate,
    eggBoss:eco?.eggBossRate??coffeeEggBossRate
  };
}
function coffeeMarkDropTaken(game,pickup){
  if(!game||!pickup?.dropMeta||pickup.coffeeTaken)return;
  pickup.coffeeTaken=true;
  const m=pickup.dropMeta;
  const r=game.dropsIdx.get(m.mob)??[[],[],[]];
  if(m.kind===0){
    if(!r[0].includes(m.idx)){
      let pos=r[0].length;
      while(pos>0&&r[0][pos-1]>m.idx)pos--;
      r[0].splice(pos,0,m.idx);
      r[2].splice(pos,0,m.disc);
    }
  }else if(m.kind===1){
    if(!r[1].includes(m.idx)){
      let pos=r[1].length;
      while(pos>0&&r[1][pos-1]>m.idx)pos--;
      r[1].splice(pos,0,m.idx);
    }
  }else if(m.kind==='egg'){
    if(r.length<4)r[3]=null;
    r[4]=r[4]??{};
    if(r[4][m.eggSlot]==null)r[4][m.eggSlot]=m.idx;
  }else if(m.kind==='ov'){
    if(r.length<4)r[3]=null;
    if(r.length<5)r[4]=null;
    r[5]=r[5]??[];
    const key=m.ov.join(':');
    if(!r[5].some(x=>x.join(':')===key))r[5].push(m.ov);
  }
  game.dropsIdx.set(m.mob,r);
}
function coffeeDropSeeded(game,enemy,isCard,idx,cardId){
  const seed=game.dropSeed,mob=enemy.def.id,ov=game.coffeeDropOv;
  let itemId,quality;
  if(isCard){
    if(!cardId)return;
    if(ov?.cardBlock?.includes(cardId))return;
    itemId=coffeeDropCard(cardId,()=>rr(seed,mob,idx,7));
    if(itemId===null)return;
    quality=Gn;
    game.onDrop?.(!!enemy.def.boss);
    game.dropPickup('drop',enemy.x+(ge()-.5)*60,enemy.y+10+ge()*20,1,itemId,quality,mob);
    const pk=game.pickups[game.pickups.length-1];
    if(pk)pk.dropMeta={mob,idx,kind:1};
  }else{
    const isBoss=!!enemy.def.boss;
    const pool=(qi[mob]??[]).filter(y=>!Du(y.id)).map(y=>[y.id,ry(y.id,y.rate,isBoss)]);
    itemId=bP(rr(seed,mob,idx,2),pool);
    if(itemId===null)return;
    const disc=Math.round(Math.max(0,Math.min(vP,game.stats.discovery))*1e3);
    const floor=enemy.def.boss==='mvp'?Fr:enemy.def.boss==='mini'?iy:0;
    const nativeGrade=jk(rr(seed,mob,idx,3),coffeeQualityWeights(game),floor,disc/1e3,game.difficulty.easy===1,game.t3n,game.t3Loot);
    quality=coffeeDropGrade(itemId,nativeGrade,floor,game.t3Loot,false,()=>rr(seed,mob,idx,7));
    if(quality===null)return;
    if(ov?.gearBlock?.includes(itemId))return;
    if(ov?.equipBlock?.[String(itemId)]?.[mob]?.includes(quality))return;
    game.onDrop?.(isBoss);
    game.dropPickup('drop',enemy.x+(ge()-.5)*60,enemy.y+10+ge()*20,0,itemId,quality,mob);
    const pk=game.pickups[game.pickups.length-1];
    if(pk)pk.dropMeta={mob,idx,kind:0,disc};
  }
}
function coffeeSeededExtraDrops(game,enemy,killIdx,gearMult){
  const seed=game.dropSeed;
  if(seed===null)return;
  const mob=enemy.def.id,isBoss=!!enemy.def.boss,rates=coffeeDropRates(game);
  // Deterministic pet egg drops (stream 8: mob pet, stream 9: Ms008 on MVP).
  const pet=$n[mob];
  if(pet&&!coffeePetEdits[pet.id]?.disabled&&!pet.from&&(!pet.secret||pet.id==='dark_snake_lord'||pet.id==='lord_of_death')&&!game.noEgg.has(pet.id)){
    const chance=Math.min(1,(isBoss?rates.eggBoss:rates.eggMob)*gearMult);
    if(rr(seed,mob,killIdx,8)<chance){
      game.noEgg.add(pet.id);
      game.onDrop?.(isBoss);
      game.dropPickup('egg',enemy.x+14,enemy.y+4,0,pet.egg,Gn,mob);
      const pk=game.pickups[game.pickups.length-1];
      if(pk)pk.dropMeta={mob,idx:killIdx,kind:'egg',eggSlot:'mob'};
    }
  }
  const princess=$n.npc_princess;
  if(enemy.def.boss==='mvp'&&princess&&!coffeePetEdits.npc_princess?.disabled&&!game.noEgg.has('npc_princess')&&!(typeof Ln==='function'?Ln()?.pets?.npc_princess:false)){
    const chance=Math.min(1,0.005*gearMult);
    if(rr(seed,mob,killIdx,9)<chance){
      game.noEgg.add('npc_princess');
      game.onDrop?.(true);
      game.dropPickup('egg',enemy.x-14,enemy.y+4,0,princess.egg,Gn,mob);
      const pk=game.pickups[game.pickups.length-1];
      if(pk)pk.dropMeta={mob,idx:killIdx,kind:'egg',eggSlot:'princess'};
    }
  }
  // Tab 7 kill-scope overrides (deterministic streams).
  const ov=game.coffeeDropOv;
  if(!ov)return;
  const weights=coffeeQualityWeights(game);
  const floor=enemy.def.boss==='mvp'?Fr:enemy.def.boss==='mini'?iy:0;
  const easy=game.difficulty.easy===1;
  const disc=Math.round(Math.max(0,Math.min(vP,game.stats.discovery))*1e3);
  if(ov.killGear?.length){
    const poolIds=new Set((qi[mob]??[]).filter(y=>!Du(y.id)).map(y=>y.id));
    if(poolIds.size){
      const allNatural=game._coffeeNaturalGear??(game._coffeeNaturalGear=new Set(Object.values(qi).flat().filter(y=>!Du(y.id)).map(y=>y.id)));
      for(const rule of ov.killGear){
        if(!poolIds.has(rule.id)&&allNatural.has(rule.id))continue;
        if(rr(seed,mob,killIdx,'kg:'+rule.id)*100>=rule.rate)continue;
        const explicitQ=rule.quality;
        const nativeGrade=explicitQ??jk(rr(seed,mob,killIdx,'kgq:'+rule.id),weights,floor,disc/1e3,easy,game.t3n,game.t3Loot);
        const q=coffeeDropGrade(rule.id,nativeGrade,floor,game.t3Loot,explicitQ!=null,()=>rr(seed,mob,killIdx,'kgg:'+rule.id));
        if(q===null||ov.equipBlock?.[String(rule.id)]?.[mob]?.includes(q))continue;
        game.onDrop?.(isBoss);
        game.dropPickup('drop',enemy.x+(ge()-.5)*60,enemy.y+10+ge()*20,0,rule.id,q,mob);
        const pk=game.pickups[game.pickups.length-1];
        if(pk)pk.dropMeta={mob,idx:killIdx,kind:'ov',ov:['kg',rule.id,killIdx,disc]};
      }
    }
  }
  if(ov.killCard?.length&&dg[mob]){
    const allCards=game._coffeeNativeCards??(game._coffeeNativeCards=new Set(Object.values(dg)));
    for(const rule of ov.killCard){
      if(dg[mob]!==rule.id&&allCards.has(rule.id))continue;
      if(rr(seed,mob,killIdx,'kc:'+rule.id)*100>=rule.rate)continue;
      const rolled=coffeeDropCard(rule.id,()=>rr(seed,mob,killIdx,'kcv:'+rule.id));
      if(rolled===null)continue;
      game.onDrop?.(isBoss);
      game.dropPickup('drop',enemy.x+(ge()-.5)*60,enemy.y+10+ge()*20,1,rolled,Gn,mob);
      const pk=game.pickups[game.pickups.length-1];
      if(pk)pk.dropMeta={mob,idx:killIdx,kind:'ov',ov:['kc',rule.id,killIdx,0]};
    }
  }
  if(ov.killEquip?.length){
    for(const rule of ov.killEquip){
      if(rule.mob!==mob)continue;
      if(rr(seed,mob,killIdx,'ke:'+rule.id+':'+rule.grade)*100>=rule.rate)continue;
      const q=coffeeDropGrade(rule.id,rule.grade,floor,game.t3Loot,true,()=>rr(seed,mob,killIdx,'keg:'+rule.id+':'+rule.grade));
      if(q===null)continue;
      game.onDrop?.(isBoss);
      game.dropPickup('drop',enemy.x+(ge()-.5)*60,enemy.y+10+ge()*20,0,rule.id,q,mob);
      const pk=game.pickups[game.pickups.length-1];
      if(pk)pk.dropMeta={mob,idx:killIdx,kind:'ov',ov:['ke',rule.id,killIdx,rule.grade]};
    }
  }
}
