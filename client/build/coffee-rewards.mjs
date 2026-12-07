let active={},originalRanges=new Map();
export function startRewards(stage,items,settings={}){
  const global=settings['*']??{},local=settings[stage]??{};
  active={...global};
  for(const [key,rule] of Object.entries(local))active[key]={...global[key],...rule};
  for(const [id,item] of Object.entries(items)){
    if(!originalRanges.has(id))originalRanges.set(id,[...item.range]);
    const [low,high]=originalRanges.get(id),rule=active['item.'+id]??{};
    item.range=[rule.low??low,rule.high??high];
  }
  return active;
}
export function deityRanks(id,ranks){return ranks*(active['deity.'+id]?.ranks??1)}
export function tuneWeapon(w,rule){
  if(!rule)return;
  if(rule.damage!==undefined){
    // Poison DPS and absorbed-damage bursts have their own base values.
    // Saving the catalog default must preserve them, even if that default is 1.5.
    w.independentDamageScale=rule.damage/((w.coffeeBaseScale??w.dmgScale)||1);
    w.dmgScale=rule.damage;
  }
  if(rule.cooldown!==undefined)w.cdBase=rule.cooldown;
  if(rule.cooldownFactor!==undefined){const original=w.finalCooldown;w.finalCooldown=function(g){return original.call(this,g)*rule.cooldownFactor}}
}
export function rewardCatalog(skills,items,runItems,deity,basic){
  const catalog={};
  function field(value,min,max,integer=false){return {value,min,max,integer}}
  catalog['boss.emerald']={name:'頭目綠寶石掉落率',type:'寶石',icon:'jewel_g',stages:['geffen','goblin_camp','goblin_throne','pyramid','glast_heim'],
    info:'第 3 階頭目與小頭目的個人掉落。王座哥布靈王判定三次，組隊時每人分別取得。',
    fields:{normalRate:field(100,0,100),easyRate:field(33,0,100)}};
  catalog['chest.price']={name:'寶箱開啟費用',type:'寶箱',fields:{base:field(30,0,1e5,true),step:field(25,0,1e5),quadratic:field(1.5,0,1e4)}};
  catalog['chest.potion']={name:'升級備用藥水',type:'寶箱',fields:{heal:field(50,0,1e5,true)}};
  for(const [id,item] of Object.entries(items)){
    const cap=item.unit?1000:(item.stack?1:10),[low,high]=item.range;
    catalog['item.'+id]={type:({potion:'藥水',elixir:'秘藥',blessing:'祝福',dish:'料理',deity:'神器'})[item.slot]??item.slot,
      name:item.name,icon:item.icon,info:item.text(low,1)+' ～ '+item.text(high,1),
      fields:{low:field(low,0,Math.max(low,cap),item.unit),high:field(high,0,Math.max(high,cap),item.unit)}};
  }
  for(const [id,skill] of Object.entries(skills)){
    const w=skill.create?.(),fields={weight:field(1,.01,100)};
    if(w){
      fields.damage=field(w.dmgScale,0,100);
      if(w.cdBase>0)fields.cooldown=field(w.cdBase,.05,600);
      else fields.cooldownFactor=field(1,.01,100);
      if(deity(id)||basic(id)){
        catalog['deity.'+id]={type:'技能神祇',name:skill.name+' · 神祇',icon:skill.icon,info:runItems.deityTexts(w,1).join('／'),fields:{ranks:field(1,1,10,true)}};
      }
    }else if(skill.passive)fields.passivePower=field(1,0,100);
    else fields.bonusDamage=field(0,0,10);
    catalog['skill.'+id]={type:w?'主動技能':'被動技能',name:skill.name,icon:skill.icon,fields};
  }
  return catalog;
}
