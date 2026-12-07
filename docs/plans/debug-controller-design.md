# Debug Controller Design (Coffee 2.0)

## 1. Goals

During testing and balance verification on Coffee 2.0, testers need a fast way to inspect and modify **individual character data**—specifically `job`, specialization (`spec`), `level`, `jobLevel`, `exp`/`jobExp`, base `stats` (`str`/`agi`/`vit`/`int`/`dex`/`luk`), and talent reset—without manually editing PostgreSQL JSONB blobs or grinding through progression.

The existing 1234-gated `/config` panel (`scripts/config_panel.py` + `client/config.html`) cannot do this because it only edits the 22 game-wide configuration keys defined in `environment.EDITABLE` (`scripts/environment.py`). This design adds a **Character Debug Controller** to inspect and safely mutate individual characters with server-side validation, optimistic concurrency, and an audit trail.

---

## 2. Current-State Audit (with Evidence)

### 2.1 Character Data Storage
- Characters are stored in PostgreSQL table `localro.accounts` (`standalone-schema.sql:21-29`):
  - Columns: `id` (bigint PK), `name` (text, unique lower index), `password_hash`, `doc` (jsonb), `rev` (bigint), `recovery`, `answer_hash`, `created_at`.
- Inside `doc`, `doc->>'characters.v1'` is a **JSON-encoded string** containing an array of character objects (see `standalone.py:134, 372, 416` and `var/starter-projections.json`).
- A character object contains:
  - Identity: `id` (string), `name` (string, also tracked in `localro.names`), `slot` (int), `look` (object).
  - Progression: `job` (string), `spec` (optional int `0 | 1 | 2`), `level` (int), `exp` (int), `jobLevel` (int), `jobExp` (int).
  - Build: `stats` (`{str, agi, vit, int, dex, luk}`), `talents` (`{nodeId: rank}`), `equipped` (object), `starterGiven` (bool), `levelRules` (int), `stagesCleared` (list).
- All 25 jobs in `admin/talents.json` (9 first jobs + 16 second/awakened jobs: `swordsman` through `gunslinger_master`) define exactly three specialization indices: `[0, 1, 2]`.
- Every authoritative write to `localro.accounts` locks the account row (`SELECT ... FOR UPDATE`) and increments `rev = rev + 1` (`standalone.py:191, 206, 387, 457`).

### 2.2 Existing `/config` Panel
- Mounted on `standalone.py:740` via `config_panel.register(app, connect, RULES, accepts_origin)`.
- Routes (`scripts/config_panel.py:233-240`):
  - `GET /config` (`client/config.html`)
  - `GET /config-assets/{file}` (`config-panel.css`, `config-panel.js`, plus allowlisted `admin/` JSON/image assets)
  - `GET /api/config-panel/session`, `POST /api/config-panel/unlock`, `POST /api/config-panel/logout`
  - `GET /api/config-panel/state`, `POST /api/config-panel/update`, `POST /api/config-panel/reset`
- Auth: `COFFEE_CONFIG_CODE` env var (default `'1234'`), verified with `hmac.compare_digest`, rate-limited to 12 attempts per 60s per IP. Sets `HttpOnly`, `SameSite=Strict`, `path=/api/config-panel` cookie `coffee30_config_gate` (12h TTL) stored hashed in `localro.config_gate_sessions`.
- Audit: writes to `localro.config_audit` (`standalone-schema.sql:154-164`).
- Limitation: strictly scoped to `environment.EDITABLE` (game-wide settings only).

### 2.3 Loopback-Only `:8789` Operator Console
- Mounted in `standalone.py:746-756` on `COFFEE_ADMIN_HOST=127.0.0.1`, `COFFEE_ADMIN_PORT=8789` (`scripts/admin.py`).
- Already provides:
  - `GET /api/players` (`environment.players`): read-only paginated list of accounts with online status, pet keys, and job summary.
  - `POST /api/gifts` (`environment.gift`): mail/collection item, card, and pet delivery.
  - `GET/POST /api/inventory` (`scripts/gear_affixes.py`): gear affix inspection and editing with `localro.affix_changes` audit log.
  - `POST /api/import-preview`, `POST /api/import-player`, `GET/POST /api/environment`, `GET/POST /api/patches`, `GET /api/dashboard`, `GET/POST /api/share`.
- Does **not** have a character-field editor (job/spec/level/stats), and **must remain strictly loopback-only**.

### 2.4 In-Game Spec Reset
- `economyRules.specResetCost` (`scripts/environment.py:267`) configures the in-game Kafra cost for a player to reset their own specialization/talents.
- This only clears `spec`/`talents` on the player's current job and cannot change `job`, `level`, `jobLevel`, `exp`, or `stats`.

---

## 3. Scope

### 3.1 Allowed Changes (Per Character in `characters.v1`)
| Field | Type / Bounds | Notes |
| --- | --- | --- |
| `job` | `str` in 25 valid job IDs from `admin/talents.json` | Changing `job` clears `talents` by default |
| `spec` | `None` (unset) or `int` in `{0, 1, 2}` | Changing `spec` clears `talents` by default |
| `level` | `int` in `1..99` | Base level |
| `jobLevel` | `int` in `1..50` | Job level |
| `exp` | `int` in `0..1_000_000_000` | Base experience |
| `jobExp` | `int` in `0..1_000_000_000` | Job experience |
| `stats` | `dict` with keys `str, agi, vit, int, dex, luk`, each `int` in `1..99` | Partial or full stat updates |
| `clearTalents` | `bool` | When `true`, resets `character['talents'] = {}`. Automatically applied if `job` or `spec` changes unless explicitly set to `false`. |

### 3.2 Explicitly Out of Scope (Cannot Change)
- Account credentials (`password_hash`, `answer_hash`, `recovery`) or account deletion.
- Character `id`, `name` (indexed in `localro.names`), `slot`, `equipped` items, or `account.v1` inventory/cards/kafra/materials (use loopback `:8789` console for gifts/affixes).
- Game-wide config (`environment.EDITABLE` stays in `/config` tabs 1–10).
- Client dev mode (`PO=false` stays intact) and `:8789` operator console exposure.

---

## 4. Route and UI

### 4.1 Route Decision
**Extend `/config` with Tab 11 (`11. 角色除錯控制器`)** rather than creating a separate HTML page:
- Testers use one URL (`/config`), one unlock session (`coffee30_config_gate`), and one consistent stylesheet.
- All debug API endpoints live under `/api/config-panel/debug/*`, so the existing cookie with `path=/api/config-panel` applies automatically without widening cookie scope.

### 4.2 API Endpoints
- `GET /api/config-panel/debug/meta`
  - Returns `{enabled, jobs: [{id, name, specs}], bounds: {level, jobLevel, exp, jobExp, stat}}`.
- `GET /api/config-panel/debug/accounts?q=&page=0`
  - Searches `localro.accounts` by account `name` or character `name` (case-insensitive substring), paginated (25 per page).
  - Returns `{rows: [{id, name, rev, online, characters: [{id, name, job, spec, level, jobLevel}]}], more}`.
- `GET /api/config-panel/debug/account/{id}`
  - Returns `{id, name, rev, characters: [...]}` with only safe character fields (never `password_hash` or `answer_hash`).
- `POST /api/config-panel/debug/character`
  - Body: `{accountId, rev, characterId, changes: {job?, spec?, level?, jobLevel?, exp?, jobExp?, stats?, clearTalents?}, note?}`.
  - Returns `{ok: true, accountId, rev, character}`.
- `GET /api/config-panel/debug/audit`
  - Returns `{rows: [...]}` — latest 30 entries from `localro.debug_audit`.

### 4.3 UI Layout (Tab 11 in `client/config-panel.js`)
1. **Search bar**: text input (`搜尋帳號或角色名稱`) + `搜尋` button.
2. **Account list**: compact table showing account ID, name, online indicator, character count, and a `檢視` button.
3. **Character selector**: horizontal pill buttons for each character on the selected account (`name (job Lv.X / JLv.Y)`).
4. **Character editor form**:
   - `職業 (job)` `<select>` populated from `/debug/meta` (25 jobs).
   - `流派 (spec)` `<select>` (`未選擇`, `0`, `1`, `2`).
   - Numeric inputs for `等級 (level)`, `職業等級 (jobLevel)`, `經驗 (exp)`, `職業經驗 (jobExp)`.
   - 6-column stat grid for `STR`, `AGI`, `VIT`, `INT`, `DEX`, `LUK` (1–99).
   - `清空天賦 (clearTalents)` checkbox (auto-checked when `job` or `spec` is changed in the UI).
   - Optional `備註 (note)` input (max 200 chars).
   - `套用角色變更` primary button + `重新載入帳號` button.
5. **Recent audit table**: shows `時間`, `帳號`, `角色 ID`, `IP`, `變更摘要`, `備註`.

### 4.4 UI Mockup (Tab 11 — `11. 角色除錯控制器`)

Wireframe of the tab as implemented in `client/config-panel.js` (Tab 11).
All labels are Traditional Chinese; the tab is reached after unlocking
`/config` with code `1234`.

```
┌─ /config ─────────────────────────────────────────────────────────┐
│ [1. 全域] [2. 經濟] … [10. …] [11. 角色除錯控制器]  ← active tab  │
├───────────────────────────────────────────────────────────────────┤
│ 搜尋帳號或角色名稱                                                 │
│ ┌──────────────────────────────────────┐  ┌──────────┐           │
│ │ musetest                             │  │  搜尋    │           │
│ └──────────────────────────────────────┘  └──────────┘           │
│                                                                   │
│ 帳號列表                                                          │
│ ┌────┬──────────┬──────┬────────┬────────┐                        │
│ │ ID │ 帳號     │ 在線 │ 角色數 │        │                        │
│ ├────┼──────────┼──────┼────────┼────────┤                        │
│ │ 1  │ musetest │ ●    │ 2      │ [檢視] │                        │
│ └────┴──────────┴──────┴────────┴────────┘                        │
│                                                                   │
│ 角色                                                              │
│ [ Muse (swordsman Lv.1 / JLv.1) ]  [ muse tester (mage …) ]      │
│                                                                   │
│ ┌─ 角色編輯 ────────────────────────────────────────────────────┐ │
│ │ 職業 (job)      流派 (spec)     等級 (level, 1-99)            │ │
│ │ [劍士 (swordsman) ▼] [未選擇 (null) ▼] [ 1        ]            │ │
│ │ 職業等級 (1-50) 經驗 (exp)      職業經驗 (jobExp)             │ │
│ │ [ 1        ]     [ 0          ] [ 0          ]                 │ │
│ │                                                               │ │
│ │ 屬性 (1-99)                                                   │ │
│ │ STR [ 1 ]  AGI [ 1 ]  VIT [ 1 ]  INT [ 1 ]  DEX [ 1 ]  LUK [1]│ │
│ │                                                               │ │
│ │ ☐ 清空天賦 (目前節點數：0；切換職業或流派時會自動勾選)        │ │
│ │ 變更備註 (選填)                                               │ │
│ │ [ 例如：測試巫師流派 0 技能傷害            ] (最多 200 字)    │ │
│ │                                                               │ │
│ │ [ 套用角色變更 ]  [ 重新載入帳號 ]                            │ │
│ └───────────────────────────────────────────────────────────────┘ │
│                                                                   │
│ 最近角色除錯紀錄                                                  │
│ ┌──────────┬────────────┬──────────┬───────┬──────────────────┬──────┐│
│ │ 時間     │ 帳號       │ 角色 ID  │ IP    │ 變更後狀態       │ 備註 ││
│ ├──────────┼────────────┼──────────┼───────┼──────────────────┼──────┤│
│ │ 13:05:12 │ musetest#1 │ muse     │ 1.2.3 │ mage spec=0      │ 測試 ││
│ │          │            │          │ .4    │ Lv.1/1 T=0       │      ││
│ └──────────┴────────────┴──────────┴───────┴──────────────────┴──────┘│
└───────────────────────────────────────────────────────────────────┘
```

Behaviour notes (also implemented):
- Changing `職業` or `流派` in the form auto-checks `清空天賦`.
- `套用角色變更` sends `POST /api/config-panel/debug/character` with the
  account `rev`; a stale `rev` is rejected (optimistic concurrency) and the
  UI shows `套用失敗：…`. On success it shows
  `已更新角色 <name>（rev N）；若玩家在線請重新整理頁面。` and refreshes
  the audit table.
- `重新載入帳號` re-fetches `GET /api/config-panel/debug/account/{id}`.
- If the controller is disabled (`COFFEE_DEBUG_CONTROLLER=0`) the tab shows
  `此伺服器的角色除錯控制器已停用（COFFEE_DEBUG_CONTROLLER=0）。` instead
  of the editor. While loading it shows `載入角色除錯控制器中…`.

---


## 5. Auth and Session Gating

- Reuses `/config`'s existing `COFFEE_CONFIG_CODE` (default `'1234'`), `coffee30_config_gate` cookie (`HttpOnly`, `SameSite=Strict`, `path=/api/config-panel`, 12h TTL), `localro.config_gate_sessions`, `accepts_origin(request)` CSRF check on all `POST` endpoints, and 12/60s per-IP rate limiting on `/api/config-panel/unlock`.
- **Kill switch**: `COFFEE_DEBUG_CONTROLLER` env var (default `'1'`). Setting `COFFEE_DEBUG_CONTROLLER=0` disables all `/api/config-panel/debug/*` write/read endpoints with HTTP `403` (`debug_disabled`).
- **Honest security note**: `1234` is a **casual threshold**, identical to the public game login gate, not real authentication or security. It exists only to prevent accidental clicks in a shared testing environment. If the server hosts real player accounts, operators should set a strong `COFFEE_CONFIG_CODE` or set `COFFEE_DEBUG_CONTROLLER=0`.

---

## 6. Validation, Persistence, and Audit Logging

### 6.1 Server-Side Validation (`scripts/debug_controller.py`)
- Strict integer checks (`type(v) is int`, explicitly rejecting `bool`).
- `job`: must be a string present in the 25-job catalog loaded from `admin/talents.json`.
- `spec`: must be `None` or `int` in `{0, 1, 2}`.
- `level`: `int` in `[1, 99]`.
- `jobLevel`: `int` in `[1, 50]`.
- `exp`, `jobExp`: `int` in `[0, 1_000_000_000]`.
- `stats`: must be a `dict` whose keys are a subset of `{'str', 'agi', 'vit', 'int', 'dex', 'luk'}`, each value `int` in `[1, 99]`.
- `clearTalents`: must be `bool`. If `job` or `spec` changes and `clearTalents` is not explicitly `False`, `talents` is reset to `{}`.
- Unknown keys in `changes` are rejected with HTTP `400`.

### 6.2 Transactional Persistence
1. Lock the account row: `SELECT id, name, doc, rev FROM localro.accounts WHERE id=%s FOR UPDATE`.
2. Verify optimistic concurrency: `if row['rev'] != expected_rev` -> return HTTP `409` (`rev_conflict`, prompting the UI to reload).
3. Parse `characters.v1` JSON string, locate target character by `characterId` (HTTP `404` if missing).
4. Snapshot `before_state` of editable fields (`job`, `spec`, `level`, `jobLevel`, `exp`, `jobExp`, `stats`, `talentsCount`).
5. Apply validated changes, re-encode `doc['characters.v1'] = json.dumps(chars, ensure_ascii=False)`.
6. `UPDATE localro.accounts SET doc=%s, rev=rev+1 WHERE id=%s RETURNING rev`.
7. Insert audit record into `localro.debug_audit` in the same transaction and `con.commit()`.

### 6.3 Audit Table (`standalone-schema.sql`)
```sql
CREATE TABLE IF NOT EXISTS localro.debug_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 account_id bigint NOT NULL REFERENCES localro.accounts(id) ON DELETE CASCADE,
 character_id text NOT NULL,
 ip text NOT NULL,
 before_state jsonb NOT NULL,
 after_state jsonb NOT NULL,
 note text NOT NULL DEFAULT '',
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS debug_audit_recent ON localro.debug_audit(id DESC);
```

---

## 7. Relation to Existing `/config` and `:8789` Console

- **`/config`**: remains the single 1234-gated tuning/testing panel on the main server (`:8786`). Tabs 1–10 edit global `environment.EDITABLE`; Tab 11 inspects/edits individual test characters.
- **`:8789` operator console (`scripts/admin.py`)**: remains strictly bound to `127.0.0.1:8789` and is **not** exposed, proxied, or modified. Sensitive operator capabilities (gifts, item affix editing, player archive import, server patches, quick tunnel) remain exclusively on `:8789`.

---

## 8. Risks and Open Questions

- **Casual `1234` gate**: Anyone with the public test code can alter characters. Mitigated by `COFFEE_DEBUG_CONTROLLER=0` kill switch and `COFFEE_CONFIG_CODE` override, plus full `localro.debug_audit` logging.
- **Active gameplay race**: If a player is actively playing when a debug edit is applied, the account `rev` increments; the client's next save will detect the `rev` conflict and reload server state rather than silently overwriting the debug edit.
- **Job change vs. equipped gear**: Changing `job` does not automatically unequip incompatible weapons/armor. This is acceptable for a debug controller and avoids unintended item loss.
- **Open question**: Future iterations could optionally support toggling `stagesCleared` or granting test Kafra, but both are intentionally excluded here to keep scope minimal and avoid overlapping `:8789` gifts.

---

## 9. Implementation Handover

Execute in this order, committing incrementally per item:

1. **Schema (`standalone-schema.sql`)**: Add `localro.debug_audit` table and `debug_audit_recent` index.
2. **Backend module (`scripts/debug_controller.py`)**: Implement job catalog loading, strict field validation, account/character queries, transactional character update with `FOR UPDATE` + `rev` check + `debug_audit` logging, and `register(app, connect, accepts_origin, require_session, client_ip)`.
3. **Panel wiring (`scripts/config_panel.py`)**: Call `debug_controller.register(...)` inside `config_panel.register(...)`.
4. **Frontend UI (`client/config.html`, `client/config-panel.js`, `client/config-panel.css`)**: Add Tab 11 (`11. 角色除錯控制器`) with account search, character selector, character editor form, and recent audit log; update gate notice text.
5. **Tests (`scripts/test-debug-controller.py`)**: Add unit tests for validation rules, transactional update logic, `rev` conflict handling, and kill-switch behavior.
6. **Verification**:
   - Run `python3 scripts/test-debug-controller.py` and existing relevant tests.
   - Run `python3 scripts/prepare-client.py` to regenerate client and verify build (leave regenerated `client/build/*.js` and `client/index.html` uncommitted).
   - Confirm `COFFEE 2.0 BETA` / `v2.0`, `PO=false`, login gate `1234`, `noindex` + `robots.txt`, host trust, and loopback-only `:8789` are all intact.
