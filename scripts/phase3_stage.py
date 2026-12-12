"""Compile the playable Splendide script directly from the server rules."""
import json
from pathlib import Path

from phase3_progression import _once


def patch_shared(source):
    rules = json.loads((Path(__file__).resolve().parents[1] / 'client/rules.json').read_bytes())
    monsters = [m for key,m in rules['monsters'].items() if key.startswith('spl_') or key == 'nidhogg_shadow']
    boss = ''.join('Q(' + json.dumps(m, separators=(',', ':')) + ');' for m in monsters)
    stage = json.dumps(rules['stages']['splendide'], separators=(',', ':'))
    source = _once(source, 'Q({id:"lord_of_death"', boss + 'Q({id:"lord_of_death"')
    return _once(source, 'shadow_duel:{map:"prt_throne"', 'splendide:' + stage + ',shadow_duel:{map:"prt_throne"')


def patch_game(source):
    for old, new in (
        # Ch() also reads the last number of levels as the item level. Keep
        # the original region band and display the entry level independently.
        ('...sn("niflheim")}', '...sn("niflheim")},{id:"splendide",name:"Splendide",place:"Laphine Meadows",levels:"71–100",entryLevels:"99+",tier:5,gsMin:640,thirdOnly:true,prev:"niflheim",...sn("splendide")}'),
        ('class="stg-lv">${d("Nv {n}",{n:p.levels})}', 'class="stg-lv">${d("Nv {n}",{n:p.entryLevels??p.levels})}'),
        ('class="stg-banner-lv">${d("Nv {n}",{n:p.levels})}', 'class="stg-banner-lv">${d("Nv {n}",{n:p.entryLevels??p.levels})}'),
        ('r=!i||Xm(n,i.mvp.id),l=t>=s.gsMin',
         'thirdOk=!s.thirdOnly||_e(a.job).rank===4,niflheimOk=!s.thirdOnly||(a.stagesCleared??[]).includes("niflheim"),'
         'r=s.thirdOnly?niflheimOk:!i||Xm(n,i.mvp.id),l=t>=s.gsMin'),
        ('return{needMvp:i,mvpOk:r,gsOk:l,jobOk:c,transOk:w,noviceOk:y,unlocked:r&&l&&c&&w&&y,cleared:Xm(n,s.mvp.id)',
         'return{thirdOk,niflheimOk,needMvp:s.thirdOnly?null:i,mvpOk:r,gsOk:l,jobOk:c,transOk:w,noviceOk:y,'
         'unlocked:r&&l&&c&&w&&y&&thirdOk&&coffeeStageOpen(s.id),'
         'cleared:s.thirdOnly?(a.stagesCleared??[]).includes(s.id):Xm(n,s.mvp.id)'),
        ('if(p.season)return"";const v=i(b)', 'if(p.season||!coffeeStageOpen(p.id))return"";const v=i(b)'),
        ('const uu=a=>{var e;return((e=Xe[a])==null?void 0:e.name)??a}',
         'const uu=a=>Xe[a]?.name?d(Xe[a].name):a'),
        ('${coffeeProgressionHint(a,pt[p.id])}', '''${p.thirdOnly?`<div class="stg-sec p3-conditions"><div class="stg-reqs">${E.join("")}</div></div>`:""}
      ${coffeeProgressionHint(a,pt[p.id])}'''),
        ('${E.length?`<div class="stg-sec">','${!p.thirdOnly&&E.length?`<div class="stg-sec">'),
        ('p.transOnly?M(b.transOk,', 'p.thirdOnly?M(b.thirdOk,Be.lang==="en"?"Third job":"完成三轉"):"",'
         'p.thirdOnly?M(b.niflheimOk,Be.lang==="en"?"Clear Niflheim with this character":"以此角色通過尼芙菲姆"):"",p.transOnly?M(b.transOk,'),
        ('const n=Ym(t,We.indexOf(s)),o=[];', 'const n=Ym(t,We.indexOf(s)),o=coffeeStageMissing(n,s.id);'),
        ('if (game.stageId === "niflheim")', 'if (game.stageId === "splendide") return d("Splendide");\n  if (game.stageId === "niflheim")'),
        ('const en = Be.lang === "en", notes = [];', '''const en = Be.lang === "en", notes = [];
  if(stage.thirdOnly) {
    const gs = Math.floor(hl(character));
    if(gs < 640){
      notes.push(en ? "Need "+(640-gs)+" more GS. Find T4 gear in Niflheim." :
        "還差 "+(640-gs)+" 分。可在尼芙菲姆取得 T4 裝備。");
      const tip=coffeeRefineTip(character,640-gs);
      if(tip){
        const item=jo(ea(tip.inst));
        notes.push(en ? "Blacksmith · "+item+" → +"+tip.next+" gives +"+tip.gain+" GS if successful." :
          "精煉師 · "+item+" → +"+tip.next+" 成功時可提升 "+tip.gain+" 分。");
      }
    }
    notes.push(en ? "Nidhoggur’s Shadow · Step sideways to dodge the line. Stay inside the ring." :
      "尼德霍格的影子 · 直線預警時橫移，圓環出現時留在內圈。");
  }'''),
        # Synchronize the ordinary kill reward level, never the combat stats.
        ('this.baseMax=coffeeBaseCap(e),this.catchup=', 'this.syncReward=t.syncReward,this.baseMax=coffeeBaseCap(e),this.catchup='),
        ('mobLv:m.mobLv,jobExp:m.jobExp', 'mobLv:m.mobLv,syncReward:m.syncReward,jobExp:m.jobExp'),
        ('kill(e,t){const s=t*this.baseMult*eb(this.level,e)', 'kill(e,t){const s=t*this.baseMult*eb(this.level,this.syncReward?Math.max(e,this.level):e)'),
        ('coffeeRunSpawn={stage:t.stage,ids:i.extraMonsters??[],rewards:i.rewardRules}', 'coffeeStartRules(t.stage,i)'),
        ('coffeeRunSpawn={stage:a,ids:u.coffeeExtra??[],rewards:u.coffeeRewards}',
         'coffeeStartRules(a,{extraMonsters:u.coffeeExtra,rewardRules:u.coffeeRewards,stageSnapshot:u.coffeeSnapshot})'),
        ('run:p.run,runStage:a,coffeeExtra:', 'run:p.run,runStage:a,coffeeSnapshot:p.stageSnapshot,coffeeExtra:'),
        ('function t1(a,e,t){!se||Mt()||!e||Ua(se.id,{...Kt(se.id),run:e,runStage:t,runKey:a,sl:!0,gk:void 0})}',
         '''function t1(a,e,t,receipt){
  if(!se||Mt()||!e)return;
  const current=Kt(se.id);
  const restored=receipt?.stageSnapshot?{
    coffeeSnapshot:receipt.stageSnapshot,coffeeExtra:receipt.extraMonsters??[],coffeeRewards:receipt.rewardRules,
    cap:receipt.cap,seed:receipt.seed,dropEconomy:receipt.dropEconomy,dropOverrides:receipt.dropOverrides
  }:current.run===e?{}:{coffeeSnapshot:undefined,coffeeExtra:[],coffeeRewards:undefined};
  Ua(se.id,{...current,...restored,run:e,runStage:t,runKey:a,sl:true,gk:undefined});
}'''),
        ('t1(e.rk,s.run??e.run,e.stage??"prontera")', 't1(e.rk,s.run??e.run,e.stage??"prontera",s)'),
        ('if(s.s==="ended")return td(a)', 'if(s.s==="ended"||s.s==="done")return td(a)'),
        ('oW(W.difficulty.pace??1)', 'oW(e?.difficulty?.pace??W.difficulty.pace??1)'),
    ):
        source = _once(source, old, new)
    return source + """
function coffeeRefineTip(c,missing){
  if(missing<=0)return null;
  const options=[];
  for(const {inst,def} of zo(c)){
    const next=(inst.refine??0)+1;
    if(!au(def)||next>zs)continue;
    const gain=Xo({...inst,refine:next},c.job)-Xo(inst,c.job);
    if(gain>0)options.push({inst,next,gain});
  }
  // Prefer a single upgrade that covers the gap, then a lower refine level.
  return options.sort((a,b)=>Math.min(missing,b.gain)-Math.min(missing,a.gain)||
    a.next-b.next||b.gain-a.gain)[0]??null;
}
function coffeeStageOpen(stage) {
  return stage==="splendide" ? coffeePhase3("splendide") :
    stage!=="niflheim" || coffeeRules?.phase2?.niflheim!==false;
}
function coffeeStageMissing(check,stage) {
  const en=Be.lang==="en",missing=[];
  if(!coffeeStageOpen(stage))missing.push(en?"Stage closed":"關卡暫停開放");
  if(!check.transOk||!check.noviceOk)missing.push(en?"Choose a transcendent job":"選擇轉生職業");
  if(!check.thirdOk)missing.push(en?"Advance to a third job":"完成三轉");
  if(!check.niflheimOk)missing.push(en?"Clear Niflheim":"通過尼芙菲姆");
  return missing;
}
"""
