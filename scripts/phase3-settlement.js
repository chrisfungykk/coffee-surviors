// Save & leave keeps the checkpoint. Settle closes the run and claims its pickups.
function coffeeExitText(zh,en){return Be.lang==='en'?en:zh}
function coffeeReturnLabel(){return coffeeExitText('結算並回城','Settle and return')}
function coffeeRewardPreview(g,c,group=false){
  const t=coffeeExitText;
  const format=n=>Math.round(n || 0).toLocaleString('en-US');
  const base=c.level>=coffeeBaseCap(c)?'MAX':'+'+format(g.charExp.base);
  const job=c.promotion||c.jobLevel>=Wi(c.job)?'MAX':'+'+format(g.charExp.job);
  let items=(g.runLoot?.length??0)+(g.runCards?.length??0)+(g.runEggs?.length??0);
  for(const [,row] of g.dropsIdx??g.drops?.idx??[]){
    const [gear,cards,,jewels,eggs,extra]=row;
    items+=(gear?.length??0)+(cards?.length??0)+(jewels?.length??0)+(extra?.length??0);
    if(eggs&&!Array.isArray(eggs))items+=Object.keys(eggs).length;
  }
  const loot=group?t('隊伍掉落由伺服器分配，未分配的物品不計入個人收益。','Only party loot assigned to you by the server counts.'):
    t('帶走已拾取的戰利品。留在地上的物品會消失。','Keep collected loot. Items on the ground will disappear.');
  return `<div class="p3-mentor p3-summary">
    <strong>${t('永久收益','Permanent rewards')}</strong>
    <dl><div><dt>Base EXP</dt><dd>${base}</dd></div><div><dt>Job EXP</dt><dd>${job}</dd></div>${group?'':'<div><dt>'+t('已拾取','Collected')+'</dt><dd>'+format(items)+'</dd></div>'}</dl>
    <p>${loot}</p><p>${t('本場等級、選取的技能和臨時增益會重設。','Run level, skill picks and temporary buffs reset.')}</p></div>`;
}
function coffeeEndRun(){
  ve('pause');
  if(!W||!Ht||W.endless)return Pc(false,true);
  const run=W;
  ga(coffeeReturnLabel(),coffeeRewardPreview(run,Ht,!!Ot),coffeeReturnLabel(),
     ()=>{if(W===run&&run.state!=='over')Pc(false,true)},
     ()=>{if(W===run&&run.state!=='over')gt('pause')});
}
function coffeePauseActions(g){
  const finish=Te('btn-endrun'),leave=Te('btn-quit');
  leave.classList.remove('hidden');
  finish.textContent=coffeeExitText('結束本局','End run');
  if(g.endless)return;
  const canSave=!Ot&&!g.story&&!g.player.dead&&Ht?.id!=='dev';
  leave.classList.toggle('hidden',!canSave);
  leave.textContent=coffeeExitText('儲存進度並離開','Save and leave');
  finish.classList.remove('hidden');
  finish.textContent=coffeeReturnLabel();
}
async function coffeeSettleCheckpoint(id,snap){
  const t=coffeeExitText,account=se;
  const receipt=snap.rk?await oB(snap.rk):{s:'open'};
  const active=Ah(id),c=st(id);
  if(account!==se||!active||!c||active.savedAt!==snap.savedAt||active.run!==snap.run)return;
  const ok=[{label:t('知道了','OK'),primary:true}];
  if(!receipt)return qe(t('暫時無法連線','Connection unavailable'),t('進度已保留，請稍後重試。','Checkpoint kept. Try again later.'),ok);
  if(receipt.s==='done'||receipt.s==='ended'){
    td(id);
    return qe(t('已結算','Already settled'),t('本場收益已入帳。','Rewards have already been credited.'),ok);
  }
  const stage=snap.stage??'prontera';
  if(snap.rk)t1(snap.rk,receipt.run??snap.run,stage,receipt);
  td(id);
  const summary=Rw(c,xI(snap));
  const drops=snap.drops;
  const collected=drops?Object.fromEntries(drops.seed?drops.idx??[]:drops.by??[]):undefined;
  const disc=snap.disc?.[1]?snap.disc[0]/snap.disc[1]:0;
  const claim=snap.rk&&yB(stage,Object.fromEntries(snap.killsBy??[]),snap.time,disc,collected,snap.mvpDealt);
  const result=claim?await wB(claim):await Ys();
  if(account!==se)return;
  if(ih()||claim&&(!result||result.localSavePending||result.localError))
    return qe(t('確認收益中','Settlement pending'),t('請先連線，確認儲存和掉落狀態。','Reconnect to confirm the save and loot claim.'),ok);
  qe(t('遠征結束','Expedition ended'),`Base EXP +${summary.exp} · Job EXP +${summary.jobExp}`,ok);
}
function coffeeCheckpointPrompt(c,next){
  const snap=Ah(c.id);
  if(!snap)return;
  const t=coffeeExitText;
  const time=Math.floor(snap.time);
  const title=Th(snap.stage)+' · '+Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
  const preview=coffeeRewardPreview(snap,c);
  qe(title,preview,[
    {label:coffeeReturnLabel(),run:()=>ga(title,preview,coffeeReturnLabel(),
       ()=>void coffeeSettleCheckpoint(c.id,snap),()=>coffeeCheckpointPrompt(c,next))},
    {label:t('繼續遠征','Resume'),primary:true,run:()=>void WV(c.id,snap,next)}
  ]);
}
