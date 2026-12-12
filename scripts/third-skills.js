// Included in the shared rules before talent trees are assembled. Combat
// state is per expedition. Both clients use the same cooldowns and hit tests.
export function coffeeThirdState(game) {
  if (game.classDef.rank !== 4) return null;
  if (!game.third) {
    game.third = {
      mounted:['rune_knight','royal_guard','ranger','mechanic'].includes(game.classDef.id),
      fuel:6, refuelAt:8, dryUntil:0, runes:0, blades:0, focus:0,
      spheres:0, nextSphere:2, nextFocus:4, copy:0, switchAt:0,
    };
  }
  return game.third;
}
export function coffeeThirdToggle(g) {
  const s=coffeeThirdState(g);
  if (!s || !['mechanic','ranger','rune_knight','royal_guard'].includes(g.classDef.id) ||
      g.player.dead || g.state!=='playing' || g.time<s.switchAt) return false;
  s.mounted=!s.mounted;
  s.switchAt=g.time+1.25;
  coffeeThirdAppearance(g);
  return true;
}
export function coffeeThirdAppearance(g) {
  const sprite=g.player.sprite, sheets=sprite?.sheets;
  if(sheets?.onFoot && sheets.mountedBody){
    const riding=g.third.mounted;
    sprite.setSheets({...sheets,body:riding?sheets.mountedBody:sheets.onFoot,
      weapon:riding?undefined:sheets.carriedWeapon,shield:riding?undefined:sheets.carriedShield});
  }
}
export function coffeeThirdSpeed(g) {
  if (!coffeeThirdState(g)?.mounted) return 1;
  return ({mechanic:.94,ranger:1.18,royal_guard:1.12,rune_knight:1.16})[g.classDef.id]??1;
}
// One tiny, cached pixel familiar. Its visible lifetime follows the actual
// buff, including replacement by a different summon and checkpoint restore.
const coffeeSpiritTextures=new Map(),coffeeSpiritViews=new WeakMap();
function coffeeSpiritView(g,s){
  const spirit=s.spirit;
  if(!spirit||g.thirdEffects===false||Qp||sa.fxQuality==='low'||spirit.until<=g.time||
     coffeeSpiritViews.get(g)===spirit||g.buffs.get(spirit.field)?.skill!==spirit.id)return;
  const fire=spirit.key==='agni';
  if(!coffeeSpiritTextures.has(spirit.key)){
    const tile=document.createElement('canvas');
    tile.width=tile.height=16;
    const ctx=tile.getContext('2d');
    const palette=fire?['','#5e2745','#f55445','#ffb347','#fffac4']:['','#163659','#357edd','#72e4fa','#ebffff'];
    const mask=[
      '        1','       121','     11231','    1233321','   123433221',
      '  12344333321','  13333333321',' 1234133314321',' 1234133314321',
      '  12333433321','   123333321','    1122211','      131','       1'
    ];
    mask.forEach((row,y)=>[...row].forEach((color,x)=>{
      if(color!==' '){ctx.fillStyle=palette[+color];ctx.fillRect(x,y,1,1);}
    }));
    coffeeSpiritTextures.set(spirit.key,Ra.from(tile));
  }
  const view=new fe,sprite=ir(coffeeSpiritTextures.get(spirit.key),false);
  view.addChild(sprite);
  sprite.scale.set(1.7);
  coffeeSpiritViews.set(g,spirit);
  g.addFx({view,upright:true,anchor:g.player,update(){
    if(s.spirit!==spirit||g.time>=spirit.until||g.buffs.get(spirit.field)?.skill!==spirit.id)return true;
    sprite.position.set((fire?1:-1)*(33+Math.sin(g.time*1.8)*5),-44+Math.cos(g.time*4)*5);
    sprite.alpha=Math.min(1,(spirit.until-g.time)*3);
    return false;
  }});
}
export function coffeeThirdTick(g) {
  const s=coffeeThirdState(g);
  if(!s)return;
  const id=g.classDef.id;
  if(id==='sorcerer')coffeeSpiritView(g,s);
  if(s.melody||s.harmony){
    for(const group of ['melody','harmony']){
      const song=s[group];
      if(!song)continue;
      const buff=g.buffs.get(song.field);
      if(g.player.dead||buff?.skill!==song.id||buff.until<=g.time){
        delete s[group];
        continue;
      }
      if(song.beats<4 && g.time>=buff.until-buff.total*(4-song.beats)/4){
        const w=g.weapons.find(w=>w.id===song.id);
        if(w)coffeeSkills3.pulse(g,w);
        song.beats++;
      }
    }
  }
  if(id==='mechanic' && g.time>=s.refuelAt){
    s.fuel=Math.min(6,s.fuel+1);
    s.refuelAt=g.time+(s.mounted?8:3);
  }
  if(id==='warlock' && g.time>=s.nextSphere){
    s.spheres=Math.min(4,s.spheres+1);
    s.nextSphere=g.time+2;
  }
  if(id==='sura' && g.time>=s.nextFocus){
    s.focus=Math.min(5,s.focus+1);
    s.nextFocus=g.time+4;
  }
}
const coffeeSkills3 = (() => {
  const book=__COFFEE_THIRD_SKILLS__;
  const t=(zh,en)=>sa.lang==='en'?en:zh;
  const support=new Set(['ward','band','evade','regen','repair','heal','assault','song','spirit']);
  const shape={
    single:['鎖定最近的敵人','Strike the nearest enemy'],
    nova:['攻擊身邊敵人','Hit enemies around you'],
    cone:['朝最近的敵人發動扇形攻擊','Fan out toward the nearest enemy'],
    line:['貫穿前方敵人','Pierce a line of enemies'],
    chain:['連擊最多五個目標','Chain to up to five targets'],
    blast:['轟擊目標周圍','Blast enemies near the target'],
    burst:['在身後留下爆破並加速','Burst behind you and accelerate'],
    zone:['地面持續攻擊三次','Strike a ground area three times'],
    ward:['減少受到的傷害','Reduce incoming damage'],
    band:['單人陣型提升傷害與減傷','Boost your own damage and defense'],
    assault:['提升傷害','Raise damage'], evade:['提升迴避','Raise dodge chance'],
    heal:['治療自己和附近隊友','Heal yourself and nearby allies'],
    regen:['恢復生命','Recover HP over time'],
    repair:['消耗 1 枚催化劑修復機甲','Spend one catalyst to repair your suit'],
    copy:['輪流複製音速衝擊與致命爆裂','Alternate Sonic Wave and Ignition Break'],
  };
  const special={
    breath:['扇形龍息。每枚符文增加 15% 傷害，第三枚引爆後重置','Breath cone. Each rune adds 15% damage. The third detonates and resets'],
    vortex:['耗用四顆元素球，引爆四重漩渦。每兩秒蓄一顆','Consume four orbs for four elemental hits. Charge one every 2s'],
    spin:['範圍迴斬，累積一層旋轉，最多五層','Spin in an arc. Gain one rotation, up to five'],
    finisher:['消耗旋轉層數。每層增加 25% 貫穿傷害','Consume rotations. Each adds 25% piercing damage'],
    cannon:['機甲內消耗 1 枚催化劑轟擊目標區域','Spend one catalyst in Madogear to blast an area'],
    agni:['召喚火精靈，提升傷害','Summon Agni for a damage aura'],
    aqua:['召喚水精靈，降低所受傷害','Summon Aqua for a protective aura'],
    tiger:['消耗所有氣球，每顆增加 20% 傷害','Spend all spirit spheres for 20% more damage each'],
    focus:['攻擊並獲得一顆氣球','Strike to gain a spirit sphere'],
    power:['戰歌提升隊伍傷害，節拍會震傷並緩速近敵','Battle song boosts party damage. Beats damage and slow nearby foes'],
    guard:['守護曲減少隊伍受傷，節拍會震傷並緩速近敵','Harmony protects the party. Beats damage and slow nearby foes'],
    echo:['轟擊目標。演奏時在自身周圍再震擊一次，暈眩近敵','Blast the target. During a song, echo around you and stun nearby enemies'],
    speed:['舞曲提升隊伍移速，節拍會震傷並緩速近敵','Dance boosts party speed. Beats damage and slow nearby foes'],
    party:['為自己和附近隊友減傷','Shield yourself and nearby allies'],
    cart:['裝備手推車時增加 25% 傷害','Deal 25% more damage with a cart'],
    venom:['使敵人中毒，疊加持續傷害','Poison enemies for damage over time'],
    leech:['攻擊目標並短暫吸血','Strike and briefly gain life steal'],
    snare:['命中時緩速','Slow on hit'], stun:['命中時暈眩','Stun on hit'],
    frost:['命中時冰凍','Freeze on hit'], mine:['延遲半秒在目標腳下引爆','Explode at the target after 0.5s'],
    storm:['箭雨覆蓋目標區域。騎狼時獲得移速光環','Rain arrows over an area. Riding a warg grants a speed aura'],
  };
  const colors={fire:0xff7144,water:0x79daff,earth:0xb1dc65,wind:0x65e3cc,holy:0xffef98,
    poison:0x8ee045,shadow:0xb38cff,magic:0xcfafff,neutral:0xffd09c};
  const sounds={fire:'ef_fireball',water:'ef_frostdiver',wind:'ef_thunderstorm',holy:'ef_angelus',
    magic:'wizard_magicpower',poison:'ef_hit2',shadow:'ef_hit4',earth:'ef_bash',neutral:'hit_sword'};
  function value(def,level,rank) {
    return def.value*(1+(level-1)*(support.has(def.kind)?.04:.16))*(1+.06*(rank-1));
  }
  function describe(d,level){
    const desc=t(...(special[d.effect]??shape[d.kind]));
    const extra=d.max>1?t('。每多投 1 點，效果 +6%。',' · +6% per extra talent rank.'):'';
    return desc+' · '+d.cd+t(' 秒','s')+extra;
  }
  function draw(g,def,x,y,r) {
    if(g.thirdEffects===false || g.fxRoom?.(true)===false)return;
    tt(g,{x,y},r,colors[def.element],340);
  }
  // Only a real, equipped skill can restore an aura. Recompute its strength
  // from the loadout and weapon rather than accepting values from a save.
  function strength(g,w,d){
    const rank=Math.min(d.max,Math.max(1,g.loadout.thirdRanks?.[w.id]??1));
    return value(d,w.level,rank);
  }
  function auraDef(id){
    return book.skills[rt[id]?.coffeeBase??id];
  }
  function pulse(g,w){
    const d=auraDef(w.id),p=g.player,r=185;
    if(d?.kind!=='song')return;
    const hit=Wo(g,w,{slow:1.3}),damage=Do(g,w,strength(g,w,d)*1.65);
    for(const m of g.enemiesInRadius(p.x,p.y,r)){
      if(!m.dead&&!m.removed)g.damageEnemy(m,damage,hit);
    }
    draw(g,d,p.x,p.y,r);
  }
  function restoreAuras(g,saved){
    for(const group of ['melody','harmony','spirit']){
      const a=saved?.[group];
      if(!a||!Number.isFinite(a.until)||a.until<=g.time)continue;
      const d=auraDef(a.id);
      if(!['song','spirit'].includes(d?.kind))continue;
      const key=d.effect;
      if(group!==(d.kind==='spirit'?'spirit':key==='guard'?'harmony':'melody'))continue;
      const w=g.weapons.find(w=>w.id===a.id);
      if(!w)continue;
      const field={power:'morale',speed:'speed',guard:'reduction',aqua:'reduction',agni:'morale'}[key];
      const total=7*w.dur(g),left=Math.min(total,a.until-g.time);
      const beats=Math.max(Math.ceil(4*(1-left/total)),Number.isInteger(a.beats)?Math.min(4,a.beats):4);
      g.addBuff(field,strength(g,w,d)/100,left,w.id);
      g.buffs.get(field).total=total;
      g.third[group]={id:w.id,field,key,until:g.time+left,beats};
    }
  }
  function castSupport(g,w,d,state,magnitude){
    const key=d.effect??d.kind;
    const amount=magnitude/100;
    const hp=Math.round(g.stats.maxHp*amount);
    const duration=7*w.dur(g);
    const buff=(k,v)=>g.addBuff(k,v,duration,w.id);
    if(key==='repair'){
      if(!state.mounted || g.hp>=g.stats.maxHp*.92 || !state.fuel)return false;
      state.fuel--;
      g.healPlayer(hp,'repair');
    }else if(key==='heal'){
      if(g.hp>=g.stats.maxHp*.9 && !g.coop)return false;
      g.healPlayer(hp,'priest');
      g.shareParty({src:w.id,heal:hp});
    }else{
      if(!g.nearestEnemy(480))return false;
      if(key==='regen')buff('regen',hp/duration);
      if(key==='band')buff('morale',amount);
      if(['band','ward','party','aqua','guard'].includes(key))buff('reduction',amount);
      if(['power','agni','assault'].includes(key))buff('morale',amount);
      if(key==='evade')buff('flee',amount);
      if(key==='speed')buff('speed',amount);
      if(key==='party')g.shareParty({src:w.id,buffs:[['reduction',amount,duration]]});
      if(d.kind==='song'){
        const group=key==='guard'?'harmony':'melody';
        const prev=state[group];
        const field={power:'morale',speed:'speed',guard:'reduction'}[key];
        if(prev && prev.field!==field && g.buffs.get(prev.field)?.skill===prev.id)g.buffs.delete(prev.field);
        if(group==='melody'){
          const other=field==='speed'?'morale':'speed';
          if(auraDef(g.buffs.get(other)?.skill)?.kind==='song')g.buffs.delete(other);
        }
        state[group]={id:w.id,field,until:g.time+duration,beats:0};
        g.shareParty({src:w.id,buffs:[[field,Math.min(.6,amount),Math.min(30,duration)]]});
      }
      if(d.kind==='spirit'){
        const prev=state.spirit;
        if(prev&&prev.key!==key&&g.buffs.get(prev.field)?.skill===prev.id)g.buffs.delete(prev.field);
        state.spirit={key,until:g.time+duration,id:w.id,field:key==='agni'?'morale':'reduction'};
      }
    }
    draw(g,d,g.player.x,g.player.y,115);
    return true;
  }
  function cast(g,level,w,d) {
    const state=coffeeThirdState(g);
    if(!state)return false;
    const p=g.player, key=d.effect;
    let magnitude=strength(g,w,d);
    if(support.has(d.kind)){
      if(!castSupport(g,w,d,state,magnitude))return false;
    }else{
      const mod=w.mod(g);
      const range=(d.kind==='nova'||d.kind==='burst'?178:d.kind==='cone'?335:465)*(1+mod.reach)*g.stats.reachMult;
      const target=g.nearestEnemy(range);
      if(!target)return false;
      if(key==='cannon'){
        if(!state.mounted || state.fuel<1){state.dryUntil=g.time+1;return false;}
        state.fuel--;
      }
      if(key==='vortex'){
        if(state.spheres<4)return false;
        state.spheres=0;
        state.nextSphere=g.time+2;
      }
      if(key==='breath'){
        state.runes++;
        magnitude*=1+state.runes*.15;
        if(state.runes===3)state.runes=0;
      }
      if(key==='spin')state.blades=Math.min(5,state.blades+1);
      if(key==='finisher'){magnitude*=1+state.blades*.25;state.blades=0;}
      if(key==='focus')state.focus=Math.min(5,state.focus+1);
      if(key==='tiger'){magnitude*=1+state.focus*.2;state.focus=0;}
      if(key==='cart' && (g.look?.equip?.cart || g.player.cart))magnitude*=1.25;
      if(key==='leech')g.addBuff('lifesteal',.04,3,w.id);
      if(key==='storm' && state.mounted)g.addBuff('speed',.12,3,w.id);
      if(d.kind==='burst')g.addBuff('speed',.22,2,w.id);
      const geometry=key==='copy'?['line','nova'][state.copy++%2]:d.kind;
      const area=(key==='storm'?162:geometry==='nova'?178:128)*Math.sqrt(Math.max(.1,1+mod.area));
      const pos=['nova','burst','cone','line','chain'].includes(geometry)?p:target;
      const x=pos.x,y=pos.y;
      const tx=target.x-p.x,ty=target.y-p.y,dist=Math.hypot(tx,ty)||1;
      const ux=tx/dist,uy=ty/dist;
      Zo(g,target.x,target.y);
      const effect={};
      if(key==='venom'||d.element==='poison')effect.poison=.32;
      if(key==='stun')effect.stun=1.2;
      if(key==='snare')effect.slow=2;
      if(key==='frost')effect.freeze=1.4;
      const hits=key==='vortex'?4:geometry==='zone'?3:1;
      const each=Do(g,w,magnitude/hits);
      const strike=index=>{
        const directed=geometry==='cone'||geometry==='line';
        const targets=geometry==='single'?[target]:geometry==='chain'?g.nearestEnemies(5,range):
          g.enemiesInRadius(x,y,directed?range:area);
        const fx=key==='vortex'?{element:['fire','water','wind','earth'][index]}:d;
        const hit=Wo(g,w,key==='vortex'?{...effect,element:fx.element}:effect);
        for(const m of targets){
          if(m.dead||m.removed)continue;
          const dx=m.x-x,dy=m.y-y;
          const distance=Math.hypot(dx,dy);
          if(directed){
            const forward=dx*ux+dy*uy;
            if(distance>range || forward<0 || (geometry==='cone'?forward<.74*distance:Math.abs(dx*uy-dy*ux)>40))continue;
          }else if(geometry!=='chain' && distance>area)continue;
          g.damageEnemy(m,each,hit);
        }
        if(directed){
          for(const fraction of [.25,.55,.85])draw(g,fx,x+ux*range*fraction,y+uy*range*fraction,geometry==='cone'?36+fraction*66:38);
        }else draw(g,fx,x,y,geometry==='single'?44:area);
      };
      if(key==='echo'&&[state.melody,state.harmony].some(song=>{
        const buff=song&&g.buffs.get(song.field);
        return buff?.until>g.time&&buff.skill===song.id;
      })){
        const radius=area*1.5;
        const hit=Wo(g,w,{stun:1});
        for(const m of g.enemiesInRadius(p.x,p.y,radius)){
          if(!m.dead&&!m.removed)g.damageEnemy(m,each,hit);
        }
        draw(g,d,p.x,p.y,radius);
      }
      for(let i=0;i<hits;i++){
        const delay=key==='mine'?.5:i*(key==='vortex'?.12:.55);
        if(delay)g.schedule(delay,()=>strike(i));else strike(i);
      }
    }
    p.cast();
    if(g.thirdEffects!==false)he.play(key==='cannon'?'gunfire':key==='storm'?'arrowstorm':support.has(d.kind)?'heal':sounds[d.element],.42);
    return true;
  }
  for(const [id,d] of Object.entries(book.skills)){
    const buff=support.has(d.kind);
    const type=buff?'buff':d.kind==='single'?'single':'aoe';
    const magic=/^(ab|wl|so|ob|wm)_/.test(id)&&id!=='wm_severe_rainstorm';
    const tags=[...new Set([magic?'magic':'physical',buff?'aura':d.kind==='nova'?'melee':'ranged_strike',
      type==='aoe'?'area':type,d.element])];
    Ae(id,d.en,id,{cd:d.cd,type,tags},lv=>describe(d,lv),
      skill=>new ba(skill,F(d.cd),(g,lv,w)=>cast(g,lv,w,d),buff?['cd','duration']:['cd','dmg','area','reach']),d.max);
    Object.defineProperty(rt[id],'name',{configurable:true,enumerable:true,get:()=>t(d.zh,d.en)});
    rt[id].desc=lv=>describe(d,lv);
    rt[id].coffeeRankStep=.06;
  }
  for(const [job,ids] of Object.entries(book.jobs))XT[job]=Dp[job]=ids;
  return {pulse,restoreAuras};
})();
export function coffeeRestoreAuras(g,saved){
  if(g.classDef.rank===4&&saved)coffeeSkills3.restoreAuras(g,saved);
}
