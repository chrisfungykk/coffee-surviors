# myRagnarok — Development Roadmap (Post-2nd-Job)

- **Current version:** myRagnarok v3.2 (branch `rename-myragnarok`, live on Render at `fc724cc`)
- **Current stage** · Phase 3 (3rd jobs, v3.1 + v3.2 waves) is live. Implemented on the user's local machine as `phase-3-thirdjob` (v3.1, `fa2b534`) and `phase-3-wave-two` (v3.2, `fc724cc`), verified by Muse (full test suite + local smoke), fast-forward merged and deployed 2026-12-12 ~16:16 HKT.
- **Phase 1 status:** ✅ DONE — live 2026-12-09 (merge `c455866`)
- **Phase 2 status:** ✅ DONE — live as v3.0 on 2026-12-10 (merge `3cde466`); T3/T4 EXP rebalance (`e4adf65`) and load-perf Cache-Control + sprite catalog (`9bfab4b`) deployed the same day
- **Phase 3 status:** ✅ DONE — live as v3.2 on 2026-12-12 (`fc724cc`); in-game verification of 三轉導師 / third-job flow / Splendide entry still pending
- **Phase 3 progress** · [Baseline](phase-3-baseline.md) · [EXP study](phase-3-exp-study.md) · [Mobile journeys and upgrade rehearsal](../reviews/phase-3-implementation.md) · [16 playable paths and 32 builds](../reviews/phase-3-roster.md)
- **Basis:** Official RO progression timeline (2nd job → Transcendent → 3rd job), Midgard Survivors (nearQ) as a survivors-like reference, and the original GRF / rAthena / roBrowser provenance research
- **Status:** Planning document. Each phase needs explicit approval before implementation, and separate approval before push/deploy.

---

## 1. Where we are

| Area | Live now |
|---|---|
| Jobs | 9 rank-1 (incl. taekwon / ninja / gunslinger) + 14 rank-2 + ninja_master / gunslinger_master + High Novice + 13 rank-3 Transcendent + 16 rank-4 third-job paths (13 third classes + Kagerou / Oboro / Rebellion; 55 jobs in the talent catalog) |
| Stages | T1 prontera / sewer / sunken; T2 byalan / payon / payon_cave / prt_castle / louyang / deviling; T3 geffen / goblin_camp / goblin_throne / pyramid / glast_heim; T4 niflheim (GS 600, trans-only) + shadow_duel trial; T5 splendide (GS 640, third-job) |
| Endgame | Endless Tower (F100 Royal Gold dye), MVP Arena (39 bosses, weekly bounty), boss pets (Osiris / Baphomet / Lord of Death), secret pets |
| Systems | Rebirth （轉生） with Shadow Duel trial + Valkyrie NPC, third-job advancement via 三轉導師 (trans + Base 99 / Job 70, Base cap 150, 7 skill slots, mounts), Trading v2 (ores), Training Room 2.0, accurate drops (server seed), loot beams, solo x1/x2/x3 (no drop penalty), Kafra Storage warehouse (capacity 200, account-wide), stage-band monster EXP sync (mobLv/mobExp), load perf (Cache-Control 1h + sprite catalog), mobile talent planning |
| Effects | GRF original STR/WAV for P0/P1/P2/P3 + continuation (31 black-box textures fixed, Lord of Vermilion 4000ms) + 62 Transcendent skills with GRF STR/WAV/fxtex |
| Hosting | Render free tier, public interim with casual 1234 gate; private-only access still the end goal. Free Postgres `coffee-db` expires 2027-01-05 — saves must move off before then |

Phase 1 went live on 2026-12-09 (see §3). Phase 2 went live as v3.0 on 2026-12-10 (see §4). Phase 3 went live as v3.2 on 2026-12-12 (see §5).

Still awaiting the user's in-game verification: warehouse deposit/withdraw + capacity count, 轉生 button + Valkyrie NPC, Shadow Duel and Niflheim end-to-end, trans skill effects, 三轉導師 + third-job advancement flow, Splendide entry and end-to-end, mobile journey on a physical phone.

---

## 2. RO timeline — where the tiers come from

Official Ragnarok Online, after 2nd jobs (dates corrected against sources during Phase 2/3 research):

- **2nd jobs (2003–04)** — shipped in myRagnarok as v2.x.
- **Transcendent / Rebirth (Episode 9, kRO 19 April 2004)** — at Base Lv 99 / Job Lv 50 a character rebirths as High Novice, then advances again to a Transcendent 2nd job (High Wizard, Lord Knight, High Priest, Whitesmith, Sniper, etc.). Higher base HP, more skill points (trans Job cap 70). Note: a "5th skill slot" is not an official RO concept; myRagnarok's slot increases (5→6 trans, 6→7 planned for 3rd jobs) are our own adaptation. Shipped in myRagnarok as v3.0.
- **Episode 13 maps (2008)** — Midgard Expedition Camp / Dimensional Gorge (13.1), Splendide / Manuk / Nidhoggur's Nest (13.2, 17 Dec 2008), El Dicastes / Scaraba Hole (13.3, 23 Dec 2009). Mora/Bifrost are Episode 14.1, not 13.
- **3rd jobs (Renewal, 2009)** — 13 third classes counting Maestro and Wanderer separately. 3-1 wave 17 June 2009: Rune Knight 盧恩騎士, Royal Guard 皇家禁衛隊, Warlock 咒術士, Ranger 遊俠, Arch Bishop 大主教, Guillotine Cross 十字斬首者, Mechanic 機械工匠. 3-2 wave 14 Oct 2009: Sura 修羅, Sorcerer 妖術師, Shadow Chaser 魅影追蹤者, Geneticist 基因學者, Maestro 宮廷樂師, Wanderer 浪姬舞者 (Taiwan names verified from the 2010 TW announcement). Advancement keeps Base Lv 99, resets Job to 1, keeps stats and all earlier skills (superset rule); caps were Base 150 / Job 50 at Renewal launch.
- **Expanded lines have no 3rd job** in the Episode 13 era: Ninja → Kagerou/Oboro 陽炎／朧 (kRO 2 Nov 2011) and Gunslinger → Rebellion 反抗軍 are later additions; Taekwon/Super Novice lines cap at 99/50 in this era.

Midgard Survivors (nearQ, Godot 4.7.2) was verified on 2026-12-10 to have **no 3rd jobs** — its ceiling is the transcendent job via Rebirth, with post-trans progression as a prestige climb (Rebirth 2–10, Danger/Hell, Endless Tower, MVP Rush, World Boss, Oath). Phase 3 therefore has no Midgard parallel and is built from RO canon plus myRagnarok's own systems. Midgard remains a visual/structural reference only; no assets are taken from it.

---

## 3. Phase 1 — Core systems (warehouse + 3.0 leftovers) — ✅ DONE, live 2026-12-09

**Status:** implemented on branch `phase-1-core-systems` (`e625a3b`), merged into `rename-myragnarok` as `c455866`, deployed live 2026-12-09 ~16:21 HKT and curl-verified (`/api/health` OK, `storage.css` 200, `coffeeStorage` in main bundle, `storage/list` returns 401 when unauthenticated, login gate zh-TW, "En desarrollo" 0 in main bundle). Roadmap Space updated the same day: all four Phase 1 items marked complete. Still awaiting the user's in-game verification of the warehouse (deposit/withdraw, capacity count).

Goal: fill the missing core system and the small 3.0 gaps first. Small, self-contained, high value for the current game.

### 3.1 Warehouse — Kafra Storage

- **Purpose:** RO's canonical long-term vault. A player deposits gear/cards they are keeping into the warehouse and withdraws them later. (Correction: gear/cards are already account-wide, so this is a separate vault for organisation/headroom, not cross-character transfer.)
- **Where it lives:**
  - New Kafra Storage NPC in Prontera Plaza (next to the existing "Kafra de presets" NPC; a separate NPC so presets and storage do not mix).
  - Server: new storage endpoints in `standalone.py` (deposit / withdraw / list), backed by a new `localro.storage` table (account-scoped, `FOR UPDATE` transactions, same pattern as trading's `commit_trade`).
  - Client: storage window (deposit from account inventory, withdraw to account inventory), following the trading UI's two-step confirm pattern.
- **Rules:**
  - Storage is account-wide, one warehouse per account.
  - Storable: unequipped non-starter gear, cards. Exclusions: starter weapons/shirts, currently equipped items, boss jewels/dust, festival gacha balls/incense. (T3-jewelled gear can be stored: a jewel binds the item to the account, and the warehouse is account-wide.)
  - Capacity: start at a generous fixed cap (e.g. 200 slots), tunable via `/config`.
  - Ores/materials stay account-wide as they are today (`account.v1.materials`); the warehouse is for gear/cards.
- **System fit:** uses the existing account save revision pattern (`Kt(se.id).rev`) so a deposit/withdraw cannot desync the next `PUT /api/save`; the client refreshes the save immediately after a storage transaction, as trading does on `tradeDone`.
- **Design:** `docs/plans/phase-1-design.md`.

### 3.2 3.0 leftovers

- Remove the "En desarrollo" / dev tag from 2nd jobs in the talent calculator.
- Pass `settings.treeLayout` (6th arg) and apply `jobSkills` in the talent calculator.
- Localise the login gate to zh-TW.

---

## 4. Phase 2 — Transcendent (Rebirth) — ✅ DONE, live as v3.0 on 2026-12-10

**Status:** design `docs/plans/phase-2-design.md` (branch `phase-2-design`, `ad675ec`); implemented by Muse directly on branch `phase-2-implementation`, fast-forward merged into `rename-myragnarok` (`3cde466`) and deployed live 2026-12-10 ~01:24 HKT. Live-verified: `/api/health` 200, footer `myRagnarok v3.0`, `/api/environment` carries `phase2`, `/config` 轉生 tab shows 12/17 functions ON. The in-game 轉生 button and Valkyrie NPC were not directly seen (needs login) and still await the user's in-game check.

What shipped:

- **Rebirth （轉生）:** Base 99 / Job 50 + Shadow Duel （影子對決） trial → High Novice Lv1/Job1, immediate trans-job pick, no rebirth cost. Account progress, inventory, cards, Kafra storage, stage clears and MVP records are kept. Valkyrie NPC in Prontera Plaza; dark blue-black/gold rebirth flow with the original Lord of Vermilion STR cinematic.
- **13 Transcendent jobs** (rank 3): lord_knight 騎士領主， paladin 聖殿十字軍， high_wizard 超魔導師， professor 智者， sniper 神射手， clown 搞笑藝人， gypsy 冷豔舞姬， whitesmith 神工匠， creator 創造者， high_priest 神官， champion 武術宗師， assassin_cross 十字刺客， stalker 神行太保. No trans form for ninja/gunslinger, matching official RO.
- **Bonuses:** HP +25%, Job cap 70 (+20 skill points), skill slots 5→6, per-job damage multiplier `1.2 × dmg_more` (tuning values pending user review). SP +25% and +1 passive slot were **not** implemented (no SP resource; passives share slots) and the claims were removed from news/UI.
- **Tier 4 stage:** Niflheim 尼芙菲姆 (Lv 61–70, GS 600, trans-only, unlocked after Glast Heim), MVP Lord of Death 亡靈君主； T4 gear tier, boss card 亡靈君主卡片， new pet eggs, emerald eligibility extended. Abyss Lake (GS 620) and Glast Heim Depths (GS 640) were designed but left OFF.
- **62 Transcendent skills** generated from rAthena data, with GRF original STR/WAV/fxtex where they exist; later-wave skill IDs 475–491 shipped labelled as such.
- **Function selection:** `/config` Phase 2 tab, 12/17 ON by user decision (rebirth, 6 trans lines, Niflheim, trans effects, T4 gear, boss card, pet eggs). OFF: ninja/gunslinger trans line, Abyss Lake, Glast Heim Depths, Tower beyond F100, Arena extensions. Off-state enforcement is incomplete for `transSkills` / `t4Gear` / `bossCards` / `petEggs` (stored but not fully enforced).

Follow-up fixes deployed 2026-12-10:

- **T3/T4 EXP rebalance** (`e4adf65`): stage-band monster sync (`mobLv`/`mobExp` — pyramid 50/8, glast_heim 60/17, niflheim 70/50), bosses/minis exempt from the level-gap factor. Kill EXP = `exp × charExp × eb(playerLv, monsterLv)`, `eb = max(0.01, 0.5^diff)`; total Lv1→99 = 2,511,358,114.
- **Load perf** (`9bfab4b`): `/assets/*` and `/build/*` send `Cache-Control: public, max-age=3600`; sprite catalog (~1 MB, 255 sprites) fetched once instead of 255 per-sprite JSONs. Repeat load inside the cache window measured under 1 minute vs ~2 minutes cold. Icons are not atlased (remains the big first-load lever).

Known gaps: placeholder art (Lord of Death / Shadow Mirror sprites, Niflheim map image, Valkyrie NPC), Shadow Duel boss is a generic `shadow_mirror` not a class mirror, trans skill descriptions zh-TW only, Tower WebSocket gate unverified, several in-game verifications pending (see §1).

---

## 5. Phase 3 — 3rd jobs and more maps — ✅ DONE, live as v3.2 on 2026-12-12

The [implementation plan](phase-3-implementation-plan.md) shipped in two waves. v3.1 at `fa2b534` introduces ten third-job paths, the seventh automatic skill, the mentor, and Splendide. v3.2 at `fc724cc` adds six paths and keeps existing opt-outs. Both waves were implemented on the user's local machine, then verified by Muse before deploy (phase3 + regression + gameplay/build test suites all PASS, local smoke test, gate/noindex intact, no DB schema change) and fast-forward merged into `rename-myragnarok`, deployed live 2026-12-12 ~16:16 HKT. Live-verified: `/api/health` `gameVersion: "3.2"`, homepage 200 with noindex, live bundle carries third-job markers and footer `myRagnarok v3.2`. Physical-device performance, first-time player feedback and the in-game third-job journey remain outstanding player checks.

Decisions (2026-12-10):

- **Q1 waves:** v3.1 ships the 3-1 wave (Rune Knight, Royal Guard, Warlock, Ranger, Arch Bishop, Guillotine Cross, Mechanic); v3.2 ships the 3-2 wave (Sura, Sorcerer, Shadow Chaser, Geneticist, Maestro, Wanderer).
- **Q2 expanded lines** · Kagerou/Oboro 陽炎／朧 and Rebellion 反抗軍 join v3.1 as deliberate early arrivals. Ninja Master and Gunslinger Master can reach Job 70 in Glast Heim.
- **Q3 advancement gate:** transcendent job + Base 99 / Job 70 hard gate (the +20 skill points from trans Job 70 are permanent; a warning dialog is weaker than a gate).
- **Q4 talents kept:** 3rd-job tree = trans tree + new skills (superset), not wiped like rebirth.
- **Q5 skill slots:** 7 for 3rd jobs (6 → 7); Training Room 2.0 offers 7 too.
- **Q6 mount mechanics** · Dragon, gryphon and warg affect speed. Madogear blocks incoming priest healing. Repairs and consumables still work. The mobile control swaps the body in place, with a short cooldown.
- **Q7 skill points:** +50, tune later. (Original RO: 180 points at rebirth, 230 by 3rd-job Job 50, and maxing all new skills costs 100–116, so trade-offs are forced; myRagnarok's compressed trans pool is tighter.)
- **Q8 deferred mechanics:** Reproduce as a curated copyable-skill list (monsters never cast player skills, so the original copy trigger can never fire — curated is the only functional form); Banding as a self-buff in v3.1; Homunculus S deferred; Elementals/Warg as visuals + buff aura.
- **Q9 Tier 5 GS gate:** 640 for the first T5 stage (reachable with full T4 gear), plus 3rd job and Niflheim cleared.
- **Q10 NPC:** 三轉導師 in Prontera Plaza next to the Valkyrie (a myRagnarok adaptation — official RO has per-job quest NPCs, no single 3rd-job NPC).
- **Q11 Base cap / EXP curve:** cap rises to 150; above 99 the curve is retuned linear — level t→t+1 costs `25,000,000 + 1,000,000×(t−99)` EXP (99→100 = 25M, 99→150 total 2.55B ≈ 1.02× the 1→99 total). The old formula `NQ(t)=round(30·t²·1.07^t)` would have cost 198.7B for 99→150. T5 per-run EXP target ~5–7× Niflheim, to be verified by the spike. (Niflheim ~2.3M/run is a nominal spawn-model estimate, not measured in-game.)
- **Q12 language cleanup last:** new 3rd-job strings written 2-way (zh-TW, en) from the start; complete removal of hidden es/pt/ja support at the end (`d()` 5-arg → 2-arg, HTML shell Spanish → zh-TW, default Chinese everywhere, Taiwan-original naming). The pre-built talents bundle must be hand-patched.
- **Q13 versioning:** resolved by Q1 — v3.1 = 3-1 wave, v3.2 = 3-2 wave.
- **Q14 T5 stage/MVP:** Splendide (Lv 71–100 design band) with Nidhoggur's Shadow promoted to stage MVP, labelled as an adaptation (Splendide has no canonical MVP; field monsters are Lv 80–113, so mobLv sync or a band rethink is needed). Manuk, El Dicastes/Scaraba Hole, Nidhoggur's Nest and Abyss Lake held as alternates/follow-ups.
- **Q15 T5 gear ceiling:** ~800 GS, tune later.

Rank 4 uses a 1.25 HP factor and 1.2 attack factor. The 三轉 talent tab and 17 Phase 3 settings are available. [Skill definitions](../../admin/third-skills.json) list each job's five active skills, Aegis IDs, maximum ranks and combat parameters.

---

## 6. Phase 4 — Systems and endgame depth — not started

Goal: social systems and repeatable endgame, reusing existing pillars (Party, Tower, Arena, Trading, Training Room, Pets, Dyes). No design or implementation approval yet.

### 6.1 Guild system (lightweight)

- RO has Guilds and WoE. For a survivors-like, implement a lightweight guild: join/create, shared guild goals, guild chat in Prontera Plaza. Full WoE is out of scope unless explicitly requested.

### 6.2 Endgame depth

- Endless Tower beyond F100 (new milestones, new dyes via the Camilla 553/251 palette chain where applicable).
- MVP Arena rotations (new boss sets, seasonal bounties).
- New boss pets / dyes tied to Phase 2–3 MVPs.

---

## 7. Sources and provenance

- **Official RO Online (Gravity):** the source of GRF files (`data.grf`, `sdata.grf`), `.str` effects (`data\texture\effect\`), `.wav` sounds (`data\wav\effect\`), palettes (`data\palette\`). Obtained by downloading the official iRO client; extracted with GRF Editor; not redistributable — ship code only, users extract their own copy (roBrowser model). Full report: `~/workspace/research_notes/original-grf-rathena-robrowser-provenanc-20261207-1655/report.md`. Local `data.grf` is kept long-term as extraction input only, never shipped.
- **rAthena (GPL-3.0):** server emulator; monster / drop / pet / skill data lives in its own YAML/SQL databases (`db/re`, `db/pre-re`: `mob_db.yml`, `item_db.yml`, `pet_db.yml`, `skill_db.yml`), derived in part from official data and in part from the Divine-Pride API. The server does **not** read GRF files; GRF reading is client-side.
- **roBrowser / roBrowserLegacy (GPL-3.0, MrAntares):** web client; `EffectTable.js` maps effect IDs to `.str` / `.wav` / textures, `SkillEffect.js` maps skills to effect IDs. Ships no assets. Used as the reference for which skills have a genuine original `.str`.
- **Dyes:** Camilla/KamiShi "553/251 Old Dyes Palettes" on rAthena (file 2701, topic 75214, 2012-12-04): 553 = clothes dyes, 251 = hair dyes. Camilla is the updater, not the creator; original authors mixed/partly unknown (Amber Dragon, Skotlex, Sir Looney, Kowai).
- **Midgard Survivors (nearQ):** Godot 4.7.2 fan game, Vulkan APK the reference build (`com.pawgress.midgardsurvivors` v0.3.2, 948,119,349 bytes). Used as a visual and structural reference only — no assets are taken from it. Report: `~/workspace/midgard-survivors-rea/report.md`. Its performance techniques (DPR cap ≤2, FPS cap, adaptive quality, warmup, `webglcontextlost` handling) were **declined by the user** and are **not** on this roadmap. Verified 2026-12-10: no 3rd jobs; post-trans is a prestige climb.
- **Phase 3 research (2026-12-10):** official RO 3rd jobs / Episode 13 + Midgard post-transcendent, report at `~/workspace/research_notes/ro-3rd-jobs-episode-13-20261210-0542/report.md`. Taiwan 3rd-job names verified from the 2010 TW announcement; rAthena skill IDs re-verified against master `skill_db.yml`.

---

## 8. Constraints

- **Free tier only.** No domain purchase, plan upgrade, or paid service without explicit approval.
- **Private access is the end goal.** The Render public site is an interim; the roadmap does not change that.
- **No deploy without explicit approval.** Each phase needs a design/plan first, then approval to implement, then approval to push/deploy.
- **RO-authentic adaptation, not literal copies.** Features follow RO's design and timeline; they are adapted to a survivors-like, not pasted from the reference game.
- **Language:** Chinese (zh-TW, Taiwan-original naming) + English only; default Chinese. Hidden es/pt/ja support to be completely removed in Phase 3 (Q12).
- **Vision verification.** New skill effects are vision-checked with `scripts/render-str.py` (PNG contact sheets) before deploy, the same as v2.3.

---

## 9. Tracking

The external myRagnarok Roadmap Space was synchronized on 2026-12-12 after the v3.2 deploy (Phase 3 items marked complete). The local [release record](../reviews/phase-3-implementation.md) describes the shipped waves and outstanding player checks.
