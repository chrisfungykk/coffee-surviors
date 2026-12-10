# Phase 3 Design — 3rd Jobs (v3.1)

- **Branch:** `phase-3-design` (off `rename-myragnarok`, at `9bfab4b`)
- **Scope:** 3rd-job advancement (13 third classes), Tier 5 stage(s) Lv 71–100, 3rd-job skill effects, T5 gear/cards/pets, a new advancement NPC, and the language cleanup (remove all non-zh/en support). Design only.
- **Status:** Design doc (this file). No code, no mockup (user: 唔使 mockup), no push, no deploy. Each item needs the user's approval before implementation.
- **Version:** v3.1 (user-decided 2026-12-10).
- **Research:** deep research 2026-12-10 (RO 3rd jobs + Midgard post-transcendent), report at `~/workspace/research_notes/ro-3rd-jobs-episode-13-20261210-0542/report.md`. rAthena skill IDs below were **re-verified directly against current rAthena master `db/re/skill_db.yml`** (downloaded 2026-12-10) — see §0.3 for corrections to the researcher's inferred blocks.

---

## 0. Corrections (verified 2026-12-10)

Five things the roadmap, the Phase 2 doc, or the research draft got wrong. Correct them in `docs/plans/roadmap.md` when Phase 3 is approved.

### 0.1 Episode 13 is 2008; Renewal + 3-1 jobs is 17 June 2009

- **Episode 13.1 Ash Vacuum / 13.2 Into the Unknown (Splendide & Manuk) = 2008** (13.2: 17 Dec 2008), not June 2009.
- **17 June 2009 is the kRO Renewal release with the 3-1 jobs** (Rune Knight, Royal Guard, Warlock, Ranger, Arch Bishop, Guillotine Cross, Mechanic). **3-2 jobs followed 14 October 2009** (Sura, Sorcerer, Shadow Chaser, Geneticist, Maestro, Wanderer). **Episode 13.3 El Dicastes: 23 December 2009.**
- **Mora / Bifrost are Episode 14.1, not Episode 13** (kRO 30 June 2010; level range 100–145). **Dim Glacier is far later (Episode 17-era), not Episode 13–14** — do not place it in the Phase 3 design.
- The roadmap's "3rd jobs (2007–08, Episode 13)" is therefore wrong on both counts: the jobs are 2009 (Renewal), the maps are 2008.

### 0.2 There are 13 third classes, not 12

6 first-job lines → **13 third classes**, because Bard (male) → Maestro and Dancer (female) → Wanderer are separate classes. Sources that say "12" count the performer branch once. The 2010 Taiwan announcement says "6大系13種全新3-1轉職業群". Use 13 everywhere in this doc.

### 0.3 rAthena skill-ID blocks — researcher's inference corrected against master `skill_db.yml`

The research report inferred contiguous per-job blocks from an older EP 14.3 commit. Verified directly against current rAthena master `db/re/skill_db.yml` (2026-12-10, 972,940 bytes), the true blocks are:

| Job | Researcher said | **Verified (master)** |
|---|---|---|
| Guillotine Cross | `GC_` 2020–2037 | **2021–2037** (2020 = `RK_PHANTOMTHRUST`, a Rune Knight skill) |
| Ranger | `RA_` 2232–2254 | **2233–2254** (2232 = `WL_FREEZE_SP`, a Warlock skill) |
| Sorcerer | `SO_` 2435†–2468 | **2443–2468** (2443 = `SO_FIREWALK`; 2435–2442 do not exist) |
| Geneticist | `GN_` 2469†–2498 | **2474–2498** (2474 = `GN_TRAINING_SWORD`; 2469–2473 do not exist) |
| Wanderer | `WA_` from 2349 | **2350–2352** only (2349 does not exist; 2350 = `WA_SWING_DANCE`) |
| Maestro | `MI_` + `WM_` 2410†–2434 | `MI_` **2381–2383** only; `WM_` **2412–2434** (2410–2411 do not exist) |
| Royal Guard | `LG_` 2305–2325 | **2307–2325** (2305–2306 do not exist) |

Confirmed as stated: RK 2001–2020, AB 2038–2057, WL 2201–2232, NC 2255–2283, SC 2284–2304, SR 2326–2348, and the Ep 14.3 extras 5001–5014 (`GC_DARKCROW` 5001, `RA_UNLIMIT` 5002, `GN_ILLUSIONDOPING` 5003, `RK_DRAGONBREATH_WATER` 5004, `RK_LUXANIMA` 5005, `NC_MAGMA_ERUPTION` 5006, `WM_FRIGG_SONG` 5007, `SO_ELEMENTAL_SHIELD` 5008, `SR_FLASHCOMBO` 5009, `SC_ESCAPE` 5010, `AB_OFFERTORIUM` 5011, `WL_TELEKINESIS_INTENSE` 5012, `LG_KINGS_GRACE` 5013, `ALL_FULL_THROTTLE` 5014). **Use the verified blocks in §3.2; do not hard-code the researcher's inferred starts.**

### 0.4 Midgard has NO 3rd jobs — there is no Midgard parallel for this phase

Verified 2026-12-10 (official site, patch notes v0.3.6.1, fan guide): Midgard Survivors' job ceiling is the **transcendent job via Rebirth**. Post-transcendent progression is a prestige climb (Rebirth Lv 2–10), Danger 1–15 → Hell 1–15, Endless Tower / Tower of Hel, MVP Rush, Horde Mode, World Boss, Oath points, legendary sets, ★5 Eternal Cards, Star Potential. The dev letter (roadmap) gives no dates and mentions no 3rd jobs; the most recent new class is the original Druid → Karnos (v0.3.0), not an RO 3rd job. **Consequence:** Phase 3's 3rd-job design must be built from RO canon + myRagnarok's own systems. What *is* borrowable from Midgard's post-trans systems is in §8.3: the prestige-climb shape (a template for a later ladder, not Phase 3 scope), the Danger/Hell ladder as a gating reference (beat previous MVP + minimum Danger ≈ myRagnarok's clear + GS gates), and Class Rules (one per advanced class) as the *idea* that each late job needs one signature system — RO already supplies those (runes, spellbooks, elementals, warg, Madogear).

### 0.5 Taekwon / Super Novice lines have NO 3rd job in the Episode 13 era

The Phase 2 doc §3.4 said "In official RO, Taekwon lines go directly to their 3rd jobs at 99/50" — **that is wrong**. Verified: Star Gladiator / Soul Linker cap at **Base 99 / Job 50** with no further advancement in the Ep 13 era ("does not have a job advancement past this point yet"). Their later tiers are **Star Emperor / Soul Reaper at 99/50** (expanded 3rd class, not a 3rd job in the 12/13 sense), then **Sky Emperor / Soul Ascetic at 200/70**. Super Novice → **Expanded Super Novice at 99/99** → **Hyper Novice at 200/70**. All of those are out of Episode 13 scope. See §4.

### 0.6 Naming: use the iRO/Taiwan names, not the roadmap's shorthand

The roadmap §5.1 lists "Minstrel/Wanderer" and "Genetic" — use **Maestro / Wanderer** and **Geneticist** (iRO names). Taiwan zh-TW names in §3.1 are verified from the 2010 Taiwan announcement (GameFlier / 新仙境傳說): 盧恩騎士、皇家禁衛隊、咒術士、妖術師、遊俠、宮廷樂師、浪姬舞者、機械工匠、基因學者、大主教、修羅、十字斬首者、魅影追蹤者. Avoid community variants (皇家禁衛軍, 浪跡舞者). Per the user's language direction (§7): naming follows the original as much as possible.

---

## 1. What Phase 3 is

### 1.1 Goal

Give transcendent characters the RO-canonical next tier (Renewal 3rd jobs, 2009), and somewhere to use it (a Tier 5 stage). Same shape as Phase 2: one job tier + one stage tier + effects + gear, plus the two user-added items (new advancement NPC, language cleanup).

### 1.2 Scope (recommended default — see §11 function selection)

| # | Item | Default |
|---|---|---|
| 1 | 3rd-job advancement system (requirements, job change, caps) | ✅ Include |
| 2–8 | 3-1 jobs (7): Rune Knight, Royal Guard, Warlock, Ranger, Arch Bishop, Guillotine Cross, Mechanic | ✅ Include (v3.1) |
| 9–14 | 3-2 jobs (6): Sura, Sorcerer, Shadow Chaser, Geneticist, Maestro, Wanderer | ❌ Hold for v3.2 — **decided 2026-12-10 (Q1: waves)** |
| 15 | 3rd-job paths for ninja_master / gunslinger_master (Kagerou/Oboro, Rebellion) | ✅ Include, **labelled as an anachronism** — **decided 2026-12-10 (Q2)**. Wave: v3.1 (recommended — closes the gap in the same release as the 3-1 wave; user can flip to v3.2). See §4 for the Job-cap note. |
| 16 | 3rd-job paths for taekwon / super novice lines (Star Emperor/Soul Reaper, Hyper Novice) | ❌ Hold — later-era additions, out of Ep 13 scope (§0.5) |
| 17 | Tier 5 stage — Splendide, Lv 71–100 (recommended, §5) | ✅ Include |
| 18–20 | Tier 5 alternates — Manuk, El Dicastes / Scaraba Hole, Nidhoggur's Nest | ❌ Hold (follow-ups) |
| 21 | Tier 5 alternate — Abyss Lake (held from Phase 2, GS 620) | ❌ Hold (one T5 map in Phase 3) |
| 22 | 3rd-job skill effects (GRF originals, v2.3 pattern) | ✅ Include |
| 23–25 | T5 gear tier, new boss cards, new pet eggs | ✅ Include |
| 26 | New advancement NPC (placement + name, §6) | ✅ Include |
| 27 | Language cleanup — remove all non-zh/en support (§7) | ✅ Include |
| 28–29 | Endless Tower beyond F100, MVP Arena extensions | ❌ Hold (Phase 4, roadmap §6.2) |

### 1.3 Non-goals

- 4th jobs (200/70 era) and Expanded 3rd classes (Star Emperor, Hyper Novice, Shinkiro/Shiranui, Night Watch). No new sprites beyond the advancement NPC and 3rd-job icons (gold-rimmed variants of trans-job icons, same as Phase 2).
- Guild / WoE (Phase 4). Tower/Arena extensions (Phase 4).
- Midgard performance techniques (declined by the user 2026-12-08 — never re-add).
- Any change to the login gate, hosting, or Render settings.
- Shadow gear (later system, not Ep 13–14). Mora Coins/enchants (Ep 14.1 — out of scope unless the user asks).

### 1.4 Why waves? (Q1 context)

Official RO itself shipped 3rd jobs in two waves four months apart (3-1 in June 2009, 3-2 in October 2009). Each 3rd job needs: skill entries (5–10 new skills + effects), a talent-tree overlay, balance numbers, and a job icon. Thirteen jobs at once is roughly double Phase 2's job workload (13 trans jobs, 62 skills) — 3rd jobs carry ~150+ new skills in the verified blocks (§3.2). Shipping the 3-1 wave (7 jobs) as v3.1 and the 3-2 wave (6 jobs) as v3.2 halves the per-release risk and matches the official release order. The cost: players on the six 3-2 lines wait one release. **Decided 2026-12-10: waves (3-1 in v3.1, 3-2 in v3.2).**

---

## 2. 3rd-job mechanics

### 2.1 Official RO (Renewal, verified)

| | Official RO |
|---|---|
| Requirements | Transcendent 2nd job, **Base Lv 99 / Job Lv 50** (hard gate, iRO-era sources) — but **Job Lv 70 is strongly recommended**, because skill points from Job 51–70 are never recovered if you change early. Most current summaries quote **99/70** as *the* requirement. A non-transcendent 2nd job can also change at 99/50, but then it can never transcend afterwards and permanently misses the transcendent bonus stat points and higher HP/SP ("severely gimped"). |
| What happens | **Base Level is KEPT (stays 99); Job Level resets to 1.** Stats are NOT reset (unlike Rebirth). This is *not* a reset to Base 1 / Job 1 — that reset happens only at Rebirth. |
| Caps | **Base 150, Job 50** at Renewal launch (stats to 120). **Then Base 175, Job 60** in the Episode 14.3 era. (Later: 200/70, the 4th-job gate — out of scope.) |
| Skills | **Superset rule: a 3rd job keeps all skills (and skill points) from its 1st, 2nd and transcendent 2nd jobs.** Minor exceptions are equipment/skill interactions, not skill loss. There is no "transcendent 3rd job" — no further rebirth step for 3rd jobs. |
| Where | Each 3rd job has its own job-change quest, usually in a new town/field (e.g. Rune Knight changes at Glast Heim). No single NPC grants all 3rd jobs. |
| Mounts | Rune Knight rides a **dragon** (Dragon Training; replaces Peco Peco), Royal Guard a **gryphon**, Ranger a **warg**, Mechanic pilots a **Madogear**. |

**Not verified:** exact per-job quest NPCs and quest steps (not needed for the myRagnarok adaptation — one Plaza NPC, §6). Episode 13 map level ranges (no citable range table exists — §5 flags the T5 band as a design estimate).

### 2.2 myRagnarok adaptation (recommended)

| | Official RO | myRagnarok Phase 3 (recommended) |
|---|---|---|
| Gate | Base 99 / Job 50 (hard), 99/70 recommended | **Transcendent job + Base 99 / Job 70 required** — the de-facto requirement, stated as a hard gate. Reason: myRagnarok's trans Job 70 grants +20 skill points (§2.3); changing at Job 50 would forfeit them with no way to recover, and a warning dialog is weaker than a gate. (**Decided 2026-12-10, Q3: hard gate at 99/70 — level Job to 70, then change.**) |
| Where | Per-job quest NPCs in new towns | **New advancement NPC in Prontera Plaza, next to the Valkyrie** (§6) — the progression corner, same pattern as Phase 2 |
| Reset | Base kept, Job → 1, stats kept | Same: Base stays 99, Job Level → 1, stats kept, all skills kept (superset). Character keeps `stagesCleared` / `mvpsDefeated` (same as rebirth, Phase 2 Q16). Talents: **kept** (superset — the 3rd job's tree is its trans tree + new skills), NOT wiped like rebirth. (**Decided 2026-12-10, Q4.**) |
| Caps | Base 150 / Job 50, then 175 / 60 | **Base cap 99 → 150; Job cap for 3rd jobs 50.** The 175/60 step is a later release (v3.x), not v3.1. **Decided 2026-12-10 (Q11, option B): the 100+ curve is linear** — level t→t+1 costs 25M + 1M×(t−99) EXP for t≥99 (99→100 = 25M, 149→150 = 75M; 99→150 total 2.55B ≈ 1.02× the 1→99 total). T5 per-run target ~5–7× Niflheim, to be verified by the spike. Verified: Base EXP is a formula `NQ(t)=round(30·t²·1.07^t)` (reference/shared.js), not a table; the cap is one constant (RQ 99→150), but at current rates 99→100 alone costs 238,443,581 EXP (~104 Niflheim runs) and 99→150 costs ~198.7B EXP (79× the 1→99 grind). Stats cap stays 99 for v3.1 (RO's 120 is a Renewal stat change; defer). |
| Skill slots | n/a (no slot system in RO) | Trans jobs have 6 (5+1). 3rd jobs: **7** (decided 2026-12-10, Q5 — the +1-slot pattern from Phase 2 Q3 continues). |
| Mounts | Dragon / gryphon / warg / Madogear | **Mechanics in v3.1** (decided 2026-12-10, Q6): mount movement speed (dragon / gryphon / warg) + Madogear suit rules (priests cannot heal a Mechanic inside the suit; catalysts consumed). Mount sprite shown on the character/job card. Exact values (speed numbers, catalyst items, which skills are usable inside Madogear) at implementation. **Assets verified 2026-12-10: all four mounted body sprites exist in the local `data.grf`** (`드래곤나이트` M/F, `사자로얄가드` M/F, `레인저늑대` M/F, `마도기어` M/F + `meister_madogear1/2` variants, `.spr`/`.act` pairs, 198–460 KB each) — but they still need conversion to the game's PNG+JSON sprite format (no `.spr`/`.act` converter in the repo yet) + the body-sprite swap logic (in RO the mounted body sprite *replaces* the character body). Standalone warg (`몬스터\워그.spr`, 268 KB) and gryphon (`몬스터\gryphon.spr`, 350 KB) monster sprites also exist in the GRF. |
| Midgard parallel | — | **None for the job change itself** (§0.4). Midgard's closest usable shape is its Rebirth-2–10 prestige climb — a template for a later prestige ladder, **not** Phase 3 scope. |

### 2.3 Numbers (recommended — to be tuned at implementation)

Phase 2's trans step was: HP +25%, Job cap 70 (+20 skill points), 6 skill slots, ATK/MATK ×1.2 then per-job `dmg_more` 1.2–2.3 (Midgard model). The 3rd-job step needs its own numbers, and **there is no Midgard table to copy** (§0.4). Recommended starting point (tuning pending user review, same as Phase 2's `dmg_more`):

- **HP: +25% again** (trans HP × 1.25) — mirrors the trans step and the RO headline (+25% HP/SP at transcendence; 3rd jobs continue the growth curve).
- **Skill points: +50** from the 3rd-job Job cap 50 (+1 per job level — the same rate as trans Job 70 → +20 over Job 50). **Decided 2026-12-10 (Q7): +50, tune later.** Flag: this matches RO's own rate (1 point per job level; RO's 3rd-job stage is also +50), but RO's total pool is bigger (180 points at 99/70 trans + 50 = 230) because its earlier stages were not compressed — myRagnarok's trans stage gave +20, not +70. RO's new skills alone cost 100–116 points per job (RK 100, WL 116), so if +50 cannot fill the new trees, the cap or the per-level rate must rise at implementation.
- **ATK/MATK: ×1.2 again** (trans ×1.2 → 3rd ×1.44 before `dmg_more`), with a new per-job `dmg_more` table for 3rd jobs (range TBD at implementation — the Phase 2 table was 1.2–2.3; 3rd jobs should sit above trans, e.g. 1.3–2.6, pending tuning).
- **GS:** T5 gear (tier 5) raises the attainable GS ceiling above ~640 — the exact new ceiling is set by the T5 gear tuning (§5.2). The first T5 stage gate must be reachable with full T4 gear (bootstrapping, §5.2).

---

## 3. The 13 third jobs

### 3.1 The 13 third classes

| 1st class | 2nd class | Transcendent | **3rd class** | zh-TW (verified, §0.6) | Wave |
|---|---|---|---|---|---|
| Swordsman | Knight | Lord Knight | **Rune Knight** | 盧恩騎士 | 3-1 |
| Swordsman | Crusader | Paladin | **Royal Guard** | 皇家禁衛隊 | 3-1 |
| Mage | Wizard | High Wizard | **Warlock** | 咒術士 | 3-1 |
| Mage | Sage | Professor | **Sorcerer** | 妖術師 | 3-2 |
| Archer | Hunter | Sniper | **Ranger** | 遊俠 | 3-1 |
| Archer | Bard (♂) | Clown | **Maestro** | 宮廷樂師 | 3-2 |
| Archer | Dancer (♀) | Gypsy | **Wanderer** | 浪姬舞者 | 3-2 |
| Merchant | Blacksmith | Whitesmith | **Mechanic** | 機械工匠 | 3-1 |
| Merchant | Alchemist | Creator | **Geneticist** | 基因學者 | 3-2 |
| Acolyte | Priest | High Priest | **Arch Bishop** | 大主教 | 3-1 |
| Acolyte | Monk | Champion | **Sura** | 修羅 | 3-2 |
| Thief | Assassin | Assassin Cross | **Guillotine Cross** | 十字斬首者 | 3-1 |
| Thief | Rogue | Stalker | **Shadow Chaser** | 魅影追蹤者 | 3-2 |

**General rule (confirmed):** a 3rd job **keeps every skill of its transcendent version** and adds the new ones below — a superset, not a replacement. This is why the Phase 2 overlay model (trans = job2 + merged overlay) extends cleanly: 3rd = trans + merged overlay (§9).

### 3.2 Per-job new skills (rAthena `db/re/skill_db.yml`, master, verified 2026-12-10)

ID blocks are the **verified** ones from §0.3 (launch block + Ep 14.3 extras `5001–5014`). Only key skills are listed per job; the full block counts are in the right column. **Do not ship skills with invented IDs or max levels** — max levels are not in this table because they were not verified in this pass; pull them from `skill_db.yml` (`MaxLevel`) at implementation.

**Rune Knight** — `RK_` 2001–2020 (20) + 5004, 5005. Signature: **runestones** (Rune Mastery 2010: Turisus, Isia, Hagalas, Urj, Nosiege, Verkana, Lux Anima 5005); **Dragon Breath** 2008 (Fire AoE, scales with Max HP/SP) & Dragon Breath–Water 5004; Dragon Training 2007 (dragon mount, replaces Peco); Sonic Wave 2002; Death Bound 2003; Hundred Spear 2004; Wind Cutter 2005; Ignition Break 2006; Dragon Howling 2009 (Fear); Millennium Shield 2011; Crush Strike 2012; Enchant Blade 2001; Phantom Thrust 2020.

**Royal Guard** — `LG_` 2307–2325 (19) + 5013. Signature: **gryphon mount**; Cannon Spear 2307; Banishing Point 2308; Trample 2309; Shield Press 2310; Reflect Damage 2311; Pinpoint Attack 2312; Force of Vanguard 2313; Overbrand 2317; Prestige 2318; **Banding** 2319 (party Royal Guards share HP/buffs); Hesperus Lit 2324 (Banding AoE finisher); **Inspiration** 2325 (burns EXP for huge buffs); Earth Drive 2323; Moon Slasher 2320; King's Grace 5013.

**Warlock** — `WL_` 2201–2232 (32) + 5012. Signature: **spellbook system** (Reading Spellbook 2231 + Freezing Spell 2232 store spells, Release 2230 casts them); summonable **elemental balls** (Summon Fire/Water/Wind/Stone Ball 2222–2224/2229) feeding **Tetra Vortex** 2217; White Imprison 2201; Soul Expansion 2202; Frost Misty 2203; Jack Frost 2204; Marsh of Abyss 2205; Recognized Spell 2206; Sienna Execrate 2207; Radius 2208; Stasis 2209; Drain Life 2210; Crimson Rock 2211; Hell Inferno 2212; **Comet** 2213; Chain Lightning 2214; Earth Strain 2216; Intense Telekinesis 5012.

**Sorcerer** — `SO_` 2443–2468 (26) + 5008. Signature: **Elementals** (Summon Agni 2457 / Aqua 2458 / Ventus 2459 / Tera 2460, Elemental Control 2456, Elemental Analysis 2462); **Insignias** (Fire 2465 / Water 2466 / Wind 2467 / Earth 2468); Psychic Wave 2449 (main AoE); Diamond Dust 2447; Earth Grave 2446; Varetyr Spear 2454; Fire Walk 2443 / Electric Walk 2444; Killing Cloud 2450; Arrullo 2455 (Deep Sleep); Extreme Vacuum 2453; Spell Fist 2445; Striking 2451; Elemental Shield 5008.

**Ranger** — `RA_` 2233–2254 (22) + 5002. Signature: **Warg** (Warg Mastery 2240 summon, Warg Rider 2241, Warg Dash 2242, Warg Strike 2243 / Warg Bite 2244, Tooth of Warg 2245); Camouflage 2247; **Arrow Storm** 2233 (signature AoE); Aimed Bolt 2236; Fear Breeze 2234; traps — Cluster Bomb 2239, Electric Shocker 2238, Icebound Trap 2254, Detonator 2237; No Limits / Unlimit 5002.

**Maestro** (male) — `MI_` 2381–2383 (3) + shared `WM_` 2412–2434 (22, gaps 2415–2417) + 5007. Signature: **songs/chorus** (Group A/B songs overwrite within a group, stack across groups); Windmill Rush 2381; Echo Song 2382; Harmonize 2383; Metallic Sound 2413; Severe Rainstorm 2418 (shared with Wanderer); Great Echo 2426; Frigg's Song 5007 (shared `WM_`); Unlimited Humming Voice 2434. Note: solo/chorus skills are `WM_`, Maestro-only songs are `MI_` — do not cite a single numeric block for Maestro.

**Wanderer** (female) — `WA_` 2350–2352 (3) + shared `WM_` 2412–2434 + 5007. Signature: **dances/songs**; Swing Dance 2350; Symphony of Lover 2351; Moonlit Serenade 2352; Severe Rainstorm 2418; Metallic Sound 2413; Siren's Voice 2420; Gloomy Shyness 2425; Dance with Wargs 2428; Saturday Night Fever 2430; Lerad's Dew 2431; Sinking Melody 2432; Warcry from Beyond 2433; Frigg's Song 5007.

**Mechanic** — `NC_` 2255–2283 (29) + 5006. Signature: **Madogear** piloted suit (Mado License 2255; ranged/support/siege skills); Arm Cannon 2261; Pile Bunker 2257; Vulcan Arm 2258; Boost Knuckle 2256; Flame Launcher 2259; Cold Slower 2260; Axe Boomerang 2278; Power Swing 2279; Axe Tornado 2280; Suicidal Destruction 2267; Magnetic Field 2272; Neutral Barrier 2273; Repair 2275; Disjoint 2283; Magma Eruption 5006.

**Geneticist** — `GN_` 2474–2498 (23, gaps 2493/2496/2498) + 5003. Signature: **cart combat** (Cart Cannon 2477, Cart Tornado 2476, Cart Boost 2478); Thorn Wall / Wall of Thorn 2482; Blood Sucker 2480; Spore Explosion 2481; Crazy Weed 2483; Hell's Plant 2490; Mandragora 2492; Change Material 2494; Mix Cooking 2495; new **Homunculus S** (skills 8001–8034 in the same rAthena commit — out of scope for v3.1, see §3.3); Illusion Doping 5003.

**Arch Bishop** — `AB_` 2038–2057 (19, gap 2049) + 2515, 5011. Signature: party healer + Holy DPS; Judex 2038; Ancilla 2039; Adoramus 2040; Clementia 2041; Canto 2042; Epiclesis 2044; Praefatio 2045; Oratio 2046; Lauda Agnus 2047 / Lauda Ramus 2048; Renovatio 2050; Highness Heal 2051; Clearance 2052; Expiatio 2053; Duple Light 2054; Silentium 2057; Sacrament 2515; Offertorium 5011.

**Sura** — `SR_` 2326–2348 (23) + 2517, 2518, 5009. Signature: up to **15 Spirit Spheres** (Rising Dragon 2338); combo starter at will; Dragon Combo 2326; Sky Blow 2327 (listed as `SR_SKYNETBLOW` in master); Earth Shaker 2328; Fallen Empire 2329; Tiger Cannon 2330 & Gates of Hell 2343 (HP-based finishers); Rampage Blaster 2332; Knuckle Arrow 2336; Lightning Walk 2335 / Ride in Lightning 2518; Windmill 2337; Cursed Circle 2334; Gentle Touch (Cure / Energy Gain / Convert / Revitalize, 2345–2348); Howling of Lion 2517; Flash Combo 5009.

**Guillotine Cross** — `GC_` 2021–2037 (17) + 5001. Signature: **new poisons** other classes cannot cure (Research New Poison 2024, Create New Poison 2025, Poisoning Weapon 2027; Paralysis, Pyrexia, Deathhurt, Leech End, Toxin, Oblivion Curse); Cross Impact 2022; Dark Illusion 2023; Weapon Blocking 2028 / Weapon Crush 2030; Counter Slash 2029; Venom Pressure 2031; Hallucination Walk 2035; **Rolling Cutter** 2036; Cross Ripper Slasher 2037; Dark Claw 5001.

**Shadow Chaser** — `SC_` 2284–2304 (21) + 5010. Signature: **Reproduce** 2285 (copy 3rd-class skills — reproducible list at iRO Wiki `Reproduce/List_of_reproducible_skills`); Auto Shadow Spell 2286; Fatal Menace 2284; Triangle Shot 2288; Feint Bomb 2304; Manhole 2299; Dimensional Door 2300; Maelstrom 2302; Bloody Lust 2303; Shadow Form 2287; Strip Accessory 2298; Invisibility 2290; Deadly Infect 2291; Escape 5010.

**Totals:** launch blocks ≈ 270 skills across 13 jobs (including sub-skill/attack variants like `WL_TETRAVORTEX_FIRE`, `SR_GENTLETOUCH_CURE`); the playable new skills per job are roughly 15–30 entries before filtering to the signature set above. **Every 3rd job gains far more skills than a trans job did (3–8)** — this is the main reason for the wave split (§1.4).

### 3.3 What is NOT shipped in v3.1 (deferred mechanics)

- **Homunculus S** (Geneticist, skills 8001–8034): a pet/companion system of its own. Defer — it needs the pet framework, not just skill entries. **Decided 2026-12-10 (Q8): deferred.**
- **Reproduce** (Shadow Chaser 2285) in full: copying arbitrary 3rd-class skills needs a skill-copying runtime the engine does not have. **Decided 2026-12-10 (Q8): ship Reproduce as a fixed curated list of copyable skills**, else the job ships without its signature skill. Note: in original RO Reproduce copies the *last* skill an enemy inflicted on the caster — but myRagnarok monsters never cast player skills, so the copy trigger can never fire; a curated list is the only functional form, not a compromise.
- **Banding** (Royal Guard 2319) party-linking: the party system exists, but HP/buff sharing across Royal Guards needs new party code. **Decided 2026-12-10 (Q8): ship the skill as a self-buff in v3.1; party-link in a follow-up.**
- **Spellbook storage / elemental balls** (Warlock): implement as myRagnarok buffs/stacks (a stored-spell counter), not a literal spellbook inventory — the engine has no spell inventory. Detail at implementation.
- **Elementals** (Sorcerer): implement as a summon visual + buff aura, not a persistent pet with its own AI — same reason as Homunculus S.
- **Warg** (Ranger): mount movement speed applies (Q6 decided); the Warg skills are normal skills; no separate warg entity.

---

## 4. Lines with NO 3rd job

| Line | Ep 13 status | Later tier (out of scope) | Phase 3 endgame |
|---|---|---|---|
| Ninja (`ninja_master`) | No 3rd job | **Kagerou / Oboro** (kRO 2 Nov 2011, Base 99 / Job 70, Amatsu hideout, 4 tests), then Shinkiro / Shiranui (200/70) | **Advances to Kagerou / Oboro in v3.1** — labelled anachronism (Q2 decided 2026-12-10); see the Job-cap note below |
| Gunslinger (`gunslinger_master`) | No 3rd job | **Rebellion** (Base 99 / Job 70; original kRO date **not verified** — only a much later SEA release, 21 Dec 2023, was found), then Night Watch (200/70) | **Advances to Rebellion in v3.1** — labelled anachronism (Q2 decided 2026-12-10); see the Job-cap note below |
| Taekwon (`star_gladiator`, `soul_linker`) | No 3rd job; capped 99/50 | **Star Emperor / Soul Reaper** (99/50), then Sky Emperor / Soul Ascetic (200/70) | Stuck at Base 99 / Job 50 |
| Super Novice | No 3rd job; no rebirth | **Expanded Super Novice** (99/99), then Hyper Novice (200/70) | Stuck at Base 99 / Job 99 |

**Decided 2026-12-10 (Q2): include Kagerou/Oboro + Rebellion in Phase 3, labelled as a deliberate anachronism (2–4 years early — Kagerou/Oboro 2011, Rebellion 2013).** The in-game presentation must say so (wiki + NPC dialog), not present it as RO-timeline-correct. Implementation notes: (1) the official requirement is Base 99 / Job 70 as Ninja/Gunslinger — but `ninja_master` / `gunslinger_master` cap at Job 50 (no trans form), so the cap must be raised 50 → 70 for these two jobs, or the gate adapted to Job 50 (implementation decision); (2) the skill sets are small (verified against master `skill_db.yml` 2026-12-10): `KG_` 3023–3025 (3 skills), `OB_` 3026–3029 (4 skills) — most Kagerou/Oboro skills share the `NJ_` block (522–544), which needs a verification pass at implementation to separate base-Ninja from Kagerou/Oboro-only skills; `RL_` 2552–2572 (21 skills), of which **6 already exist in-game as `gunslinger_master` P3 skills** (`fire_dance` 2561, `dragon_tail` 2566, `fire_rain` 2567, `heat_barrel` 2568, `anti_material_blast` 2569, `hammer_of_god` 2571 — shipped in v2.3), leaving ~15 new Rebellion skills; (3) no rebirth — direct job change, like official RO; (4) zh-TW names: 陽炎／朧、反抗軍.

---

## 5. Tier 5 stage (Lv 71–100)

### 5.1 Comparison of candidates

| | **A — Splendide (RECOMMENDED)** | B — Manuk | C — El Dicastes / Scaraba Hole | D — Nidhoggur's Nest | E — Abyss Lake (held) |
|---|---|---|---|---|---|
| RO map | `splendide` fields | `manuk` fields | `dicastes01` / `dic_dun` | `nyd_dun` (instance) | `abyss_03` |
| RO episode | **13.2** (Dec 2008) — the 3rd-job era | **13.2** | **13.3** (Dec 2009) | **13.2** | 11.3-era |
| Theme | Laphine (fairy) tribe, forest | Sapha (mining) tribe, desert | Sapha capital + scarab dungeon | Yggdrasil dungeon, dragon | Dragon lake dungeon |
| RO MVP | — (field bosses; no single canonical MVP verified) | — | **Queen Scaraba** (name verified; stats **not** verified) | **Nidhoggur's Shadow** (Ep 13.2 boss) | **Detale** (dragon) |
| Map art | New stage art needed | New stage art needed | New stage art needed | New stage art needed | New stage art needed |
| Fit | First 3rd-job-era map; the natural T5 opener | Same era; best *second* T5 map | Later episode; best as a second T5 / T6 map | Instance dungeon in RO — a poor fit for a wave stage (needs adaptation) | Already GS-gated at 620 in Phase 2 planning; thematically a dragon stage, not a 3rd-job-era map |
| Midgard parallel | Midgard has **no** Splendide/Manuk stage | Same | Same | Same | Midgard has no Abyss Lake stage |
| Risk | No verified MVP stats; field-monster levels unverified (§5.2) | Same as A | Queen Scaraba stats unverified; 13.3 is a later episode than the 3-1 jobs | Instance → wave-stage adaptation needed; MVP is a big-name boss for a first T5 | Feels like a Phase 2 leftover, not a new place |

**Recommendation: A — Splendide.** It is the Episode 13.2 map, the same era as the 3rd jobs, and the natural opener for the tier. **Decided 2026-12-10 (Q14): Nidhoggur's Shadow is promoted to the Splendide stage boss** — an adaptation, labelled as such. It belongs to Nidhoggur's Nest (D) in original RO; Splendide itself has no canonical MVP (field bosses only). Manuk is the best second T5 map; El Dicastes / Scaraba Hole the best T6 candidate. Abyss Lake stays held (one T5 map in Phase 3).

### 5.2 Tier curve and gates

| Tier | Levels | GS gate | Representative stages |
|---|---|---|---|
| T1 | 1–15 | 0–40 | Prontera · Sewer · Sunken |
| T2 | 16–35 | 110–185 | Byalan · Payon · Payon Cave · Prt Castle |
| T3 | 31–60 | 280–460 | Geffen 280 · Goblin Camp 310 · Goblin Throne 340 · Pyramid 380 · Glast Heim 460 |
| T4 | 61–70 | 600 / 620 / 640 per stage | Niflheim 600 · Abyss Lake 620 (held) · Glast Heim Depths 640 (held) |
| **T5** | **71–100** | **640** (decided 2026-12-10, Q9) | **Splendide (recommended)** |

**Level band — estimate, not a sourced range.** No citable monster-level table exists for the Splendide/Manuk fields, Yggdrasil or Scaraba Hole (the report could not verify one). Episode 14.1 content is explicitly Base 100+ (Bifrost 100–145), and Episode 13 access is a Base 99+ quest chain in practice. Treat the T5 band as **Lv 71–100 by design intent** (the first half of the new 99→150 curve) and flag it as an estimate. The T6 band (101–150, El Dicastes / Nidhoggur's Nest) is a later phase. Verified 2026-12-10: Splendide field monsters are Lv 80–113 pre-renewal (Pinguicula 80, Luciola Vespa 104, Cornus 108, Naga 111, Tendrilion 113 mini-boss) — mostly above the band top of 100, so the stage needs the mobLv sync built for T3 (monsters fight at band level) or a band rethink at implementation.

**Gate — decided 2026-12-10 (Q9): 640.** Max attainable GS is only ~640 today, and Niflheim already gates at 600. A T5 gate must satisfy the bootstrapping rule Phase 2 established (Q9): **T5 gear must be obtainable at or below the gate it unlocks.** Option (a) — gate the first T5 stage at **640** (reachable with full T4 gear — the current ceiling) and let T5 gear raise the ceiling for later T5 stages — was chosen, with T5 gear tuning setting the new ceiling (target ~800 for full T5 gear — decided 2026-12-10, Q15; tuning at implementation). Entry also requires a 3rd job (not High Novice, not trans) + Niflheim cleared.

**Rewards:** T5 gear tier (new `tier: 5` — see §9 risk: gear `tier` is currently validated `1<=tier<=3` in Phase 2's audit, extended to 4 for T4; extend to 5), new boss cards, new pet eggs, T5 emerald/jewel eligibility (extend `admin/rewards.json` `boss.emerald.stages`).

**Trans / High Novice access:** barred from T5 until the 3rd job is chosen (same rule as Phase 2 Q4 for High Novice). The stage card is viewable but `[出發]` is disabled with the gate checklist shown, never an error popup.

---

## 6. New NPC — placement + name (user-added item)

**Placement (decided 2026-12-10, Q10): Prontera Plaza, next to the Valkyrie** — the progression corner. Same pattern as the rest of the game: Kafra Storage NPC next to the presets Kafra; Valkyrie next to the expedition captain. One Plaza NPC handles all 13 third-class advancements (dialog → requirements checklist → per-line job select → confirm), rather than thirteen scattered quest NPCs.

**Name (decided 2026-12-10, Q10): 三轉導師** — with an explicit honesty note: **no single 3rd-job NPC exists in official RO** (each 3rd job has its own job-change quest NPC, e.g. Rune Knight at Glast Heim). A single Plaza NPC is a myRagnarok adaptation, exactly like the Valkyrie handling all rebirths. The name follows the game's own naming (轉生 → 三轉) rather than inventing RO lore.

**Behaviour:** click → requirements dialog (3rd job eligibility: trans job ✓/✗, Base 99 ✓/✗, Job 70 ✓/✗) → matching-line job card → `ga()` confirm (keeps vs changes: Base stays 99, Job → 1, stats kept, skills kept) → server op → job select result. If not eligible: no job button, muted hint with the shortfall. Guest → account-required message; offline → storage-pattern error note, nothing mutated.

---

## 7. Language cleanup — remove all non-zh/en support (user-added item)

**Current state (verified from the Phase 2 doc + live game):** the i18n helper is `d(es, en, zh-TW, pt, ja)` — 5 positional args. The in-game selector offers only zh-TW + English; default zh-TW. Spanish, Portuguese and Japanese strings still exist in the code (hidden/disabled), and the first frame after the login gate briefly flashes Spanish before zh-TW loads.

**Change (user-directed 2026-12-10): completely remove the hidden/disabled language support other than Chinese and English. Default Chinese everywhere. Naming follows the original as much as possible.**

| Area | Change |
|---|---|
| `d()` helper | 5-arg → 2-arg (`zh-TW`, `en`). Every call site updated; Spanish/Portuguese/Japanese string literals deleted, not just hidden. |
| HTML shell | Spanish shell text → zh-TW (this also kills the first-frame Spanish flash). |
| Language selector | Keep zh-TW + English only (already the case); default zh-TW everywhere including first paint. |
| News / wiki / login gate | Already zh-TW-first; strip any es/pt/ja strings found in them. |
| Naming | All new 3rd-job content uses the verified Taiwan names (§3.1) in zh-TW and the iRO English names in en. Existing names audited against the same rule where they touch Phase 3 content (no drive-by rename of unrelated strings). |
| Talents bundle | `client/build/talents-C3qgea03.js` is pre-built and **never regenerated** by `prepare-client.py` — any `d()` change there must be **hand-patched again in the minified file**, with no test asserting it (Phase 2 risk R1 — the most fragile touch-point in Phase 2, and again here). |

**Scope note:** this is a cross-cutting change — every `d()` call site in `reference/main.js`, `reference/shared.js`, appended scripts, wiki, and the talents bundle. It is included in v3.1 (rather than as a separate cleanup) because 3rd-job content adds many new strings anyway; writing them 5-way and then deleting 3 ways would be wasted work. **Risk:** a huge diff; a missed call site breaks at runtime (fail-closed only where `patch_once` asserts). The full test suite must re-run after this change, and the live browser check must confirm no Spanish first-frame flash and no missing-string fallbacks.

---

## 8. What Midgard adds here

### 8.1 Nothing for the 3rd-job change itself

Midgard has no 3rd jobs (§0.4). Do not look for a Midgard 3rd-job model — there is not one. Do not use Midgard's `fx` key strings as asset references (they point into Midgard's own packs; myRagnarok uses GRF-converted originals).

### 8.2 Borrowable post-trans shapes

- **Prestige climb (Rebirth 2–10):** a levelling ladder on the same transcendent job, no new job change. Template for a *later* prestige ladder in myRagnarok (e.g. 3rd-job mastery levels), **not** Phase 3 scope. Record it here so the idea is not lost.
- **Danger/Hell ladder:** beat the previous region's MVP + a minimum Danger to open the next. myRagnarok already uses this shape (clear + GS gates); T5 follows it (§5.2).
- **Class Rules (v0.3.6, one per advanced class):** the *idea* that each late job needs one signature system. RO already supplies those systems for 3rd jobs (runes, spellbooks, elementals, warg, Madogear) — §3.2/§3.3 says which ones ship as mechanics and which ship as visuals.

### 8.3 Negative findings (do not copy)

- Midgard's newest class work is an original class (Druid → Karnos), not RO 3rd jobs — shipping 3rd jobs takes myRagnarok *beyond* Midgard's scope, following RO canon instead. That is the correct framing, not a gap.
- Midgard has no talent tree (progression is level-up card picks) — myRagnarok's talents calculator remains its own design; 3rd-job trees extend it (§9), they do not copy Midgard.
- Ignore Godot-specific presentation, weekly champion/drop-bonus leaderboards (live-service), and Spanish copy (translate the pattern, not the text).

---

## 9. Data-model changes

### 9.1 Save schema (`localro.accounts.doc`)

3rd job is a **character-level job change** on one entry of `characters.v1` (not a reset like rebirth — Base stays 99, Job → 1, stats kept, talents kept):

| Field | Change on 3rd-job advancement |
|---|---|
| `characters[i].level / exp` | kept (Base 99, exp kept) |
| `characters[i].jobLevel / jobExp` | → 1 / 0 |
| `characters[i].stats` | kept |
| `characters[i].talents` | **kept** (superset — the 3rd-job tree is the trans tree + new skills; decided 2026-12-10, Q4) |
| `characters[i].spec` | kept |
| `characters[i].equipped` | kept (3rd-job-only gear is a *new* restriction class, not a wipe) |
| `characters[i].job` | → 3rd-job id (new rank-4 job id) |
| `characters[i].promotion` / `localThirdJob` | new record (mirrors the rebirth record pattern: `localThirdJob = {version, base, baseJobLevel, ...}`) so validators can replay/verify the transition |
| `characters[i].stagesCleared` / `mvpsDefeated` | **kept** (same as rebirth) |
| `account.v1` (inventory/cards/kafra/materials/jewels/dust/unlocks) | **untouched** |
| Other characters, pets, achievements | untouched |

**New job ids** (in `admin/talents.json` + the `prepare-client.py` job-array injection): 13 third-class jobs (**rank 4 — new rank value**; see risk R4: `rank===2` / `rank>=2` checks already treat rank-3 as rank-2 unless extended deliberately — rank 4 needs the same deliberate extension). Each 3rd-job entry needs `base` (its trans job), `skills` (trans skill list + new 3rd-job skills), and a `jobSkills` overlay (§6.2 of the Phase 2 doc — same merge semantics).

**Settings keys** (via `scripts/environment.py`, `/config`-tunable where marked):
- `jobSkills[<3rd_job>]` — per-job overlay: `talents` / `skillLibrary` / `skillSlots` / `treeLayout` (same merge semantics as Phase 1/2; the overlay for a 3rd job extends its trans tree with the new skills in a new top row — §11).
- `skillLibrary` — new 3rd-job skill entries (~245 → ~400 skills in `admin/skill-library.json`, before filtering to the shipped set).
- `treeLayout` — 3rd-job tree layout (new skills bound to nodes).
- `stageRules` — T5 stage overrides (free via `/config` once the stage exists).
- `economyRules` — T5-related tunables if needed.

### 9.2 Base-cap extension — the R3 sequel

Phase 2's risk R3 (Job Lv cap and Base Lv cap live in the minified soul bundle: `Oa` table, `Zr` EXP table, `kh` max level) was solved for Job 70. Phase 3 needs the same class of change for **Base Lv 99 → 150**. Verified 2026-12-10: Base EXP is a formula `NQ(t)=round(30·t²·1.07^t)` in `reference/shared.js`, not a table — the cap `RQ` 99→150 is one constant, but the curve is the problem (99→100 costs 238,443,581 EXP ≈ 104 Niflheim runs; 99→150 costs ~198.7B EXP, 79× the 1→99 grind). **Spike first, reusing Phase 2's seam — Decided 2026-12-10 (Q11, option B): the 100+ curve is linear** (25M + 1M×(t−99) EXP for t≥99; 99→150 total 2.55B). Do not start the job implementation before the spike lands.

---

## 10. Server work breakdown

Follow the rebirth pattern (`scripts/rebirth.py` + `standalone.py` op dispatch + `localro.migrations` backup row).

| # | Work | Files |
|---|---|---|
| S1 | New `POST /api/op` op `thirdJob` (+ `thirdJobChoose`): validate eligibility (trans job only, Base 99 / Job 70, not already 3rd job, account-owned character, guest → 401), change the character entry per §9.1, write a `localro.migrations` backup row, bump `rev`, return `{ok, rev, doc}` | `standalone.py` (op allow-list — new op values must be added deliberately), new `scripts/thirdjob.py` (pattern: `scripts/rebirth.py`), `scripts/native-api.js` (`secondJobsMigrate`/`secondJobsValidate` pattern — a replay rule for the 3rd-job transition) |
| S2 | Base-cap spike (§9.2): extend the `Zr` EXP table to 150 + `kh` max level, reusing Phase 2's R3 seam. **Do this before S1's implementation, not after.** | Soul bundle patch via `scripts/prepare-client.py` (pattern: Phase 2's Job-cap work) |
| S3 | Validator allow-listing: any new character field (`localThirdJob`) must be allow-listed in `validate_projection()` / `secondJobsValidate`, or saves break (Phase 2 risk R6) | `standalone.py`, `scripts/native-api.js` |
| S4 | Tier 5 stage: `client/rules.json` `stages` entry (server `RULES`; `standalone.py` `run_cap` rejects unknown stages); add the id to `admin/rewards.json` `boss.emerald.stages` for emerald eligibility; `mobLv`/`mobExp` stage-band sync for the T5 band (same pattern as the T3/T4 EXP fix, `e4adf65`) | `client/rules.json`, `admin/rewards.json`, `scripts/party_loot.py` |
| S5 | Language cleanup server-side: any server-rendered strings with es/pt/ja (news templates, `/config` labels) → zh-TW/en only | `scripts/prepare-client.py` (news), `scripts/config_panel.py`, `scripts/environment.py` |
| S6 | New tests: `scripts/test-thirdjob.py` (mirror `scripts/test-rebirth.py` — real local Postgres test DB): eligibility matrix (99/70 ok; 99/50 no; 98/70 no; non-trans 2nd no; ninja/gunslinger/taekwon no; already-3rd no; guest 401; double-advance 409), keeps assertions (Base 99 kept, Job → 1, stats kept, talents kept, account untouched), rev bumps, validator acceptance | `scripts/test-thirdjob.py` |

---

## 11. Client work breakdown

| # | Work | Files |
|---|---|---|
| C1 | **Advancement NPC (§6)** in Prontera Plaza (next to the Valkyrie): one `ce.addNpc(...)` call on the plaza line — **via a `patch_once()` in `scripts/prepare-client.py`** anchored on the Valkyrie `addNpc` call. Click → `qe()` requirements dialog → `ga()` confirm → server op → refresh via `Qo()` + `tc(a)` (rebirth pattern). Add a `U9` wiki entry alongside so it is discoverable | `scripts/prepare-client.py`, `reference/main.js` (plaza line) |
| C2 | **3rd-job select**: reuse the job-picker card modal (`ml()` pattern); 13 classic cards (3-2 cards locked if the wave decision holds them — Q1); matching line only unlocked with gold border; per-card `ga()` confirm; gold `✦` badge on 3rd-job character slots; 3rd-job banner in the character panel | New appended script `scripts/thirdjob.js` (pattern: `scripts/rebirth.js`), wired into `prepare-client.py`; CSS in `client/thirdjob.css` (pattern: `client/rebirth.css`) |
| C3 | **Tier 5 stage**: `pt` wave script in `prepare-client.py` (same insertion pattern as pyramid/glast_heim/niflheim); `We` entry (id, levels `"71–100"`, new tier value, `gsMin`, `...sn("<id>")`); stage art `client/assets/stages/splendide.jpg`; T5 section header + gate checklist in the existing `#stages` window (no new window chrome) | `scripts/prepare-client.py`, `client/assets/stages/` |
| C4 | **3rd-job skill tree**: fourth rank tab (`<button data-rank="4">三轉</button>`) in the character panel Job tab; 3rd-job skills in a new top row with `✦ 三轉` badges and `NEW` pills; header shows `天賦點數：{spent} / {total}` + `其中三轉點數：{thirdSpent} / {thirdTotal}`; one reset button (resets all pools); skillbar 7 slots (decided 2026-12-10, Q5); Training Room 2.0 offers 7 slots | `reference/main.js` (Job tab), `client/build/coffee-talents.mjs` (tree cloning — new template entries), `scripts/game-skill-library.js` |
| C5 | **Talents page parity**: the wiki and `talents.html` must show the same 3rd-job trees — the Phase 1 fix (pass `settings.treeLayout`, apply `jobSkills`) applies here too. **Risk R1 (again):** `client/build/talents-C3qgea03.js` is pre-built and **never regenerated** by `prepare-client.py` — any change to `coffeeApplyJob`/jobSkills logic must be **hand-patched again in the minified file**, with no test asserting it. This is the most fragile touch-point in Phase 3, and the language cleanup (§7) makes it worse (every `d()` call in that file changes). |
| C6 | **New skills end-to-end**: entries in `admin/skill-library.json` (or a `skillLibrary` patch via `patches/000N_*.py`); flows through `environment.read()` → `GET /api/environment` → `coffeeRefresh()` → `coffeeConfigure()` → `applySkillLibrary()`; bind to talent nodes via `skillSlots`/`treeLayout`; talents page picks them up via `coffeeApplyJob()` (hand-patch, R1). Skill effects via `coffeeLoadSkillEffects` (`def.fx`: `str_*` → `re.str(fx)`; `fx_*` → `re.loadSheets`) | `admin/skill-library.json`, `scripts/game-skill-library.js`, `client/build/coffee-skill-library.mjs` |
| C7 | **Wiki**: Bibliotecario → new `三轉指南` page (progression diagram + kept/changed + gates); job-detail pages get the `三轉` rank tab; stage wiki entry for Splendide | `scripts/wiki-30.js` (pattern) |
| C8 | **Function-selection screen**: new `Phase 3` tab in the `/config` admin panel (code-gated 1234, same as `/config`), titled `Phase 3 功能選擇` — toggle rows per §12; toggling 3rd-job advancement OFF hides the NPC; toggling a job wave OFF hides its cards; toggling a T5 map OFF hides its card. Changes apply on close; recorded in the roadmap tracker, not in player saves | `scripts/config_panel.py`, `client/config-panel.js` |
| C9 | **Language cleanup (§7)**: `d()` 5-arg → 2-arg across `reference/main.js`, `reference/shared.js`, appended scripts, wiki, news templates; HTML shell Spanish → zh-TW; delete es/pt/ja literals. Full-suite re-run + live browser check for the first-frame flash and missing-string fallbacks | `scripts/prepare-client.py`, `reference/*`, `client/build/talents-C3qgea03.js` (hand-patch, R1), `scripts/wiki-30.js` |

### 11.1 Risks (Phase 2 R1–R9 carry over; new risks below)

- **R1 — Talents bundle is hand-patched, not built.** See C5. Worse in Phase 3 because the language cleanup touches the same file.
- **R2 — Minified `reference/main.js` / `reference/shared.js` are the edit surface.** Every client change goes through `patch_once` string-matching against minified code.
- **R3 — Job Lv cap and Base Lv cap live in the minified soul bundle** (`Oa` table, `Zr` EXP curve, `kh` max level). Phase 2 solved the Job cap for trans; Phase 3 needs the Base cap to 150 (§9.2). Base EXP is a formula `NQ(t)=round(30·t²·1.07^t)` in `reference/shared.js`, not a table — the cap `RQ` 99→150 is one constant. **Spike first.**
- **R4 — `rank===2` / `rank>=2` checks.** Phase 2 extended the rank model to 3 deliberately; rank 4 needs the same deliberate extension (`scripts/damage-training.js`, `scripts/native-api.js`, `coffee-talents.mjs` templates).
- **R5 — Tier 4 is treated as max in several places.** Same grep as Phase 2 (`tier:4` / `t4` / `itemTier()>=…`) before assuming T5 inherits T4 behaviour (jewel sockets, emerald drops, Relic quality floor). Gear `tier` validation must extend to 5.
- **R6 — Save-schema migration risk.** No versioned schema migration for `characters.v1` beyond `localro.migrations` backup rows. New fields must be allow-listed or saves break.
- **R7 — `protect_allocations()` vs the 3rd-job transition.** Talents are *kept* this time (superset), so the wipe risk does not apply — but any talent-point *grant* (+50, §2.3) must go through the server op, not a plain save PUT, or `validate_projection()` will reject it.
- **R8 — Settings validation is allow-list-shaped.** Unknown keys in `skillLibrary`/`jobSkills` pass silently — a typo'd 3rd-job setting fails silently rather than loudly.
- **R9 — Free-tier / expiry caveats (unchanged):** Render Postgres `coffee-db` expires **2027-01-05**; the login gate is a casual `1234` plaintext gate; `/config` uses the same code. A 3rd-job endpoint must not become a new unauthenticated mutation path — new `op` values are allow-listed in `standalone.py`, so add the op there deliberately.
- **R10 — Base-cap EXP curve retune.** Base EXP is a formula (`NQ(t)=round(30·t²·1.07^t)`, `reference/shared.js`), not a table — the cap `RQ` 99→150 is one constant, but the 100+ curve must be retuned — decided 2026-12-10 (Q11, option B): linear 25M + 1M×(t−99) for t≥99; 99→150 total 2.55B. On the old curve Base 100+ was unreachable: 99→100 cost 238,443,581 EXP. A wrong curve breaks levelling for all jobs, not just 3rd jobs. The spike must verify the curve against the current 1–99 total (2,511,358,114) and T5 per-run EXP against the ~5–7× Niflheim target before shipping.
- **R11 — Mounts (mechanics).** Dragon / gryphon / warg movement speed + Madogear suit rules are in scope (decided 2026-12-10, Q6). Movement speed changes stage clear times (balance impact on T5); Madogear suit rules change combat/healing rules (priests cannot heal inside; catalysts). Exact values at implementation.
- **R12 — 3rd-job-only gear restrictions.** Items flagged 3rd-job-only must be enforced server-side (equip validation), not just hidden client-side — otherwise a 2nd-job character can equip them via a crafted save PUT.
- **R13 — Reproduce (Shadow Chaser).** Copying arbitrary 3rd-class skills needs a skill-copying runtime the engine does not have (§3.3). **Decided 2026-12-10 (Q8): curated list.**
- **R14 — Language-cleanup diff size.** Hundreds of `d()` call sites change at once; a missed site breaks at runtime. Mitigation: a grep-based audit (`d\(` call sites) + the full test suite + the live browser check.

---

## 12. UI/UX summary + function selection

### 12.1 Visual language (from the live game — reuse exactly)

- **Colours** (`client/build/main-hOcO6pzu.css` `:root`): `--ro-blue-1 #6f8fd8`, `--ro-blue-2 #3a5bb4`, `--ro-blue-3 #24418e`, `--ro-panel #f6f8fd`, `--ro-line #d3dbef`, `--ro-border #6b7ba8`, `--ro-text #24304f`, `--ro-muted #6c7896`; title gradient `--ro-title`; quality colours incl. Relic `#E0394F` displayed as **神話**. **Transcendent accent: gold `#f08a20` + pale gold `#fff6e0`** (Phase 2). **3rd-job accent (proposed): keep the gold family** — 3rd jobs are the continuation of the trans line, not a new colour story; distinguish with the `✦ 三轉` badge and a darker header treatment on 3rd-job screens, not a new hue. Locked content: `opacity:.45`, `filter:grayscale(.6)` (the exact `.ro-btn:disabled` treatment).
- **Window chrome (`.ro-window`):** gradient body, 1px `#6b7ba8` border, 12px radius, blue-gradient title bar with a small white rotated-square diamond (◆) before the text. Every Phase 3 window keeps the diamond.
- **Buttons (`.ro-btn`):** gradient, 800-weight; `.primary` blue gradient with white text; footer pattern: cancel plain left, confirm `.primary` right, `<span class="spacer">` between.
- **Primitives to reuse:** NPC dialog `qe(title, html, buttons)`; confirm `ga(title, html, confirmLabel, onConfirm)` — every destructive/irreversible action (the 3rd-job change itself) goes through `ga()`; job-picker card modal `ml()` (trans job picker shape, badge becomes `三轉`); overlay `.overlay` closed by Esc.
- **i18n (after §7):** `d(zh-TW, en)` — 2 positional args, zh-TW first, default zh-TW. All new copy supplies both. In-game selector offers only zh-TW + English. New `.ro-title` strings follow the existing convention (zh-TW body), unless the user asks to localise titles. The login gate stays fully zh-TW.

### 12.2 Function selection (scope picker)

A **config/admin-style screen, not a player-facing game screen** — a new `Phase 3` tab inside the existing `/config` panel (code-gated 1234), titled `Phase 3 功能選擇`. One row per function: `[toggle] 名稱 — 一行說明 [建議：開/關]`.

| # | Function | One-line description | Default |
|---|---|---|---|
| 1 | 三轉系統 | 達到 Base 99 / Job 70 嘅轉生職業，可找三轉導師轉職為三轉職業。 | **開** |
| 2 | 三轉職業 — 3-1（7 職） | 盧恩騎士、皇家禁衛隊、咒術士、遊俠、大主教、十字斬首者、機械工匠。 | **開** |
| 3 | 三轉職業 — 3-2（6 職） | 修羅、妖術師、魅影追蹤者、基因學者、宮廷樂師、浪姬舞者。 | **關**（v3.1 決定分波；v3.2 開） |
| 4 | 三轉職業 — 忍者／神槍手 | 陽炎／朧、反抗軍（2011/2013，後於三轉，正史 — Q2）。 | **開**（破例提早出，標明 anachronism — Q2 決定 2026-12-10） |
| 5 | 三轉職業 — 跆拳／初心者系 | 星帝／靈魂收割者、超級初心者（後期追加，正史 — §0.5）。 | **關** |
| 6 | 第 5 階關卡 — 斯普倫迪德 | Lv 71–100 新巔峰關卡（拉菲尼族）。 | **開** |
| 7 | 第 5 階關卡 — 馬努克 | Lv 71–100 備選關卡（沙法族）。 | **關** |
| 8 | 第 5 階關卡 — 艾爾狄卡斯／斯卡拉巴洞窟 | Lv 101–150 備選關卡（13.3）。 | **關** |
| 9 | 第 5 階關卡 — 深淵湖 | Lv 61–70 備選關卡（龍族，Phase 2 保留）。 | **關** |
| 10 | 三轉技能特效 | 以 GRF 原始 .str / .wav 呈現三轉技能（v2.3 模式）。 | **開** |
| 11 | T5 裝備階級 | 第 5 階裝備、寶石孔與翡翠適用範圍擴充。 | **開** |
| 12 | 新首領卡片 | T5 首領的新卡片與掉落。 | **開** |
| 13 | 新寵物蛋 | T5 首領的新寵物蛋。 | **開** |
| 14 | 新 NPC — 三轉導師 | Prontera Plaza 轉職 NPC（§6）。 | **開** |
| 15 | 語言清理 | 完全移除中英以外嘅語言支援，預設中文（§7）。 | **開** |
| 16 | 無盡之塔擴充 | 超過 100 層的新里程碑與染料。 | **關** |
| 17 | MVP 競技場擴充 | 新首領組合與季節賞金。 | **關** |

Why 16/17 default OFF: roadmap §6.2 places Tower-beyond-F100 and Arena rotations in **Phase 4**. Why 7/8/9 OFF: one T5 map is the Phase 3 scope. Why 4/5 OFF: Kagerou/Oboro + Rebellion and Star Emperor/Hyper Novice are later-era additions (Q2).

---

## 13. Testing / verification plan

| Area | Check |
|---|---|
| Unit (new) | `scripts/test-thirdjob.py` — eligibility matrix, keeps assertions, rev bumps, validator acceptance (§10 S6) |
| Existing suites | `prepare-client.py`, `test-speed-drop-rates.mjs`, `test-gear-affixes.mjs`, `test-build-interactions.mjs`, `test-asset-mirror.py`, `test-storage.py`, `test-rebirth.py` — all must still pass |
| Skill effects | `scripts/render-str.py` PNG contact sheets for every new `.str` (same as v2.3); new STR textures checked for the near-black-box issue (threshold-40 handling in `convert-grf-str.py`) |
| Language | grep audit of `d(` call sites (no 5-arg calls left, no es/pt/ja literals); live browser check: no Spanish first-frame flash, no missing-string fallbacks, selector zh-TW + English only |
| HTTP smoke | `thirdjob` op checks (401 guest, 409 double-advance, 200 happy path on the test DB); Base-cap smoke (a 3rd-job character gains EXP past 99) |
| Live curl | After deploy approval: `/api/health` OK, advancement NPC + 3rd-job select in the main bundle, T5 stage in the stage list, talents page shows the `三轉` tab |
| In-game (user) | Advance a 99/70 transcendent character end-to-end; 3rd-job state; T5 run at the chosen GS gate; 3rd-job skill effects vs originals (esp. Dragon Breath, Tetra Vortex, Arrow Storm, Arm Cannon); Tower/Arena gating for non-3rd jobs |

---

## 14. Rollout

1. User approves this design + answers the open decisions (§15) + approves the function selection (§12.2).
2. **Base-cap spike first (§9.2)** — set `RQ` 99→150 and apply the 100+ curve (option B: linear 25M + 1M×(t−99) for t≥99), verify the curve, then start the job implementation.
3. Branch `phase-3-implementation` off `rename-myragnarok`. Implement in the order: base-cap spike → 3rd-job op → advancement NPC → job select → skill trees → T5 stage → effects → gear/cards/pets → language cleanup (last — decided 2026-12-10, Q12: new strings are written 2-way from the start, and the cleanup of old strings happens at the end).
4. `prepare-client.py` + test suites + new `scripts/test-thirdjob.py`. Commit on the branch. **Do not push or deploy without explicit user approval** (push auto-deploys on Render).
5. Update the myRagnarok Roadmap space: mark Phase 3 items in progress/done as they land; correct the roadmap's Episode 13 dating and "12 third jobs" figure (§0).
6. User in-game verification (§13) before calling Phase 3 done.

---

## 15. OPEN DECISIONS (user must decide — do not guess)

| # | Question | Options / recommendation |
|---|---|---|
| Q1 | **Waves:** v3.1 ships all 13 third classes at once, or the 3-1 wave (7 jobs) in v3.1 and the 3-2 wave (6 jobs) in v3.2? | **Decided 2026-12-10: waves — v3.1 ships 3-1 (7 jobs: Rune Knight, Royal Guard, Warlock, Ranger, Arch Bishop, Guillotine Cross, Mechanic), v3.2 ships 3-2 (6 jobs: Sura, Sorcerer, Shadow Chaser, Geneticist, Maestro, Wanderer).** |
| Q2 | **Kagerou/Oboro + Rebellion in Phase 3?** They are 2011/2013, post-3rd-job — including them is a deliberate anachronism. Expanded lines otherwise have no progression in Phase 3. | **Decided 2026-12-10: include, labelled as a deliberate anachronism (2–4 years early).** Wave: v3.1 (recommended — closes the gap in the same release as the 3-1 wave; user can flip to v3.2). Gate: Base 99 / Job 70 per official RO (needs the Job-cap note in §4: ninja_master/gunslinger_master cap at Job 50 today). |
| Q3 | **Gate:** transcendent + Base 99 / Job 70 (hard gate, recommended) or Base 99 / Job 50 with a warning that Job 51–70 skill points are forfeited? | **Decided 2026-12-10: 99/70 hard gate — level Job to 70, then change.** The +20 skill points from trans Job 70 are permanent; a warning dialog is weaker than a gate, and the forfeiture cannot be undone. |
| Q4 | **Talents on advancement:** kept (superset, recommended) or wiped and re-granted? | **Decided 2026-12-10: kept** — the 3rd-job tree is the trans tree + new skills (superset); wiping would force players to rebuild a tree they already earned. |
| Q5 | **Skill slots:** trans has 6; 3rd jobs keep 6 or +1 = 7? | **Decided 2026-12-10: +1 = 7 slots.** The skillbar layout changes; Training Room parity — Training Room 2.0 offers 7 slots too. |
| Q6 | **Mounts:** visual only in v3.1 (recommended) or mount mechanics (movement speed, Madogear suit rules)? | **Decided 2026-12-10: mount mechanics included** — movement speed for dragon/gryphon/warg mounts + Madogear suit rules (no healing inside the suit, catalyst consumption). Exact values at implementation. |
| Q7 | **Skill-point budget:** +50 from the 3rd-job Job cap 50 (extrapolating the trans +1/job-level rule, recommended) or a different number? Note RO's new skills alone cost 100–116 points per job (RK 100, WL 116) — the budget must cover the new trees or they cannot be filled. | **Decided 2026-12-10: +50, then tune** — if +50 cannot fill the new trees, the cap or the per-level rate must rise at implementation. |
| Q8 | **Deferred mechanics:** Reproduce (curated list vs defer), Banding (self-buff vs party-link vs defer), Homunculus S (defer, recommended), Elementals/Warg as visuals (recommended)? | **Decided 2026-12-10: Reproduce as a curated list; Banding as a self-buff in v3.1; Homunculus S deferred; Elementals/Warg as visuals.** |
| Q9 | **T5 GS gate:** 640 (recommended — reachable with full T4 gear, T5 gear raises the ceiling), 600 (same as Niflheim), or 3rd job + Niflheim clear with a soft GS gate? | **Decided 2026-12-10: 640** — reachable with full T4 gear; T5 gear raises the ceiling for later T5 stages. |
| Q10 | **New NPC:** placement Prontera Plaza next to the Valkyrie (recommended) and name **三轉導師** (recommended, §6) — or the Valkyrie grants 3rd jobs too (no new NPC), or per-job quest NPCs (most RO-authentic, 13× the work)? | **Decided 2026-12-10: Plaza next to the Valkyrie, named 三轉導師.** |
| Q11 | **Base-cap spike fallback:** if `Zr` cannot extend cleanly to 150, ship 3rd jobs with Base cap 99 + a flat +50 skill-point grant and T5 gated on 3rd job + GS only — or hold Phase 3 until the spike lands? | **Decided 2026-12-10: retune the 100+ curve — option B** (linear 25M + 1M/level for t≥99; 99→100 = 25M ≈ 11 Niflheim runs, 149→150 = 75M, 99→150 total 2.55B ≈ 1.02× the 1→99 total). T5 per-run target ~5–7× Niflheim, to be verified by the spike. Caveat: Niflheim ~2.3M/run is a nominal model, not a measured in-game yield. Verified: the cap is one constant (RQ 99→150) but the curve is the problem — on the old curve 99→100 cost 238,443,581 EXP (~104 Niflheim runs) and 99→150 cost ~198.7B EXP (79× the 1→99 grind); even +1%/level after 99 still totals ~15.8B (6.3×), so the curve had to be cut/reset at 99, not just flattened. |
| Q12 | **Language cleanup order:** last (so new 3rd-job strings are written 2-way from the start) or first (so the diff is isolated from the job work)? | **Decided 2026-12-10: last** — new 3rd-job strings are written 2-way (zh-TW, en) from the start, and the cleanup of the old strings happens at the end. |
| Q13 | **Version:** Phase 3 ships as v3.1 (user-decided 2026-12-10). If Q1 decides waves, does the 3-2 wave ship as v3.2? | **Decided 2026-12-10 (Q1: waves): v3.1 = 3-1 wave, v3.2 = 3-2 wave.** Footer becomes v3.1 on the Phase 3 release. |
| Q14 | **T5 MVP for Splendide:** Nidhoggur's Shadow promoted to the Splendide stage boss (adaptation, labelled) or a Laphine field boss (unverified — stats must not be invented)? | **Decided 2026-12-10: Nidhoggur's Shadow** — the strongest verified boss name in the era; promoting it to the stage boss is an adaptation, labelled as such. Splendide field monsters verified Lv 80–113 (mostly above the T5 band top of 100) — mobLv sync or band rethink at implementation. |
| Q15 | **T5 gear ceiling:** full T5 gear raises max GS to ~800 (recommended target, tuning at implementation) or a different number? | **Decided 2026-12-10: ~800, tune later** — enough headroom for later T5 stages without trivialising the 640 gate. |

---

## 16. Sources

- **Official RO:** iRO Wiki Rune Knight / Warlock / Sorcerer / Ranger / Sura (`irowiki.org/wiki/RK`, `/WL`, `/Sorcerer`, `/Ranger`, `/Sura`); iRO Wiki Reproduce list; WarpPortal forums (levelling, transcendent 3rd class); Oasis RO Renewal summary; Taiwan 2010 announcement backup (`ronews.ginyuki.com/2010/09/22/post_2770.html` — 13 third classes, cap 150, stats 120, mounts, TW names); rAthena History of RO Emulation (kRO dates: Renewal 2009.06.17, 3-2 jobs 2009.10.14, Kagerou/Oboro 2011.11.02); Episode 13 guide (GladiusRO); Splendide / Manuk (Ep 13.2, Dec 17 2008); Episode 14 ranges (SovereignRO); cap progression (`ro.zethrone.com/expansions`); job trees / expanded classes (SovereignRO, MuhRO, DewataRO); Kagerou/Oboro (iRO official class page); Rebellion (SEA patch, Dec 21 2023 — regional release only); Star Gladiator/Soul Linker capped (Shining Moon wiki).
- **rAthena (GPL-3.0):** `db/re/skill_db.yml` (master, downloaded + verified 2026-12-10, 972,940 bytes) — all skill IDs and Aegis names in §3.2. EP 14.3 Part 2 commit (`github.com/rathena/rathena/commit/8a66d82`) — the researcher's source for the ID blocks, corrected in §0.3.
- **roBrowser / roBrowserLegacy (GPL-3.0):** `EffectTable.js` / `SkillEffect.js` — skill → effect bindings for §6 (to be consulted at implementation, same as v2.3/Phase 2).
- **Midgard Survivors (nearQ):** official site (`midgardsurvivors.com` — 11 classes, 20 maps, 24 MVPs); dev letter (`midgardsurvivors.com/vision/` — no dates, no 3rd jobs); patch notes v0.3.6/v0.3.6.1 (Dec 9, 2026 — Class Rules, no 3rd-job item); itch.io (stale counts); fan guide (`midgardsurvivorsguide.github.io` — Rebirth, maps by Danger, EX evolutions); fan hub (Megabonk — builds, equipment, endless tower). Local extraction (`~/workspace/midgard-survivors-rea/`) — graphics report only; no 3rd-job data found. Reference only; no assets extracted, no code copied.
- **Codebase (read-only audit, branch `phase-3-design`, HEAD `9bfab4b`):** `admin/talents.json`, `admin/skill-library.json`, `admin/rewards.json`, `scripts/environment.py`, `scripts/rebirth.py`, `scripts/gen-trans-skills.py`, `scripts/native-api.js`, `scripts/prepare-client.py`, `scripts/storage.py`, `scripts/party_loot.py`, `scripts/game-skill-library.js`, `scripts/damage-training.js`, `scripts/config_panel.py`, `standalone.py`, `standalone-schema.sql`, `client/rules.json`, `client/build/coffee-talents.mjs`, `client/build/coffee-skill-library.mjs`, `client/build/talents-C3qgea03.js`, `docs/plans/phase-2-design.md` (branch `phase-2-design`, `ad675ec`), `docs/plans/roadmap.md`.
- **Provenance:** `~/workspace/research_notes/original-grf-rathena-robrowser-provenanc-20261207-1655/report.md`; Midgard report `~/workspace/midgard-survivors-rea/report.md`; Phase 3 research `~/workspace/research_notes/ro-3rd-jobs-episode-13-20261210-0542/report.md` (read 2026-12-10; its inferred ID blocks corrected in §0.3 against master `skill_db.yml`).
- **Local assets (verified 2026-12-09):** `~/workspace/ro-original-assets/` — 42 MB, 50 `.str` + 80 `.wav` (after the trans extraction); `data.grf` kept permanently at `~/workspace/data.grf` (3,576,641,955 bytes, MD5-verified); 82 STR dirs shipped in `client/assets/str/`.
