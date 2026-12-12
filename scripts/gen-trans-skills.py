#!/usr/bin/env python3
"""Generate the Phase 2 transcendent-skill Ae() block for reference/shared.js.

Data: the 62 trans skills from the Phase 2 design doc §3.2 (rAthena
db/re/skill_db.yml Ep 9 block 355-407 + later wave 475-491). Excluded per the
doc: LK_FURY (360, dummy), WS_SYSTEMCREATE (388, unconfirmed), CR_CULTIVATION
(491, removed on kRO). "Longing for Freedom" has no verified Aegis ID — not
shipped.

Mechanics: 5 templates modelled on the existing Ae() calls in shared.js
(P3 ninja/gunslinger + v2.3 skills):
  single     — new ba() nearest-enemy burst (cross_slash pattern)
  projectile — new Gt() aimed volley (kunai_splash pattern)
  aoe        — new Cn() ground ticks (meteor_storm pattern)
  aura       — new Ao() radial ticks (fire_dance pattern)
  buff       — new ba() self-buff, requires a nearby enemy (spear_quicken pattern)
Zone skills (Basilica, Blinding Mist, Fiber Lock) use the aoe template with
type "zone" — a persistent ground effect in this engine.

Original GRF effects wired where they exist (staged conversions, see
scripts/gen-phase2-assets.py): str_asum (Assumptio), str_melt (Shattering
Strike), str_cart (Cart Termination), str_sword (Upgrade Weapon),
str_meteor2/3/4 (Napalm Vulcan fxTick), str_soulchange (Soul Exhale),
str_soulburn (Soul Siphon). Tarot Card shows a random tarot texture
(tex_tarot01-14). Shield Chain uses tex_shield_boomerang as its projectile
view. Soul Destroyer uses tex_purpleslash. Everything else is procedural.

Skill ids are checked against the live skill library to avoid collisions
(concentration/sight/arrow_vulcan already exist in other contexts and are
NOT reused here).

Output: scripts/trans-skills.inc.js — appended to reference/shared.js just
before the `export{` statement (same place as the P3 ninja/gunslinger block).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# (id, en, zh, icon, kind, cd, max, dmg, element, sound, fx, desc1, descLvl, extra)
# kind: single | projectile | aoe | aura | buff
# fx: None | ("str", name) | ("meteor",) | ("tarot",) | ("purple",) | ("ring",)
# extra: for single/aoe/projectile/aura: JS hit-options fragment (or "" )
#        for buff: comma list of buff keys "key:value" (value is a JS expr using o.eff)
SKILLS = [
    # ---- Lord Knight (knight ->) ----
    ("aura_blade", "Aura Blade", "氣刃斬", "lk_aurablade", "buff", 16, 5, 0, "neutral", "knight_aurablade",
     None, "劍氣環繞：10 秒內攻擊力大幅提升，暴擊率 +6%。", "+攻擊力與暴擊率。", "damage:o.eff(\"damage\"),crit:.06"),
    ("parrying", "Parrying", "格擋", "lk_parrying", "buff", 18, 10, 0, "neutral", "hit_sword",
     None, "10 秒內以劍格擋攻擊，有機率完全抵擋傷害。", "+格擋機率。", "autoguard:o.eff(\"autoguard\")"),
    ("lk_concentration", "Concentration", "心神凝聚", "lk_concentration", "buff", 20, 5, 0, "neutral", "knight_twohandquicken",
     None, "10 秒內集中精神：攻擊力與暴擊率提升。", "+攻擊力與暴擊率。", "damage:o.eff(\"damage\"),crit:.05"),
    ("tension_relax", "Tension Relax", "放鬆", "lk_tensionrelax", "buff", 24, 1, 0, "neutral", "priest_sanctuary",
     None, "放鬆緊繃的肌肉：10 秒內持續恢復生命。", "持續恢復生命。", "regen:o.eff(\"regen\")"),
    ("frenzy", "Frenzy", "狂怒之力", "lk_berserk", "buff", 30, 1, 0, "neutral", "knight_berserk",
     None, "陷入狂怒：10 秒內攻擊力與攻速大幅提升。", "攻擊力與攻速大幅提升。", "damage:o.eff(\"damage\"),haste:o.eff(\"haste\")"),
    ("spiral_pierce", "Spiral Pierce", "螺旋擊刺", "lk_spiralpierce", "single", 7, 5, 38, "neutral", "hit_sword",
     None, "螺旋突刺貫穿最近的敵人，造成大量傷害。", "+22% 傷害。", "knock:60"),
    ("traumatic_blow", "Traumatic Blow", "重創打擊", "lk_headcrush", "single", 8, 5, 34, "neutral", "knight_headcrush",
     None, "重擊敵人頭部，造成傷害並有機率暈眩。", "+20% 傷害，暈眩機率提升。", "stun:1.2,stunChance:.25,knock:60"),
    ("vital_strike", "Vital Strike", "要害打擊", "lk_jointbeat", "single", 9, 10, 32, "neutral", "knight_jointbeat",
     None, "攻擊敵人關節要害，造成傷害並使其中毒。", "+18% 傷害。", "poison:2,knock:40"),
    # ---- Paladin (crusader ->) ----
    ("gloria_domini", "Gloria Domini", "聖光十字", "pa_pressure", "aoe", 12, 5, 26, "holy", "cru_pressure",
     None, "聖光從天而降，轟擊一片區域內的敵人（對不死系特效）。", "+18% 傷害，+6% 範圍。", "knock:60"),
    ("martyrs_reckoning", "Martyr's Reckoning", "犧牲祈禱", "pa_sacrifice", "single", 10, 5, 44, "holy", "cru_gospel",
     None, "以自身生命為代價，對最近的敵人造成巨大神聖傷害。", "+22% 傷害。", "knock:80"),
    ("battle_chant", "Battle Chant", "戰鬥聖歌", "pa_gospel", "buff", 20, 10, 0, "holy", "cru_gospel",
     None, "吟唱戰鬥聖歌：10 秒內攻擊力提升。", "+攻擊力提升效果。", "damage:o.eff(\"damage\")"),
    ("shield_chain", "Shield Chain", "盾牌連鎖", "pa_shieldchain", "projectile", 8, 5, 34, "neutral", "cru_shield_boomerang",
     ("shield",), "擲出盾牌連鎖彈射，擊中多名敵人後返回。", "+1 彈射目標，+20% 傷害。", "knock:70"),
    # ---- High Wizard (wizard ->) ----
    ("soul_drain", "Soul Drain", "吸魂術", "hw_souldrain", "single", 9, 10, 30, "shadow", "ef_hit2",
     None, "汲取最近敵人的靈魂，造成傷害並恢復自身魔力。", "+20% 傷害。", "knock:40"),
    ("stave_crasher", "Stave Crasher", "法杖重擊", "hw_magiccrasher", "single", 6, 1, 40, "neutral", "wizard_magiccrasher",
     None, "以法杖重擊最近的敵人，造成魔法傷害。", "造成魔法傷害。", "knock:80"),
    ("mystical_amplification", "Mystical Amplification", "魔力增幅", "hw_magicpower", "buff", 18, 10, 0, "neutral", "wizard_magicpower",
     None, "10 秒內魔力增幅：魔法攻擊力大幅提升。", "+魔法攻擊力。", "damage:o.eff(\"damage\")"),
    ("napalm_vulcan", "Napalm Vulcan", "念力連擊", "hw_napalmvulcan", "aoe", 11, 5, 24, "fire", "wizard_fire_ivy",
     ("meteor",), "召喚多顆火球隨機轟炸一片區域。", "+1 火球，+15% 傷害。", "knock:60"),
    ("ganbantein", "Ganbantein", "破魔之陣", "hw_magicpower", "single", 12, 1, 30, "holy", "wizard_earthspike",
     None, "破除最近敵人的魔法防護，造成神聖傷害。", "造成神聖傷害。", "slow:.5,knock:40"),
    ("gravitation_field", "Gravitation Field", "重力原野", "hw_gravitation", "aoe", 16, 5, 22, "earth", "wizard_stormgust",
     ("ring",), "展開重力原野，持續壓制區域內的敵人。", "+15% 傷害，+8% 範圍。", "slow:.6,knock:30"),
    # ---- Professor (sage ->) ----
    ("indulge", "Indulge", "放縱", "pf_hpconversion", "buff", 15, 5, 0, "neutral", "priest_sanctuary",
     None, "將魔力轉化為生命：10 秒內持續恢復生命。", "+恢復量。", "regen:o.eff(\"regen\")"),
    ("soul_exhale", "Soul Exhale", "靈魂吐息", "pf_soulchange", "single", 10, 1, 28, "shadow", "sage_soulchange",
     ("str", "str_soulchange"), "將自身靈魂之力吐向最近的敵人，造成暗屬性傷害。", "造成暗屬性傷害。", "knock:50"),
    ("soul_siphon", "Soul Siphon", "靈魂虹吸", "pf_soulburn", "single", 11, 5, 32, "shadow", "ef_hit2",
     ("str", "str_soulburn"), "燃燒最近敵人的靈魂，造成暗屬性傷害並削減其魔力。", "+20% 傷害。", "knock:50"),
    ("mind_breaker", "Mind Breaker", "心靈破壞", "sa_spellbreaker", "single", 9, 5, 30, "neutral", "ef_hit2",
     None, "破壞最近敵人的心智，造成傷害並降低其魔法攻擊。", "+20% 傷害。", "slow:.5,knock:40"),
    ("foresight", "Foresight", "預見", "pf_memorize", "buff", 18, 1, 0, "neutral", "ef_hit2",
     None, "預見戰局：10 秒內詠唱速度大幅提升。", "詠唱速度大幅提升。", "haste:o.eff(\"haste\")"),
    ("blinding_mist", "Blinding Mist", "迷霧之牆", "pf_fogwall", "aoe", 14, 5, 18, "water", "wizard_fire_pillar_b",
     None, "在地面展開迷霧之牆，持續傷害並致盲區域內的敵人。", "+15% 傷害，+8% 範圍。", "slow:.7,knock:20"),
    ("fiber_lock", "Fiber Lock", "蛛網束縛", "pf_spiderweb", "aoe", 13, 1, 20, "earth", "hunter_shockwavetrap",
     None, "在地面結出蛛網，束縛並持續傷害區域內的敵人。", "持續束縛敵人。", "slow:.8,knock:20"),
    ("double_casting", "Double Casting", "雙重施法", "pf_doublecasting", "buff", 22, 5, 0, "neutral", "wizard_magicpower",
     None, "10 秒內有機率雙重詠唱，技能效果翻倍。", "+雙重詠唱機率。", "haste:o.eff(\"haste\"),damage:o.eff(\"damage\")"),
    # ---- Sniper (hunter ->) ----
    ("falcon_eyes", "Falcon Eyes", "鷹眼", "sn_sight", "buff", 16, 10, 0, "neutral", "hunter_detecting",
     None, "10 秒內鷹眼洞察：暴擊率與命中大幅提升。", "+暴擊率與命中。", "crit:o.eff(\"crit\")"),
    ("falcon_assault", "Falcon Assault", "獵鷹突擊", "sn_falconassault", "projectile", 8, 5, 36, "neutral", "hunter_blitzbeat",
     None, "指揮獵鷹突擊最近的敵人，造成多段傷害。", "+20% 傷害。", "knock:60"),
    ("focused_arrow_strike", "Focused Arrow Strike", "集中箭擊", "sn_sharpshooting", "projectile", 10, 5, 44, "neutral", "hunter_sharpshooting",
     None, "凝聚全身之力射出一箭，對最近的敵人造成巨大傷害。", "+22% 傷害。", "knock:90"),
    ("wind_walker", "Wind Walker", "風行者", "sn_windwalk", "buff", 18, 10, 0, "wind", "hunter_windwalk",
     None, "10 秒內如風行走：移動速度與閃避大幅提升。", "+移動速度與閃避。", "speed:o.eff(\"speed\"),flee:o.eff(\"flee\")"),
    # ---- Clown / Gypsy (bard/dancer ->, shared tree) ----
    ("vulcan_arrow", "Vulcan Arrow", "火神之箭", "cg_arrowvulcan", "projectile", 9, 10, 34, "fire", "cg_arrowvulcan",
     None, "射出多支火焰之箭，貫穿沿途的敵人。", "+2 支箭，+20% 傷害。", "knock:50"),
    ("sheltering_bliss", "Sheltering Bliss", "庇護之樂", "cg_moonlit", "buff", 20, 5, 0, "holy", "bard_moonlit",
     None, "月光庇護：10 秒內持續恢復生命。", "+恢復量。", "regen:o.eff(\"regen\")"),
    ("marionette_control", "Marionette Control", "傀儡操控", "cg_marionette", "single", 12, 1, 26, "shadow", "ef_hit2",
     None, "以絲線操控最近的敵人，使其行動遲緩並受傷。", "使敵人行動遲緩。", "slow:.8,knock:30"),
    ("hermode", "Hermode", "赫爾默德之杖", "cg_hermode", "buff", 20, 5, 0, "neutral", "bard_hermode",
     None, "10 秒內赫爾默德之杖庇佑：受到的魔法傷害大幅降低。", "+魔法減傷。", "reduction:o.eff(\"reduction\")"),
    ("tarot_card", "Tarot Card of Fate", "命運塔羅牌", "cg_tarotcard", "single", 11, 5, 32, "neutral", "ef_hit2",
     ("tarot",), "翻開一張命運塔羅牌，對最近的敵人造成隨機效果的傷害。", "+20% 傷害。", "stun:1,stunChance:.2,knock:50"),
    # ---- Whitesmith (blacksmith ->) ----
    ("shattering_strike", "Shattering Strike", "碎擊", "ws_meltdown", "single", 8, 10, 36, "neutral", "black_overthrust",
     ("str", "str_melt"), "以熔爐之力重擊最近的敵人，有機率破壞其防具。", "+20% 傷害。", "knock:80"),
    ("create_coins", "Create Coins", "製造金幣", "ws_createcoin", "buff", 12, 1, 0, "neutral", "rog_steal_coin",
     None, "10 秒內拾取金幣獲得的 Zeny 增加 10%。", "拾取金幣量提升。", "pickup:o.eff(\"pickup\")"),
    ("create_nuggets", "Create Nuggets", "製造金塊", "ws_createnugget", "buff", 12, 1, 0, "neutral", "rog_steal_coin",
     None, "10 秒內拾取範圍增加 10%。", "拾取範圍增加 10%。", "pickup:o.eff(\"pickup\")"),
    ("cart_boost", "Cart Boost", "手推車加速", "ws_cartboost", "buff", 16, 1, 0, "neutral", "black_overthrust",
     None, "加速手推車：10 秒內移動速度大幅提升。", "移動速度大幅提升。", "speed:o.eff(\"speed\")"),
    ("upgrade_weapon", "Upgrade Weapon", "武器精煉", "ws_weaponrefine", "buff", 20, 10, 0, "neutral", "black_maximize_power_sword_bic",
     ("str", "str_sword"), "精煉武器：10 秒內攻擊力大幅提升。", "+攻擊力。", "damage:o.eff(\"damage\")"),
    ("cart_termination", "Cart Termination", "手推車終結技", "ws_carttermination", "single", 10, 10, 46, "neutral", "black_overthrust",
     ("str", "str_cart"), "駕駛手推車撞向最近的敵人，造成巨大傷害。", "+22% 傷害。", "knock:120"),
    ("maximum_power_thrust", "Maximum Power Thrust", "極限推進", "ws_overthrustmax", "buff", 22, 5, 0, "neutral", "black_maximize_power_sword_bic",
     None, "將力量推至極限：10 秒內攻擊力與攻速大幅提升。", "+攻擊力與攻速。", "damage:o.eff(\"damage\"),haste:o.eff(\"haste\")"),
    # ---- Creator (alchemist ->) ----
    ("aid_condensed_potion", "Aid Condensed Potion", "濃縮藥水投擲", "cr_slimpitcher", "buff", 12, 10, 0, "neutral", "priest_sanctuary",
     None, "投擲濃縮藥水：10 秒內持續恢復生命。", "+恢復量。", "regen:o.eff(\"regen\")"),
    ("full_protection", "Full Protection", "完全保護", "cr_fullprotection", "buff", 20, 5, 0, "neutral", "priest_sanctuary",
     None, "10 秒內全身防護：受到的傷害大幅降低。", "+減傷。", "reduction:o.eff(\"reduction\"),armor:o.eff(\"armor\")"),
    ("acid_demonstration", "Acid Demonstration", "強酸火煙瓶", "cr_aciddemonstration", "single", 10, 10, 42, "poison", "assasin_venomdust",
     None, "向最近的敵人投擲強酸火煙瓶，造成大量毒屬性傷害。", "+22% 傷害。", "poison:3,knock:60"),
    # ---- High Priest (priest ->) ----
    ("assumptio", "Assumptio", "聖母之祈福", "hp_assumptio", "buff", 18, 5, 0, "holy", "priest_assumptio",
     ("str", "str_asum"), "聖母庇佑：10 秒內防禦力大幅提升。", "+防禦力。", "armor:o.eff(\"armor\")"),
    ("basilica", "Basilica", "聖域", "hp_basilica", "aoe", 16, 5, 20, "holy", "priest_sanctuary",
     None, "在地面展開聖殿，持續治療友軍並灼燒區域內的敵人。", "+15% 傷害，+8% 範圍。", "knock:30"),
    ("meditatio", "Meditatio", "冥想術", "hp_meditatio", "buff", 18, 10, 0, "holy", "priest_sanctuary",
     None, "進入冥想：10 秒內持續恢復魔力。", "+恢復量。", "regen:o.eff(\"regen\")"),
    ("mana_recharge", "Mana Recharge", "魔力回充", "hp_manarecharge", "buff", 16, 5, 0, "holy", "priest_sanctuary",
     None, "充能魔力：10 秒內持續恢復魔力。", "+恢復量。", "regen:o.eff(\"regen\")"),
    # ---- Champion (monk ->) ----
    ("raging_palm_strike", "Raging Palm Strike", "怒雷掌", "ch_palmstrike", "single", 7, 5, 38, "neutral", "mon_palmstrike",
     None, "以怒雷之掌重擊最近的敵人，造成大量傷害。", "+22% 傷害。", "knock:90"),
    ("glacier_fist", "Glacier Fist", "冰川拳", "ch_tigerfist", "single", 8, 5, 36, "water", "mon_tigerfist",
     None, "以冰川之拳重擊最近的敵人，造成水屬性傷害並有機率凍結。", "+20% 傷害。", "slow:.7,knock:70"),
    ("chain_crush_combo", "Chain Crush Combo", "連環碎擊", "ch_chaincrush", "single", 9, 10, 34, "neutral", "mon_chaincombo",
     None, "連續重擊最近的敵人，造成多段傷害。", "+20% 傷害。", "knock:60"),
    ("zen", "Zen", "禪定", "ch_soulcollect", "buff", 15, 1, 0, "neutral", "priest_sanctuary",
     None, "進入禪定：10 秒內持續恢復魔力。", "持續恢復魔力。", "regen:o.eff(\"regen\")"),
    # ---- Assassin Cross (assassin ->) ----
    ("advanced_katar_mastery", "Advanced Katar Mastery", "高等拳刃精通", "asc_katar", "buff", 18, 5, 0, "neutral", "hit_sword",
     None, "10 秒內拳刃精通：暴擊率與攻擊力提升。", "+暴擊率與攻擊力。", "crit:o.eff(\"crit\"),damage:o.eff(\"damage\")"),
    ("enchant_deadly_poison", "Enchant Deadly Poison", "致命塗毒", "asc_edp", "buff", 16, 5, 0, "poison", "assasin_enchantpoison",
     None, "為武器淬上劇毒：10 秒內攻擊附加毒屬性傷害。", "+毒屬性傷害。", "enchant_poison:o.eff(\"enchant_poison\")"),
    ("soul_destroyer", "Soul Destroyer", "心靈震波", "asc_breaker", "single", 9, 10, 40, "shadow", "ef_hit2",
     ("purple",), "以暗影之力撕裂最近敵人的靈魂，造成大量暗屬性傷害。", "+22% 傷害。", "knock:70"),
    ("meteor_assault", "Meteor Assault", "黑暗瞬間", "asc_meteorassault", "aoe", 12, 10, 24, "fire", "assassin_meteorassault",
     None, "召喚隕石雨轟擊一片區域內的敵人。", "+15% 傷害，+6% 範圍。", "knock:60"),
    ("create_deadly_poison", "Create Deadly Poison", "製造劇毒", "asc_cdp", "buff", 12, 1, 0, "poison", "assasin_enchantpoison",
     None, "調製劇毒：10 秒內攻擊附加毒屬性傷害。", "+毒屬性傷害。", "enchant_poison:o.eff(\"enchant_poison\")"),
    # ---- Stalker (rogue ->) ----
    ("stealth", "Stealth", "潛行", "st_chasewalk", "buff", 16, 5, 0, "shadow", "assasin_cloaking",
     None, "遁入陰影：10 秒內難以被敵人發現，首次攻擊必定暴擊。", "+暴擊率。", "ambush:o.eff(\"ambush\"),crit:o.eff(\"crit\")"),
    ("counter_instinct", "Counter Instinct", "反擊直覺", "st_rejectsword", "buff", 18, 5, 0, "neutral", "hit_sword",
     None, "10 秒內反擊直覺：有機率格擋並反擊敵人的攻擊。", "+格擋與反擊機率。", "autoguard:o.eff(\"autoguard\")"),
    ("preserve", "Preserve", "自由保護", "st_preserve", "buff", 15, 1, 0, "neutral", "ef_hit2",
     None, "保存戰鬥狀態：10 秒內受到的傷害降低。", "受到的傷害降低。", "brace:o.eff(\"brace\")"),
    ("divest_all", "Divest All", "全身剝除", "st_fullstrip", "single", 11, 5, 34, "neutral", "rog_strip_weapon",
     None, "剝除最近敵人的全身裝備，使其防禦大幅降低並受傷。", "+20% 傷害。", "slow:.6,knock:50"),
]

# Per trans job: [skill ids] (Ep 9 + later wave, doc §3.2 order).
JOB_SKILLS = {
    "lord_knight": ["aura_blade", "parrying", "lk_concentration", "tension_relax", "frenzy",
                    "spiral_pierce", "traumatic_blow", "vital_strike"],
    "paladin": ["gloria_domini", "martyrs_reckoning", "battle_chant", "shield_chain"],
    "high_wizard": ["soul_drain", "stave_crasher", "mystical_amplification", "napalm_vulcan",
                    "ganbantein", "gravitation_field"],
    "professor": ["indulge", "soul_exhale", "soul_siphon", "mind_breaker", "foresight",
                  "blinding_mist", "fiber_lock", "double_casting"],
    "sniper": ["falcon_eyes", "falcon_assault", "focused_arrow_strike", "wind_walker"],
    "clown": ["vulcan_arrow", "sheltering_bliss", "marionette_control", "hermode", "tarot_card"],
    "gypsy": ["vulcan_arrow", "sheltering_bliss", "marionette_control", "hermode", "tarot_card"],
    "whitesmith": ["shattering_strike", "create_coins", "create_nuggets", "cart_boost",
                   "upgrade_weapon", "cart_termination", "maximum_power_thrust"],
    "creator": ["aid_condensed_potion", "full_protection", "acid_demonstration"],
    "high_priest": ["assumptio", "basilica", "meditatio", "mana_recharge"],
    "champion": ["raging_palm_strike", "glacier_fist", "chain_crush_combo", "zen"],
    "assassin_cross": ["advanced_katar_mastery", "enchant_deadly_poison", "soul_destroyer",
                       "meteor_assault", "create_deadly_poison"],
    "stalker": ["stealth", "counter_instinct", "preserve", "divest_all"],
}

# Buff effect rows: key -> (label, base, step, max, fmt).
# fmt "pct" = fraction (0.15 = 15%, cf. endure/blessing); "n" = raw number
# (cf. spear_quicken haste 25). Values follow the existing conventions.
BUFF_EFFECTS = {
    "damage": ("攻擊力", 0.15, 0.03, 0.45, "pct"),
    "crit": ("暴擊率", 0.04, 0.01, 0.12, "pct"),
    "haste": ("攻速", 15, 3, 45, "n"),
    "autoguard": ("格擋機率", 0.12, 0.02, 0.30, "pct"),
    "regen": ("每秒恢復", 8, 2, 24, "n"),
    "speed": ("移動速度", 0.10, 0.02, 0.26, "pct"),
    "flee": ("閃避", 8, 2, 24, "n"),
    "armor": ("防禦力", 0.20, 0.05, 0.60, "pct"),
    "reduction": ("減傷", 0.10, 0.02, 0.26, "pct"),
    "enchant_poison": ("毒屬性傷害", 0.10, 0.03, 0.30, "pct"),
    "ambush": ("潛行", 1, 0, 1, "n"),
    "brace": ("減傷", 0.12, 0, 0.12, "pct"),
    "pickup": ("拾取量", 0.10, 0, 0.10, "pct"),
}

# Zone skills: ground AoE with type "zone" (persistent ground effect).
ZONE_SKILLS = {"basilica", "blinding_mist", "fiber_lock"}


def esc(s):
    return s.replace("\\", "\\\\").replace('"', '\\"')


def js_str(s):
    return '"' + esc(s) + '"'


def tags_for(kind, element):
    base = {
        "single": ["melee", "single", "burst", "physical"],
        "projectile": ["projectile", "single", "burst", "physical"],
        "aoe": ["ground", "area", "magic"],
        "aura": ["aura", "area", "ranged_strike", "physical"],
        "buff": ["buff"],
    }[kind]
    if element != "neutral":
        base = base + [element]
    else:
        base = base + ["neutral"]
    return base


def type_for(kind, sid=None):
    if sid in ZONE_SKILLS:
        return "zone"
    return {"single": "single", "projectile": "projectile", "aoe": "aoe",
            "aura": "aoe", "buff": "buff"}[kind]


def fx_fragment(fx):
    """JS fragment executed in the fire function to play the original effect."""
    if not fx:
        return ""
    if fx[0] == "str":
        return f'e.addFx(Ea("{fx[1]}",l.x,l.y,.95,0)),'
    if fx[0] == "tarot":
        return ('e.addFx(es(l.x,l.y,Xa("tex_tarot"+String(1+Math.floor(Ha()*14)).padStart(2,"0")),6,16777215,700,90,.5)),')
    if fx[0] == "purple":
        return 'e.addFx(es(l.x,l.y,Xa("tex_purpleslash"),8,11141375,600,110,.5)),'
    return ""


def gen_skill(s):
    (sid, en, zh, icon, kind, cd, mx, dmg, element, sound, fx,
     desc1, desc_lvl, extra) = s
    tags = ",".join(js_str(t) for t in tags_for(kind, element))
    typ = type_for(kind, sid)
    if kind == "buff":
        buffs = [b.strip() for b in extra.split(",") if b.strip()]
        effects = []
        for b in buffs:
            key = b.split(":")[0]
            label, base, step, mxv, fmt = BUFF_EFFECTS[key]
            if sid in ('create_coins','create_nuggets'):
                label = '金幣收益' if sid == 'create_coins' else '拾取範圍'
            effects.append(
                '{key:%s,label:%s,base:%s,step:%s,max:%s,fmt:%s}' % (
                    js_str(key), js_str(label), base, step, mxv, js_str(fmt)))
        eff_str = ",".join(effects)
        buff_calls = ",".join(f'e.addBuff("{b.split(":")[0]}",{b.split(":")[1]},n,o.id)' for b in buffs)
        if sid == 'create_coins':
            buff_calls = buff_calls.replace('addBuff("pickup"', 'addBuff("coinYield"')
        fx_pre = ""
        if fx and fx[0] == "str":
            fx_pre = f'e.addFx(Mt(Ea("{fx[1]}",s.x,s.y,.9,0),s)),'
        return (
            f'Ae({js_str(sid)},{js_str(en)},{js_str(icon)},'
            f'{{cd:{cd},type:"buff",tags:[{tags}],effects:[{eff_str}]}},'
            f't=>t===1?{js_str(desc1)}:{js_str(desc_lvl)},'
            f't=>new ba(t,F({cd}),(e,a,o)=>{{if(!e.nearestEnemy(450))return!1;'
            f'const s=e.player,n=10*o.dur(e);return he.play({js_str(sound)},.5),s.cast(),'
            f'{fx_pre}{buff_calls},!0}}),{mx});')
    if kind == "single":
        fx_pre = fx_fragment(fx)
        return (
            f'Ae({js_str(sid)},{js_str(en)},{js_str(icon)},'
            f'{{cd:{cd},type:"single",tags:[{tags}]}},'
            f't=>t===1?{js_str(desc1)}:{js_str(desc_lvl)},'
            f't=>new ba(t,F({cd}),(e,a,o)=>{{const s=e.player,n=o.mod(e);let l=null,r=155*e.stats.reachMult*(1+n.reach);'
            f'for(const v of e.enemiesInRadius(s.x,s.y,r)){{const g=Ya(v.x-s.x,v.y-s.y);!v.dead&&g<=r&&([l,r]=[v,g])}}'
            f'if(!l)return!1;Zo(e,l.x,l.y),s.cast(),he.play({js_str(sound)},.5);'
            f'const d=Do(e,o,oe({dmg},.22)(a));{fx_pre}'
            f'e.damageEnemy(l,d,Wo(e,o,{{{extra}}}));return!0}},["dmg","cd","reach"]),{mx});')
    if kind == "projectile":
        if sid in ("falcon_assault", "focused_arrow_strike", "vulcan_arrow"):
            view = '()=>I1()'
        elif fx and fx[0] == "shield":
            view = '()=>Ur("tex_shield_boomerang",1.8)'
        else:
            view = '()=>Ur("tex_kunai",1.5)'
        count = "e=>3+Math.floor((e-1)/2)" if sid in ("vulcan_arrow",) else "e=>1+Math.floor((e-1)/2)"
        if sid == "shield_chain":
            count = "e=>2+Math.floor((e-1)/2)"
        return (
            f'Ae({js_str(sid)},{js_str(en)},{js_str(icon)},'
            f'{{cd:{cd},type:"projectile",tags:[{tags}]}},'
            f't=>t===1?{js_str(desc1)}:{js_str(desc_lvl)},'
            f't=>new Gt(t,{{cd:F({cd}),dmg:oe({dmg},.2),count:{count},aim:"spread",spread:.05,speed:640,pierce:F(1),radius:14,life:1.1,range:480,view:{view},sound:{js_str(sound)},hit:()=>({{{extra}}})}}),{mx});')
    if kind == "aoe":
        if fx and fx[0] == "meteor":
            fx_tick = 'Nf(["str_meteor2","str_meteor3","str_meteor4"],a,o,s/70,0)'
        elif fx and fx[0] == "ring":
            fx_tick = '(e.addFx(es(a,o,Xa("tex_ring_jadu"),10,8388736,400,120,.4)),null)'
        else:
            fx_tick = 'Nf(["str_firehit1","str_firehit2","str_firehit3"],a,o,s/70,0)'
        return (
            f'Ae({js_str(sid)},{js_str(en)},{js_str(icon)},'
            f'{{cd:{cd},type:{js_str(typ)},tags:[{tags}]}},'
            f't=>t===1?{js_str(desc1)}:{js_str(desc_lvl)},'
            f't=>new Cn(t,{{cd:F({cd}),dmg:oe({dmg},.15),ticks:e=>4+Math.floor(e/2),interval:.32,area:oe(130,.06),tickRadius:62,delay:.3,sound:{js_str(sound)},hit:(e,a)=>({{{extra}}}),fxTick:(e,a,o,s)=>{fx_tick}}}),{mx});')
    if kind == "aura":
        return (
            f'Ae({js_str(sid)},{js_str(en)},{js_str(icon)},'
            f'{{cd:{cd},type:"aoe",tags:[{tags}]}},'
            f't=>t===1?{js_str(desc1)}:{js_str(desc_lvl)},'
            f't=>new Ao(t,{{halo:16755264,cd:F({cd}),dmg:oe({dmg if dmg else 20},.2),radius:oe(145,.08),ticks:F(2),interval:.14,sound:{js_str(sound)},hit:()=>({{{extra}}}),fx:(e,a,o,r)=>(tt(e,{{x:a,y:o}},r||145,16755264,340),Ea("str_firehit1",a,o,(r||145)/130,0))}}),{mx});')
    raise ValueError(kind)


def main():
    # Collision check against the current skill library MINUS the ids this
    # generator itself produces, so re-running stays idempotent both before
    # and after the regenerated catalog is committed.
    lib = json.loads((ROOT / "admin" / "skill-library.json").read_text(encoding="utf-8"))
    existing = set(lib["skills"]) - {s[0] for s in SKILLS}
    ids = [s[0] for s in SKILLS]
    assert len(ids) == len(set(ids)), "duplicate trans skill ids"
    clash = [i for i in ids if i in existing]
    assert not clash, f"trans skill ids already exist: {clash}"
    assert set(sum(JOB_SKILLS.values(), [])) == set(ids), "JOB_SKILLS mismatch"
    # All icons must resolve (manifest.icons) or fall back to sm_sword.
    manifest = json.loads((ROOT / "client" / "assets" / "manifest.json").read_text(encoding="utf-8"))
    icons = set(manifest["icons"])
    for s in SKILLS:
        if s[3] not in icons:
            print(f"WARN icon missing, falls back to sm_sword: {s[0]} {s[3]}")
    # All sounds must resolve.
    sounds = set(manifest["sounds"])
    for s in SKILLS:
        if s[9] not in sounds:
            print(f"WARN sound missing: {s[0]} {s[9]}")
    lines = []
    lines.append("// ---- Phase 2 transcendent skills (generated by scripts/gen-trans-skills.py) ----")
    lines.append("// 62 skills: rAthena Ep 9 block (355-407) + later wave (475-491).")
    lines.append("// LK_FURY / WS_SYSTEMCREATE / CR_CULTIVATION excluded per design doc §3.2.")
    for s in SKILLS:
        lines.append(gen_skill(s))
    for job, skills in JOB_SKILLS.items():
        arr = ",".join(js_str(x) for x in skills)
        lines.append(f'{{const cp={js_str(job)};XT[cp]=Dp[cp]=[{arr}];}}')
    out = ROOT / "scripts" / "trans-skills.inc.js"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {out} ({len(SKILLS)} skills, {len(JOB_SKILLS)} jobs)")


if __name__ == "__main__":
    main()
