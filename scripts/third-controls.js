function coffeeThirdPartyBuff(game,src,field,value,seconds){
  const expected={
    ab_praefatio:'reduction',wm_lerads_dew:'reduction',
    mi_rush_windmill:'morale',wa_swing_dance:'speed'
  };
  if(!Object.hasOwn(expected,src)||field!==expected[src]||value<=0||value>.6||seconds<=0||seconds>30)return false;
  // Only one melody can be heard at once. A harmony can accompany either.
  const other=src==='mi_rush_windmill'?'wa_swing_dance':src==='wa_swing_dance'?'mi_rush_windmill':null;
  const current=game.buffs.get(field);
  if(current?.until>game.time&&current.value>value)return false;
  if(other&&game.buffs.get(expected[other])?.skill===other)game.buffs.delete(expected[other]);
  return true;
}
function coffeeThirdSnapshot(game){
  const saved=structuredClone(game.third);
  for(const key of ['harmony','melody','spirit']){
    const aura=saved[key],buff=game.buffs.get(aura?.field);
    if(!aura||buff?.skill!==aura.id||buff.until<=game.time)delete saved[key];
  }
  return saved;
}
function coffeeRestoreThird(game,saved) {
  if(game.classDef.rank!==4 || !saved)return;
  const state=coffeeThirdState(game);
  if(typeof saved.mounted==='boolean')state.mounted=saved.mounted;
  coffeeThirdAppearance(game);
  for(const [key,max] of Object.entries({fuel:6,runes:2,blades:5,spheres:4,focus:5,copy:100000})){
    const n=saved[key];
    if(Number.isSafeInteger(n)&&n>=0)state[key]=Math.min(max,n);
  }
  for(const key of ['refuelAt','dryUntil','nextSphere','nextFocus','switchAt']){
    if(Number.isFinite(saved[key]))state[key]=Math.min(game.time+8,Math.max(0,saved[key]));
  }
}
function coffeeClearThirdHud(){
  const el=document.getElementById('third-hud');
  if(!el)return;
  el.hidden=true;
  el.querySelector('button').onclick=null;
  delete el.dataset.sig;
}
function coffeeThirdHud(game){
  const el=document.getElementById('third-hud');
  if(!el)return;
  const state=coffeeThirdState(game),id=game.classDef.id;
  if(!state){if(!el.hidden)coffeeClearThirdHud();return;}
  const tr=(zh,en)=>Be.lang==='en'?en:zh;
  const mount={mechanic:tr('機甲','Suit'),ranger:tr('狼','Warg'),rune_knight:tr('龍','Dragon'),royal_guard:tr('獅鷲','Gryphon')}[id];
  let resource='';
  if(id==='mechanic'){
    resource=tr('催化劑 ','Fuel ')+state.fuel+'/6';
    if(state.dryUntil>game.time)resource=state.mounted?tr('補充中','Refueling'):tr('需搭乘機甲','Suit required');
  }
  if(id==='rune_knight')resource=tr('符文 ','Runes ')+state.runes+'/3';
  if(id==='warlock')resource=tr('元素球 ','Orbs ')+state.spheres+'/4';
  if(id==='sura')resource=tr('氣球 ','Focus ')+state.focus+'/5';
  if(id==='maestro'||id==='wanderer'){
    const notes=[];
    if(state.melody)notes.push((id==='maestro'?tr('戰歌','Power'):tr('舞曲','Dance'))+' '+state.melody.beats+'/4');
    if(state.harmony)notes.push(tr('守護 ','Guard ')+state.harmony.beats+'/4');
    resource=notes.join(' · ');
  }
  if(id==='guillotine_cross')resource=tr('旋轉 ','Spin ')+state.blades+'/5';
  if(id==='sorcerer'&&state.spirit?.until>game.time&&game.buffs.get(state.spirit.field)?.skill===state.spirit.id)
    resource=state.spirit.key==='agni'?tr('火精靈 · 傷害↑','Agni · ATK ↑'):tr('水精靈 · 減傷','Aqua · Guard');
  if(id==='shadow_chaser'&&game.skillLevel('sc_reproduce'))
    resource=state.copy%2?tr('複製 · 致命爆裂','Copy · Ignition Break'):tr('複製 · 音速衝擊','Copy · Sonic Wave');
  const sig=[id,state.mounted,resource,Be.lang].join('.');
  if(el.dataset.sig!==sig){
    el.hidden=!mount&&!resource;
    el.dataset.sig=sig;
    const status=el.querySelector('span'),button=el.querySelector('button');
    status.textContent=resource;
    status.hidden=!resource;
    button.hidden=!mount;
    if(mount){
      button.textContent=(state.mounted?tr('下','Leave '):tr('上','Ride '))+mount;
      button.setAttribute('aria-pressed',String(state.mounted));
      button.onclick=()=>{if(W&&coffeeThirdToggle(W))coffeeThirdHud(W)};
    }
  }
  const button=el.querySelector('button'),disabled=game.time<state.switchAt;
  if(button.disabled!==disabled)button.disabled=disabled;
}
