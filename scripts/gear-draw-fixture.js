// Isolated roll audit. No save is loaded, and nothing is granted to a player.
function coffeeDrawAudit(ids, verifyTip, samples) {
  re.manifest??={items:{},cards:{}};
  Eo({lang:'zh-TW'});
  const flat=new Set(['str','agi','int','luk','dex','vit','armor','hp']);
  const statMap={crit:'critChance',pierce:'pierceChance',cd:'haste',area:'areaMult',hp:'maxHp',spd:'speedMult'};
  const labels={crit:'爆擊',pierce:'貫穿機率',cd:'冷卻縮減',area:'範圍',hp:'最大 HP',armor:'護甲',spd:'移動速度',flee:'迴避',discovery:'尋寶率',basic:'普通攻擊傷害'};
  const game=Object.assign(Object.create(Co.prototype),{weapons:[],ext:{},coffeeRewards:{}});
  const jobs=[...Wt,...za], results={};
  function effects(c, skills) {
    game.stats=Ia(_e(c.job));
    game.loadout=yg(c);
    game.loadout.applyStats(game.stats);
    const damage=Object.fromEntries(skills.map(s=>[s,game.skillMod(s).dmg]));
    return {stats:game.stats,damage};
  }
  for(const key of ids){
    const def=Ae[key],preset=coffeeItemRule(false,key),trials=results[key]=[];
    const candidates=jobs.map(j=>({...OI(j.id,false),job:j.id,id:'probe',starterGiven:true,
      look:{gender:def?.gender??'m',hair:1}})).filter(c=>def&&Ao(c,def));
    for(let q=0;q<6;q++)for(const tier of (preset?.tier?[preset.tier]:[1,2,3])){
      const custom=preset?.affixes?.[q],count=coffeeAffixCount(key,q);
      const result={q,tier,count,lines:[]};
      trials.push(result);
      try {
        if(!candidates.length)throw Error('沒有可裝備職業');
        const c=candidates[(Number(key)+q*3+tier)%candidates.length];
        result.job=c.job;
        const gear={...Lh(Number(key),ig(key,q)),uid:'probe',quality:q};
        const a=samples?.[key]?.[trials.length-1];
        const it=a?{...gear,tier,affixes:a.rolls}:coffeeCompleteGear(gear,tier,c.job);
        const rolls=it.affixes,bonuses=Vv(rolls);
        if(rolls.length!==count||bonuses.length!==count||it.unid)throw Error('抽取條數不符');
        const keys=rolls.map(x=>x.skill?'skill:'+x.skill:x.stat);
        if(new Set(keys).size!==count)throw Error('重複詞條');
        const target=r=>r.stat==='basic'?'atk_sword':r.skill;
        const skills=rolls.map(target).filter(Boolean);
        c.inventory=[it];c.equipped={};
        X5(c,it.uid);
        if(!Object.values(c.equipped).includes(it.uid))throw Error('穿戴失敗');
        it.affixes=[];
        const before=effects(c,skills);
        it.affixes=rolls;
        const after=effects(c,skills),tooltip=gl(it);
        const deltas=[];
        for(const [index,r] of rolls.entries()){
          const k=r.stat,sk=target(r),field=statMap[k]??k,line=bonuses[index].text(1);
          const label=k==='skill'?we[sk]?.name:labels[k]??k.toUpperCase();
          const printed=Number(line.match(/[+-]?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?/i)?.[0]?.replace(',','.'));
          const scaled=r.value*(flat.has(k)?1:100),near=(x,y)=>Number.isFinite(x)&&Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y));
          const combined=sk?rolls.filter(other=>target(other)===sk||other.stat==='basic'&&bn(sk)).reduce((n,x)=>n+x.value,0):r.value;
          const delta=sk?after.damage[sk]-before.damage[sk]:after.stats[field]-before.stats[field];
          if(!near(delta,combined)||delta===0)throw Error('加成不符 '+keys[index]+' '+delta+' / '+combined);
          if(custom?.pool){
            const p=custom.pool[keys[index]];
            if(!p||r.value<p.min||r.value>p.max)throw Error('超出詞條池');
          }
          const unit=flat.has(k)?100:10;
          const shown=Math.round(scaled*unit)/unit;
          const correctNumber=shown===0&&scaled>0?line.includes('＜')&&near(printed,1/unit):near(printed,shown);
          if(!label||!line.includes(label)||!correctNumber||!tooltip.includes('✧ '+Tc(line)+'</li>'))throw Error('顯示不符 '+keys[index]+' '+line);
          result.lines.push(line);
          deltas.push(Number(delta.toPrecision(12)));
        }
        if(verifyTip)verifyTip(tooltip,result.lines,ea(it));
        result.rolls=rolls;
        result.deltas=deltas;
      }catch(err){result.error=err.message;}
    }
  }
  return results;
}
