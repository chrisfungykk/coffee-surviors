# myRagnarok — Handover Notes (Phase 3 + Server/Deployment)

- **Written:** 2026-12-12
- **Branch:** `phase-3-design` (this file lives here; the live game is on `rename-myragnarok`)
- **Live game:** myRagnarok v3.0 — https://coffee-surviors.onrender.com
- **Purpose:** everything needed to pick up Phase 3 implementation and to operate the current server/deployment, without re-deriving it from chat history.

---

## 1. Repository and branches

| Item | Value |
|---|---|
| Fork (ours) | https://github.com/chrisfungykk/coffee-surviors (remote `fork`) |
| Upstream | https://github.com/hauserJr/coffee-surviors (remote `origin`, Coffee RO) |
| GitHub account | `chrisfungykk`; git identity `chrisfungykk <chrisfungykk@gmail.com>`; `gh` CLI logged in via device flow (HTTPS, scopes `gist`, `read:org`, `repo`). Token may be wiped on a full VM reset — verify with `gh auth status` before pushing. SSH push is not viable from the Muse VM. |
| **Live branch** | `rename-myragnarok` @ `9bfab4b` — Render auto-deploys from this branch. **Pushing here = deploying.** |
| Design branch | `phase-3-design` @ `43f4dfa` — Phase 3 design doc + roadmap sync + this handover. Docs only; pushing here does **not** deploy. |
| Design branch | `phase-2-design` @ `ad675ec` — Phase 2 design doc (`docs/plans/phase-2-design.md` exists only on that branch, not on live or phase-3 branches). |
| Default branch on GitHub | `master` (upstream mirror; not deployed, not used for development) |

Other branches on the fork (accurate-drops, loot-beams, login-gate, v2.3-*, etc.) are merged feature branches kept for history.

Key documents:

- `docs/plans/roadmap.md` — synced 2026-12-12 (on `phase-3-design`; the copy on the live branch is still the stale v2.3-era version until this branch merges)
- `docs/plans/phase-3-design.md` — Phase 3 design, all 15 decisions (Q1–Q15)
- `docs/plans/phase-1-design.md`, `docs/plans/3.0-design.md`, `docs/plans/v2.3-skill-effects-review.md` — earlier phases
- Roadmap tracker space: **myRagnarok Roadmap** (Muse space `myragnarok-roadmap`) — 7/11 done at last sync

---

## 2. Current server / deployment setup

### 2.1 Render (live hosting)

Account: `chrisfungykk@gmail.com` (Google login). Free tier only — never buy a domain, upgrade a plan, or incur costs without explicit approval. (The user personally added a card once for Render identity verification, US$1 temporary authorisation only.)

| Service | Details |
|---|---|
| Web service | `coffee-surviors` (`srv-dcaif1p7lnhs73blooo0`), Native Python 3, Singapore, Free (0.1 CPU / 512 MB), branch `rename-myragnarok`, Auto-Deploy **on**, PR Previews off |
| Build command | `pip install -r requirements.txt && python scripts/prepare-client.py &&` Node 22 binary unpack |
| Start command | `export PATH=$PWD/node/bin:$PATH && python standalone.py` |
| Env vars | `DATABASE_URL`, `PORT=8786`, `PYTHON_VERSION=3.12.0` |
| Postgres | `coffee-db` (`dpg-dcai7pojo6nc73bfrlh0-a`), PostgreSQL 18, Singapore, Free 1 GB |
| Public URL | https://coffee-surviors.onrender.com |

**Critical deadline: free Postgres `coffee-db` expires 2027-01-05.** Player saves live there and must be moved off before then. A reminder cron (`postgres-expiry-reminder`) fires 2026-12-22 ~09:56 HKT; it is reminder-only and must not change Render. A prepared (not executed, not approved) migration plan to Neon Free Singapore is in `docs/plans/coffee-db-migration-plan.md` — env-var swap only, no code change expected; Neon quotas unverified until signup, current DB usage unchecked.

Free-tier behaviour: the web service sleeps after ~15 min idle; first request wakes it in ~30–60 s. Cold game load is ~2 min; repeat load inside the 1-hour asset cache window measured under 1 minute.

Deploy procedure (established pattern):

1. Work on a feature branch; run tests (see §5).
2. Get explicit user approval to deploy.
3. Merge into `rename-myragnarok`, push to `fork` → Render auto-deploys.
4. Verify live: `GET /api/health` (200, reports PG version; `/health` and `/status` are 404), homepage 200 with title myRagnarok, main bundle contains expected markers, footer version. Verify the **main bundle**, not just small files — a past deploy broke the game via a backtick bug in news text that small-file checks missed.
5. Patch notes go in the in-game **最新消息** (news follows game language; no language tabs). The EXP-rebalance and load-perf deploys deliberately had no news entry.

### 2.2 Access / privacy state

- The site is **public** with only a casual client-side login gate (password `1234`, plaintext in `client/login-gate.js`, session key `ro_survivors_login_gate`). `noindex` meta in both index files; `client/robots.txt` disallows all. Static `talents.html` / `legal.html` / `credits.html` bypass the gate.
- **Private, login-gated access for the user only is the intended end state**; public Render is a temporary interim. Do not treat the public link as final.
- Cloudflare: account `chrisfungykk@gmail.com` (not `chrisfung0123@gmail.com` — that is the Muse Mail address), no zones/domains, named tunnel `coffee-surviors` (`15bfa0d0-b941-4903-8f60-e1804bcee2e9`) exists but inactive. The VM tunnel route is dead: UDP blocked for QUIC, edge-discovery DNS refused by the egress proxy. Do not buy a domain to revive it without approval.
- Test account `musetest` exists on the live site for Muse's testing (characters: Muse — Swordsman Lv1; muse tester — Mage Lv1). Password is stored outside the repo (`~/workspace/.secrets/muse-test-account`, mode 600) and is not recorded here. It lives in the expiring `coffee-db`.

### 2.3 Server code shape

- Stack: Python + PostgreSQL + web client in `client/`, based on Coffee RO 0.9.1. Windows local start: `./Start-Coffee.ps1` → http://127.0.0.1:8787/. Never delete the `coffee-data` volume.
- `standalone.py` needs `DATABASE_URL`, reads `COFFEE_PORT` (default 8786), runs `standalone-schema.sql` IF NOT EXISTS, needs table ownership, static root `client/`. Live asset paths are root-relative; a `/client/` prefix 404s.
- Cache policy (live since `9bfab4b`): no-cache for `/`, `/index.html`, `/sw.js`, main/soul/talents/skill-library/rewards bundles, `/training.css`; `Cache-Control: public, max-age=3600` for other `/assets/` and `/build/` files (1 h because filenames are not content-hashed).
- Accounts/saves are account-scoped: gear and cards are already account-wide (`account.v1.inventory` / `account.v1.cards`); the Phase 1 warehouse is a separate long-term vault (`localro.storage`, capacity 200 via `economyRules.storageCapacity`), not cross-character transfer.

---

## 3. Game state at handover (v3.0 live)

- **Phase 1** (warehouse + 3.0 leftovers): live 2026-12-09. Warehouse in-game verification (deposit/withdraw, capacity count) still pending from the user.
- **Phase 2** (Transcendent): live as v3.0 on 2026-12-10 (`3cde466`). 13 trans jobs, rebirth via Shadow Duel + Valkyrie NPC, Niflheim T4 (GS 600), 62 trans skills with GRF effects, `/config` function selection 12/17 ON. Follow-ups live same day: T3/T4 EXP rebalance (`e4adf65`), load perf (`9bfab4b`).
- EXP mechanics (verified): persistent base EXP only from kills; `kill EXP = exp × charExp × eb(playerLv, monsterLv)`, `eb = max(0.01, 0.5^diff)`; stage-band sync via optional stage fields `mobLv`/`mobExp` (pyramid 50/8, glast_heim 60/17, niflheim 70/50); bosses/minis exempt from the level-gap factor; Base curve `NQ(t)=round(30·t²·1.07^t)` in `reference/shared.js`, cap `RQ=99`, total Lv1→99 = 2,511,358,114. Louyang is a job-EXP stage (0.02× base), MVP Arena 0× base — both deliberate.
- Known Phase 2 gaps: off-state enforcement incomplete for `transSkills`/`t4Gear`/`bossCards`/`petEggs`; placeholder art (Lord of Death, Shadow Mirror, Niflheim image, Valkyrie NPC); Shadow Duel boss is generic, not a class mirror; trans descriptions zh-TW only; 轉生 button + Valkyrie NPC, Shadow Duel and Niflheim end-to-end not yet verified in-game by the user.

---

## 4. Phase 3 — where it stands and what to build

**Status: design complete, implementation NOT approved.** Do not implement, merge, or deploy Phase 3 before explicit user approval. Full detail: `docs/plans/phase-3-design.md`. Research: `~/workspace/research_notes/ro-3rd-jobs-episode-13-20261210-0542/report.md` (outside repo). Midgard Survivors has **no 3rd jobs** (ceiling = transcendent + prestige climb) — it is a visual/structural reference only; no assets, no performance techniques (explicitly declined).

### 4.1 The 15 decisions (2026-12-10, summary)

- **Q1 waves:** v3.1 = 3-1 wave (Rune Knight 盧恩騎士， Royal Guard 皇家禁衛隊， Warlock 咒術士， Ranger 遊俠， Arch Bishop 大主教， Guillotine Cross 十字斬首者， Mechanic 機械工匠）; v3.2 = 3-2 wave (Sura 修羅， Sorcerer 妖術師， Shadow Chaser 魅影追蹤者， Geneticist 基因學者， Maestro 宮廷樂師， Wanderer 浪姬舞者）. Taiwan names verified — do not use 皇家禁衛軍 / 浪跡舞者 / Minstrel / Genetic.
- **Q2 expanded lines in:** Kagerou/Oboro 陽炎／朧 + Rebellion 反抗軍， labelled in-game as a deliberate anachronism. Design recommends v3.1 placement (user may flip to v3.2). `ninja_master`/`gunslinger_master` Job cap must rise 50 → 70 or the gate adapted to Job 50. Six Rebellion skills already exist in-game as gunslinger_master P3 skills; ~15 new.
- **Q3 gate:** trans job + Base 99 / Job 70 hard gate.
- **Q4 talents:** superset tree (trans tree + new skills), not wiped.
- **Q5 slots:** 7 skill slots for 3rd jobs; Training Room 2.0 offers 7.
- **Q6 mounts:** real mechanics — dragon/gryphon/warg movement speed, Madogear suit rules (no healing inside, catalysts).
- **Q7 points:** +50 skill points, tune later.
- **Q8 deferred:** Reproduce = curated copyable list; Banding = self-buff in v3.1; Homunculus S deferred; Elementals/Warg = visuals + aura.
- **Q9 T5 gate:** GS 640 + 3rd job + Niflheim cleared.
- **Q10 NPC:** 三轉導師 in Prontera Plaza next to the Valkyrie.
- **Q11 Base cap 150:** above 99, level t→t+1 costs `25,000,000 + 1,000,000×(t−99)` EXP (99→100 = 25M, 99→150 = 2.55B). T5 per-run target ~5–7× Niflheim (Niflheim ~2.3M/run is a nominal model estimate, not measured).
- **Q12 language cleanup last:** new strings 2-way (zh-TW, en) from the start; remove es/pt/ja completely at the end (`d()` 5-arg → 2-arg, shell Spanish → zh-TW, default Chinese everywhere).
- **Q13 versioning:** v3.1/v3.2 waves; footer v3.1 on release.
- **Q14 T5 stage:** Splendide Lv 71–100, MVP = Nidhoggur's Shadow (labelled adaptation). Field monsters are Lv 80–113 in canon — mobLv sync or band rethink needed.
- **Q15 T5 gear ceiling:** ~800 GS, tune later.

Also proposed: HP +25% again, ATK/MATK ×1.2 before per-job `dmg_more`, rank 4 + 三轉 talent tab, `/config` Phase 3 function-selection tab (3-2 OFF in v3.1, ON in v3.2).

### 4.2 Implementation order (when approved)

1. **Base-cap spike first:** raise cap to 150 with the linear curve, verify curve + T5 EXP pacing before any job work.
2. Jobs/skills data from rAthena `skill_db.yml` (ID blocks re-verified 2026-12-10 — corrected starts GC 2021, RA 2233, SO 2443, GN 2474, WA 2350, WM 2412, LG 2307; pull max levels from the YAML, do not guess). Kagerou/Oboro share most `NJ_` skills with base Ninja — separate base vs KG/OB-only carefully.
3. Mount assets: all four mounted body sprites (dragon, gryphon, warg, Madogear; male/female `.spr`/`.act`) verified present in local `~/workspace/data.grf`. There is **no `.spr`/`.act` converter in the repo yet** (the STR converter doesn't cover sprites) and no body-swap logic — both must be built.
4. Splendide stage, 三轉導師 NPC, function-selection tab, news + footer version.
5. Language cleanup last (Q12). Fragile point: `client/build/talents-C3qgea03.js` is a pre-built bundle, never regenerated — hand-patch the minified file.
6. Tests + live verification per §5/§2.1 before reporting success.

---

## 5. Build and test workflow

- `scripts/prepare-client.py` regenerates `client/index.html`, main/shared bundles, soul_linker, `status.json`, `sw.js`, `native-engine.mjs`, `client/assets/sprite-catalog.json`. It does **not** regenerate the talents bundle, main CSS, or `client/rules.json` (hand mirror — keep in sync manually; keep it pretty-printed). `reference/shared.js` is the soul source, patched in memory into `client/build/soul_linker-JI7_ZzFw.js`. Appended scripts share module scope with `reference/main.js`.
- Catalogs `admin/talents.json` / `admin/skill-library.json` come from `scripts/export-talent-catalog.mjs` — do not hand-edit unchecked.
- **Run node tests from the repo root** (e.g. `node scripts/test-stage-exp.mjs`), never from `scripts/` — tests use CWD-relative paths. Long tests (stage-exp, gameplay, build-interactions) take ~10–15 min and buffer output; quiet ≠ hung.
- Known pre-existing failures, not caused by recent work: `scripts/test-story-rules.mjs` expects 46 story fixtures, game has 50 (25 jobs × 2 genders); environment tests have 2 failures (`test_dark_snake_lord_mail`, `test_retired_settings`).
- Python tests need the venv `~/workspace/coffee-test/venv/bin/python` plus a scratch Postgres (schema owned by the test role; env `REBIRTH_TEST_DSN` / `STORAGE_TEST_DSN` / `DATABASE_URL`; `COFFEE_ISOLATED_TEST=1` for environment tests). Drop scratch DBs/roles after. The local Postgres cluster may be down or wiped after a VM replacement — check before assuming.
- Asset loader facts: sprite PNGs are lazy (41 eager UI/NPC/chest, 214 deferred); icons/item icons (~2,008 requests) dominate first load and are not atlased (DOM `<img src>` usage makes atlasing delicate); `sw.js` has no fetch cache.

---

## 6. Assets and provenance rules

- `~/workspace/data.grf` (3.58 GB, official client via Internet Archive) is kept long-term as **extraction input only — never shipped or redistributed** as a runtime dependency. Converted GRF assets (STR/WAV/fxtex/sprites) are what ship.
- Before any future multi-GB download: state size, source, storage, licensing, and get fresh explicit confirmation naming that download. Prefer already-local sources.
- GRF table filenames are EUC-KR bytes; `~/workspace/grf_extract.py` is the minimal reader (`list` / `extract`; Korean names need EUC-KR encode → cp1252 decode handling).
- Midgard Survivors (nearQ): reference only. No asset extraction/use, no performance techniques, design numbers as tuning reference only.
- Dyes: Camilla/KamiShi 553/251 Old Dyes Palettes (rAthena) as the basis for some costume dyes. Note (2026-12-12): the original palette pack was never downloaded into the old Muse workspace (no `.pal` files there) — only provenance research exists; `myragnarok-handover-supplement.zip` (sent 2026-12-12) carries `midgard-survivors-rea/report.md` plus a palette-source README with the rAthena link and attribution chain for comparison against the community update.

---

## 7. Tooling on the Muse VM

- **Antigravity CLI (agy):** launcher `~/workspace/antigravity-setup/agy-proxy` (defaults to neon-medium via the user's CLIPROXY proxy); rebuild `~/workspace/antigravity-setup/setup.sh`. Binary/settings are wiped on VM reset (only `~/workspace` survives) — rerun setup.sh.
- **Codex CLI:** official npm build in `~/workspace/codex-cli` (0.175.0; the bundled binary lacked the code-mode host); launcher `~/workspace/codex-setup/codex-proxy`, rebuild `~/workspace/codex-setup/setup.sh`. `codex exec` waits on stdin — always `</dev/null`. Approval defaults to on-request; add `-c approval_policy="never"` for non-interactive runs if a tool gets rejected.
- **CLIPROXY:** the user's VPS proxy (`5.223.78.129:8317`) serving agy/Codex models. The API key lives only in `~/workspace/.secrets/cliproxy.env` (mode 600) — never record or repeat its value. SSH to the VPS is not established (outbound SSH denied in Muse permissions).
- **Worker choice matters:** when the user says 「唔用agy, 用你自己muse」, Muse does the work directly. When agy is delegated, Muse independently verifies (diffs, tests, rebuilds, live checks) before reporting.
- yt-dlp venv at `~/workspace/yt-dlp-venv` (used for an Instagram reel download 2026-12-11).

---

## 8. Standing rules

- Free tier only; no costs without explicit approval.
- Private login-gated access is the end state; public hosting is interim.
- Plan/design/research first = no implementation, push, or deploy until explicitly approved. Deploy approval is separate from implementation approval.
- Keep scope literal; present concrete options, usually one decision at a time. Approvals are often single words when the choice is clear.
- Development tracking: Coding Space (`coding-space`) for dev tasks, myRagnarok Roadmap space for roadmap. No new tracking surfaces without direction. "For record" = record only, no extra scope.
- Game design: RO-authentic adaptation over literal copies; Taiwan-original naming; drops must be picked up to be owned; loot beams Epic+ only; Relic displayed as 神話； display name myRagnarok; admin tools use friendly controls (buttons/toggles/sliders/Apply), never raw JSON, integrated into the game UI.
- Language: Chinese (zh-TW) + English only, default Chinese; remove other language support completely (Phase 3 Q12). Replies to the user in Cantonese.
- Patch details in 最新消息； news follows game language.
- State caveats plainly (unverified items, estimates vs measured numbers); never promise a link, deploy, or timeline before checking.

---

## 9. Open items / deadlines

- **2026-12-22:** reminder to move saves off `coffee-db` before its **2027-01-05** expiry.
- Phase 3 implementation approval — pending user decision (design doc pushed 2026-12-12 for review/backup).
- User in-game verification pending: warehouse, 轉生 button + Valkyrie NPC, Shadow Duel, Niflheim, trans effects, EXP pacing, logged-in load timing.
- Phase 4 (guild/endgame): not started, no approval.
- Private-access hosting: still the end goal, no working route yet (Cloudflare tunnel blocked from VM; Render public interim).
