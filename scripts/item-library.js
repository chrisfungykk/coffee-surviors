// Loaded in the shared rules module by both the player and the settlement process.
const coffeeOriginalGear={...Lo},coffeeOriginalCards={...Df};
let coffeeGear={},coffeeCards={},coffeeGradeCounts={};
export function coffeeItemRule(card,id){return (card?coffeeCards:coffeeGear)[id]}
const coffeeFactories={...Object.fromEntries(Object.entries(Nu).map(([k,x])=>[k,x.bonus])),...Object.fromEntries(Object.entries(k1).map(([k,x])=>[k,x.bonus]))};
const coffeePrimary=new Map(['str','agi','vit','int','dex','luk'].map(k=>[coffeeFactories[k](1).group.id,k]));
const coffeeDiscrete=new Set([wP(1).group.id,CP(1).group.id]);
// Format labels only. Keep calculation and persisted roll values unrounded.
export function coffeeRollText(n, digits) {
  const unit=10**digits;
  if(n && Math.round(Math.abs(n)*unit)===0)return (n<0?'-':'')+'＜'+_n(1/unit,digits);
  return _n(n,digits);
}
function coffeePreciseBonus(bonus){
  const group=bonus.group;
  if(!group||Number.isInteger(group.value))return bonus;
  const key=coffeePrimary.get(group.id);
  const format=n=>coffeeRollText(n,2);
  if(key){
    // Integer rolls keep native refinement rounding. Fractional rolls must not
    // get rounded separately before sockets and equipment have been combined.
    const text=v=>(v<0?'':'+')+format(v)+' '+key.toUpperCase();
    return {group:{...group,id:'coffee.'+key,text},text:n=>text(group.value*n),
      apply:(s,n)=>{s[key]+=group.value*n}};
  }
  if(coffeeDiscrete.has(group.id))return bonus;
  const text=v=>{
    const native=group.text(v),sample=group.text(1),pattern=/\d+(?:[.,]\d+)?/;
    const unit=Number(sample.match(pattern)?.[0]);
    if(unit!==1&&unit!==100)return native;
    return native.replace(pattern,coffeeRollText(Math.abs(v)*unit,unit===100?1:2)).replace('+-','-');
  };
  return {...bonus,group:{...group,text},text:n=>text(group.value*n)};
}
function coffeeDefinition(original,id,rule){
  const def={...original,id:Number(id)};
  if(rule.base)def.base={atk:0,matk:0,def:0,wlv:0,elv:0,...original.base,...rule.base};
  if(rule.tier!=null&&original.compound)def.tier=rule.tier;
  def.bonuses=original.bonuses.flatMap((bonus,i)=>{
    const value=rule.bonuses?.[i];
    if(value==null)return [bonus];
    if(value===0)return [];
    const factor=value/bonus.group.value;
    return [coffeePreciseBonus({...bonus,group:{...bonus.group,value},apply:(s,n)=>bonus.apply(s,n*factor),text:n=>bonus.text(n*factor)})];
  });
  for(const [key,value] of Object.entries(rule.stats??{}))def.bonuses.push(coffeePreciseBonus(coffeeFactories[key](value)));
  if(rule.description)def.bonuses.push({apply(){},text:()=>rule.description});
  return def;
}
export function coffeeSetItems(gear={},cards={},gradeCounts={}){
  for(const [table,originals,previous,next] of [[Lo,coffeeOriginalGear,coffeeGear,gear],[Df,coffeeOriginalCards,coffeeCards,cards]]){
    for(const id of Object.keys(previous)){if(originals[id])table[id]=originals[id];else delete table[id]}
    for(const [id,rule] of Object.entries(next)){
      const original=originals[rule.template??id];
      if(original)table[id]=coffeeDefinition(original,id,rule);
    }
  }
  coffeeGear=gear;coffeeCards=cards;coffeeGradeCounts=gradeCounts;
}
function coffeeWeighted(entries,random){
  const total=entries.reduce((sum,p)=>sum+p[1],0);if(!total)return null;
  let roll=random()*total;
  for(const [key,weight] of entries)if((roll-=weight)<0)return key;
  return entries.at(-1)[0];
}
export function coffeeDropGrade(id,nativeGrade,floor,relic,explicit,random=Math.random){
  const rule=coffeeGear[id];if(rule?.disabled)return null;
  if(!rule?.weights)return nativeGrade;
  if(explicit||relic)return rule.weights[nativeGrade]>0?nativeGrade:null;
  return coffeeWeighted(rule.weights.map((w,i)=>[i,i>=floor?w:0]).filter(p=>p[1]>0),random);
}
export function coffeeDropCard(id,random=Math.random){
  const rule=coffeeCards[id];if(rule?.disabled)return null;
  if(!rule?.variants)return Number(id);
  const entries=Object.entries(rule.variants).filter(([k])=>!coffeeCards[k]?.disabled);
  const key=coffeeWeighted(entries,random);return key===null?null:Number(key);
}
export function coffeeAffixCount(id,quality=0){
  return coffeeGear[id]?.affixes?.[quality]?.count??coffeeGradeCounts[quality]??((ey[quality]?.length??0)+Number(quality>=ml));
}
// Preserve the original class/slot rolls. A count-only override selects
// the same layout as a native item with that many lines.
function coffeeSystemDraw(count,q,tier,id,job) {
  if(!Number.isInteger(count)||count<0||count>15)throw Error('bad');
  if(count===0)return [];
  const layout=count<=2?count:count<5?3:(q>=ml?q:ml);
  const out=coffeeOriginalDraw(layout,tier,id,job);
  if(count===3)out.splice(1,1); // primary, offensive, utility
  if(count>5){
    const used=new Set(out.map(a=>a.stat));
    const pool=[...Object.keys(Nu),...w8(id),...M8].filter(k=>!used.has(k));
    while(out.length<count){
      const stat=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      const value=(Object.hasOwn(Nu,stat)?S8:k1[stat].base)*m1(tier).mult;
      out.push({stat,value:Number(value.toFixed(3))});
    }
  }
  return out;
}
const coffeeRollKey=a=>a.stat==='skill'?'skill:'+a.skill:a.stat;
function coffeeValidRoll(a){
  if(!a||!Number.isFinite(a.value))return false;
  if(a.stat==='skill')return typeof a.skill==='string'&&/^[a-zA-Z0-9_]+$/.test(a.skill);
  return a.stat===Gu||Object.hasOwn(coffeeFactories,a.stat)||Object.hasOwn(C8,a.stat);
}
// Only the authoritative grant or a migration finalizes unidentified drops.
// Keep existing rolls in their original order, even if today's pool changed.
export function coffeeCompleteGear(item,tier,job){
  const q=item.quality??0,id=item.itemId,rule=coffeeGear[id]?.affixes?.[q];
  if(!Lo[id]||!Number.isInteger(q)||!ey[q])throw Error('bad');
  const expected=item.coffeeAffixCount??coffeeAffixCount(id,q);
  if(!Number.isInteger(expected)||expected<0||expected>32)throw Error('bad');
  const rolls=(Array.isArray(item.affixes)?item.affixes:[]).filter(coffeeValidRoll);
  const need=expected-rolls.length;
  if(need>0&&rule?.pool){
    const used=new Set(rolls.map(coffeeRollKey));
    const pool=Object.fromEntries(Object.entries(rule.pool).filter(([k])=>!used.has(k)));
    if(Object.keys(pool).length<need)throw Error('bad');
    rolls.push(...coffeeAffixes({count:need,pool}));
  }else if(need>0){
    const draws=coffeeSystemDraw(expected,q,tier,id,job);
    if(!rolls.length&&draws.length===expected)rolls.push(...draws);
    else {
      const primary=a=>Object.hasOwn(Nu,a.stat),special=a=>a.stat===Gu||a.stat==='skill';
      // Match occupied primary/secondary/skill slots before filling gaps.
      const available=draws.slice();
      for(const kept of rolls){
        let i=available.findIndex(a=>a.stat===kept.stat);
        if(i<0)i=available.findIndex(a=>primary(a)===primary(kept)&&special(a)===special(kept));
        if(i>=0)available.splice(i,1);
      }
      const queue=available.sort((a,b)=>Number(special(b))-Number(special(a)));
      if(expected>5)queue.push(...coffeeSystemDraw(15,q,tier,id,job));
      for(const a of queue){
        if(rolls.length===expected)break;
        if(!primary(a)&&rolls.some(x=>x.stat===a.stat||special(x)&&special(a)))continue;
        if(primary(a)&&rolls.some(x=>x.stat===a.stat)){
          const unused=Object.keys(Nu).filter(k=>!rolls.some(x=>x.stat===k));
          if(!unused.length)continue;
          a.stat=k8(unused);
        }
        rolls.push(a);
      }
    }
  }
  if(rolls.length<expected||!rolls.every(coffeeValidRoll))throw Error('bad');
  const out={...item,tier,affixes:rolls};
  if(rule||coffeeGradeCounts[q]!=null||item.coffeeAffixCount!=null)out.coffeeAffixCount=expected;
  delete out.unid;
  return out;
}
function coffeeAffixes(rule){
  const pool=Object.entries(rule.pool),out=[];
  for(let i=0;i<rule.count;i++){
    const key=coffeeWeighted(pool.map(([k,p])=>[k,p.weight]),Math.random);
    const index=pool.findIndex(p=>p[0]===key),[,p]=pool.splice(index,1)[0];
    const lo=Math.round(p.min*1000),hi=Math.round(p.max*1000);
    // Include both configured endpoints without rounding a small roll to zero
    // or generating a value outside a narrow operator-defined interval.
    const roll=lo+Math.floor(Math.random()*(hi-lo+1));
    const value=hi===lo?p.min+Math.random()*(p.max-p.min):roll===lo?p.min:roll===hi?p.max:roll/1000;
    const attr=key.startsWith('skill:')?{stat:'skill',skill:key.slice(6)}:{stat:key};
    out.push({...attr,value:Math.max(p.min,Math.min(p.max,value))});
  }
  return out;
}
export function coffeeCreatureBonuses(base,rule){return coffeeDefinition(base,0,rule).bonuses}
export function coffeeBonusText(card,id,rule){
  const original=(card?coffeeOriginalCards:coffeeOriginalGear)[rule.template??id];
  return coffeeDefinition(original,id,rule).bonuses.map(b=>b.text(1)).join('\n');
}
export function coffeeCatalog(manifest){
  Ma.manifest=manifest;
  const collect=(originals,card)=>Object.fromEntries(Object.entries(originals).map(([id,def])=>{
    const meta=card?manifest.cards[RA(Number(id))??qA[id]?.base??id]:manifest.items[id];
    return [id,{name:card?qg(Number(id)):Rg(Number(id)),description:(meta?.description??[]).join('\n'),image:meta?.[card?'image':'icon'],
      slot:def.compound??def.slot,tier:def.tier,base:def.base,bonuses:def.bonuses.map(b=>({name:b.text(1),value:b.group?.value,integer:coffeeDiscrete.has(b.group?.id)||undefined}))}];
  }));
  return {gear:collect(coffeeOriginalGear,false),cards:collect(coffeeOriginalCards,true),qualities:cm.map(q=>q.name),affixCounts:ey.map((_,q)=>coffeeAffixCount(0,q)),legacyAffixes:Object.keys(C8),affixes:Object.keys(coffeeFactories)};
}
