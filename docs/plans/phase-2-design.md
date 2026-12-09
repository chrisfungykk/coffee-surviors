# Phase 2 Design — Transcendent (Rebirth)

- **Branch:** `phase-2-design` (off `rename-myragnarok`, at `d6f472c`)
- **Scope:** Rebirth → High Novice → Transcendent jobs (13 jobs), Tier 4 stage Lv 61–70, transcendent skill effects, T4 gear/cards/pets. Design + mockups only.
- **Status:** Design doc (this file). No code, no push, no deploy. Each item needs the user's approval before implementation.
- **Mockup:** interactive HTML mockup artifact, slug **`phase-2-mockup`** — click through the rebirth flow, transcendent job select, Tier 4 stage select, transcendent skill tree, and the function-selection screen. Verified by the builder's probe (all five screens, both SVG diagrams loaded, toggles/cards/flow advance correctly, no console errors, no mobile overflow).
- **Diagrams:** `docs/plans/phase-2-diagrams/phase2-progression.svg` (job ladder) and `phase2-tier-curve.svg` (tier curve).

---

## 0. Corrections to the roadmap (verified 2026-12-09)

Four things the roadmap (and the Phase 1 design doc's assumptions) got wrong. Correct them in `docs/plans/roadmap.md` when Phase 2 is approved:

### 0.1 Transcendent is Episode 9 (2004), NOT Episode 11 (2005)

- **Rebirth / Transcendent = Episode 9: "Rebirth", kRO 19 April 2004** (iRO August 2004). Sources: iRO Wiki Update History; TitanRO episode timeline; official iRO news 3 Aug 2004, "Transcendence through Reincarnation".
- **Episode 11 is "The Religious Nation, Arunafeltz" — kRO 11 July 2006** (Rachel 11.1, Veins 11.2, Nameless Island 11.3). It is a geography/story episode: new maps, enchant/slotting systems, Mercenary System. **No new classes, no rebirth changes.**
- **Niflheim is Episode 8**, not Episode 9 or 11 (atlas.roguard.net episode→map list: Ep 8 = "Niflheim, Louyang"). This matters for the Tier 4 map choice (§4): Niflheim predates Rebirth, so using it as the T4 stage is timeline-consistent.

### 0.2 The game has 16 rank-2 jobs, not 14

`admin/talents.json` lists **25 jobs: 9 rank-1 + 16 rank-2**. The "14 rank-2" figure in the roadmap and in `docs/plans/3.0-design.md` is stale — it predates `star_gladiator` / `soul_linker` (taekwon line) as counted rank-2 jobs. The 16 are: knight, crusader, wizard, sage, hunter, bard, priest, monk, assassin, rogue, blacksmith, alchemist, star_gladiator, soul_linker, ninja_master, gunslinger_master.

**Consequence:** only the **12 classic lines** have a transcendent form (13 trans jobs counting Clown/Gypsy as gender-split). Taekwon, ninja, gunslinger lines have **no** transcendent version in official RO (§3.4).

### 0.3 "5th skill slot" is NOT an official RO concept

A targeted search found **no official-RO "skill slot" system** of that kind — skills are learned with skill points and placed on a hotkey bar. The roadmap's "a 5th skill slot" is a **myRagnarok adaptation / internal design concept**, not RO-authentic. Do not present it as RO-authentic. The design below treats it as a myRagnarok rule to be decided (§8, Q3): 2nd jobs already have **5 skill slots** (`GE(2)=5` per the 3.0 doc), so "+1 slot" means **6 total** for transcendent — to be confirmed by the user.

### 0.4 Kagerou / Oboro and Rebellion are NOT Transcendent-era

| Class | kRO release | Era | Requirement | Rebirth? |
|---|---|---|---|---|
| **Kagerou / Oboro** (Ninja →) | 2 Nov 2011 | Between Ep 14.1 and 14.2; ~2.5 years **after** 3rd jobs (Renewal, Jun 2009) | Base 99 / Job 70 as Ninja; quest in Amatsu | **No** — direct job change |
| **Rebellion** (Gunslinger →) | 31 Jul 2013 | Ep 15.1 era; ~4 years after 3rd jobs | Base 99 / Job 70 as Gunslinger; quest NPC "Suspicious Man" | **No** — direct job change |

Including them in Phase 2 would be a **deliberate anachronism (7–9 years early)**, not RO-authentic progression. Their 4th jobs (Shinkiro/Shiranui, Night Watch) are even later. The existing `ninja_master` / `gunslinger_master` are themselves myRagnarok inventions (official RO has no ninja/gunslinger 2nd jobs at all), so extending them early is the same *category* of deviation — but it must be a **labelled, explicit user decision**, not presented as "the RO timeline supports it". The roadmap's "if the RO timeline supports them" resolves to **no**. See open decision Q5.

---

## 1. What Phase 2 is

### 1.1 Goal

Give maxed 2nd-job characters the RO-canonical next tier (Episode 9 Rebirth, 2004), and somewhere to use it (a Tier 4 stage). Small, self-contained, high value for the current game — the same shape as Phase 1.

### 1.2 Scope (recommended default — see §9 function selection)

| # | Item | Default |
|---|---|---|
| 1 | Rebirth system (Valkyrie NPC, requirements, confirm, High Novice) | ✅ Include |
| 2–7 | Transcendent jobs, 6 classic lines (Knight, Mage, Acolyte, Archer, Thief, Merchant) — 13 jobs | ✅ Include |
| 8 | Transcendent paths for ninja_master / gunslinger_master (Kagerou/Oboro, Rebellion) | ❌ Hold — no trans form in official RO (Q5 decided 2026-12-09) |
| 9 | Tier 4 stage — Niflheim, Lv 61–70 (recommended, §4) | ✅ Include |
| 10–11 | Tier 4 alternates — Abyss Lake, Glast Heim Depths | ❌ Hold (one T4 map in Phase 2) |
| 12 | Transcendent skill effects (GRF originals, v2.3 pattern) | ✅ Include |
| 13–15 | T4 gear tier, new boss cards, new pet eggs | ✅ Include |
| 16–17 | Endless Tower beyond F100, MVP Arena extensions | ❌ Hold (Phase 4, roadmap §6.2) |

### 1.3 Non-goals

- 3rd jobs (Phase 3). No new sprites beyond a Valkyrie NPC and trans job icons (gold-rimmed variants of 2nd-job icons).
- Guild / WoE (Phase 4). Tower/Arena extensions (Phase 4).
- Midgard performance techniques (declined by the user 2026-12-08 — never re-add).
- Any change to the login gate, hosting, or Render settings.

### 1.4 Progression diagram

![Phase 2 progression: 2nd job → Rebirth → High Novice → Transcendent](phase-2-diagrams/phase2-progression.svg)

![Tier curve T1–T4 with GS gates](phase-2-diagrams/phase2-tier-curve.svg)

---

## 2. Rebirth mechanics

### 2.1 Official RO (Episode 9, verified)

| | Official RO |
|---|---|
| Requirements | Base Lv **99**, Job Lv **50** as a 2nd class; one of the 12 primary 2nd classes only |
| Cost | **1,285,000 zeny** donation to Metheus Sylphe to read the Book of Ymir (Sage Castle, Juno). Later/renewal sources quote 2,500,000 — the 1,285,000 figure is the original 2004 cost |
| Pre-conditions at the Valkyrie | **0 zeny, ~0 carried weight**, no cart, no Falcon, no Peco Peco, no pet, all skill points spent |
| Process | Juno → Book of Ymir → Valkyrie → reborn as **High Novice, Base 1 / Job 1**, warped to the town of the original 1st class |
| **Loses** | All base/job levels (→1/1), all stats reset to 1, all skills and skill points removed, all zeny/items on hand (must be empty anyway) |
| **Keeps** | Quests / quest progress, clothes dye, character-bound items. **Kafra Storage contents untouched** (storage is account-wide; guides instruct stashing gear there first) |
| Auto-granted | Novice quest skills First Aid and Play Dead; 1st-class quest skills auto-given on reaching the High 1st class |
| High Novice | Re-levels 1→99 on a **steeper EXP curve**; starts with **100 free stat points** (normal Novice: 48); **+1 to every stat step by step** over High Novice job levels; **+25% max HP and SP** from the moment of transcendence; different sprite colour |
| High 1st class | At Job Lv 10 → High Swordsman / High Mage / High Archer / High Merchant / High Thief / High Acolyte (max Job Lv 50) |
| Transcendent 2nd class | At Job Lv 50 as High 1st class → the matching transcendent job (branch cannot change: a reborn Knight always becomes Lord Knight). Max Job Lv **70** (vs 50 normal) → **+20 skill points** |
| Other | Transcendent-only gear; upper Thanatos Tower access (transcendent-only); Lv 99 aura is brighter with **purple bubbles** |

**Not verified:** whether Kafra Points survive rebirth (no source states it explicitly; retention is likely since it is the same character record — treat as unverified, Q13). The exact NPC for the High 1st → Transcendent change (Book of Ymir vs guild job-change NPC) — sources differ. Job-level stat bonuses beyond Job 50 (whether the +8-at-50 pattern extends to Job 70). Exact pre-Renewal HP/SP formulas (not pulled from rAthena `job_db` in this pass).

### 2.2 myRagnarok adaptation (recommended)

| | Official RO | myRagnarok Phase 2 (recommended) |
|---|---|---|
| Gate | Base 99 / Job 50, 12 primary 2nd classes | Same, on the 12 classic lines (16 rank-2 jobs minus taekwon/ninja/gunslinger lines — those cannot rebirth, §3.4), **plus the rebirth story trial** (decided — Q13) |
| Cost | 1,285,000 zeny + empty inventory/zeny | **No zeny cost, no empty-inventory requirement** — the game has no Juno/Sage Castle and no zeny sink of that kind; equipped gear auto-unequips to the (unbounded) account inventory. If the user wants a cost, Kafra Points or a fragment item are the candidates (Q13) |
| Where | Juno → Valkyrie | **Valkyrie NPC in Prontera Plaza**, next to the expedition captain (the progression NPC) — decided, Q6, 2026-12-09 |
| High Novice grind | Job Lv 10 → High 1st → Job Lv 50 → trans job | **No High-Novice grind: transcendent job selectable immediately after rebirth** (decided — Q2, 2026-12-09; the survivors-like has no 1st-class quest content to replay) |
| Reset | Full reset to Lv 1/1 | Same: level/exp/jobLevel/jobExp/talents/spec reset on **one character**; account-level progress untouched (inventory, cards, Kafra Points, storage, dyes, pets, achievements, other characters) |
| Growth | +25% HP/SP, +20 skill points (Job 70) | Same headline numbers (decided — Q8, 2026-12-09). Base Lv cap stays 99; Job Lv cap for trans jobs rises 50 → 70 (needs a bundle patch — see §7 risk R3) |
| Skill slots | n/a (no slot system in RO) | 5 → **6** total (myRagnarok rule, decided — Q3, 2026-12-09) |
| Midgard parallel | — | Midgard's model is the closest structural reference: trans = job2 dict + merged `trans` overlay; rebirth resets the class to Lv 1, Lv 50 cap, +2 stats, 4 Ymir fragments, Randgris card; trans adds **no** skill slot but **+1 passive slot**; trans roughly **doubles** hp/dmg bonuses and adds `dmg_more` 1.2–2.3 (High Priest excepted). Midgard also has a separate 50-level **Rebirth Lv prestige climb** (xp_mult 1.5→14.5, wings currency up to 10, 10 cosmetic auras, +1 legendary slot) — a template for a later prestige ladder, **not** Phase 2 scope |

### 2.3 Rebirth flow (player-facing)

1. Player at Base 99 / Job 50 on a 2nd-job character completes the **rebirth story trial** (a solo story battle, like the 2nd-job change quest — **Shadow Duel**: a dedicated trial stage where the player fights a shadow mirror of their own 2nd-job class; tuned hard, for a geared Lv 99 / Job 50 character), then talks to the **Valkyrie** in the Plaza.
2. Dialog shows the requirements checklist (Base Lv ✓/✗, Job Lv ✓/✗, story trial ✓/✗, current 2nd job). If not met: no rebirth button, muted hint with the shortfall. A `[什麼是轉生？]` button opens the explainer (kept/lost, diagram).
3. Confirm dialog (`ga()`): keeps vs loses, "此操作無法復原" — `[取消]` / `[確認轉生]`. No local mutation until the server confirms (storage/trading pattern).
4. On success: character becomes **High Novice** (gold banner in the character panel, `✦ 已轉生`), transcendent job select opens immediately.
5. Player picks the **matching line only** (other lines locked/greyed); per-card confirm; character becomes the transcendent job, HUD/character panel update, announce `你已成為{job}！`.
6. Edge cases (full spec in the UI worker's §4, summarised in the mockup): already transcendent → Valkyrie shows T4 link only; already High Novice → straight to job select; double-click guarded by `busy` flag + server 409; guest → account-required message; offline → storage-pattern error note, nothing mutated; in a run → Plaza-only NPC, unreachable mid-run; party → warning line, rebirth leaves the party.


---

## 3. Transcendent jobs

### 3.1 The 13 transcendent jobs

| 1st class | 2nd class | **Transcendent 2nd class** | zh-TW (RO Taiwan usage — confirm, Q12) | 3rd class (reference) |
|---|---|---|---|---|
| Swordsman | Knight | **Lord Knight** | 騎士領主 | Rune Knight |
| Swordsman | Crusader | **Paladin** | 聖殿十字軍 | Royal Guard |
| Mage | Wizard | **High Wizard** | 超魔導師 | Warlock |
| Mage | Sage | **Professor** | 智者 | Sorcerer |
| Archer | Hunter | **Sniper** | 神射手 | Ranger |
| Archer | Bard (♂) / Dancer (♀) | **Clown** (♂) / **Gypsy** (♀) | 搞笑藝人 / 冷豔舞姬 | Maestro / Wanderer |
| Merchant | Blacksmith | **Whitesmith** | 神工匠 | Mechanic |
| Merchant | Alchemist | **Creator** | 創造者 | Geneticist |
| Acolyte | Priest | **High Priest** | 神官 | Arch Bishop |
| Acolyte | Monk | **Champion** | 武術宗師 | Sura |
| Thief | Assassin | **Assassin Cross** | 十字刺客 | Guillotine Cross |
| Thief | Rogue | **Stalker** | 神行太保 | Shadow Chaser |

**Naming trap — Classic vs Renewal:** Renewal renamed three of these (Whitesmith → Mastersmith, Creator → Biochemist, Professor → Scholar) — do not use the Renewal names here. **Correction 2026-12-09:** the table's first draft used RO Mobile-style names (領主騎士、大巫師、教授、狙擊手、小丑、吉普賽人、白匠、大祭司、追蹤者); the names above are the **Taiwan RO Online original names**, verified 2026-12-09 against Taiwan guides citing official data (UpToGo, tyaward, 2015 Bahamut guide, 2018 PIXNET).

**General rule (confirmed):** a transcendent job **keeps every skill of its 2nd-job version** and adds the new ones below — a superset, not a replacement. This is why the Midgard overlay model (trans = job2 + merged overlay) fits so well, and why `jobSkills` overlays (§6) are the right implementation shape.

### 3.2 Per-job new skills (rAthena `db/re/skill_db.yml`, master, read 2026-12-09)

Two waves exist in the data. IDs **355–407** are the original Episode 9 block. IDs **475–491** (†) are a **later-added wave** — transcendent skills, but the exact adding patch was not verified; do **not** present them as Episode 9 launch skills. Decided (Q14, 2026-12-09): ship both waves in Phase 2; label the later wave as later-wave in the wiki.

**Lord Knight** (Knight →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 355 | LK_AURABLADE | Aura Blade | 5 |
| 356 | LK_PARRYING | Parrying | 10 |
| 357 | LK_CONCENTRATION | Concentration | 5 |
| 358 | LK_TENSIONRELAX | Relax (Tension Relax) | 1 |
| 359 | LK_BERSERK | Frenzy (Berserk) | 1 |
| 397 | LK_SPIRALPIERCE | Spiral Pierce | 5 |
| 398 | LK_HEADCRUSH | Traumatic Blow | 5 |
| 399 | LK_JOINTBEAT | Vital Strike | 10 |

Note: ID 360 `LK_FURY` ("Fury", Max 1) is in skill_db.yml but is **not a learnable skill** — dummy/placeholder, do not ship.

**Paladin** (Crusader →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 367 | PA_PRESSURE | Gloria Domini | 5 |
| 368 | PA_SACRIFICE | Martyr's Reckoning | 5 |
| 369 | PA_GOSPEL | Battle Chant (Gospel) | 10 |
| 480 † | PA_SHIELDCHAIN | Shield Chain | 5 |

**High Wizard** (Wizard →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 364 | HW_SOULDRAIN | Soul Drain | 10 |
| 365 | HW_MAGICCRASHER | Stave Crasher (Magic Crasher) | 1 |
| 366 | HW_MAGICPOWER | Mystical Amplification | 10 |
| 400 | HW_NAPALMVULCAN | Napalm Vulcan | 5 |
| 483 † | HW_GANBANTEIN | Ganbantein | 1 |
| 484 † | HW_GRAVITATION | Gravitation Field | 5 |

**Professor** (Sage →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 373 | PF_HPCONVERSION | Indulge | 5 |
| 374 | PF_SOULCHANGE | Soul Exhale (Soul Change) | 1 |
| 375 | PF_SOULBURN | Soul Siphon (Soul Burn) | 5 |
| 402 | PF_MINDBREAKER | Mind Breaker | 5 |
| 403 | PF_MEMORIZE | Foresight (Memorize) | 1 |
| 404 | PF_FOGWALL | Blinding Mist (Wall of Fog) | 5 |
| 405 | PF_SPIDERWEB | Fiber Lock (Spider Web) | 1 |
| 482 † | PF_DOUBLECASTING | Double Casting | 5 |

**Sniper** (Hunter →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 380 | SN_SIGHT | Falcon Eyes (True Sight) | 10 |
| 381 | SN_FALCONASSAULT | Falcon Assault | 5 |
| 382 | SN_SHARPSHOOTING | Focused Arrow Strike (Sharp Shooting) | 5 |
| 383 | SN_WINDWALK | Wind Walker | 10 |

**Clown / Gypsy** (Bard / Dancer →, shared tree)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 394 | CG_ARROWVULCAN | Vulcan Arrow | 10 |
| 395 | CG_MOONLIT | Sheltering Bliss (Moonlit Water Mill) | 5 |
| 396 | CG_MARIONETTE | Marionette Control | 1 |
| 488 † | CG_HERMODE | Wand of Hermode (Hermode's Rod) | 5 |
| 489 † | CG_TAROTCARD | Tarot Card of Fate | 5 |

Note: **"Longing for Freedom" does NOT appear in current rAthena RE skill_db.yml** (searched `LONGING` — zero hits). Commonly listed in guides as a Bard/Dancer transcendent skill, but its Aegis name/ID could not be verified — it may live in the pre-re db or under another name. **Flag as unverified; do not ship with an invented ID.**

**Whitesmith** (Blacksmith →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 384 | WS_MELTDOWN | Shattering Strike (Meltdown) | 10 |
| 385 | WS_CREATECOIN | Create Coins | 1 |
| 386 | WS_CREATENUGGET | Create Nuggets | 1 |
| 387 | WS_CARTBOOST | Cart Boost | 1 |
| 477 † | WS_WEAPONREFINE | Upgrade Weapon | 10 |
| 485 † | WS_CARTTERMINATION | Cart Termination | 10 |
| 486 † | WS_OVERTHRUSTMAX | Maximum Power Thrust | 5 |

Note: ID 388 `WS_SYSTEMCREATE` ("Auto Attack System", Max 5) is in skill_db.yml but **its status as a learnable Whitesmith skill is not confirmed** — flag before using. (IDs 392–393, `CR_ALCHEMY`/`CR_SYNTHESISPOTION`, are **Alchemist** skills, not Creator's.)

**Creator** (Alchemist →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 478 † | CR_SLIMPITCHER | Aid Condensed Potion (Slim Potion Pitcher) | 10 |
| 479 † | CR_FULLPROTECTION | Full Protection | 5 |
| 490 † | CR_ACIDDEMONSTRATION | Acid Demonstration | 10 |

⚠️ **All three Creator skills are in the later wave (IDs 478–490), not the Ep 9 launch block.** At Episode 9 launch the Creator's "new" kit is thin in the data; Acid Demonstration in particular is a later addition. ID 491 `CR_CULTIVATION` ("Plant Cultivation", Max 2) is annotated in rAthena as **"Removed on kRO"** — do not ship.

**High Priest** (Priest →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 361 | HP_ASSUMPTIO | Assumptio | 5 |
| 362 | HP_BASILICA | Basilica | 5 |
| 363 | HP_MEDITATIO | Meditatio | 10 |
| 481 † | HP_MANARECHARGE | Mana Recharge | 5 |

**Champion** (Monk →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 370 | CH_PALMSTRIKE | Raging Palm Strike | 5 |
| 371 | CH_TIGERFIST | Glacier Fist | 5 |
| 372 | CH_CHAINCRUSH | Chain Crush Combo | 10 |
| 401 | CH_SOULCOLLECT | Zen | 1 |

**Assassin Cross** (Assassin →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 376 | ASC_KATAR | Advanced Katar Mastery | 5 |
| 378 | ASC_EDP | Enchant Deadly Poison | 5 |
| 379 | ASC_BREAKER | Soul Destroyer | 10 |
| 406 | ASC_METEORASSAULT | Meteor Assault | 10 |
| 407 | ASC_CDP | Create Deadly Poison | 1 |

Note: ID 377 is a gap in the file (no skill between ASC_KATAR 376 and ASC_EDP 378) — no skill assigned; do not invent one.

**Stalker** (Rogue →)

| ID | Aegis name | Skill | Max |
|---|---|---|---|
| 389 | ST_CHASEWALK | Stealth (Chase Walk) | 5 |
| 390 | ST_REJECTSWORD | Counter Instinct (Reject Sword) | 5 |
| 475 † | ST_PRESERVE | Preserve | 1 |
| 476 † | ST_FULLSTRIP | Divest All (Full Strip) | 5 |

**Totals:** Ep 9 block ≈ 45 new skills; later wave ≈ 15 more. Every trans job gains 3–8 new skills.

### 3.3 Midgard's trans numbers (decided model — Q8 follow-up, 2026-12-09)

**Decided 2026-12-09 ~21:06 HKT: follow Midgard for the trans power step.** Damage side follows Midgard (`game_data.gdc` `CLASSES`): trans **doubles** the job2 `dmg_bonus` and adds a per-job `dmg_more` 1.2–2.3 (High Priest excepted — no `dmg_more`, support class). In myRagnarok terms: job2 is ×1.1 ATK/MATK, so trans is ×1.2 ATK/MATK before `dmg_more`, then × `dmg_more` per job. **HP side does NOT follow Midgard's doubling** — Q8's +25% HP/SP stands as the trans HP step (trans HP = job2 figure +25%); stacking the Midgard `hp_bonus` doubling on top would contradict Q8. Trans skills = job2 skills + 1–3 new; trans passives = job2 passives + 0–2 new. Trans adds **no extra skill slot, +1 passive slot** (`TRANS_EXTRA_SKILLS = 0`, `TRANS_EXTRA_PASSIVES = 1`). Start skills per trans job (e.g. Lord Knight: Spiral Pierce; High Wizard: Meteor Storm; High Priest: Assumptio) are a useful "signature skill" pick for the job-select card and the starting-skill offer. **Open item:** the per-job `dmg_more` table (range 1.2–2.3 known; per-job mapping not yet extracted into a table) — extract from `game_data.gdc` `CLASSES` during the R3 spike (job cap 50→70), before implementation.

### 3.4 Lines with NO transcendent version

**Super Novice, Taekwon Kid, Star Gladiator, Soul Linker, Ninja, Gunslinger cannot rebirth** (iRO Wiki Classes page; SovereignRO; PronteraFree — all agree). In myRagnarok terms: the taekwon line (`star_gladiator`, `soul_linker`), `ninja_master`, and `gunslinger_master` have no trans path in Phase 2 unless the user explicitly approves the anachronistic Kagerou/Oboro + Rebellion deviation (Q5). Their endgame in Phase 2 is: keep playing at Base 99 / Job 50, T3 content, Tower, Arena. (In official RO, Taekwon lines go directly to their 3rd jobs at 99/50 — Phase 3 territory.)

---

## 4. Tier 4 stage (Lv 61–70)

### 4.1 Comparison of candidates

| | **A — Niflheim (RECOMMENDED)** | B — Abyss Lake | C — Glast Heim Depths |
|---|---|---|---|
| RO map | `niflheim` | `abyss_03` / Abyss Lake | `glast_01` deeper layers |
| RO episode | **Episode 8** (predates Rebirth — timeline-consistent) | Episode 11.3-era content (Abyss Lake is a later addition) | Glast Heim is already the T3 stage |
| Theme | Undead / shadow — land of the dead | Dragon — lake dungeon | Undead / demon — deeper Glast Heim |
| RO MVP | **Lord of Death** | **Detale** (dragon) | Baphomet variant / Dark Lord (already T3's Glast Heim MVP) |
| Minis / mobs | Undead + shadow monsters | Dragon race | Undead + demon (reuse T3 pools) |
| Map art | New stage art needed (`client/assets/stages/niflheim.jpg`) | New stage art needed | **Reuses Glast Heim art** — cheapest |
| Fit to T3 curve | Clean step up: T3 ends Glast Heim GS 460 → T4 Niflheim GS ~600 | Clean step up | Feels like "more Glast Heim", not a new place |
| Midgard parallel | Midgard has niflheim as a **t7 side map** (MVP Lord of Death) and glast as its t6 main-chain stage — the same ordering myRagnarok would use | Midgard has no Abyss Lake stage | Midgard's glast is main-chain t6; a "depths" variant has no parallel |
| Loot | T4 gear · new boss cards · new pet eggs · emerald (extend `boss.emerald.stages`) | Same | Same |
| Risk | New art + new monster pool | New art + new monster pool; dragon theme overlaps nothing, but Detale is a big-name MVP for a first T4 | MVP identity is muddy (Dark Lord is already used); risks feeling like recycled T3 |

**Recommendation: A — Niflheim.** Timeline-consistent (Ep 8), thematically distinct from Glast Heim, RO-canonical MVP (Lord of Death), and it matches Midgard's own ordering (glast t6 → niflheim t7). Abyss Lake is the best *second* T4/T5 map (Phase 3); Glast Heim Depths is the fallback if new stage art is too costly — it reuses everything but is the weakest player-facing choice.

### 4.2 Tier curve and gates

![Tier curve T1–T4](phase-2-diagrams/phase2-tier-curve.svg)

| Tier | Levels | GS gate | Representative stages |
|---|---|---|---|
| T1 | 1–15 | 0–40 | Prontera · Sewer · Sunken |
| T2 | 16–35 | 110–185 | Byalan · Payon · Payon Cave · Prt Castle (Job Lv 50) |
| T3 | 31–60 | 280–460 | Geffen 280 · Goblin Camp 310 · Goblin Throne 340 · Pyramid 380 · Glast Heim 460 |
| **T4** | **61–70** | **600 / 620 / 640 per stage (decided — Q9)** | **Niflheim (decided — Q10)** |

**Gate discussion (Q9 — DECIDED 2026-12-09):** the user chose to keep the mockup's per-stage gates — **Niflheim GS 600, Abyss Lake GS 620, Glast Heim Depths GS 640** — over the doc's earlier recommended single gate of 500. Note: max attainable GS is only ~640, so Glast Heim Depths at 640 is endgame-only at launch, and T4 gear must be obtainable at or below the gate it unlocks (bootstrapping: T3 gear plus T4's own drops must bridge the gap). Entry still also requires transcendent job + Glast Heim cleared.

**Entry gates (all three must pass, shown as a checklist in the stage detail pane):**
- ✓/✗ Transcendent job (not High Novice, not 2nd job)
- ✓/✗ Cleared Glast Heim (51–60)
- ✓/✗ GS ≥ stage gate (Niflheim 600 / Abyss Lake 620 / Glast Heim Depths 640)

**Rewards:** T4 gear tier (new `tier: 4` — see §6 risk: gear `tier` is currently validated `1<=tier<=3`), new boss cards, new pet eggs, T4 emerald/jewel eligibility (extend `admin/rewards.json` `boss.emerald.stages`). Unused MVPs/mini-bosses from the GRF era (`goblin_steamrider`, `gef_dragon_fly`) remain available as T4 minis if they fit the undead/shadow theme — otherwise they stay unused.

**High Novice access:** barred from T4 (and from T3 / Tower / Arena until the trans job is chosen — decided, Q4, 2026-12-09). The stage card is viewable but `[出發]` is disabled with the gate checklist shown, never an error popup.

---

## 5. Transcendent skill-effects plan (GRF originals)

Same method as v2.3: map each new skill to its effect ID via roBrowser `EffectTable.js` / `SkillEffect.js`, extract the genuine `.str` / `.wav` from `data.grf` / `sdata.grf` where one exists, convert with `scripts/convert-grf-str.py` (near-black luminance-to-alpha handling), vision-check with `scripts/render-str.py` (PNG contact sheets). Skills with no original `.str` stay procedural (cylinders/textures/sound-only), as with Grand Cross / Blitz Beat / Asura Strike.

### 5.1 The hard constraint: no GRF on disk

**`data.grf` re-downloaded 2026-12-09, MD5-verified, and KEPT permanently** at `~/workspace/data.grf` (3,576,641,955 bytes, v0x200, 220,460 entries) per user decision — breaks the delete-after-extraction practice. The local extracted set is now 42 MB: **50 `.str` + 80 `.wav`** (11 new `.str`, 29 new `.wav`, 21 loose textures from the 2026-12-09 trans extraction; converted files staged in `staged/`, 1.9 MB). Key finding: only **7 of ~45 trans skills map to a `.str`** — most are wav-only, FUNC/code effects, CYLINDER textures, or 3D textures.

**Consequence (resolved 2026-12-09):** `data.grf` was re-obtained (Internet Archive `roggh31072026`, file `roggh20260731.zip`, MD5 `43a46561770ae1af8488da39ff909a28` — verified). Trans skill `.str` / `.wav` extracted, converted, and staged; `data.grf` KEPT permanently per user decision. Vision-check of the new effects is still to do. Per-skill results are in §5.2.

### 5.2 Per-skill effect outlook (extraction done 2026-12-09 — outlooks updated with verified results)

"Likely .str" means the skill is a signature visual skill in official RO and roBrowser's EffectTable is expected to bind it; it is **not** a guarantee until the extraction is done.

| Job | Skill | .str outlook | Notes |
|---|---|---|---|
| Lord Knight | Spiral Pierce | **No .str — wav-only** (`permeter_attack` + `ef_magnumbreak` extracted) | Signature drill effect; Midgard uses `fx: spiral_drill` |
| Lord Knight | Aura Blade / Parrying / Concentration / Frenzy / Traumatic Blow / Vital Strike | Procedural / buff-only | Buffs and passives; no big .str expected |
| Paladin | Gloria Domini / Martyr's Reckoning / Battle Chant | Procedural / ground | Gospel has a ground effect in Midgard (`type: gospel`) |
| Paladin | Shield Chain † | **No .str — `shield_boomerang.bmp` projectile extracted** | Chain projectile |
| High Wizard | Meteor Storm | **Have it** — `meteor1.str` in local set; `meteor2/3/4` + `meteorstorm` variants extracted 2026-12-09 | Verify on build |
| High Wizard | Napalm Vulcan / Soul Drain / Stave Crasher / Mystical Amplification | Procedural / projectile | |
| High Wizard | Gravitation Field † | **No .str — no EffectTable entry** (eff 223 + ground 224) | Midgard: `fx: hyper_novice/hn_ground_gravitation` |
| Professor | Spider Web / Blinding Mist / Mind Breaker / Indulge / Soul Exhale / Soul Siphon / Foresight | Procedural / ground | Midgard: `hit_sprite: fx_wideweb` (Spider Web) |
| Professor | Double Casting † | Buff-only | |
| Sniper | Falcon Assault / Focused Arrow Strike / Falcon Eyes / Wind Walker | Procedural / projectile | Falcon Assault has a falcon visual |
| Clown/Gypsy | Vulcan Arrow / Sheltering Bliss / Marionette Control | Procedural / projectile | |
| Clown/Gypsy | Tarot Card † | **No .str — real visuals are `tarot01–14.tga`** (eff 523–536), all 14 extracted | Card-throw visual |
| Whitesmith | Cart Termination † / Meltdown | **Cart Termination: no .str, no EffectTable entry** (eff 518); **Meltdown: `melt.str` extracted** (11 layers, staged) | Midgard: `fx: cartrevolution`, `fx: melt` |
| Whitesmith | Shattering Strike (Meltdown is the same line — see table) / Cart Boost / Create Coins / Create Nuggets | **Cart Boost: `cart.str` extracted** (15 layers, staged) + `ef_incagility.wav`; rest procedural / buff | |
| Creator | Acid Demonstration † | **No .str — quake-only FUNC** (eff 537); no `aciddemonstration.str` in GRF | Midgard: `cell_sprite: fx_demonstration` |
| Creator | Aid Condensed Potion / Full Protection | Procedural / buff | |
| High Priest | Assumptio | **`asum.str` extracted** (33 layers, staged) + Korean wav | Midgard: `fx: asum`, `ring_fx: true` |
| High Priest | Basilica / Meditatio / Mana Recharge | Procedural / ground / buff | |
| Champion | Raging Palm Strike / Glacier Fist / Chain Crush Combo / Zen | Procedural / melee | Chain Crush has a bowling-style visual in Midgard (`fx: bowling`) |
| Assassin Cross | Soul Destroyer / Meteor Assault / Enchant Deadly Poison / Advanced Katar Mastery / Create Deadly Poison | **Soul Destroyer: no .str** — Korean wav + `purpleslash.tga` extracted; **Meteor Assault: Korean wav + `purpleslash.tga`**; EDP procedural (Midgard `fx: poison`) | |
| Stalker | Stealth / Counter Instinct / Preserve / Divest All | Procedural / buff | Midgard: `fx: guardian` (Reject Sword); **`sword.str` (Reject Sword, eff 392) extracted**, 12 layers staged |

**P0 (signature — extraction done 2026-12-09):** Meteor Storm (`meteor2/3/4` + variants), Assumptio (`asum.str`, 33 layers), Tarot Card (`tarot01–14.tga`), Soul Destroyer (wav + `purpleslash.tga`), Shield Chain (`shield_boomerang.bmp`), Meltdown (`melt.str`), Cart Boost (`cart.str`) — originals in hand. **No original `.str`, procedural needed:** Spiral Pierce (wav only), Gravitation Field (no entry), Cart Termination (no entry), Acid Demonstration (quake FUNC only), Falcon Assault (no `.str`).
**P1 (rest of the likely-.str list).** **P2 (procedural pass for everything else).**

### 5.3 What Midgard adds here

Limited. Midgard's `SKILLS` dict is a clean data shape (one flat dict, `per_level` deltas, `type` dispatch, short fx/sound keys) and its per-skill numbers are a balance reference — but **myRagnarok v2.3 already covers these skills' rank-2 versions** with GRF-original STRs/WAVs. Do not use Midgard's `fx` key strings as asset references (they point into Midgard's own packs; myRagnarok uses GRF-converted originals).

---

## 6. Data-model changes

### 6.1 Save schema (`localro.accounts.doc`)

No new table is needed for rebirth itself (unlike storage). Rebirth is a **character-level reset** on one entry of `characters.v1`, with account-level data untouched:

| Field | Change on rebirth |
|---|---|
| `characters[i].level / exp` | → 1 / 0 |
| `characters[i].jobLevel / jobExp` | → 1 / 0 |
| `characters[i].stats` | reset to base (High Novice starts with 100 free points — allocation is the player's choice at level-up, same as character creation) |
| `characters[i].talents` | cleared (all points refunded implicitly by the reset; see risk R7 — the wipe must go through the server op, not a plain save PUT) |
| `characters[i].spec` | cleared |
| `characters[i].equipped` | cleared — gear auto-unequips to `account.v1.inventory` (unbounded, so no capacity error; T3-jewelled gear keeps its jewel, same rule as storage) |
| `characters[i].job` | → `high_novice` (new rank-1 job id; then → transcendent job id on selection) |
| `characters[i].promotion` / `localSecondJob` | kept as the rebirth record (mirrors the 2nd-job snapshot pattern: `localRebirth = {version, base, baseJobLevel, ...}`) so `secondJobsValidate` can replay/verify the transition |
| `characters[i].stagesCleared` / `mvpsDefeated` | **kept** (recommended) — wiping them would re-lock every stage and force a full re-clear; the design exempts rebirthed characters from re-clearing. Flag for user confirmation (Q16) |
| `characters[i].rebirthCount` | **new field**, incremented per rebirth (for the character-select gold `✦` badge and future prestige) |
| `account.v1` (inventory/cards/kafra/materials/jewels/dust/unlocks) | **untouched** |
| Other characters, pets, achievements | untouched |

**New job ids** (in `admin/talents.json` + the `prepare-client.py:413-416` job-array injection): `high_novice` (rank 1, base of the trans lines) and 13 transcendent jobs (rank 3 — **new rank value**; see risk R4: `rank===2` checks will treat rank-3 as rank-2 unless the rank model is extended deliberately). Each trans job entry needs `base` (its 2nd job), `skills` (base skill list = 2nd-job skills + new trans skills), and a `jobSkills` overlay (see below).

**Settings keys** (via `scripts/environment.py`, `/config`-tunable where marked):
- `jobSkills[<trans_job>]` — per-job overlay: `talents` / `skillLibrary` / `skillSlots` / `treeLayout` (same merge semantics as Phase 1; the overlay for a trans job extends its 2nd-job tree with the new skills in a gold-tinted top row — §8).
- `skillLibrary` — new trans skill entries (199 → ~245 skills in `admin/skill-library.json`).
- `treeLayout` — trans tree layout (new skills bound to nodes).
- `stageRules` — T4 stage overrides (free via `/config` once the stage exists).
- `economyRules` — T4-related tunables if needed (e.g. rebirth cost if the user wants one, Q13).

### 6.2 Midgard's overlay model — the shape to copy

Midgard stores trans **inside** the job2 dict as a nested `trans` dict and merges it over job2 at runtime when the player is reborn. myRagnarok's equivalent is the existing `jobSkills` overlay mechanism (`scripts/environment.py:36-41` `job_environment`, `scripts/game-skill-library.js:33-47` `coffeeJobSnapshot`): a trans job gets global defaults **plus only its own overlay, never its parent's**. One job tree, one skill pool, trans as a prestige state — not a new content branch.

---

## 7. Server work breakdown

Follow the storage pattern (`scripts/storage.py` + `standalone.py:445-453` dispatch + table in `standalone-schema.sql`).

| # | Work | Files |
|---|---|---|
| S1 | New `POST /api/op` op `rebirth` (+ `rebirthChooseJob`): validate eligibility (Base 99 / Job 50, 12 classic lines only, not already rebirthed/transcendent, account-owned character, guest → 401), reset the character entry per §6.1, write a `localro.migrations` backup row, bump `rev`, return `{ok, rev, doc}` | `standalone.py:558+` (op allow-list — new op values must be added deliberately), new `scripts/rebirth.py` (pattern: `scripts/storage.py`), `scripts/native-api.js:207+` (`secondJobsMigrate`/`secondJobsValidate` pattern — a replay rule for the rebirth transition) |
| S2 | Rebirth cost, if the user wants one (Q13): charge server-side in the op — `validate_projection()` forbids client-side changes to `account.v1` currency fields, so a Kafra/jewel cost **must** be charged in the op, never via the save PUT | `scripts/rebirth.py`, `scripts/environment.py:72-88` |
| S3 | Talents wipe through the op or the `skill-resets` mechanism — **not** a plain save PUT, or `protect_allocations()` (`scripts/environment.py:72-88`) will restore the talents server-side (risk R7) | `scripts/rebirth.py` |
| S4 | Validator allow-listing: any new character field (`rebirthCount`, `localRebirth`) must be allow-listed in `validate_projection()` / `secondJobsValidate`, or saves break (risk R6) | `standalone.py:128-166`, `scripts/native-api.js:213+` |
| S5 | Job Lv cap 50 → 70 for trans jobs: the cap table `Oa` lives in the **minified soul bundle** (values unreadable in source) — needs a bundle patch or a `coffee*` override in the `Wi`/`Iw` path, which has no existing seam (risk R3). Spike this early; if it cannot be done cleanly, the fallback is "trans jobs keep Job Lv 50 but gain the +20 skill points as a flat grant" (user decision, Q8) |
| S6 | Tier 4 stage: `client/rules.json` `stages` entry (server `RULES`; `standalone.py:694` `run_cap` rejects unknown stages); add the id to `admin/rewards.json` `boss.emerald.stages` for emerald eligibility | `client/rules.json`, `admin/rewards.json`, `scripts/party_loot.py:27-31` |
| S7 | New tests: `scripts/test-rebirth.py` (mirror `scripts/test-storage.py` — real local Postgres test DB): eligibility matrix (99/50 ok; 98/50 no; 99/49 no; taekwon/ninja/gunslinger no; already-transcendent no; guest 401; double-rebirth 409), keeps/loses assertions (account untouched, talents cleared, equipped → inventory), rev bumps, validator acceptance | `scripts/test-rebirth.py` |

---

## 8. Client work breakdown

| # | Work | Files |
|---|---|---|
| C1 | **Valkyrie NPC** in Prontera Plaza (next to the expedition captain): one `ce.addNpc("rebirth", <sprite>, d("…"), d("…"), x, y, dir, ()=>…)` call on the `reference/main.js:5158` plaza line — **via a `patch_once()` in `scripts/prepare-client.py`** anchored on a neighbouring unique string (the storage `addNpc` call). Click → `qe()` requirements dialog → `ga()` confirm → server op → refresh via `Qo()` + `tc(a)` (storage pattern). Add a `U9` wiki entry alongside so it is discoverable | `scripts/prepare-client.py`, `reference/main.js:5158` |
| C2 | **Transcendent job select**: reuse the job-picker card modal (`ml()` pattern) at `.stages-window` width (920px); 13 classic cards + ninja/gunslinger cards locked (Q5); matching line only unlocked with gold border; per-card `ga()` confirm; gold `✦` badge on transcendent character slots; High Novice gold banner in the character panel | New appended script `scripts/rebirth.js` (pattern: `scripts/storage.js`), wired into `prepare-client.py` next to `storage.js`; CSS in `client/rebirth.css` (pattern: `client/storage.css`) |
| C3 | **Tier 4 stage**: `pt` wave script in `prepare-client.py:420-423` (same insertion pattern as pyramid/glast_heim); `We` entry in `prepare-client.py:590-591` (id, levels `"61–70"`, new tier value, `gsMin`, `...sn("<id>")`); stage art `client/assets/stages/niflheim.jpg`; T4 section header + gate checklist in the existing `#stages` window (no new window chrome) | `scripts/prepare-client.py`, `client/assets/stages/` |
| C4 | **Transcendent skill tree**: third rank tab (`<button data-rank="3">轉生</button>`) in the character panel Job tab; trans skills in a gold-tinted top row with `✦ 轉生` badges and `NEW` pills; header shows `天賦點數：{spent} / {total}` + `其中轉生點數：{transSpent} / {transTotal}`; one reset button (resets both pools); skillbar 5 → 6 slots (Q3); Training Room 2.0 offers 6 slots | `reference/main.js` (Job tab), `client/build/coffee-talents.mjs` (tree cloning — new template entries), `scripts/game-skill-library.js` |
| C5 | **Talents page parity**: the wiki and `talents.html` must show the same trans trees — the Phase 1 fix (pass `settings.treeLayout`, apply `jobSkills`) applies here too. **Risk R1:** `client/build/talents-C3qgea03.js` is pre-built and **never regenerated** by `prepare-client.py` — any change to `coffeeApplyJob`/jobSkills logic must be **hand-patched again in the minified file**, with no test asserting it. This is the most fragile touch-point in Phase 2 |
| C6 | **New skills end-to-end**: entries in `admin/skill-library.json` (or a `skillLibrary` patch via `patches/000N_*.py`); flows through `environment.read()` → `GET /api/environment` → `coffeeRefresh()` → `coffeeConfigure()` → `applySkillLibrary()`; bind to talent nodes via `skillSlots`/`treeLayout`; talents page picks them up via `coffeeApplyJob()` (hand-patch, R1). Skill effects via `coffeeLoadSkillEffects` (`def.fx`: `str_*` → `re.str(fx)`; `fx_*` → `re.loadSheets`) | `admin/skill-library.json`, `scripts/game-skill-library.js:86-94`, `client/build/coffee-skill-library.mjs` |
| C7 | **Wiki**: Bibliotecario → new `轉生指南` page (progression diagram + kept/lost + gates); job-detail pages get the `轉生` rank tab and gold highlighting; stage wiki entry for Niflheim | `scripts/wiki-30.js` (pattern) |
| C8 | **Function-selection screen**: new `Phase 2` tab in the `/config` admin panel (code-gated 1234, same as `/config`), titled `Phase 2 功能選擇` — 17 toggle rows per §9; toggling rebirth OFF hides the Valkyrie NPC; toggling a job line OFF hides its cards; toggling a T4 map OFF hides its card. Changes apply on close; recorded in the roadmap tracker, not in player saves | `scripts/config_panel.py`, `client/config-panel.js` |

### 8.1 Risks (from the codebase audit — carry into implementation)

- **R1 — Talents bundle is hand-patched, not built.** See C5. Any trans logic change there must be re-applied by direct edit to a minified file.
- **R2 — Minified `reference/main.js` / `reference/shared.js` are the edit surface.** Every client change goes through `patch_once` string-matching against minified code. The `reference/` copies already contain coffee hooks, so they are not pristine upstream — a future upstream re-import would silently drop them and break `patch_once` asserts (fail-closed, at least).
- **R3 — Job Lv cap and Base Lv cap live in the minified soul bundle** (`Oa` table, `Zr` EXP table, `kh` max level — imports from `client/build/soul_linker-JI7_ZzFw.js`, values unreadable in source). Raising the Job cap for Transcendent (RO: 50→70) cannot be done via settings; it needs a bundle patch or a `coffee*` override in the `Iw`/`Wi` path, which has no existing seam. **Spike first.**
- **R4 — `rank===2` checks.** `scripts/damage-training.js:7`, `scripts/native-api.js:251` (`definition.rank>=2`) and similar will treat a rank-3 job as rank-2 unless the rank model is extended deliberately. The `coffee-talents.mjs:60-73` awakened-spec cloning is template-based, so a trans job needs a new template entry, not a count bump.
- **R5 — Tier 3 is treated as max in several places.** `scripts/environment.py:130`: gear `tier` validated `1<=tier<=3`; `scripts/party_loot.py:27` + `admin/rewards.json`: emeralds are Tier-3-only by stage list (safe — list-based); but `native-engine.mjs` loot/quality code and the `t3` run-request flag (`standalone.py:707-721`) assume Tier 3 is the top tier. A Tier 4 stage needs a grep for `tier:3` / `t3` / `itemTier()>=…` before assuming it inherits Tier 3 behaviour (jewel sockets, emerald drops, Relic quality floor).
- **R6 — Save-schema migration risk.** No versioned schema migration for `characters.v1` beyond `localro.migrations` backup rows and the `LOCAL_VERSION='second-jobs-1'` marker. New fields must be allow-listed or saves break.
- **R7 — `protect_allocations()` vs rebirth talent wipe.** See S3.
- **R8 — Settings validation is allow-list-shaped.** Unknown keys in `skillLibrary`/`jobSkills` pass silently (how `fx` works today) — convenient, but a typo'd trans setting fails silently rather than loudly.
- **R9 — Free-tier / expiry caveats (unchanged):** Render Postgres `coffee-db` expires **2027-01-05**; the login gate is a casual `1234` plaintext gate; `/config` uses the same code. A rebirth endpoint must not become a new unauthenticated mutation path — new `op` values are allow-listed in `standalone.py:558+`, so add the rebirth op there deliberately.

---

## 9. UI/UX summary + function selection

Full screen-by-screen spec (visual language tokens, exact zh-TW copy, layouts, states, edge cases) is in the mockup artifact linked below; this section is the summary for the design doc.

### 9.1 Visual language (from the live game — reuse exactly)

- **Colours** (`client/build/main-hOcO6pzu.css` `:root`): `--ro-blue-1 #6f8fd8`, `--ro-blue-2 #3a5bb4`, `--ro-blue-3 #24418e`, `--ro-panel #f6f8fd`, `--ro-line #d3dbef`, `--ro-border #6b7ba8`, `--ro-text #24304f`, `--ro-muted #6c7896`; title gradient `--ro-title`; quality colours incl. Relic `#E0394F` displayed as **神話**. **Transcendent accent (new, proposed): gold `#f08a20` + pale gold `#fff6e0`** — gold is the established "special/legendary" accent and reads as "reborn, higher tier" without inventing a new hue. Locked content: `opacity:.45`, `filter:grayscale(.6)` (the exact `.ro-btn:disabled` treatment).
- **Window chrome (`.ro-window`):** gradient body, 1px `#6b7ba8` border, 12px radius, blue-gradient title bar with a small white rotated-square diamond (◆) before the text. Every Phase 2 window keeps the diamond.
- **Buttons (`.ro-btn`):** gradient, 800-weight; `.primary` blue gradient with white text; footer pattern: cancel plain left, confirm `.primary` right, `<span class="spacer">` between.
- **Primitives to reuse:** NPC dialog `qe(title, html, buttons)`; confirm `ga(title, html, confirmLabel, onConfirm)` — every destructive/irreversible action (rebirth itself) goes through `ga()`; job-picker card modal `ml()` (2nd-job promotion picker shape, badge becomes `轉生`); overlay `.overlay` closed by Esc.
- **i18n:** `d(es, en, zh-TW, pt, ja)` — 5 positional args, zh-TW is 3rd; all new copy supplies all five. In-game selector offers only zh-TW + English; default zh-TW. New `.ro-title` strings follow the existing convention (Spanish in the HTML shell, zh-TW body via `d()`), unless the user asks to localise titles. The login gate stays fully zh-TW.
- **Mockup:** interactive HTML mockup artifact — **clearly labelled as a mockup, not live game UI** — with five click-through screens: (a) rebirth flow, (b) transcendent job select, (c) Tier 4 stage select, (d) transcendent skill tree, (e) function selection. Link/slug in the report back to the user (the artifact is built alongside this doc).

### 9.2 Function selection (scope picker)

A **config/admin-style screen, not a player-facing game screen** — a new `Phase 2` tab inside the existing `/config` panel (code-gated 1234), titled `Phase 2 功能選擇`. One row per function: `[toggle] 名稱 — 一行說明 [建議：開/關]`. The mockup's screen (e) is the interactive version of this table.

| # | Function | One-line description | Default |
|---|---|---|---|
| 1 | 轉生系統 | 達到 Base 99 / Job 50 並完成轉生試煉劇情，可找女武神轉生為初心者。 | **開** |
| 2 | 轉生職業 — 騎士系 | 騎士領主、聖殿十字軍。 | **開** |
| 3 | 轉生職業 — 法師系 | 超魔導師、智者。 | **開** |
| 4 | 轉生職業 — 服事系 | 神官、武術宗師。 | **開** |
| 5 | 轉生職業 — 弓箭手系 | 神射手、搞笑藝人、冷豔舞姬。 | **開** |
| 6 | 轉生職業 — 盜賊系 | 十字刺客、神行太保。 | **開** |
| 7 | 轉生職業 — 商人系 | 神工匠、創造者。 | **開** |
| 8 | 轉生職業 — 忍者／神槍手 | 陽炎／朧、反抗軍（無轉生形態，正史 — Q5 已決定）。 | **關** |
| 9 | 第 4 階關卡 — 尼芙菲姆 | Lv 61–70 新巔峰關卡（不死／影子）。 | **開** |
| 10 | 第 4 階關卡 — 深淵湖 | Lv 61–70 備選關卡（龍族）。 | **關** |
| 11 | 第 4 階關卡 — 葛拉斯海姆深層 | Lv 61–70 備選關卡（沿用現有地圖）。 | **關** |
| 12 | 轉生技能特效 | 以 GRF 原始 .str / .wav 呈現轉生技能（v2.3 模式）。 | **開** |
| 13 | T4 裝備階級 | 第 4 階裝備、寶石孔與翡翠適用範圍擴充。 | **開** |
| 14 | 新首領卡片 | T4 首領的新卡片與掉落。 | **開** |
| 15 | 新寵物蛋 | T4 首領的新寵物蛋。 | **開** |
| 16 | 無盡之塔擴充 | 超過 100 層的新里程碑與染料。 | **關** |
| 17 | MVP 競技場擴充 | 新首領組合與季節賞金。 | **關** |

Why 16/17 default OFF: roadmap §6.2 places Tower-beyond-F100 and Arena rotations in **Phase 4** — including them here would silently expand Phase 2 scope. Why 10/11 OFF: one T4 map is the Phase 2 scope. Why 8 OFF: Kagerou/Oboro + Rebellion are 3rd-job-era in RO canon (Q5).

**Decided 2026-12-09 ~21:01 HKT — function selection confirmed as-is:** the 4 default-OFF functions stay OFF in Phase 2 — #10 深淵湖 (Abyss Lake), #11 葛拉斯海姆深層 (Glast Heim Depths), #16 無盡之塔擴充 (Tower F100+), #17 MVP 競技場擴充 (Arena). Phase 2 ships **12/17 ON** (the 5th default-OFF, #8 ninja/gunslinger lines, was already settled OFF by Q5). The mockup's function-selection screen already matches these defaults, so no mockup change was needed.

### 9.3 What Midgard's UI is (and isn't) useful for

Borrowable: the **two-step job change** (path card → starting-skill pick), the "guild recognises you" single-path auto-recognition copy, the **in-card price + balance + exact-shortfall** pattern for locked content, the dimmed/"???" treatment for unreached tower stretches, the danger selector with medals, and the **Valhalla-as-a-place** idea (a rebirth NPC in a dedicated space beats a bare menu — myRagnarok already has the Kafra NPC pattern to reuse). **Most important negative finding: Midgard has no skill-tree UI at all** — progression choices are level-up cards, so there is no tree layout to borrow; myRagnarok's talents calculator remains its own design. Ignore Godot-specific presentation, weekly champion/drop-bonus leaderboards (live-service), and Spanish copy (translate the pattern, not the text).

---

## 10. Testing / verification plan

| Area | Check |
|---|---|
| Unit (new) | `scripts/test-rebirth.py` — eligibility matrix, keeps/loses, rev bumps, validator acceptance (§7 S7) |
| Existing suites | `prepare-client.py`, `test-speed-drop-rates.mjs`, `test-gear-affixes.mjs`, `test-build-interactions.mjs`, `test-asset-mirror.py`, `test-storage.py` — all must still pass |
| Skill effects | `scripts/render-str.py` PNG contact sheets for every new `.str` (same as v2.3); new STR textures checked for the near-black-box issue (threshold-40 handling in `convert-grf-str.py`) |
| HTTP smoke | `storage/list`-style checks for the rebirth op (401 guest, 409 double-rebirth, 200 happy path on the test DB) |
| Live curl | After deploy approval: `/api/health` OK, Valkyrie NPC + trans job select in the main bundle, T4 stage in the stage list, talents page shows the `轉生` tab |
| In-game (user) | Rebirth a 99/50 character end-to-end; High Novice state; trans job pick; T4 run at the chosen GS gate; trans skill effects vs originals (esp. Spiral Pierce, Meteor Storm, Assumptio); Tower/Arena gating for High Novice |

---

## 11. Rollout

1. User approves this design + answers the open decisions (§12) + approves the function selection (mockup screen e).
2. Q15 is yes (decided 2026-12-09): re-downloaded `data.grf` (3.47 GB), MD5 verified, trans skill `.str` / `.wav` extracted + converted + staged 2026-12-09; `data.grf` kept permanently. Vision-check next.
3. Branch `phase-2-implementation` off `rename-myragnarok`. Implement server (S1–S7) then client (C1–C8), in the order: rebirth op → Valkyrie NPC → job select → skill trees → T4 stage → effects → gear/cards/pets.
4. `prepare-client.py` + test suites + new `test-rebirth.py`. Commit on the branch. **Do not push or deploy without explicit user approval** (push auto-deploys on Render).
5. Update the myRagnarok Roadmap space: mark Phase 2 items in progress/done as they land; correct the roadmap's Episode 11 → Episode 9 and 14 → 16 rank-2 figures (§0).
6. User in-game verification (§10) before calling Phase 2 done.

---

## 12. OPEN DECISIONS (user must decide — do not guess)

| # | Question | Options / recommendation |
|---|---|---|
| Q1 | Player-facing term: 轉生, 轉生職業, or 超越者? | **Decided 2026-12-09: 轉生.** The game already uses 轉職 (job change) and 二轉 (2nd job). |
| Q2 | High Novice gate: pick the trans job immediately, or must High Novice reach Job Lv 10 first (RO canon)? | **Decided 2026-12-09: immediate pick, no grind.** |
| Q3 | Skill slots: 2nd jobs already have 5; trans +1 = **6 total**? Or does trans keep 5? | **Decided 2026-12-09: 6 total.** (The "5th skill slot" is not an official RO concept — §0.3.) |
| Q4 | What can High Novice do? Tower / Arena / T3 barred until the trans job is chosen? | **Decided 2026-12-09: barred until the trans job is chosen.** |
| Q5 | **Kagerou/Oboro + Rebellion in Phase 2?** They are 2011/2013, post-3rd-job, no rebirth — including them is a deliberate anachronism. Also: which is the game's 14th rank-2 line (audit: 16 rank-2 jobs, 12 classic lines)? | **Decided 2026-12-09: hold — follow official RO. No transcendent form for the ninja/gunslinger lines; their advancement is a direct job change (Ninja → Kagerou/Oboro, Gunslinger → Rebellion), not rebirth.** |
| Q6 | Valkyrie location: Plaza next to the expedition captain, inside Prontera Castle, or a Valhalla room? | **Decided 2026-12-09: Plaza next to the expedition captain.** |
| Q7 | Is 卡芙拉 the right zh-TW for Kafra / Kafra Points (卡芙拉點數)? | **Decided 2026-12-09: yes, 卡芙拉** (matches the game's zh-TW name table and the Taiwan official term). |
| Q8 | **Trans numbers:** base HP bonus (+25% recommended), extra talent points (+20 skill points from Job 70 recommended), stat/ATK multipliers per trans job? (2nd job is ×1.1 ATK/MATK, ×2–3 HP, +50 talent points — what are the trans equivalents?) | **Decided 2026-12-09: accept RO headline numbers (+25% HP/SP, +20 skill points from Job 70). Per-job ATK/stat multipliers decided 2026-12-09 ~21:06 HKT: follow Midgard** — trans doubles job2 `dmg_bonus` (×1.1 → ×1.2 ATK/MATK) and adds per-job `dmg_more` 1.2–2.3 (High Priest excepted); HP follows Q8's +25%, NOT Midgard's `hp_bonus` doubling. Per-job `dmg_more` table TBD — extract from `game_data.gdc` `CLASSES` during the R3 spike. |
| Q9 | **T4 GS gate:** roadmap says ~600+, but max attainable GS is only ~640. 500? 550? 600? Or gate on trans job + Glast Heim clear with GS 500 as a soft gate (recommended)? | **Decided 2026-12-09: keep 600 / 620 / 640 per-stage gates (Niflheim 600, Abyss Lake 620, Glast Heim Depths 640).** Doc's 500 recommendation overruled. |
| Q10 | T4 map + MVP: **Niflheim / Lord of Death (recommended)** vs Abyss Lake / Detale vs Glast Heim Depths / Baphomet variant? | **Decided 2026-12-09: Niflheim / Lord of Death.** Abyss Lake + Glast Heim Depths stay as held alternates (functions 10–11 OFF). |
| Q11 | Function-selection placement: `/config` admin tab (spec) vs a player-facing screen vs a pre-deploy checklist outside the game? | **Decided 2026-12-09: `/config` admin tab first （先放）.** |
| Q12 | zh-TW trans job names (§3.1) — confirm against the game's own zh-TW name table before building. | **Decided 2026-12-09, corrected 2026-12-09 ~21:00 HKT: use the Taiwan RO Online original names** (騎士領主、聖殿十字軍、超魔導師、智者、神射手、搞笑藝人、冷豔舞姬、神工匠、創造者、神官、武術宗師、十字刺客、神行太保). The earlier 'use the doc's names' decision rested on a wrong set (RO Mobile-style names); verified against Taiwan guides citing official data, incl. a 2015 guide. |
| Q13 | Rebirth cost: none (recommended), Kafra Points, a fragment item (Midgard: 4 Ymir fragments + Randgris card), or zeny? Does Kafra Points survive rebirth? (Unverified in official RO.) | **Decided 2026-12-09: no cost. Instead, a rebirth story trial (a story battle, like the 2nd-job change quest) is required before the Valkyrie grants rebirth. Trial details decided 2026-12-09 ~21:09 HKT: Shadow Duel — dedicated trial stage, boss is a shadow mirror of the player's own 2nd-job class, difficulty hard (geared Lv 99 / Job 50, solo). Kafra Points survive rebirth (kept, per the keep list).** |
| Q14 | Later-wave trans skills (IDs 475–491: Shield Chain, Acid Demonstration, Gravitation Field, etc.): ship in Phase 2 or hold for Phase 2.x? | **Decided 2026-12-09: ship in Phase 2, labelled as later-wave in the wiki.** |
| Q15 | **Re-download `data.grf` (~3.47 GB) for transcendent skill `.str` / `.wav`?** Without it, Phase 2 ships procedural effects only. Needs fresh explicit approval naming the download (size, source, storage, licensing). | **Decided 2026-12-09: yes — downloaded + MD5-verified; extraction done 2026-12-09 (11 new .str, 29 new .wav, 21 textures; §5.2 updated). `data.grf` kept permanently. Vision-check next; gates §5.** |
| Q16 | Does rebirth keep `stagesCleared` / `mvpsDefeated` (recommended: keep, so stages stay unlocked) or wipe them? | **Decided 2026-12-09: keep** (mockup keep list; user told it could be flipped, no objection). |
| Q17 | **Version bump:** Phase 2 ships as v2.4, v3.0, or something else? (Footer still v2.3; `LOCAL_VERSION='second-jobs-1'`.) | **Decided 2026-12-09: v3.0.** Footer becomes v3.0 on the Phase 2 release; `LOCAL_VERSION` bump decided at implementation time. |

---

## 13. Sources

- **Official RO:** iRO Wiki Levels (`irowiki.org/wiki/Levels`); iRO Wiki Classic Transcendent (`irowiki.org/classic/Transcendent`); iRO Wiki Classic Rebirth Walkthrough (`irowiki.org/classic/Rebirth_Walkthrough`); iRO Wiki Classes (`irowiki.org/wiki/Class`); official iRO news 3 Aug 2004 "Transcendence through Reincarnation"; iRO Wiki Update History; TitanRO episode timeline; RateMyRagnarok episodes; TopConquers rebirth/transcendent + timeline; SovereignRO beginner's guide; SahaRO expanded jobs; atlas.roguard.net (episode→map mapping).
- **rAthena (GPL-3.0):** `db/re/skill_db.yml` (master, read 2026-12-09) — all skill IDs, Aegis names, MaxLevels in §3.2. `db/re/job_db.yml` / `job_exp` tables not yet read (follow-up if exact HP/SP formulas are needed).
- **roBrowser / roBrowserLegacy (GPL-3.0):** `EffectTable.js` / `SkillEffect.js` — skill → effect bindings for §5 (to be consulted at implementation).
- **Midgard Survivors (nearQ):** local extraction only (`~/workspace/midgard-survivors-rea/extracted/`, Godot 4.7.2, `com.pawgress.midgardsurvivors` v0.3.2). Key files: `web_pck/scripts/autoload/game_data.gdc` (`CLASSES`, `STAGES`, `REGIONS`, `SKILLS`, `TOWER_*`, `DANGER_*`), `web_pck/scripts/autoload/save.gdc` (rebirth, `rebirth_lv`, unlocks), `web_pck/scripts/core/player.gdc` (`next_job`, `job_change`), `web_pck/scripts/core/valhalla.gdc`, `web_pck/scripts/ui/menus.gdc` (`show_job_change`), `web_pck/scripts/ui/ro_char_select.gdc`, `web_pck/scripts/ui/world_select.gdc`, `web_pck/scripts/core/tower_run.gdc`. No `.tscn` scenes in the extraction — UI layouts inferred from code. Reference only; no assets extracted, no code copied.
- **Codebase (read-only audit, branch `phase-2-design`, HEAD `d6f472c`):** `admin/talents.json`, `admin/skill-library.json`, `admin/rewards.json`, `scripts/environment.py`, `scripts/second-jobs.js`, `scripts/native-api.js`, `scripts/prepare-client.py`, `scripts/storage.py`, `scripts/party_loot.py`, `scripts/game-skill-library.js`, `scripts/damage-training.js`, `scripts/config_panel.py`, `standalone.py`, `standalone-schema.sql`, `client/rules.json`, `client/build/coffee-talents.mjs`, `client/build/coffee-skill-library.mjs`, `client/build/talents-C3qgea03.js`, `client/storage.css`, `scripts/storage.js`, `docs/plans/3.0-design.md`, `docs/plans/phase-1-design.md`.
- **Provenance:** `~/workspace/research_notes/original-grf-rathena-robrowser-provenanc-20261207-1655/report.md`; Midgard report `~/workspace/midgard-survivors-rea/report.md`.
- **Local assets (verified 2026-12-09):** `~/workspace/ro-original-assets/` — 42 MB, 50 `.str` + 80 `.wav` (after the trans extraction); `data.grf` kept permanently at `~/workspace/data.grf` (3,576,641,955 bytes, MD5-verified); 82 STR dirs shipped in `client/assets/str/`.
