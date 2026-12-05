// These bonuses are attached to catalog entries, so existing socketed cards
// gain the same effects as newly obtained cards when a loadout is rebuilt.
function coffeeInstallAffinityCards(cards){
  for(const [id,key,label,value] of [
    [4035,'raceAttack:demihuman','對人形種族傷害',.05],
    [4049,'elementAttack:fire','對火屬性目標傷害',.05],
    [4066,'raceGuard:brute','受到動物種族傷害減少',.05],
    [4095,'elementGuard:water','受到水屬性傷害減少',.05],
  ]){
    const text=n=>label+' '+Number((n*100).toPrecision(10))+'%';
    cards[id].bonuses.push({
      group:{id:key,value,add:(a,b)=>a+b,text},
      apply(stats,rank){stats.ext[key]=(stats.ext[key]??0)+value*rank},
      text(rank){return text(value*rank)},
    });
  }
}
function coffeeTargetMultiplier(stats,monster){
  const target=jr[monster];
  if(!target)return 1;
  return (1+(stats.ext['raceAttack:'+target.race]??0))*(1+(stats.ext['elementAttack:'+target.element]??0));
}
function coffeeIncomingMultiplier(stats,monster,element){
  const source=jr[monster];
  const race=stats.ext['raceGuard:'+source?.race]??0;
  const resist=stats.ext['elementGuard:'+(element??source?.element)]??0;
  return Math.max(.25,Math.max(0,1-race)*Math.max(0,1-resist));
}
