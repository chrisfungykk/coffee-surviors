# Game UI Fixes Design (Coffee 2.0)

## 1. Goals

Deliver three mobile-friendly UI improvements on branch `game-ui-fixes` under **Coffee 2.0** (keeping title `COFFEE 2.0 BETA` and footer `v2.0`):

1. **Latest News (`#news-popup`)**: Publish a new versioned changelog entry in Traditional Chinese (plus matching Spanish/English entries) announcing the debug controller, in-game admin panel, `accepts_origin` `/config` unlock fix, and admin button margin/layout improvements.
2. **Closable Marquee (`#coffee-bulletin`)**: Add an inline close (`✕`) button on the top announcement banner, persist the player's hidden preference across reloads, provide a re-enable toggle inside the game's Options (`#options` → 遊戲 tab), and guarantee the banner never blocks gameplay.
3. **In-Game Admin Trigger in Bottom HUD Bar**: Remove the floating top-left `#iga-trigger` overlay and place the trigger button inside the game's Prontera Plaza bottom interface bar (`#lobby-actions`) next to the settings gear (`#lobby-options`), styled with `.ro-btn` to match the native bar on mobile portrait screens while opening the same 1234 code gate and admin/debug panel overlay.

---

## 2. Current-State Audit (with Evidence)

### 2.1 Latest News (`#news-popup`)
- **Source**: `reference/main.js` defines three markdown changelog strings:
  - `g3` (Spanish, `# Changelog`), also hashed by `v3()` to drive the unread news badge (`yV()`).
  - `pV` (Traditional Chinese `zh-TW`, `# 更新紀錄`).
  - `hV` (English, `# Changelog`).
- **Rendering**: `bV()` selects `Be.lang==="es"?g3:Be.lang==="zh-TW"?pV:hV`, splits on `## ` headings into tabs, `### ` into sections, and `- [新增]` / `- [調整]` / `- [改善]` / `- [修正]` into tagged list items.
- **Current patching**: `scripts/prepare-client.py` (lines 218–231) injects `v2_news` only into `g3` (`const g3=\`# Changelog\n`). Because `pV` and `hV` are not patched, `zh-TW` players currently do not see the Coffee 2.0 release notes in `#news-popup`.

### 2.2 Marquee (`#coffee-bulletin`)
- **Source**: Driven by the `marquee` environment setting in `scripts/environment.py` (seeded by `patches/0002_release_2_0_features.py`).
- **Injection**: `scripts/prepare-client.py` (lines 507, 509) injects inline `<style>#coffee-bulletin{...}</style>` and `<aside id="coffee-bulletin" aria-live="polite" hidden><span></span></aside>` into `client/index.html`.
- **Runtime update**: `scripts/game-environment.js` (lines 16–20) sets `banner.hidden = !settings.marquee` and updates `banner.firstElementChild.textContent = settings.marquee` on every `coffeeRefresh()`.
- **Gap**: `#coffee-bulletin` has `pointer-events: none`, no close button, no `localStorage` persistence, and no re-enable toggle in Options.

### 2.3 Bottom HUD Bar (`#lobby-actions`) & Options Modal (`#options`)
- **Bottom HUD bar**: `reference/index.html` (lines 117–122) inside `#lobby-ui`:
  ```html
  <div id="lobby-actions">
    <button class="ro-btn" id="lobby-friends">...</button>
    <button class="ro-btn" id="lobby-char">...</button>
    <button class="ro-btn" id="lobby-switch">...</button>
    <button class="ro-btn" id="lobby-options" aria-label="Opciones">⚙ <kbd class="desktop-only">Esc</kbd></button>
  </div>
  ```
- **Styling**: `client/build/main-hOcO6pzu.css` positions `#lobby-actions` at `bottom: max(12px, env(safe-area-inset-bottom)); left: 50%; transform: translate(-50%); display: flex; gap: 6px;` on mobile, with `#lobby-actions .ro-btn { white-space: nowrap; padding: 6px 12px; margin: 0; }`.
- **Options modal**: `reference/index.html` (lines 733–748) `#options` with `#opt-tabs` and `#opt-body`. Rendered by `du()` in `reference/main.js`; the `game` tab (`ki==="game"`) renders `.opt-row` toggles via `rn(...)`.

### 2.4 Current Admin Trigger (`#iga-trigger`)
- **JS**: `client/in-game-admin.js` (lines 1651–1661, 1805) creates `<button id="iga-trigger">` with `⚙` + `<span class="iga-trigger-label">管理</span>` and appends it to `document.body` alongside `#iga-gate` and `#iga-overlay`.
- **CSS**: `client/in-game-admin.css` (lines 9–43, 550–560) styles `#iga-trigger` as a `position: fixed; top: max(14px, env(safe-area-inset-top)); left: max(14px, env(safe-area-inset-left)); z-index: 90000;` pill/circle overlay.
- **Injection**: `scripts/prepare-client.py` (lines 508–509) injects `in-game-admin.css` and `in-game-admin.js` into `client/index.html`.

---

## 3. News Entry Text & Placement

Add a new top section in `scripts/prepare-client.py` above the existing Coffee 2.0 entry, and patch **all three** changelog constants (`pV`, `g3`, and `hV`) so `zh-TW`, `es`, and `en` players all see it and `v3()` updates the unread indicator.

### Traditional Chinese Entry (`pV` and `g3`)

```markdown
## Coffee 2.0 介面與管理更新 — 2026 年 12 月 7 日

### 管理與除錯工具
- [新增] **角色除錯控制器（/config 分頁 11）：** 通過 1234 通行碼解鎖後，可直接編輯角色職業、專精、等級與各項屬性數值，方便快速測試流派配置。
- [新增] **遊戲內管理與除錯面板：** 整合至普隆德拉廣場底部介面列（設定齒輪旁），輸入 1234 通行碼即可在遊戲內使用滑桿與按鈕調整設定、逐分頁套用，無需編輯原始 JSON。

### 介面改善與修正
- [新增] **公告走馬燈可手動關閉：** 頂部走馬燈新增關閉（✕）按鈕，並可隨時於「設定 → 遊戲」重新開啟，偏好設定會自動保存。
- [修正] **設定面板解鎖與行動版介面修正：** 修正跨來源驗證（accepts_origin）導致 /config 無法解鎖的問題，並修正管理面板按鈕邊距與行動裝置觸控體驗。
```

*(A concise English equivalent is also prepended to `hV`.)*

`patches/0002_release_2_0_features.py` is left untouched (it is a historical migration patch; the live marquee can be edited anytime via the in-game admin panel).

---

## 4. Marquee Close UX

- **Close button placement**: Inside `#coffee-bulletin`, split into a scrolling track `<div class="cb-track"><span></span></div>` (`flex: 1 1 auto; pointer-events: none; overflow: hidden`) and a right-aligned close button `<button type="button" id="coffee-bulletin-close" aria-label="關閉公告走馬燈" title="關閉公告">✕</button>` (`flex: 0 0 auto; pointer-events: auto; width: 32px; height: 26px`).
- **Non-blocking layout**: Only the 32×26 close button accepts pointer events; the scrolling text area remains `pointer-events: none`. When hidden (`#coffee-bulletin[hidden] { display: none !important; }`), the bar is completely removed from layout and hit-testing. `padding-right: env(safe-area-inset-right)` ensures the close button stays reachable on notched mobile screens.
- **Persistence**: `localStorage.getItem('coffee-marquee-hidden') === '1'`.
- **Runtime API** (`scripts/game-environment.js`):
  - `coffeeMarqueeHidden()` reads `localStorage` safely (wrapped in `try/catch`).
  - `coffeeSetMarqueeHidden(hidden)` writes `localStorage`, updates `#coffee-bulletin.hidden = hidden || !coffeeRules?.marquee`, and syncs `#opt-marquee-toggle` if open.
  - `coffeeRefresh()` updates `.cb-track span` text and sets `banner.hidden = !settings.marquee || coffeeMarqueeHidden()`.
- **Re-enable control**: In `scripts/prepare-client.py`, patch `du()` (`ki==="game"`) to append a native `.opt-row` checkbox (`id="opt-marquee-toggle"`, label `顯示公告走馬燈`, hint `頂部捲動公告列（關閉後可在此重新開啟）`) wired to `coffeeSetMarqueeHidden(!this.checked)`.

---

## 5. New Admin Trigger Button

- **Exact placement**: Inside `#lobby-actions` in Prontera Plaza, immediately after `#lobby-options` (the settings gear).
- **Markup**:
  ```html
  <button class="ro-btn" id="iga-trigger" type="button" aria-label="管理與除錯面板" title="開啟遊戲管理與除錯面板">🛠<span class="desktop-only"> 管理</span></button>
  ```
- **Styling & Touch Target**:
  - Inherits `.ro-btn` and `#lobby-actions .ro-btn` styles directly from the game's stylesheet, matching 好友 / 角色 / 切換角色 / ⚙.
  - On mobile portrait, `.desktop-only` hides the text label so the button renders as a compact `🛠` matching `⚙` right beside it, keeping all 5 buttons in one row without overflow.
  - Remove all `position: fixed` rules for `#iga-trigger` from `client/in-game-admin.css` (lines 9–43 and 550–560). Keep `html.login-gate-locked #iga-trigger` so it remains hidden behind the login gate.
- **Behavior**: Tapping `#iga-trigger` calls `onTriggerClick()`, which checks `/api/config-panel/session`, opens `#iga-gate` (1234 code gate) if locked, or opens `#iga-overlay` (the admin/debug panel modal) if unlocked. Both modals remain appended to `document.body`.

---

## 6. Risks & Open Questions

- **Mobile width of 5 buttons in `#lobby-actions`**: On narrow portrait phones (~360px), 好友 + 角色 + 切換角色 + ⚙ + 🛠 must fit in one row. Keeping `#iga-trigger` icon-only (`🛠`) on mobile matches `⚙` and adds only ~36px, avoiding wrapping.
- **No `#lobby-actions` on non-plaza screens**: The player requested moving the trigger out of the top-left overlay and into the bottom HUD bar in Prontera Plaza (`#lobby-actions`). During combat runs or splash screen, `#lobby-ui` is hidden, which matches the user's intent (the trigger is part of the plaza interface bar, not a floating overlay).

---

## 7. Implementation Handover

1. **Item 1 (Latest News)**: Update `scripts/prepare-client.py` to prepend the new Coffee 2.0 UI/Admin entry above `v2_news` and patch `pV`, `g3`, and `hV`. Commit.
2. **Item 2 (Closable Marquee)**:
   - Update `#coffee-bulletin` HTML & CSS in `scripts/prepare-client.py` to include `.cb-track` and `#coffee-bulletin-close`.
   - Update `scripts/game-environment.js` with `coffeeMarqueeHidden()`, `coffeeSetMarqueeHidden()`, close button handler, and `coffeeRefresh()` respect for hidden state.
   - Patch `du()` (`ki==="game"`) in `scripts/prepare-client.py` to add the `顯示公告走馬燈` toggle in Options. Commit.
3. **Item 3 (Admin Trigger in Bottom Bar)**:
   - Update `client/in-game-admin.js` `mountDOM()` to insert `#iga-trigger` (with `class="ro-btn"`) into `#lobby-actions` after `#lobby-options`.
   - Remove the old fixed-position `#iga-trigger` CSS rules from `client/in-game-admin.css`.
   - Update `scripts/test-in-game-admin.py` to verify the new trigger integration and closable marquee. Commit.
4. **Verification**:
   - Run `python3 scripts/prepare-client.py`.
   - Verify `client/index.html` retains login gate, `noindex, nofollow`, `coffee-surviors.onrender.com` trust, and `Coffee 2.0` branding (no 3.0 bump).
   - Run `python3 scripts/test-debug-controller.py` and `python3 scripts/test-in-game-admin.py`.
   - Leave regenerated `client/build/*.js` and `client/index.html` uncommitted.
