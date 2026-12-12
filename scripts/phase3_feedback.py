"""Surface expedition eligibility and brief in-run hints in the pinned client."""
from phase3_progression import _once


def patch_game(source: str) -> str:
    # Pass the authoritative reasons through both layers of the plaza socket.
    # Cancel the ready state just like a timeout, even on the first check.
    for old, new in (
        ('this.on.partyCheckEnd(s.why,s.name)', 'this.on.partyCheckEnd(s.why,s.name,s)'),
        ('partyCheckEnd:(o,i)=>this.onPartyCheckEnd(o,i)',
         'partyCheckEnd:(o,i,details)=>this.onPartyCheckEnd(o,i,details)'),
        ('onPartyCheckEnd(e,t=""){var n,o;(n=this.party)==null||n.setCheck(null),this.closeTripAsk();',
         '''onPartyCheckEnd(e,t="",details){var n,o;(n=this.party)==null||n.setCheck(null),this.closeTripAsk();
         if(e==="stage"){
           this.chat?.system(coffeeStageRejection(details,t,true));
           coffeeShowStageRejection(details,t,true);
           return;
         }'''),
        # A definitive refusal is neither a network outage nor an old build.
        # Reuse the failed-entry cleanup without changing transport retries.
        ('if(p instanceof Rt&&p.status===426)return ka=null,Ua(m.id,',
         '''const refused=p instanceof Rt&&p.status===403&&(p.code==="stage"||p.code==="stageDisabled");
         if(refused||p instanceof Rt&&p.status===426)return ka=null,Ua(m.id,'''),
        ('{ok:!1,sl:!1,old:!0};y<bf&&', 'refused?{ok:false,sl:false,admission:p.body}:{ok:!1,sl:!1,old:!0};y<bf&&'),
        ('if(!p.ok)return ve("loading"),p.old?',
         '''if(p.admission){
           ve("loading");
           if(!ce)await os(a.id);
           coffeeShowStageRejection(p.admission);
           return;
         }
         if(!p.ok)return ve("loading"),p.old?'''),
        ('coffeeThirdHud(e);const o=Math.floor(e.exp/e.expNext',
         'coffeeThirdHud(e);coffeeSurvivalHint(this,e);const o=Math.floor(e.exp/e.expNext'),
    ):
        source = _once(source, old, new)
    return source + """
function coffeeStageRejection(details={},name="",party=false) {
  const reason={
    disabled:d("關卡暫停開放","Stage temporarily closed"),
    equipment:d("檢查裝備、職業限制及物品歸屬","Check gear, job restrictions and item ownership"),
    thirdJob:d("完成三轉","Advance to a third job"),
    niflheim:d("以此角色通過尼芙菲姆","Clear Niflheim with this character"),
    trans:d("選擇轉生職業","Choose a transcendent job"),
    mvp:d("擊敗前一關的 MVP","Defeat the previous stage’s MVP"),
    jobLevel:d("提升職業等級","Raise your Job level"),
    story:d("完成前置劇情","Complete the required story"),
    gs:Number.isFinite(details.gs)&&Number.isFinite(details.requiredGs)
      ? "GS "+details.gs+" / "+details.requiredGs : d("提升裝備評分","Raise your gear score")
  };
  const missing=Array.isArray(details.missing)?details.missing:[];
  const notes=missing.filter(k=>Object.hasOwn(reason,k)).map(k=>reason[k]);
  if(!notes.length)notes.push(details.error==="stageDisabled"?reason.disabled:
    d("請重新查看關卡條件","Check the stage requirements again"));
  const subject=party?(name||d("隊員","Party member"))+" · ":"";
  return subject+notes.join(" · ");
}
function coffeeShowStageRejection(details,name,party=false) {
  const title=party?d("隊伍未能出發","Party unable to depart"):d("未能進入關卡","Cannot enter stage");
  // qe renders HTML. A character name is player-provided text.
  qe(title,Hs(coffeeStageRejection(details,name,party)),[{label:d("確定","OK"),primary:true}]);
}

// Reuse the name line so neither hint covers the map, HP, buffs or touch
// controls. The HUD owns this transient state, separate from save snapshots.
function coffeeSurvivalHint(hud,game) {
  const header=document.getElementById("hud-name");
  if(!header||!header.firstElementChild)return;
  if(!hud.coffeeHint){
    const message=document.createElement("span");
    message.setAttribute("role","status");
    message.hidden=true;
    header.append(message);
    hud.coffeeHint={message,started:null,collected:null,done:game.level>1||game.exp>0,text:""};
  }
  const hint=hud.coffeeHint;
  let text="";
  const low=game.hp>0&&game.hp<game.stats.maxHp*.25;
  if(!hint.done&&game.state==="playing"){
    if(game.level>1||game.exp>0){
      hint.collected??=game.time;
      if(game.time-hint.collected<2)text=d("已拾取 EXP","EXP collected");
      else hint.done=true;
    }else if(hint.started!==null||game.pickups.some(item=>!item.dead&&item.kind.startsWith("gem_"))){
      hint.started??=game.time;
      if(game.time-hint.started<8)text=d("靠近寶石拾取 EXP","Collect EXP gems");
      else hint.done=true;
    }
  }
  if(low)text=d("HP 低，先閃避","Low HP · Dodge!");
  if(text===hint.text)return;
  hint.text=text;
  for(const child of header.children)child.hidden=child===hint.message?!text:!!text;
  hint.message.textContent=text;
  if(text)header.style.setProperty("--ro-title",low?"#8d2335":"#185867");
  else header.style.removeProperty("--ro-title");
}
"""
