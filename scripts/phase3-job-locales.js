// Fill the gaps left by the expanded and transcendent job packs. Keep active
// language getters so the planner and level-up cards switch without a reload.
(()=>{
  const jobs={
    ninja_master:['保留忍者技能。三條專精涵蓋忍刀、風魔飛鏢與遁術，可裝備五個自動技能。','Keep your Ninja skills. Choose between blades, throwing stars and ninjutsu with five automatic skill slots.'],
    gunslinger_master:['保留神槍手技能。三條專精涵蓋火網、破甲與重砲，可裝備五個自動技能。','Keep your Gunslinger skills. Choose between crossfire, armor piercing and artillery with five automatic skill slots.'],
    high_novice:['轉生後回到等級 1。向女武神選擇轉生職業。','Start at level 1 after rebirth. Choose your transcendent job with the Valkyrie.'],
    lord_knight:['以氣刃斬和狂怒之力強化近戰，螺旋擊刺貫穿敵人。','Empower melee attacks with Aura Blade and Frenzy, then pierce enemies with Spiral Pierce.'],
    paladin:['用聖光、犧牲祈禱與盾牌連鎖迎擊敵人。','Fight with holy light, Martyr’s Reckoning and Shield Chain.'],
    high_wizard:['吸取靈魂，增幅魔力，施放重力原野。','Drain souls, amplify magic and pin enemies in a gravity field.'],
    professor:['操控靈魂，以迷霧掩護並雙重施法。','Manipulate souls, hide behind mist and cast spells twice.'],
    sniper:['用鷹眼鎖定目標，配合獵鷹集中攻擊。','Focus fire on a target with Falcon Eyes and Falcon Assault.'],
    clown:['以火神之箭攻擊，翻開命運塔羅牌。','Strike with Vulcan Arrow and draw a Tarot Card of Fate.'],
    gypsy:['以火神之箭攻擊，翻開命運塔羅牌。','Strike with Vulcan Arrow and draw a Tarot Card of Fate.'],
    whitesmith:['精煉武器，駕著手推車衝撞敵人。','Refine weapons and ram enemies with your cart.'],
    creator:['用完全保護抵擋傷害，投擲強酸火煙瓶。','Reduce damage with Full Protection and throw flasks of acid.'],
    high_priest:['以聖母之祈福防護，用聖域治療及冥想術恢復魔力。','Guard with Assumptio, heal with Basilica and restore mana with Meditatio.'],
    champion:['以怒雷掌和冰川拳起手，接續連環碎擊。','Open with palm strikes and Glacier Fist, then follow up with Chain Crush Combo.'],
    assassin_cross:['淬毒拳刃，施展心靈震波與黑暗瞬間。','Coat katars in poison and strike with Soul Destroyer and Meteor Assault.'],
    stalker:['潛行靠近敵人，反擊並剝除防具。','Approach in stealth, counter attacks and strip enemy armor.'],
  };
  for(const [id,pair] of Object.entries(jobs)){
    Object.defineProperty($n(id),'desc',{configurable:true,enumerable:true,get:()=>eX(...pair)});
  }
  const expanded={
    cross_slash:['十字斬','向最近敵人交叉斬擊兩次，使其在 4 秒內受到的傷害增加 15%。','Slash the nearest enemy twice. They take 15% more damage for 4s.'],
    kunai_splash:['八方飛刀','朝八方擲出 8 把飛刀，每把最多貫穿 2 名敵人。','Throw 8 kunai around you. Each pierces up to 2 enemies.'],
    swirling_petal:['風魔飛鏢之飛舞','擲出風魔飛鏢，在敵群中心迴旋攻擊 5 次。','Throw a spinning Huuma shuriken into a crowd for 5 hits.'],
    kunai_explosion:['爆炸飛刀','向最強的敵群投擲爆炸飛刀，造成火屬性傷害並擊退敵人，有機率暈眩。','Throw an explosive kunai at the strongest group. Deal fire damage, knock enemies back and occasionally stun them.'],
    makibishi:['撒菱','在周圍撒下鐵菱，持續 6 秒。踩中的敵人受到傷害、緩速，並有機率暈眩。','Scatter caltrops for 6s. They damage and slow enemies and have a chance to stun.'],
    izayoi:['十六夜'],
    fire_dance:['火之舞','旋身向四周射擊兩次，造成傷害並擊退敵人。','Fire twice in a full circle, damaging and pushing back nearby enemies.'],
    fire_rain:['火雨','向前方扇形區域連射 6 波燃燒彈。','Fire 6 rapid volleys of incendiary bullets in a cone.'],
    dragon_tail:['刺尾蜻蜓','發射 3 枚追蹤飛彈，命中時引發火焰爆炸。','Fire 3 homing missiles that explode in flames on impact.'],
    anti_material_blast:['反物質爆破','重擊並擊退最多 3 名敵人，使其在 5 秒內受到的傷害增加 20%。','Pierce and push back up to 3 enemies. They take 20% more damage for 5s.'],
    hammer_of_god:['神之鎚','鎖定最強敵群，0.45 秒後降下雷擊，使敵人暈眩 1.5 秒。','Mark the strongest group and strike after 0.45s, stunning enemies for 1.5s.'],
    heat_barrel:['熱槍管','10 秒內傷害 +25%、加速 +30、暴擊率 +12%。','Gain 25% damage, 30 haste and 12% critical chance for 10s.'],
  };
  for(const [id,[zhName,zh,en]] of Object.entries(expanded)){
    const skill=rt[id],desc=skill.desc;
    const descriptor=Object.getOwnPropertyDescriptor(skill,'name');
    Object.defineProperty(skill,'name',{configurable:true,enumerable:true,
      get:()=>sa.lang==='en'?descriptor.get?.call(skill)??descriptor.value:zhName});
    skill.desc=function(rank,...args){
      const raw=desc.call(this,rank,...args);
      if(id==='izayoi'){
        const haste=raw.match(/\+(\d+)/)?.[1]??25;
        return eX('12 秒內加速 +'+haste+'、傷害 +15%。','Gain '+haste+' haste and 15% damage for 12s.');
      }
      if(rank===1||id==='heat_barrel')return eX(zh,en);
      if(raw.includes('kunais'))return eX('飛刀 +2、傷害 +20%。','+2 kunai and +20% damage.');
      if(raw.includes('misil'))return eX('飛彈 +1、傷害 +22%。','+1 missile and +22% damage.');
      return raw;
    };
  }

  const first={
    aura_blade:'Raise attack and gain 6% critical chance for 10s.',
    parrying:'For 10s, your sword can completely block incoming attacks.',
    lk_concentration:'Raise attack and critical chance for 10s.',
    tension_relax:'Recover HP over 10s.',
    frenzy:'Greatly increase attack and attack speed for 10s.',
    spiral_pierce:'Pierce the nearest enemy for heavy damage.',
    traumatic_blow:'Strike the nearest enemy with a chance to stun.',
    vital_strike:'Strike a joint to damage and poison the target.',
    gloria_domini:'Call down holy light in an area. Especially effective against undead.',
    martyrs_reckoning:'Sacrifice HP to deal heavy holy damage to the nearest enemy.',
    battle_chant:'Chant to increase attack for 10s.',
    shield_chain:'Throw a shield that bounces between enemies before returning.',
    soul_drain:'Drain the nearest enemy to deal damage and recover mana.',
    stave_crasher:'Strike the nearest enemy with a staff for magic damage.',
    mystical_amplification:'Greatly increase magic attack for 10s.',
    napalm_vulcan:'Bombard a random area with fireballs.',
    ganbantein:'Break the nearest enemy’s magic protection and deal holy damage.',
    gravitation_field:'Suppress enemies inside a gravity field over time.',
    indulge:'Convert mana into HP over 10s.',
    soul_exhale:'Deal shadow damage to the nearest enemy.',
    soul_siphon:'Burn the nearest enemy’s soul, dealing shadow damage and draining mana.',
    mind_breaker:'Damage the nearest enemy and lower its magic attack.',
    foresight:'Greatly increase casting speed for 10s.',
    blinding_mist:'Create a mist that blinds and damages enemies over time.',
    fiber_lock:'Trap and damage enemies in a web.',
    double_casting:'Gain a chance to cast spells twice for 10s.',
    falcon_eyes:'Raise critical chance and accuracy for 10s.',
    falcon_assault:'Send your falcon to hit the nearest enemy repeatedly.',
    focused_arrow_strike:'Fire a powerful arrow at the nearest enemy.',
    wind_walker:'Greatly increase movement speed and dodge for 10s.',
    vulcan_arrow:'Shoot several fiery arrows through enemies.',
    sheltering_bliss:'Recover HP over 10s under moonlight.',
    marionette_control:'Bind the nearest enemy with strings to slow and damage it.',
    hermode:'Greatly reduce incoming magic damage for 10s.',
    tarot_card:'Draw a tarot card and strike the nearest enemy with a random effect.',
    shattering_strike:'Strike the nearest enemy with a chance to break its armor.',
    create_coins:'Gain 10% more Zeny from coin pickups for 10s.',
    create_nuggets:'Increase pickup radius by 10% for 10s.',
    cart_boost:'Greatly increase movement speed for 10s.',
    upgrade_weapon:'Greatly increase attack for 10s.',
    cart_termination:'Ram the nearest enemy with your cart for heavy damage.',
    maximum_power_thrust:'Greatly increase attack and attack speed for 10s.',
    aid_condensed_potion:'Throw a condensed potion to recover HP over 10s.',
    full_protection:'Greatly reduce incoming damage for 10s.',
    acid_demonstration:'Throw acid at the nearest enemy for heavy poison damage.',
    assumptio:'Greatly increase defense for 10s.',
    basilica:'Create a sanctuary that heals allies and burns enemies over time.',
    meditatio:'Meditate to recover mana over 10s.',
    mana_recharge:'Recover mana over 10s.',
    raging_palm_strike:'Hit the nearest enemy with a powerful palm strike.',
    glacier_fist:'Deal water damage to the nearest enemy with a chance to freeze.',
    chain_crush_combo:'Hit the nearest enemy several times in succession.',
    zen:'Enter a trance and recover mana over 10s.',
    advanced_katar_mastery:'Increase critical chance and attack for 10s.',
    enchant_deadly_poison:'Coat your weapon in poison for 10s.',
    soul_destroyer:'Deal heavy shadow damage to the nearest enemy.',
    meteor_assault:'Rain meteors down on an area.',
    create_deadly_poison:'Brew poison and add poison damage to attacks for 10s.',
    stealth:'Hide for 10s. Your first attack is a guaranteed critical hit.',
    counter_instinct:'Gain a chance to block and counter attacks for 10s.',
    preserve:'Reduce incoming damage for 10s.',
    divest_all:'Strip the nearest enemy’s armor to reduce defense and deal damage.',
  };
  const upgrades={
    '攻擊力與暴擊率':'attack and critical chance','格擋機率':'block chance','傷害':'damage',
    '暈眩機率提升':'increased stun chance','範圍':'area','攻擊力提升效果':'attack bonus',
    '彈射目標':'bounce target','魔法攻擊力':'magic attack','火球':'fireball','恢復量':'recovery',
    '雙重詠唱機率':'double cast chance','暴擊率與命中':'critical chance and accuracy',
    '移動速度與閃避':'movement speed and dodge','支箭':'arrows','魔法減傷':'magic damage reduction',
    '攻擊力與攻速':'attack and attack speed','攻擊力':'attack','減傷':'damage reduction','防禦力':'defense',
    '暴擊率與攻擊力':'critical chance and attack','毒屬性傷害':'poison damage','暴擊率':'critical chance',
    '格擋與反擊機率':'block and counter chance',
  };
  for(const [id,en] of Object.entries(first)){
    const skill=rt[id],desc=skill.desc;
    skill.desc=function(rank,...args){
      const raw=desc.call(this,rank,...args);
      if(sa.lang!=='en')return raw;
      if(rank===1||!raw.startsWith('+'))return en;
      return raw.replace(/[\u3400-\u9fff]+/g,key=>upgrades[key]??key).replaceAll('，',', ').replaceAll('。','.');
    };
  }
})();
