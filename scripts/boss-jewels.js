// Both the ground pickup and the account transaction evaluate this same roll.
function coffeeJewelRoll(seed, mob, index, discovery, easy, percent) {
  if(rr(seed,mob,index,4)>=(percent==null?(easy?Kl:m_):percent/100))return null;
  const stat=fw.g[Math.floor(rr(seed,mob,index,5)*fw.g.length)];
  const boss=Xe[mob].boss;
  const floor=boss==='mvp'?Fr:boss==='mini'?iy:0;
  const quality=jk(rr(seed,mob,index,6),GS,floor,discovery/1000,easy);
  return {key:f_({color:'g',what:stat,quality}),quality};
}
function coffeeJewelStage(stage) {
  return pt[stage]&&!pt[stage].story&&!pt[stage].season&&!pt[stage].arena&&xn(stage)>=L5;
}
function coffeeJewelBosses(stage,mob) {
  const group=Xe[mob].group;
  if(!group)return [mob];
  const members=pt[stage].bosses.filter(b=>Xe[b.id].group===group).map(b=>b.id);
  return members.includes(mob)?members:[mob];
}
function coffeeBossJewelPickup(game,enemy) {
  const seed=game.dropCap?.jewelSeed,mob=enemy.def.id;
  if(!seed||!enemy.def.boss||enemy.def.t3||!game.serverDrops||!coffeeJewelStage(game.stageId))return;
  const members=coffeeJewelBosses(game.stageId,mob),key=members[0],kill=game.killsBy.get(mob);
  if(!kill||members.some(id=>(game.killsBy.get(id)??0)<kill))return;
  const disc=Math.round(Math.max(0,Math.min(vP,game.stats.discovery))*1000);
  if(game.dropSeed!==null){
    const report=game.dropsIdx.get(key)??[[],[],[]];
    (report[3]??={})[kill]=disc;
    game.dropsIdx.set(key,report);
  }else{
    const report=game.dropsBy.get(key)??[0,0];
    (report[2]??={})[kill]=disc;
    game.dropsBy.set(key,report);
  }
  const rolls=Math.max(1,Xe[key].lootRolls??1);
  for(let r=0;r<rolls;r++){
    const index=(kill-1)*rolls+r+1,jewel=coffeeJewelRoll(seed,key,index,disc,game.difficulty.easy===1,game.dropCap.jewelRate);
    if(!jewel)continue;
    const x=enemy.x+(rr(seed,key,index,5)*7%1-.5)*60;
    game.dropPickup('drop',x,enemy.y-10,2,0,jewel.quality,mob);
    game.pickups[game.pickups.length-1].jewel=jewel.key;
    game.onDrop?.(true);
  }
}
function coffeeJewelIcons(jewels) {
  return Object.entries(jewels??{}).map(([key,count])=>{
    const jewel=na(key);
    if(!jewel)return '';
    const name=Vs(Yn(jewel))+' ×'+count;
    return '<span class="coffee-jewel"><img class="q'+jewel.quality+'" src="'+re.icons.get(_s[jewel.color].icon)+'" alt="'+name+'" title="'+name+'">'+(count>1?' ×'+count:'')+'</span>';
  }).join('');
}
