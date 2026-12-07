# In-Game Admin & Debug Panel Design (Coffee 2.0)

## 1. Goals

- **In-game access**: Move the admin configuration panel and the character debug controller directly into the Coffee 2.0 game client so the player never has to leave the game or open `/config` in a separate tab.
- **Zero raw JSON for the player**: Replace raw JSON `<textarea>` editors with friendly, self-explanatory UI controls (sliders with live value + min/max + default + per-field reset, toggle buttons, dropdowns/option buttons, text inputs, and row-based table editors).
- **Single-player casual gate**: Keep the existing casual `1234` code gate (shared with `/config`) and single-player scope; no multi-user RBAC or new auth system.
- **v2.0 compatibility**: Ship strictly under Coffee 2.0 (`COFFEE 2.0 BETA` title, `v2.0` footer). Keep `/config` working as a fallback, keep the login gate, `noindex` + `robots.txt`, and `coffee-surviors.onrender.com` host trust intact, and do not expose `:8789` or enable dev mode (`PO=false`).

---

## 2. Current-State Audit (with Evidence)

### 2.1 `/config` Panel Structure (11 Tabs, 22 Editable Keys)

Defined in `client/config-panel.js` (`TABS`) and backed by `scripts/config_panel.py` + `scripts/environment.py` (`EDITABLE` = 22 keys):

| Tab | Label | Editable Keys (`environment.py`) | Current `/config` Control |
| --- | --- | --- | --- |
| 1 | 1. 公告與全域倍率 (`global`) | `marquee`, `difficulty`, `refine`, `gradeAffixCounts` | text input (`marquee`), number input (`difficulty`), raw JSON textarea (`refine`, `gradeAffixCounts`) |
| 2 | 2. 關卡難度與怪物 (`stages`) | `stages`, `stageMonsters`, `stageRules` | raw JSON textareas (all 3) |
| 3 | 3. 職業與二轉設定 (`jobs`) | `jobs`, `jobSkills` | raw JSON textareas (both) |
| 4 | 4. 天賦樹與版面 (`talents`) | `talents`, `treeLayout`, `skillSlots` | raw JSON textareas (all 3) |
| 5 | 5. 技能庫與神祇 (`skills`) | `skillLibrary` | raw JSON textarea |
| 6 | 6. 副本獎勵與寶箱 (`rewards`) | `rewardRules` | raw JSON textarea |
| 7 | 7. 裝備與卡片掉落 (`drops`) | `drops`, `cardRates`, `equipmentRates` | raw JSON textareas (all 3) |
| 8 | 8. 裝備與卡片目錄 (`items`) | `gearLibrary`, `cardLibrary` | raw JSON textareas (both) |
| 9 | 9. 怪物與寵物目錄 (`creatures`) | `monsterLibrary`, `petLibrary` | raw JSON textareas (both) |
| 10 | 10. 經濟與變更紀錄 (`economy`) | `economyRules` + `auditRecent` table | raw JSON textarea + read-only audit table |
| 11 | 11. 角色除錯控制器 (`debug`) | *(uses `/api/config-panel/debug/*`)* | friendly form (search, account table, character pills, job/spec selects, level/exp/stat number inputs, clearTalents checkbox, audit table) |

### 2.2 Backend Endpoints & Session Gate

Mounted on `standalone.py` via `config_panel.register(app, connect, RULES, accepts_origin, PUBLIC_ORIGIN)`:

- **Session gate (`scripts/config_panel.py`)**:
  - `GET /api/config-panel/session` → `{ unlocked: bool }`
  - `POST /api/config-panel/unlock` → checks `accepts_origin`, rate limit (12/60s per IP), compares `code` against `COFFEE_CONFIG_CODE` (default `'1234'`), creates a 12-hour session in `localro.config_gate_sessions`, sets `HttpOnly; SameSite=Strict; Path=/api/config-panel` cookie `coffee30_config_gate`.
  - `POST /api/config-panel/logout` → deletes session and clears `coffee30_config_gate`.
- **Config CRUD**:
  - `GET /api/config-panel/state` → `{ revision, talentVersions, settings, editableKeys, defaults, refineDefault, auditRecent }`
  - `POST /api/config-panel/update` → `{ revision, changes, note }` (optimistic concurrency via `revision`; 409 on conflict; 400 on validation error; logs to `localro.config_audit`).
  - `POST /api/config-panel/reset` → `{ revision, keys: '*' | string[] }`.
- **Debug Controller (`scripts/debug_controller.py`)**:
  - `GET /api/config-panel/debug/meta` → `{ enabled, jobs, statKeys, bounds }`
  - `GET /api/config-panel/debug/accounts?q=...` → recent/matching accounts
  - `GET /api/config-panel/debug/account/{id}` → account + characters summary
  - `POST /api/config-panel/debug/character` → `{ accountId, rev, characterId, changes, note }`
  - `GET /api/config-panel/debug/audit` → recent debug edits
- **Static catalog assets**:
  - `/config-assets/{talents.json, rewards.json, skill-library.json, item-library.json}` (served by `config_panel.py`)
  - `/rules.json` (served by `standalone.py` static `/` from `client/rules.json`, containing 16 stages, 147 monsters, 306 items, 119 cardIds).

### 2.3 Game Client Structure & HUD

- `reference/index.html` is the template. It includes `#login-gate` (`z-index: 99999`, hidden once `login-gate.js` unlocks via `1234`), `#stage` (PixiJS/3D canvas), `#hud` (`#basic-info` at top-left during combat), and loads `./build/main-B5fPZH1M.js` via `client/login-gate.js`.
- `scripts/prepare-client.py` transforms `reference/main.js` + `reference/shared.js` into `client/build/*.js` and transforms `reference/index.html` into `client/index.html` (injecting `#coffee-bulletin` marquee bar at `z-index: 2147483000` and `./training.css`).
- `standalone.py` serves `client/index.html` at `/` and all files in `client/` as static assets (`app.router.add_static('/', ROOT/'client')`).
- Therefore, injecting `<link rel="stylesheet" href="./in-game-admin.css">` and `<script src="./in-game-admin.js" defer></script>` in `scripts/prepare-client.py` (when generating `client/index.html`) cleanly adds the in-game admin panel without modifying `reference/index.html` or touching `login-gate.js`, `noindex`, or host trust.

---

## 3. Entry Point & Code Gate UX

- **Top-left trigger button (`#iga-trigger`)**:
  - Fixed at top-left: `top: max(8px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); z-index: 90000;`.
  - Hidden automatically while `html.login-gate-locked` is present (so it never appears over the initial login gate).
  - Visual style: compact dark translucent pill (`rgba(15, 23, 42, 0.72)` with subtle border and backdrop blur) showing a gear icon + short label `⚙ 管理` on desktop (`min-height: 32px`), and a touch-friendly `40px × 40px` icon button on narrow mobile screens (`@media (max-width: 640px)`).
  - Does not block pointer events anywhere else on the canvas.
- **Code gate modal (`#iga-gate`)**:
  - Tapping `#iga-trigger` checks `GET /api/config-panel/session`.
  - If already unlocked (valid `coffee30_config_gate` cookie), opens the admin panel directly without prompting again.
  - If locked, opens a compact centered modal asking for the passcode (`1234`, numeric/password input with `inputmode="numeric"` for easy mobile entry), an Unlock button, and a Cancel/Close button.
  - Submitting calls `POST /api/config-panel/unlock` with `{ code }`. On 200 OK, closes the gate modal and opens the full panel overlay. On 401/429, shows a clear inline error message.

---

## 4. Panel Layout Inside the Game

- **Overlay / Modal (`#iga-overlay`)**:
  - Full-viewport semi-transparent backdrop (`rgba(2, 6, 23, 0.72)`, `z-index: 95000`) with a centered responsive panel (`width: min(1040px, 96vw); height: min(86vh, 820px)` on desktop; full-screen sheet `100vw × 100dvh` on mobile `<= 640px`).
  - **Pause behavior**: The game loop is **not** force-paused (to avoid breaking multiplayer/WebSocket sync or PixiJS timers), so the player can tweak settings or debug values and immediately see or reload them. Clicking outside the modal or pressing `Escape` or tapping the prominent `✕ 關閉` button in the header closes the overlay cleanly.
  - **Keyboard isolation**: While `#iga-overlay` is open, `keydown`/`keyup` events inside inputs/sliders stop propagation so typing in the admin panel does not trigger game hotkeys.
  - **Structure**:
    - **Header**: Title (`Coffee 2.0 管理與除錯面板`), `Revision` badge, quick `鎖定` (logout) button, and `✕ 關閉` button.
    - **Tab bar**: Horizontal scrollable pill tabs on mobile, wrapping tabs on desktop. Includes the **Debug Controller** tab first (or prominently highlighted) alongside the 10 config tabs, so both character debugging and game tuning are one tap away.
    - **Body**: Scrollable content area with generous touch targets (`>= 36px` height) and clear section cards.
    - **Sticky Footer**: Status message bar (success/error feedback) + **套用此分頁 (Apply)** button + **重設此分頁 (Reset Tab)** button.

---

## 5. Controls (Zero Raw JSON for the User)

Every setting type maps to a dedicated, friendly control. **No raw JSON `<textarea>` is shown to the user.**

### 5.1 Control Primitives

1. **Number → Slider Control (`SliderField`)**:
   - `<input type="range">` handle along a track + live numeric readout (and optional compact numeric input synced with the slider for exact typing if desired).
   - Displays **min**, **max**, and **default** value right next to the control (e.g. `預設: 1.0 | 範圍: 1 – 20`).
   - Includes a per-field **↺ 預設** (reset-to-default) button.
2. **Boolean → Toggle Button (`ToggleField`)**:
   - Clear ON/OFF pill switch with active color state and per-field reset.
3. **Enum / Choice → Option Buttons or Dropdown (`ChoiceField`)**:
   - 2–4 options (e.g. drop scope `run` / `kill`, character `spec` `未選 / 0 / 1 / 2`) → segmented option buttons.
   - 5+ options (e.g. `job`, `stageId`, `itemId`, `monsterId`, `skillId`) → searchable/labeled `<select>` dropdown.
4. **Short Text → Text Input (`TextField`)**:
   - Standard single-line `<input type="text">` with character counter and per-field reset.
5. **Nested Tables → Row-Based Editors (`TableEditor`)**:
   - Add / Edit / Remove rows with typed fields (dropdowns, sliders, toggles) per row.

### 5.2 Per-Tab Control Mapping (All 22 Keys + Debug Controller)

| Tab | Key(s) | Friendly Controls |
| --- | --- | --- |
| **Debug** (`debug`) | Character Debug Controller | Account search + list, character pill selector, **Job** dropdown, **Spec** segmented buttons (`未選/0/1/2`), **Level (1–99)** slider, **Job Level (1–50)** slider, **EXP / Job EXP** sliders/number inputs, **6 Stats (STR/AGI/VIT/INT/DEX/LUK, 1–99)** sliders with default=1 & reset, **Clear Talents** toggle, note input, Apply button, recent audit table. |
| **1. 公告與倍率** (`global`) | `marquee`, `difficulty`, `refine`, `gradeAffixCounts` | `marquee`: text input (max 240 chars) + reset. `difficulty`: slider (1–20, step 0.1, default: 自動/null) + reset. `refine`: 10 sliders (+1 to +10, 0–100%, showing default `[100,100,100,100,90,80,60,40,30,20]`) + per-field reset. `gradeAffixCounts`: 6 sliders (品級 0–5, 0–15 條) + per-field reset. |
| **2. 關卡設定** (`stages`) | `stages`, `stageRules`, `stageMonsters` | Row-based editor per stage (dropdown to add/select stage, excluding `endless` for `stages` and `endless`/`mvp_arena` for `stageMonsters`): `stages` difficulty multiplier slider (1–20); `stageRules` sliders for `gsMin` (0–5000), `jobLvMin`/`jobCap` (1–99), `jobExp`/`charExp`/`mobHp`/`mobDmg` (0–50); `stageMonsters` tag/row list to add/remove monster IDs from catalog dropdown. |
| **3. 職業開關** (`jobs`) | `jobs`, `jobSkills` | `jobs`: list of all jobs from `talents.json` with a **Toggle button** (啟用/停用) per job + reset. `jobSkills`: read-only summary of active overrides + per-job reset button (deep per-job talent/skill overrides are complex nested trees; see §5.3). |
| **4. 天賦與技能槽** (`talents`) | `talents`, `treeLayout`, `skillSlots` | Row-based editors: `talents` (select node ID, sliders for `maxRank` 1–50, `points` 0–50, remove row); `treeLayout` (select node ID, sliders for `row` 0–12, `tier` 0–12, `col` 0–6, `points` 0–50); `skillSlots` (node ID → skill ID dropdown). |
| **5. 技能庫** (`skills`) | `skillLibrary` | Row-based editor: add/select skill from `skill-library.json`, edit `name` (text), `cooldown` (slider 0.05–600), `castTime` (slider 0–60), `damage` (slider 0–100), `passivePower` (slider 0–100), `radius` (slider 10–2000), `interval` (slider 0.05–30), remove row. |
| **6. 副本獎勵** (`rewards`) | `rewardRules` | Row-based editor: select scope (`*` 全域 or stage dropdown) + reward key from `rewards.json`, edit each numeric field with a slider bounded by `rewards.json` `min`/`max` + remove row. |
| **7. 掉落機率** (`drops`) | `drops`, `cardRates`, `equipmentRates` | `drops`: row-based editor (item dropdown, scope buttons `run`/`kill`, rate slider 0–100%, quality buttons 0–5, remove). `cardRates`: row-based editor (card dropdown, scope buttons `run`/`kill`, rate slider 0–100%, remove). `equipmentRates`: row-based editor (item dropdown, source `@run` or monster dropdown, 6 grade sliders 0–100%, remove). |
| **8. 裝備與卡片** (`items`) | `gearLibrary`, `cardLibrary` | Row-based editor for existing/override entries: select gear/card from `item-library.json`, edit `name` (text), `disabled` (toggle), `tier` (option buttons 1/2/3), and for gear `base.atk`/`matk`/`def` sliders + remove override. |
| **9. 怪物與寵物** (`creatures`) | `monsterLibrary`, `petLibrary` | `monsterLibrary`: row-based editor (select monster, edit `name`, `disabled` toggle, `stats.level`/`hp`/`atk`/`def` sliders, remove override). `petLibrary`: row-based editor (select pet, edit `name`, `disabled` toggle, remove override). |
| **10. 經濟與紀錄** (`economy`) | `economyRules`, `auditRecent` | `economyRules`: sliders for `weaponPrice`, `specResetCost`, `towerResetCost`, `petAccCost`, `jewelCraftKafra`, `jewelCraftDust` (0–1000000); sliders for `cardMobRate`, `cardBossRate`, `eggMobRate`, `eggBossRate` (0–1, step 0.01); 4 sliders for `orePrices` (`984`/`985`/`1010`/`1011`); 6 sliders for `qualityWeights` (0–100000). Below: read-only `auditRecent` table. |

### 5.3 What Still Needs `/config` (Advanced View)

- Custom PNG icon uploads (`gearLibrary.*.icon`, `cardLibrary.*.icon`), custom affix pools (`gearLibrary.*.affixes`), custom card variant maps (`cardLibrary.*.variants`), creating brand-new custom item/pet IDs, and deep `jobSkills` nested overrides are intentionally kept out of the in-game friendly UI to prevent accidental breakage.
- In those specific tabs, a small footnote notes: *"進階自訂（如上傳 PNG 圖示或自訂詞綴池）請使用 `/config` 備用後台。"* — no raw JSON textarea is ever exposed inside the game.

---

## 6. Apply Flow

- **Per-tab Apply button**: Each tab has its own clear **套用設定 (Apply)** button in the sticky footer (plus **重設此分頁** for config tabs). Per-tab Apply avoids accidentally sending untouched tabs, keeps `config_audit` diffs clean, and matches the backend's `POST /api/config-panel/update` and `POST /api/config-panel/debug/character` semantics.
- **Client-side validation**: Sliders, toggles, and dropdowns enforce min/max/enum bounds structurally. Before sending, numeric values are coerced and checked for `Number.isFinite` and bounds; invalid rows (e.g. empty ID) are flagged inline before making the request.
- **Success**:
  - Updates `state.revision` and `state.settings` (or `debugState.selectedAccount` + `debugState.audit`) from the response.
  - Refreshes the active tab UI and `Revision` badge.
  - Displays a green confirmation banner in the status bar (e.g. `已套用並生效（Revision 12）` or `已更新角色，若在線請重新整理頁面`).
- **Error**:
  - `401 locked`: automatically re-opens the `1234` code gate modal with a message `登入已過期，請重新輸入通行碼`.
  - `409 conflict`: shows `設定已被更新，請點擊重新載入` and offers a one-click reload button.
  - `400` / network error: displays the server's error message in red in the status bar without losing the user's unsaved edits.

---

## 7. Auth & Session Reuse

- The in-game panel calls the exact same endpoints as `/config`:
  - `GET /api/config-panel/session`
  - `POST /api/config-panel/unlock` (sets `coffee30_config_gate` with `Path=/api/config-panel`, `SameSite=Strict`, `HttpOnly`)
  - `POST /api/config-panel/logout`
  - `GET /api/config-panel/state`, `POST /api/config-panel/update`, `POST /api/config-panel/reset`
  - `GET/POST /api/config-panel/debug/*`
- Because the game is served on the same origin as `/api/config-panel/*`, `fetch(..., { credentials: 'same-origin' })` automatically sends and stores `coffee30_config_gate`. Unlocking in-game also unlocks `/config` and vice versa.

---

## 8. Relation to `/config`

- `/config` (`client/config.html`, `client/config-panel.js`, `client/config-panel.css`, `scripts/config_panel.py`) is **kept intact** as a fallback for desktop power-use, JSON export/import, and advanced custom-item edits.
- No existing routes or behaviors of `/config` are removed or broken.

---

## 9. Risks & Open Questions

1. **Mobile viewport overlap**: On small phones in landscape, the top-left `#iga-trigger` button could sit near `#basic-info` (HUD portrait). Mitigation: compact `36px` translucent icon pill tucked at `top: 6px; left: 6px;` with low opacity when idle (`0.65`) and full opacity on hover/tap.
2. **Stale catalog cache**: Catalogs (`/rules.json`, `/config-assets/*.json`) are fetched lazily once when the panel opens. This is fast and avoids adding any load to normal game startup.
3. **Live game reload**: Server config changes (`environment.update`) take effect on the server immediately, and character debug changes require the player to refresh the page if currently logged into that character. The success message explicitly reminds the user when a refresh is needed.

---

## 10. Implementation Handover

### File-by-File Tasks (in order)

1. **`client/in-game-admin.css`**:
   - Styles for `#iga-trigger` (top-left button, hidden when `html.login-gate-locked`), `#iga-gate` (1234 code modal), `#iga-overlay` (responsive modal/sheet, header, tabs, sticky footer, status bar), and friendly controls (sliders with range/default/reset, toggle switches, segmented choice buttons, row-based table editors, mobile breakpoints).
2. **`client/in-game-admin.js`**:
   - Self-contained IIFE module (no build step required, zero global pollution).
   - Entry button + `1234` code gate + session check/reuse (`/api/config-panel/session`, `/unlock`, `/logout`).
   - Reusable friendly control builders: `SliderField`, `ToggleField`, `ChoiceField`, `TextField`, `RowListEditor`.
   - All 11 tabs: Debug Controller tab (with sliders for level/jobLevel/stats, segmented spec buttons, job dropdown, clearTalents toggle) + all 10 admin config tabs with zero raw JSON textareas.
   - Per-tab Apply & Reset flow, 401/409 error handling, keyboard event isolation.
3. **`scripts/prepare-client.py`**:
   - Inject `<link rel="stylesheet" href="./in-game-admin.css">` into `</head>` and `<script src="./in-game-admin.js" defer></script>` into `</body>` when generating `client/index.html`.
   - Preserve login-gate, `noindex`, `robots.txt`, host trust, and v2.0 branding untouched.
4. **Tests (`scripts/test-in-game-admin.py`)**:
   - Verify `client/in-game-admin.js` and `client/in-game-admin.css` exist, have valid syntax, contain no `<textarea>` raw JSON editors, wire up all 11 tabs and `/api/config-panel/*` endpoints, and verify `prepare-client.py` injects them into `client/index.html` while keeping `login-gate`, `noindex`, and `Coffee 2.0` intact.

### Verification Steps

1. Run `python3 scripts/prepare-client.py` and verify `client/index.html` includes `in-game-admin.css` and `in-game-admin.js` while keeping `login-gate.js`, `noindex`, and `Coffee 2.0`.
2. Run `node --check client/in-game-admin.js` to verify JS syntax.
3. Run `python3 scripts/test-debug-controller.py` and `python3 scripts/test-in-game-admin.py`.
4. Confirm `client/build/*.js` and `client/index.html` remain uncommitted (`git status`).
