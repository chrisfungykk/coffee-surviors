# myRagnarok — Development Roadmap (Post-2nd-Job)

- **Current version:** myRagnarok v2.3 (branch `rename-myragnarok`, live on Render)
- **Current stage:** 2nd jobs (14 rank-2 jobs + `ninja_master` / `gunslinger_master`), Tier 3 up to Glast Heim Lv 51–60, Endless Tower F100, MVP Arena, Trading v2, Training Room 2.0, accurate drops, loot beams, GRF original skill effects
- **Phase 1 status:** ✅ DONE — live 2026-12-09 (merge `c455866`). Next up is Phase 2 (Transcendent), not yet started.
- **Basis:** Official RO progression timeline (2nd job → Transcendent → 3rd job), Midgard Survivors (nearQ) as a survivors-like reference, and the original GRF / rAthena / roBrowser provenance research
- **Status:** Planning document only. No code, branch, or deploy is implied by this document. Each phase needs explicit approval before implementation.

---

## 1. Where we are

| Area | Live now |
|---|---|
| Jobs | 9 rank-1 (incl. taekwon / ninja / gunslinger) + 14 rank-2 + ninja_master / gunslinger_master |
| Stages | T1 prontera / sewer / sunken; T2 byalan / payon / payon_cave / prt_castle / louyang / deviling; T3 geffen / goblin_camp / goblin_throne / pyramid / glast_heim |
| Endgame | Endless Tower (F100 Royal Gold dye), MVP Arena (39 bosses, weekly bounty), boss pets (Osiris / Baphomet), secret pets |
| Systems | Trading v2 (ores), Training Room 2.0, accurate drops (server seed), loot beams, solo x1/x2/x3 (no drop penalty), Kafra Storage warehouse (capacity 200, account-wide) |
| Effects | GRF original STR/WAV for P0/P1/P2/P3 + continuation (31 black-box textures fixed, Lord of Vermilion 4000ms) |
| Hosting | Render free tier, public interim with casual 1234 gate; private-only access still the end goal |

Phase 1 is complete — live 2026-12-09 (see §3). The 3.0 leftovers are done, and the warehouse is live:

- "En desarrollo" dev tag removed from 2nd jobs in the talent calculator and in-game wiki.
- Talent calculator passes `settings.treeLayout` and applies per-job `jobSkills`, so the wiki matches in-game trees.
- Login gate localised to zh-TW ("請輸入通行碼…").
- **Warehouse / Kafra Storage — LIVE.** Storage API (`POST /api/storage/{list,deposit,withdraw}`, `localro.storage` table) and a Kafra Storage NPC in Prontera Plaza next to the presets Kafra. CORRECTION (verified 2026-12-09): gear/cards are **already account-wide** (`account.v1.inventory` / `account.v1.cards`, shared by every character; `characters.v1` stores no inventory), so the warehouse is **not** a cross-character transfer mechanism. It is a separate long-term vault (RO's Kafra Storage): a place to park gear/cards you are keeping but not carrying in the active inventory, so the active inventory stays clean and has headroom. Design: `docs/plans/phase-1-design.md`. Still awaiting the user's in-game verification (deposit/withdraw gear + cards, capacity count).

---

## 2. RO timeline — why Transcendent is next

Official Ragnarok Online, after 2nd jobs:

- **2nd jobs (2003–04)** — where myRagnarok is now.
- **Transcendent / Rebirth (2005, Episode 11)** — at Base Lv 99 / Job Lv 50 a character rebirths as High Novice, then advances again to a Transcendent 2nd job (High Wizard, Lord Knight, High Priest, Whitesmith, Sniper, etc.). Higher base HP, more skill points, a 5th skill slot, and access to harder content. This is the canonical next tier, not a new invention.
- **3rd jobs (2007–08, Episode 13)** — Rune Knight, Warlock, Ranger, Arch Bishop, Guillotine Cross, etc. New sprites, new skill trees, a bigger step than Transcendent.

Midgard Survivors (nearQ, Godot 4.7.2, Vulkan reference build) follows the same line: 9 classes, 15 2nd jobs + trans jobs, 19 maps, one MVP per map, Endless Tower. It confirms the Transcendent tier works in a survivors-like.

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

## 4. Phase 2 — Transcendent (Rebirth)

Goal: give maxed 2nd-job characters the RO-canonical next tier, and somewhere to use it.

### 4.1 Transcendent jobs

- **Rebirth:** a 2nd-job character at Base Lv 99 / Job Lv 50 can rebirth to High Novice, keeping account-level progress (Kafra Points, storage, dyes, pets), then advance to the matching Transcendent 2nd job.
- **Jobs:** Transcendent versions of the 14 rank-2 jobs (High Wizard, Lord Knight, Paladin, High Priest, Champion, Sniper, Clown/Gypsy, Creator, Stalker, etc.), plus transcendent paths for `ninja_master` / `gunslinger_master` (Kagerou / Oboro, Rebellion) if the RO timeline supports them.
- **Mechanics:** higher base HP, +1 skill slot, extended growth phase, Endless Tower access (rank 2 already grants it; transcendent keeps it).
- **Data source:** rAthena `skill_db.yml` / `job_db` for transcendent skill lists; roBrowser `SkillEffect.js` for skill → effect bindings.

### 4.2 Tier 4 stage (Lv 61–70)

- **New pinnacle stage** for Transcendent characters, following the T3 curve (T3 ends Glast Heim GS 460; T4 targets GS ~600+).
- **Map candidates (from RO):** Niflheim (undead/shadow) or Abyss Lake (dragon), or a deeper Glast Heim layer. Reuse shipped map assets where possible; new maps only if a shipped one fits.
- **Bosses:** use GRF-unusued MVPs/mini-bosses where they fit (e.g. `goblin_steamrider`, `gef_dragon_fly` are still unused), or the stage's RO-canonical MVP.
- **Rewards:** T4 gear tier, new boss cards, new pet eggs, T4 emerald/jewel eligibility (extend `boss.emerald.stages`).

### 4.3 Transcendent skill effects (GRF originals)

- Extend the v2.3 GRF original-effects work to Transcendent skills: map each new skill to its effect ID via roBrowser `EffectTable.js` / `SkillEffect.js`, extract the genuine `.str` / `.wav` from `data.grf` / `sdata.grf` where one exists, convert with `scripts/convert-grf-str.py` (near-black luminance-to-alpha handling), and vision-check with `scripts/render-str.py`.
- Skills with no original `.str` stay procedural (cylinders/textures/sound-only), as with Grand Cross / Blitz Beat / Asura Strike.

---

## 5. Phase 3 — 3rd jobs and more maps

Goal: the tier after Transcendent, plus a wider map roster.

### 5.1 3rd jobs

- **Jobs:** Rune Knight, Warlock, Ranger, Arch Bishop, Guillotine Cross, Royal Guard, Sorcerer, Minstrel/Wanderer, Sura, Genetic, Shadow Chaser, Mechanic.
- **Scope note:** 3rd jobs need new sprites, new skill trees, and new skill effects. Larger than Phase 2. Do after Transcendent is live and verified.

### 5.2 More maps / stages

- Midgard has 19 maps; myRagnarok has ~14 stages. Add RO areas in timeline order as T4/T5 content permits: Thor Volcano, New World (Splendide / Manuk), Niflheim / Abyss Lake (whichever Phase 2 did not use).
- Each new stage follows the established pattern: waves, mini-boss, MVP, GS gate, emerald eligibility, drop wiring for the new tier's weapons.

---

## 6. Phase 4 — Systems and endgame depth

Goal: social systems and repeatable endgame, reusing existing pillars (Party, Tower, Arena, Trading, Training Room, Pets, Dyes).

### 6.1 Guild system (lightweight)

- RO has Guilds and WoE. For a survivors-like, implement a lightweight guild: join/create, shared guild goals, guild chat in Prontera Plaza. Full WoE is out of scope unless explicitly requested.

### 6.2 Endgame depth

- Endless Tower beyond F100 (new milestones, new dyes via the Camilla 553/251 palette chain where applicable).
- MVP Arena rotations (new boss sets, seasonal bounties).
- New boss pets / dyes tied to Phase 2–3 MVPs.

---

## 7. Sources and provenance

- **Official RO Online (Gravity):** the source of GRF files (`data.grf`, `sdata.grf`), `.str` effects (`data\texture\effect\`), `.wav` sounds (`data\wav\effect\`), palettes (`data\palette\`). Obtained by downloading the official iRO client; extracted with GRF Editor; not redistributable — ship code only, users extract their own copy (roBrowser model). Full report: `~/workspace/research_notes/original-grf-rathena-robrowser-provenanc-20261207-1655/report.md`.
- **rAthena (GPL-3.0):** server emulator; monster / drop / pet / skill data lives in its own YAML/SQL databases (`db/re`, `db/pre-re`: `mob_db.yml`, `item_db.yml`, `pet_db.yml`, `skill_db.yml`), derived in part from official data and in part from the Divine-Pride API. The server does **not** read GRF files; GRF reading is client-side.
- **roBrowser / roBrowserLegacy (GPL-3.0, MrAntares):** web client; `EffectTable.js` maps effect IDs to `.str` / `.wav` / textures, `SkillEffect.js` maps skills to effect IDs. Ships no assets. Used as the reference for which skills have a genuine original `.str`.
- **Dyes:** Camilla/KamiShi "553/251 Old Dyes Palettes" on rAthena (file 2701, topic 75214, 2012-12-04): 553 = clothes dyes, 251 = hair dyes. Camilla is the updater, not the creator; original authors mixed/partly unknown (Amber Dragon, Skotlex, Sir Looney, Kowai).
- **Midgard Survivors (nearQ):** Godot 4.7.2 fan game, Vulkan APK the reference build (`com.pawgress.midgardsurvivors` v0.3.2, 948,119,349 bytes). Used as a visual and structural reference only — no assets are taken from it. Report: `~/workspace/midgard-survivors-rea/report.md`. Its performance techniques (DPR cap ≤2, FPS cap, adaptive quality, warmup, `webglcontextlost` handling) were **declined by the user** and are **not** on this roadmap.

---

## 8. Constraints

- **Free tier only.** No domain purchase, plan upgrade, or paid service without explicit approval.
- **Private access is the end goal.** The Render public site is an interim; the roadmap does not change that.
- **No deploy without explicit approval.** Each phase needs a design/plan first, then approval to implement, then approval to push/deploy.
- **RO-authentic adaptation, not literal copies.** Features follow RO's design and timeline; they are adapted to a survivors-like, not pasted from the reference game.
- **Vision verification.** New skill effects are vision-checked with `scripts/render-str.py` (PNG contact sheets) before deploy, the same as v2.3.

---

## 9. Tracking

Implementation status for each item is tracked in the myRagnarok Roadmap space (roadmap + implementation tracking). This document is the plan; the space is the live tracker.
