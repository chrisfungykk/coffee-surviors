# Phase 1 Design — Core Systems (Warehouse + 3.0 Leftovers)

- **Branch:** `phase-1-core-systems` (to be created off `rename-myragnarok`)
- **Scope:** Warehouse (Kafra Storage) + the three small 3.0 leftovers. No Transcendent work.
- **Status:** Implemented and deployed live 2026-12-09 (branch `phase-1-core-systems` `e625a3b`, merged into `rename-myragnarok` as `c455866`); awaiting the user's in-game verification. No further deploy from this design.

---

## 0. Correction to the roadmap (verified 2026-12-09)

The roadmap said gear/cards are "per-character" and the warehouse would enable cross-character transfer. **That is wrong.** Verified in code:

- `account.v1.inventory` and `account.v1.cards` live on the **account** doc (`localro.accounts.doc`), shared by every character on the account. `characters.v1` stores no inventory; the client strips `inventory`/`cards` when saving characters (`sd()` in `reference/main.js`).
- `Pt()` reads the account inventory; `js()` assigns `n.inventory = a.inventory` for each character.

So the warehouse is **not** a cross-character transfer mechanism (that already exists). It is a **separate long-term vault** (RO's Kafra Storage): a place to park gear/cards you are keeping but not carrying in the active inventory, so the active inventory stays clean and has headroom. The roadmap's warehouse section should be read with this correction.

---

## 1. Warehouse (Kafra Storage)

### 1.1 What it is

- A Kafra Storage NPC in Prontera Plaza ("Kafra de almacén" / 倉庫管理員), next to the existing "Kafra de presets" NPC. Separate NPC so presets and storage do not mix.
- A storage window: two lists — account inventory (deposit from) and warehouse contents (withdraw to). Deposit/withdraw per item, with a confirm step (same two-step pattern as trading's lock → confirm).
- Account-wide: one warehouse per account, visible from any character on that account (consistent with the account-wide inventory).

### 1.2 Data model

New table `localro.storage` (in `standalone-schema.sql`, `CREATE TABLE IF NOT EXISTS`):

```sql
CREATE TABLE IF NOT EXISTS localro.storage (
  account bigint NOT NULL REFERENCES localro.accounts(id) ON DELETE CASCADE,
  uid text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('gear','card')),
  item jsonb,
  count integer NOT NULL DEFAULT 1 CHECK (count > 0),
  stored_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, uid)
);
CREATE INDEX IF NOT EXISTS storage_by_account ON localro.storage(account, stored_at);
```

- `kind='gear'`: `uid` is the item uid, `item` is the full inventory item JSON (same shape as `account.v1.inventory` entries), `count=1`.
- `kind='card'`: `uid` is `card:<id>`, `item` is NULL, `count` is the number of that card stored.
- Capacity: 200 entries total (gear items + card stacks). Tunable via `/config` (`storage.capacity`, default 200) — read from `environment.read(con)['settings']`, same as other economy settings.

### 1.3 Server API (HTTP, in `standalone.py` dispatch)

All three run inside `rule_transaction()`, lock the account row `FOR UPDATE`, and bump `rev` (so a stale client save gets a 409 with the fresh doc, as trading does).

- `POST /api/storage/list` → `{items:[{uid,kind,item,count,stored_at}], capacity, used}`. Read-only; no rev bump.
- `POST /api/storage/deposit` body `{uid}` (gear) or `{card:<id>, count}`. Validates:
  - Gear: item exists in `account.v1.inventory`, uid not in any character's `equipped`, item is not a starter (`RULES['items'][itemId].starter`), capacity not exceeded. Note: gear that ever had a T3 jewel socketed is **not** excluded — a jewel binds the item to the *account*, and the warehouse is account-wide, so it can be stored. (Trading excludes jewelled gear because trading moves items to a *different* account.)
  - Card: `count` is an int, `1 <= count <= account.v1.cards[cardId]`.
  - On success: remove the gear item from the account inventory (or decrement the card count), insert/update the storage row, `UPDATE localro.accounts SET doc=..., rev=rev+1`, return `{ok, rev, storage:[...]}`.
- `POST /api/storage/withdraw` body `{uid}` (gear) or `{card:<id>, count}`. Validates:
  - Gear: row exists in storage, capacity of the *account inventory* is not an issue (inventory is unbounded), item is not a duplicate uid.
  - Card: storage count >= requested count.
  - On success: delete/decrement the storage row, add the gear item back to `account.v1.inventory` (or increment the card count), bump rev, return `{ok, rev, storage:[...]}`.
- Errors use the existing `Reject` codes: `bad` (malformed), `authority` (403, item not storable / not yours), `conflict` (409, capacity), `notFound` (404, storage row missing).

Guest mode: storage requires an account (like trading). Guests get `Reject('auth',401)`. This matches trading's account requirement.

### 1.4 Client

- New appended script `scripts/storage.js`, wired into `scripts/prepare-client.py` next to the other appended scripts (`wiki-30.js`, `v2-content-patches.js`). It shares module scope with `reference/main.js` (so it can call `Pt()`, `Yo()`, `st()`, `qe()`, `gt()`, `ve()`, `d()`, `JC()`).
- Plaza NPC (in `reference/main.js`, next to the presets Kafra `addNpc("presets",...)`):
  - `ce.addNpc("storage","npc_kafra",d("Kafra de almacén"),d("Hablar con la Kafra"),-362,640,5,()=>coffeeStorage.open(a,()=>void tc(a)))`
  - Position: next to the presets Kafra at (-362,720); storage at (-362,640) so the two Kafra NPCs stand together.
- Window: reuse the existing panel/overlay pattern (`gt()`/`ve()`, `ro-btn` buttons, `d()` for i18n with es/en/zh-TW strings). Two columns: "Inventario" (account inventory, storable items only, greyed-out equipped/starter) and "Almacén" (stored items). Each row has a deposit/withdraw button; clicking it calls the API, then on success updates the local account via `Yo()` with the returned `rev` and re-renders.
- After a deposit/withdraw the client refreshes its local save immediately (same as trading's `tradeDone` → reload pattern), so the next `PUT /api/save` uses the fresh `rev` and does not hit a 409.
- Offline: if the API call fails, show the same "server not responding" note used by the mail/loot paths; the item stays where it was (no local mutation until the server confirms).

### 1.5 What is NOT stored

- Starter weapons/shirts (same as trading).
- Currently equipped items (same as trading).
- Boss jewels / Jewel Dust / Kafra Points / ores (these are account currencies, already account-wide; no need to store them).
- Festival gacha balls / incense (consumable event items).
- (T3-jewelled gear **can** be stored: a jewel binds the item to the account, and the warehouse is account-wide.)

### 1.6 Tests

- New `scripts/test-storage.py`: spins up a test DB (same pattern as `test-backend.py`), creates an account with inventory + cards, deposits a gear item, checks it leaves the inventory and appears in storage, withdraws it, checks it returns, deposits a card stack, checks counts, tries to deposit a starter/equipped item (expects 403), tries to exceed capacity (expects 409), checks `rev` increments.
- Existing suites must still pass: `prepare-client.py`, `test-speed-drop-rates.mjs`, `test-gear-affixes.mjs`, `test-build-interactions.mjs`, `test-asset-mirror.py`.

---

## 2. 3.0 leftovers

### 2.1 Remove "En desarrollo" dev tag from 2nd jobs (talents/wiki)

- Source: `reference/main.js` (the wiki is built from it; the talents bundle is generated from the same source).
- Two places:
  1. `Gf()` — renders `<span class="wk-dev">🛠️ En desarrollo…</span>` plus the sentence "Los 2nd jobs aún están en desarrollo: sus skills pueden cambiar." in the 2nd-job detail. Remove the badge; keep the "keeps every base skill and learns these from its talent trees" sentence, dropping the "still in development" clause.
  2. Jobs list `render()` — `${e.job.rank===2?`<span class="wk-dev-tag">En desarrollo…</span>`:""}` and the `dev` class on the button. Remove the tag span and the `dev` class.
- Verify: rebuild via `prepare-client.py`, open `talents.html`, confirm no "En desarrollo" / "開發中" tag on any 2nd job and no dev badge in the job detail.

### 2.2 Talents calculator: pass `treeLayout` + apply `jobSkills`

- The talents bundle calls `applySkillLibrary($,v,settings.skillLibrary,settings.skillSlots,D)` with 5 args. The 6-arg form exists in `scripts/game-skill-library.js:21`: `applySkillLibrary(It,we,settings.skillLibrary,settings.skillSlots,re.icons,settings.treeLayout)`.
- Fix: pass `settings.treeLayout` as the 6th argument in the talents bundle's call, and apply `jobSkills` so the wiki trees match the in-game trees (same source as `game-skill-library.js` uses).
- Verify: rebuild, open `talents.html`, pick a 2nd job, confirm the tree layout and skill set match the in-game talent tree for that job (spot-check 2 jobs: one with a base job, one `ninja_master`/`gunslinger_master`).

### 2.3 Localise the login gate to zh-TW

- Source: `reference/index.html` (gate form) + `client/login-gate.js` (error message). Both are regenerated/kept in sync by `prepare-client.py` — the gate is applied to `reference/index.html` so it survives regeneration (same as the earlier gate/noindex work).
- Changes:
  - `reference/index.html`: "Enter the password to continue to the game." → "請輸入通行碼以繼續進入遊戲。" ; "Log In" → "登入" ; label "Password" → "通行碼" (check the actual label text in the file when editing).
  - `client/login-gate.js`: `'Incorrect password. Please try again.'` → `'通行碼錯誤，請再試一次。'`
- Keep English as the fallback only if a language selector is added later; for now the gate is zh-TW (the game's default language).
- Verify: rebuild, open the homepage, confirm the gate shows zh-TW text.

---

## 3. Rollout

1. Branch `phase-1-core-systems` off `rename-myragnarok`.
2. Implement warehouse server + client, then the three 3.0 fixes.
3. `prepare-client.py` + test suites + new `test-storage.py`.
4. Commit on the branch. **Do not push or deploy without explicit user approval** (push auto-deploys on Render).
5. Update the myRagnarok Roadmap space: mark Phase 1 items in progress/done as they land.
