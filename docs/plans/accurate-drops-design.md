# 精準掉落系統設計文件（Accurate Ground Drops — Coffee RO）

> **狀態**：Phase B 已實作（待驗證與提交，未推送／未部署）
> **分支基準**：`accurate-drops`（自 `loot-beams` `5834913` 分出）
> **目標**：讓地面掉落物（圖示、名稱標籤、光柱與地面發光顏色）與結算後實際進入背包的物品 **100% 一致（相同 `itemId`、相同 `quality`）**，且**裝備、卡片與寵物蛋必須實際走過去拾取（Pickup-Gating）**才會於結算核發，未撿取的掉落於局末作廢。

---

## 1. 問題陳述與現況稽核（附原始碼證據）

### 1.1 玩家體感與核心落差
搭配新的掉落光柱系統（`docs/plans/loot-beams-design.md`），玩家看到紫色（史詩 `q=3`）、橘色（傳說 `q=4`）或紅色（神話/Relic `q=5`）光柱時，會預期結算後必定拿到對應的裝備與品質。然而目前線上模式（`serverDrops === true`）的地面掉落**與伺服器結算完全脫鉤**：

1. **線上模式實際路徑（`this.serverDrops === true`）**：
   - 登入帳號進入非劇情、非競技場、非無盡之塔的關卡時，`Z4()`（`reference/main.js:L251:45628-46360`）呼叫 `POST /api/run` 並帶入 `{ sl: true, vd: true, sd: true }`，`YV()`（`reference/main.js:L5164:18254`）據此設定 `W.serverDrops = true`、`W.dropCap = p.cap`、`W.dropSeed = W.dropCap && p.seed ? p.seed : null`。
   - 由於 `standalone.py:run_reply()`（`standalone.py:224-235`）目前**沒有回傳 `seed`**，`W.dropSeed` 永遠為 `null`。
   - 擊殺怪物時，`killEnemy()`（`reference/main.js:L904:178374`）計算 `l = this.isStory || r.length > 0 || this.serverDrops || !!this.script.season || !!this.script.arena`。因為 `serverDrops` 為 `true`，原本離線模式直接呼叫 `dropPickup("loot" / "card" / "egg")` 的迴圈（`L904:178752-179350`）會**被跳過**，改走 `mysteryDrop()`（`L904:181154`）。
   - 在 `dropSeed === null` 時，`dropMystery()`（`L904:182038`）只把 `this.dropsBy[mob]` 累加為計數 `[nGear, nCard]`，並在地上生成一顆通用的紫色神秘球 `dropPickup("mystery", x, y, 0, Ux(mob), t, mob)`（固定使用 `Ue[Gn].color = #a040ff` 與 `B4()` 光球圖示），完全不知道具體物品 ID 與品質。
   - **寵物蛋在線上模式甚至不會掉在地上**：因為 `l` 為 `true` 跳過了客戶端的蛋判定，蛋只在結算時由伺服器獨立擲骰（`scripts/native-api.js:540-554`）。
2. **離線／本地模式路徑（`this.serverDrops === false`）**：
   - `killEnemy()` 直接對 `qi[monsterId]` 逐條擲 `ge() < ry(k.id, k.rate, f) * i`，擲出 `M = BE(m, easy, t3n, t3Loot)` 後呼叫 `dropPickup("loot", ..., k.id, M, e.def.id)`（經 `scripts/prepare-client.py:521` 套用 `coffeeDropGrade`），以及 `dropPickup("card", ..., o, Gn)`（套用 `coffeeDropCard`）與 `dropPickup("egg", ..., h.egg, Gn)`。此路徑僅用於離線／故事／開發模式，不經伺服器 `loot` 結算。
3. **伺服器結算完全重骰（`scripts/native-api.js`, `case 'loot'`, L463-608）**：
   - 客戶端在結算時透過 `kB()`（正常結束，`reference/main.js:L251:51693`）、`gB()`（斷線延遲補送，`L251:50276`）或 `xB()`（隊伍 `gloot`，`L251:52280`）送出 `{ key, kills, secs, disc, dr, sk }`。其中 `dr` 由 `W.dropsOut()` 產生，目前只有每隻怪的數量 `[nGear, nCard]`（加上頭目寶石 `disc` 記錄），**不含任何 `itemId` 或 `quality`**。
   - 伺服器驗證數量上限（`n <= kills * max(1, lootRolls)`、`ncard <= kills`，`native-api.js:526`）後，**重新隨機抽取一切**：
     - 裝備 ID：依 `ry(x.id, x.rate, boss)` 權重從 `qi[mob]` 重抽（`native-api.js:531-533`）。
     - 裝備品質：重新執行 `BE(floor, easy, t3, stageTier >= Oi)` + `coffeeDropGrade(...)`（`native-api.js:507-508`）。
     - 裝備詞綴：`coffeeCompleteGear(...)`（`native-api.js:510`）。
     - 卡片：`awardCards` → `coffeeDropCard(id)`（`native-api.js:489-497`）。
     - 寵物蛋：依二項分布公式 `1 - (1 - chance)^kills` 重抽（`native-api.js:540-554`）。
   - 結算結果 `granted` 回傳並顯示於結算畫面「Te llevas」（`reference/main.js:L916:3774`）。
4. **現有正向先例——吉芬頭目寶石（`scripts/boss-jewels.js`）與上游既有 `dropSeeded` 機制**：
   - 專案內的吉芬頭目寶石已經採用**伺服器核發 `jewelSeed` + 雙端決定性重算**（`party_loot.py:26-37`、`scripts/boss-jewels.js:1-37`、`scripts/native-api.js:55-77`），地面寶石與結算 100% 吻合。
   - 更關鍵的是，**`reference/main.js` 上游原始碼已經內建完整的 `dropSeed` / `dropSeeded()` / `dropsIdx` 決定性掉落引擎**（`L904:181154-182500`）！只要 `POST /api/run` 回傳正整數 `seed`，客戶端已經會自動啟用 `dropSeeded()`，使用 `rr(seed, mob, killIdx, stream)`、`bP(...)`、`jk(...)` 在地上生成具體的 `dropPickup("drop", x, y, kindCode, itemId, quality, mob)`（直接觸發正確圖示、正確品質光柱、正確地面名稱標籤），並在結算時自動把 `dr` 切換為 `dropsIdx` 格式。

---

## 2. 方案評估與最終推薦

### 2.1 三種候選方案

#### 方案 A：伺服器發放 Run Seed + 雙端決定性重算（Seeded Deterministic Drops）★ 推薦
- **運作方式**：
  1. `POST /api/run` 時，伺服器為該場次產生一個 31-bit 密碼學隨機正整數 `drop_seed`（存入 `localro.services` 鍵 `run-drop-snapshot:<run_id>`，零 schema 風險且不改動 `runs.request`），並快照當下的掉落經濟參數與 Tab 7 覆蓋規則，回傳 `seed`、`dropEconomy`、`dropOverrides` 給客戶端。
  2. 客戶端（透過 `scripts/accurate-drops.js` 取代 `dropSeeded()`）在擊殺第 `k` 隻某怪物時，用純函式雜湊 `rr(seed, mob, idx, stream)`（`reference/shared.js:L4986`, `kJ`）決定性算出：是否掉落（stream `0` 裝備、`1` 卡片、`8/9` 寵物蛋、`'kg:'/'kc:'/'ke:'` Tab 7 擊殺覆蓋）、抽中哪件裝備（stream `2` `bP`）、抽中哪個品質（stream `3` `jk` + stream `7` `coffeeDropGrade`）、以及卡片變體（stream `7` `coffeeDropCard`）。
  3. 地面直接生成 `dropPickup("drop", ...)`（或 `"egg"`），顯示真實物品圖示、真實品質光柱與真實名稱，並在 pickup 物件上記錄 `dropMeta`（`mob`、`idx`、`kind`、`disc`）。**生成當下不寫入 `dropsIdx`**。
  4. **拾取門檻（Pickup-Gating）**：僅在玩家走近觸發磁吸並實際拾取該掉落物（`updateDrop` / `updatePickups` 收集或組隊 `netTake`）時，才呼叫 `coffeeMarkDropTaken()` 將該掉落索引依遞增順序寫入 `dropsIdx`（並同步寫入 `dropTaken`）。未撿取的地面掉落不進入 `dropsIdx`，局末作廢。
  5. 結算時客戶端在 `dr` 僅上報**已拾取**的掉落索引與當下 `discovery` 快照（`dropsIdx` 格式），**不上報（也不讓伺服器信任）物品 ID 與品質**。
  6. 伺服器 `case 'loot'` 用儲存的 `drop_seed` 與同一套純函式重新驗證觸發條件（上報索引必須是合法中籤集合的子集）、重算 `itemId` 與 `quality`，最後只用 `coffeeCompleteGear` 隨機生成詞綴並僅核發已拾取的物品。

#### 方案 B：客戶端上報明細掉落（`itemId + quality`）+ 伺服器驗證核發
- **運作方式**：
  - 客戶端擊殺時本地隨機擲出 `itemId` 與 `quality` 並顯示在地上；結算時在 `dr` 附上每筆掉落的 `{ mob, itemId, quality }` 清單。伺服器檢查 `itemId ∈ qi[mob]`、`quality` 落在 `[floor, maxGrade]`、總數 `<= kills * lootRolls`，驗證通過後照單核發並由伺服器擲詞綴。
- **核心缺陷**：
  - **防作弊能力弱**：竄改客戶端可將每次掉落都宣告為 `q=5`（Relic）或指定抽池內最稀有的頭目武器；伺服器只能做統計異常偵測，無法阻止單次或低頻偽造。
  - **協議改動大**：需自訂全新的 `dr` 結構並重寫客戶端線上掉落收集／恢復邏輯，無法復用上游既有的 `dropSeeded` / `dropsIdx` / `restore`。

#### 方案 C：擊殺時由伺服器即時決定掉落（Server-Authoritative Per-Kill RPC / WebSocket）
- **運作方式**：
  - 每次擊殺怪物時客戶端向伺服器送出擊殺事件，伺服器即時擲出物品、品質（甚至詞綴）並回傳給客戶端生成地面掉落。
- **核心缺陷**：
  - **效能與延遲災難**：Coffee RO 屬於倖存者類割草遊戲，`3×` 加速配 `10×` `dropRateMult` 可達每秒 50–100+ 次擊殺，且單人模式是無狀態 HTTP API（`standalone.py`），並無戰鬥用 WebSocket。逐殺請求會造成嚴重的掉落延遲、壓垮 Python/PostgreSQL 交易，並破壞現有的離線寬容補送機制（`kB`/`gB`）。

### 2.2 方案比較表

| 評估維度 | 方案 A：Server Run Seed（決定性重算） | 方案 B：Client 上報明細 + 驗證 | 方案 C：擊殺時 Server 即時擲骰 |
| --- | --- | --- | --- |
| **準確度（地面 vs 結算）** | **100% 精準**（數學保證相同 `itemId` + `quality`） | 100% 精準（前提是驗證通過） | 100% 精準（甚至可含詞綴） |
| **防作弊強度** | **高**（無法偽造品質與物品；僅有理論上讀取記憶體 `seed` 預覽未來掉落的風險，但無法修改結果） | **低**（可任意偽造高品質與指定物品） | **最高**（客戶端完全看不到 seed，但擊殺數仍由客戶端回報） |
| **協議與客戶端改動量** | **極小**（上游 `Z4` / `dropSeeded` / `dropsIdx` / `restore` / `netPickup` 已就緒，且與 `boss-jewels.js` 一致） | 中等（需新增明細結構、重寫線上收集與補送邏輯） | 極大（需引入戰鬥即時連線與狀態機重構） |
| **執行期效能與延遲** | **零擊殺延遲、零額外 RPC**（`10×` 掉寶率下仍流暢） | 零擊殺延遲，結算 payload 較大 | 高延遲、伺服器高負載、無法承受割草頻率 |
| **組隊 Co-op / 斷線恢復相容性** | **原生相容**（`pn` 與 `restore` 已支援 `dropSeed` / `dropsIdx`） | 需額外改造 `gloot` 與 `restore` | 需重做多人同步架構 |

### 2.3 最終推薦
**推薦採用方案 A（Server Run Seed + 雙端決定性重算）**。它以最小的改動成本達成 100% 地面與結算一致，提供密碼學等級的防竄改能力，保持零擊殺網路開銷，並完全延續 Coffee 2.0 既有 `boss-jewels.js` 與上游引擎原生架構。

---

## 3. 防作弊與伺服器驗證設計

伺服器**絕不盲信客戶端**。在 `standalone.py`（`validate_run`）與 `scripts/native-api.js`（`case 'loot'`）中，針對每一筆上報的掉落索引執行以下多層驗證：

### 3.1 場次與擊殺邊界（既有 + 強化）
1. **怪物白名單與擊殺數**：`mob ∈ nativeRunMonsterPool(run.stage, run.extra_monsters)`；`kills[mob]` 為非負安全整數；總擊殺 `sum(kills) <= max(100, secs * 100)`；時間 `secs <= elapsed * speed + 10`（`standalone.py:637-652`）。
2. **競技場隔離**：`stage.arena === true` 時，不核發 `seed`，且 `dr` 必須為空物件（`native-api.js:469-472`）。

### 3.2 每隻怪的索引與數值驗證（Seeded 模式）
對 `dr` 中每個 `mob` 的陣列 `[gearIdx, cardIdx, gearDiscs, jewelDiscs?]`：
1. **格式與上限**：
   - `gearIdx`、`cardIdx`、`gearDiscs` 皆須為陣列；`gearDiscs.length === gearIdx.length`。
   - 設 `k = kills[mob] ?? 0`、`rolls = Math.max(1, Xe[mob].lootRolls ?? 1)`：
     - `gearIdx.length <= k * rolls`；非頭目另受 `cap.mob` 上限約束（`standalone.py:run_cap` 目前為無上限，保留相容）。
     - `cardIdx.length <= k`；若 `cardIdx.length > 0`，必須滿足 `Boolean(dg[mob])` 且非 `easy && boss`。
2. **嚴格遞增與去重（防重複領取同一殺）**：
   - `gearIdx` 內每個 `idx` 必須為安全整數、`1 <= idx <= k * rolls`，且**嚴格遞增**（`idx[i] > idx[i-1]`），直接杜絕重複索引。
   - `cardIdx` 內每個 `idx` 必須為安全整數、`1 <= idx <= k`，且**嚴格遞增**。
3. **`discovery` 合理範圍**：
   - `gearDiscs[i]` 必須為整數且 `0 <= gearDiscs[i] <= Math.round(vP * 1000)`（`vP = 3` → `0..3000`，與 `native-api.js:523` 頭目寶石一致）。
4. **觸發機率重算驗證（確保與難度、`dropRateMult`、組隊縮放一致）**：
   - 伺服器以場次快照的 `mult = run.request.mult`（建立場次時已通過 `run_cap` `[1, 20]` 與 `ceiling` 檢查）及快照的經濟參數重算：
     - 裝備觸發率：`m = 1 - Π_{e ∈ qi[mob]} (1 - min(1, ry(e.id, e.rate, boss) * mult))`。對每個 `idx ∈ gearIdx`，**必須滿足 `rr(seed, mob, idx, 0) < m`**。
     - 卡片觸發率：`partyFactor = (trip && !boss) ? 1 / len(trip.members) : 1`（詳見 6.5 節註記），`cardRate = (boss ? kl.boss : easy ? kl.mob * Lk : kl.mob) * mult * partyFactor`。對每個 `idx ∈ cardIdx`，**必須滿足 `rr(seed, mob, idx, 1) < cardRate`**。
     - **註（Co-op 菁英怪縮放細節）**：客戶端 `killEnemy`（`L904:178650`）對 `!e.elite && !e.def.boss` 套用 `1/partyCount`，但對 `e.elite` 不縮小（用 `1`）。因伺服器 `kills[mob]` 不區分一般怪與菁英怪，為避免隊伍中菁英怪掉卡被誤拒，驗證時伺服器對 Co-op 非頭目卡片觸發可採用**上界寬容**：允許 `rr(seed, mob, idx, 1) < cardRate_unscaled`（即 `partyFactor = 1`），同時保留 `cardIdx` 必須通過該怪物的基礎種子機率檢查（仍無法偽造未中籤的殺數）。
5. **物品 ID 與品質由伺服器決定性重算（零信任）**：
   - 裝備 `itemId`：伺服器從 `pool = (qi[mob] ?? []).filter(x => !Du(x.id))` 以 `bP(rr(seed, mob, idx, 2), pool)` 重算。自動保證物品必屬該怪掉表、非排除項。
   - 裝備 `quality`：伺服器以 `jk(rr(seed, mob, idx, 3), qualityWeights, floor, disc / 1000, easy, t3, stageTier >= Oi)` 算出原生品質，再呼叫 `coffeeDropGrade(itemId, nativeGrade, floor, stageTier >= Oi, false, () => rr(seed, mob, idx, 7))`。自動保證品質符合 `floor`（MVP `Fr=2`、Mini `iy=1`、一般 `0`）、Relic 階級門檻 `Oi` 與後台物品權重規則。
   - 卡片 `cardId`：以 `coffeeDropCard(dg[mob], () => rr(seed, mob, idx, 7))` 重算。

### 3.3 重放與並發保護
- 維持既有 `localro.runs` 的 `SELECT ... FOR UPDATE` 鎖定與請求主體 SHA-256 `intent` 比對（`standalone.py:502-508`）：
  - 相同 `intent` 重試：直接回傳原 `receipt['granted']` 並標記 `again: true`，不重複入倉。
  - 不同 `intent` 重試（竄改 `dr` 或 `kills`）：回傳 HTTP `409 intent`。

### 3.4 驗證失敗處理策略
- **採「整筆拒絕（Fail-Closed）」**：任何索引越界、重複、未通過 `rr(...)` 觸發檢查或 `disc` 非法，**拒絕整筆 `loot` op 並回傳 HTTP `400`（`loot.drops` / `loot.card`）**，不寫入 `accounts` 也不寫入 `runs.result`，與 `scripts/test-loot.py:74-79` 現有契約完全一致。
- **不採「靜默退回伺服器重骰」**：退回重骰會掩蓋前後端參數不同步的 Bug，且會讓玩家拿到與地面光柱不符的裝備，違背本設計的核心目標。
- **防止場次中管理員改設定造成誤殺**：建立場次（`POST /api/run`）時將當下的掉落經濟參數（`qualityWeights`、`cardMobRate`、`cardBossRate`、`eggMobRate`、`eggBossRate`、`dropRateMult`、以及 Tab 7 覆蓋規則快照）一併快照於該場次紀錄中，客戶端與伺服器對該場次都使用同一份基準，避免中途調整 `/config` 導致合法玩家結算失敗。

---

## 4. 詞綴（Affixes）決策

**決策：詞綴維持在結算時由伺服器 `coffeeCompleteGear(...)` 隨機生成，不在掉落當下固定。**

**理由**：
1. **地面完全不顯示詞綴**：地面掉落物只顯示物品圖示、品質顏色（地面發光與光柱）與物品名稱標籤；詞綴只會在結算後的「Te llevas」與背包提示中出現。玩家感受上不會有任何落差。
2. **強化安全性**：即使有人從瀏覽器記憶體偷看 `dropSeed`，也無法預知或挑揀「頂詞綴」神裝，因為詞綴仍完全由伺服器結算時的 `Math.random()`（`scripts/item-library.js:108-166`）決定。
3. **零相容性風險**：完全不改動 `coffeeCompleteGear`、`scripts/gear_affixes.py`、以及組隊 `partyGrant`（`scripts/party_loot.py:155-163`）的詞綴定型與重試邏輯。

> **明確保證範圍**：地面光柱、圖示與名稱標籤 **100% 保證「物品 ID（`itemId`）＋ 品質（`quality` / 顏色）」與實際入倉裝備完全一致**；裝備詞綴（`affixes`）則於結算時由伺服器 `coffeeCompleteGear` 隨機生成。

---

## 5. 協議變更與向後相容設計

### 5.1 `POST /api/run`（`standalone.py:run_reply`）
- **新增回傳欄位**：
  - `seed`（`int`）：當請求帶入 `sd: true` 且關卡非 `arena`、非 `story` 時，回傳 `1 <= seed <= 2**31 - 1` 的正整數（`secrets.randbelow(2**31 - 1) + 1`）。
  - **持久化方式**：在 `localro.runs` 新增欄位（或透過 `localro.services` 存 `run-seed:<run_id>`，或擴充 `reward_rules` 旁的獨立 JSONB 欄位 `drop_snapshot`），**絕對不要修改 `runs.request`**，以免破壞 `standalone.py:422` 的重試等價檢查（`old['request'] != b` → `409 intent`）。
  - 同一份 `drop_snapshot` 同時儲存 `seed` 與開局當下的 `qualityWeights`、`cardMobRate`、`cardBossRate`、`eggMobRate`、`eggBossRate`、`dropRateMult`、以及 Tab 7 的覆蓋摘要（見 6.6 節）。
- **客戶端零改動解析**：`reference/main.js` 的 `Z4()`（`L251:46350`）已經寫好：
  `v = b && Number.isInteger(p.seed) && p.seed > 0 ? p.seed : null`，並存入 `Kt(m.id).seed` 與 `W.dropSeed`。

### 5.2 `POST /api/op`（`op: 'loot'` 與 `op: 'gloot'`）
- **Seeded 模式 `dr` 格式**（沿用上游 `dropsIdx`）：
  ```json
  {
    "dr": {
      "poring": [
        [3, 19],
        [12],
        [450, 500]
      ],
      "gef_argiope": [
        [1],
        [],
        [1200],
        { "1": 1200 }
      ]
    }
  }
  ```
  - `values[0]`：`number[]` — **已拾取**且觸發裝備掉落的擊殺序號（嚴格遞增，`1..kills*lootRolls`）。
  - `values[1]`：`number[]` — **已拾取**且觸發卡片掉落的擊殺序號（嚴格遞增，`1..kills`）。
  - `values[2]`：`number[]` — 對應每筆 `values[0]` 的 `Math.round(Math.min(vP, discovery) * 1000)`（長度等於 `values[0].length`）。
  - `values[3]`（選填，僅吉芬等寶石關卡頭目，或 `null` 佔位）：`{ [killIndex]: discMillis }` — 取代原本 `dropsBy[mob][2]` 的頭目寶石 `discovery` 記錄，避免與 `dropsIdx[mob][2]`（裝備 `gearDiscs`）碰撞！（詳見 6.9 節）。
  - `values[4]`（選填，或 `null` 佔位）：`{ mob?: killIdx, princess?: killIdx }` — **已拾取**的寵物蛋擊殺序號（stream `8` 對應 `$n[mob]`，stream `9` 對應 MVP `npc_princess`）。未拾取的寵物蛋不列入，結算不核發。
  - `values[5]`（選填）：`Array<[type, id, killIdx, arg]>` — **已拾取**的 Tab 7 `kill` 範圍覆蓋掉落（`'kg'` / `'kc'` / `'ke'`），依對應決定性 stream 驗證。
- **`tick`（`vf()` / `lT()`）vs 最終結算（`kB()` / `gB()` / `xB()`）**：
  - `vf()`（`reference/main.js:L251:49850`）定期送出 `{ op: "tick", rk: lT() }`，目前 `standalone.py:493` 直接回傳 `{'ok': True}`，不影響結算；`lT()` 自動帶 `dr: W.dropsOut()`，無需調整。
  - `kB()`（局末結算，`L251:51693`）、`gB()`（逾時／斷線後由 `late` 補送，`L251:50276`）、`xB()`（隊伍 `gloot`，`L251:52280`）皆送出相同的 `{ key, kills, secs, disc, dr, sk }`，`dr` 均來自 `W.dropsOut()`。

### 5.3 向後相容（舊客戶端、部署中進行的場次、既有測試）
1. **雙格式自動判別（`scripts/native-api.js`, `case 'loot'`）**：
   - 若該 `run` **沒有 `drop_seed`**（部署前已開局的進行中場次，或像 `scripts/test-loot.py` 這樣不帶 `sd: true` 的呼叫），走原本的計數模式 `values = [nGear, nCard, jewelDiscs?]`。
   - 若該 `run` **有 `drop_seed`**，但收到的 `dr[mob]` 屬於舊格式（`typeof values[0] === 'number'`，例如快取未清的舊版客戶端），同樣可平滑退回舊格式處理（或視需求在過渡期後移除）。
   - 當 `Array.isArray(values[0])` 且 `run` 具有 `drop_seed` 時，走新的 Seeded 決定性驗證與核發路徑。
2. **零停機部署相容**：部署期間已在場內的玩家不會中斷或被誤拒，下一場新開局自動切換為精準掉落模式。

---

## 6. 邊界案例與相關系統相容性

| 編號 | 系統 / 邊界案例 | 處理方式與關鍵細節 |
| --- | --- | --- |
| **6.1** | **卡片（Cards）** | `dropSeeded` 透過 stream `1` 決定是否掉卡、stream `7` 呼叫 `coffeeDropCard(cardId, () => rr(seed, mob, idx, 7))` 決定變體，生成 `dropPickup("drop", x, y, 1, cardId, Gn, mob)`。既有的光柱與名稱標籤（`pickupLabelInfo`, `L904:198150`）已支援 `kind === "drop" && value === 1`，會直接顯示紫金光柱、浮動卡片圖示與正確卡片名稱。 |
| **6.2** | **寵物蛋（Eggs）與拾取門檻** | 改為在 `coffeeSeededExtraDrops` 與 `native-api.js` 同步使用 **stream `8`**（一般／頭目對應 `$n[mob]`）與 **stream `9`**（MVP 擊殺對應 `npc_princess` 0.5%）：雙方對未擁有的寵物以 `rr(seed, mob, killIdx, 8/9) < min(1, rate * mult)` 判斷。地上生成 `dropPickup("egg", ...)` 並附 `dropMeta`；**僅在玩家實際拾取後**才將擊殺序號寫入 `dropsIdx[mob][4]`（`{ mob?, princess? }`），伺服器依此決定性驗證並核發；未撿取的蛋不核發（修正 Phase A 原稿「無需 `dr` 欄位」之描述以符合拾取門檻需求）。 |
| **6.3** | **神秘球（Mystery Drops）** | 當 `W.dropSeed !== null` 時，`dropMystery()`（`L904:182038`）第一行即分流至 `this.dropSeeded(...)`，不再生成紫色神秘球 `mystery`。`mystery` 僅保留作為 `dropSeed === null` 的相容降級路徑。 |
| **6.4** | **寶箱（`chest`）與季節扭蛋球（`ball`）** | `chest` 為局內 Roguelike 道具三選一（`tryOpenChest`），不入帳號倉庫，不受影響。`ball`（季節關卡）已由 `seasonBall()` 與 `native-api.js:555-562` 依頭目／群組擊殺決定性發放，維持不變。 |
| **6.5** | **組隊 Co-op（`netPickup`, `groupPool`, `partyGrant`, `gloot`）** | 組隊模式中僅房主（非 `coop.replica`）在 `killEnemy()` 呼叫 `mysteryDrop()` → `dropSeeded()`，並透過 `pn` 封包將 `[nid, "drop", x, y, value, ref, quality]` 廣播給全隊隊友（`L1093:73650`），隊友經 `netPickup()` 看到完全相同的裝備圖示與品質光柱。結算時房主送出 `gloot`（附房主 `run` 的 `dropsIdx`），伺服器用房主的 `drop_seed` 重算出相同的 `itemId` + `quality` 放入 `trip.loot.drops`（`groupPool: true`），後續 Need/Greed（`gpick`）與 `gclaim`（`partyGrant`）分配的正是地上看到的那批裝備與品質。 |
| **6.6** | **Tab 7 單項掉率覆蓋（`drops` / `cardRates` / `equipmentRates`，`kill` vs `settlement` scope）** | **高風險細節**（`scripts/native-api.js:535-538, 563-596`）：<br>1. `settlement`（`@run`）範圍的覆蓋原本就是通關結算額外獎勵，不屬於地上怪物掉落，維持結算時發放並顯示於「Te llevas」。<br>2. 當某裝備/卡片在 Tab 7 設定了覆蓋時，伺服器在自然掉表迴圈會以 `keep = !Object.hasOwn(overrides, id)` **靜默丟棄**該自然掉落，改跑 `perKill` / `equipmentRates` 獨立擲骰。若客戶端不知情，地上會看到該裝備但結算卻憑空消失！<br>3. **解法**：在 `POST /api/run` 快照並下發 `dropOverrides`（僅需包含被覆蓋的 `gearIds`/`cardIds` 與 `kill` scope 規則），讓客戶端在 `dropSeeded` 中：(a) 跳過被 `overrides` 取代的自然掉落；(b) 若有 `kill` scope 覆蓋，使用專屬 stream（如 stream `10+`）與伺服器同步決定性擲出並在地上生成 `dropPickup("drop", ...)`，確保零落差。 |
| **6.7** | **`dropRateMult`（`economyRules.dropRateMult`、`DT`、`run_cap` `1..20`）** | `scripts/game-environment.js:186` 包裝 `DT()` 並夾在 `[1, 20]`，與 `standalone.py:run_cap`（`L628`）一致。在高倍率（如 `10×`）下，每場即使掉落 2,000 件裝備，`dropsIdx` 的兩個整數陣列也僅約 4,000 個元素（~20 KB JSON），遠低於 `standalone.py:bounded()` 的單陣列上限 20,000（`L99`）。 |
| **6.8** | **`GS` 靜態快照與 `economyRules.qualityWeights` 同步（含 Phase B 實作修正）** | 稽核發現 `reference/main.js` 在模組載入時一次性計算 `GS = Ue.map(a => a.weight)`，且原 `scripts/game-environment.js:205` 誤寫為 `Ue[i] = eco.qualityWeights[i]`（會覆寫 `Ue[i]` 物件結構）。Phase B 已修正為更新 `Ue[i].weight` 與 `GS[i]`，並於 `dropSeeded` 與 `native-api.js` 共同讀取場次快照的 6 維 `qualityWeights` 陣列，同時將 `discovery` 夾在 `[0, vP]`（`0..3000`）以確保雙端完全一致。 |
| **6.9** | **吉芬頭目寶石（`scripts/boss-jewels.js`）欄位碰撞（含 Phase B 實作修正）** | **關鍵相容修補**：目前 `coffeeBossJewelPickup()`（`scripts/boss-jewels.js:24-27`）將寶石 `disc` 寫入 `this.dropsBy.get(key)[2]`。啟用 `dropSeed` 後，`dropsOut()` 改回傳 `this.dropsIdx`，且 `dropsIdx[mob][2]` 已被裝備 `gearDiscs[]` 佔用。因此 `boss-jewels.js` 與 `native-api.js:nativeJewelReport` 在 `dropSeed !== null` 時將寶石 `disc` 物件改放於 `dropsIdx[mob][3]`（保留 `dropsBy[mob][2]` 給舊模式）。此外，Phase B 測試發現原本 `scripts/prepare-client.py:114` 僅在 `jewelSeed` 存在時停用上游 `dropJewel`，導致 `pyramid` 等非綠寶石的 Tier 2+ 關卡在啟用 `dropSeed` 後誤觸發上游 `dropJewel` 寫入陣列至 `dropsIdx[mob][3..4]`；已改為無條件停用上游 `dropJewel`。 |
| **6.10** | **競技場（`stage.arena`）** | 不發放 `seed`，`dr` 必須為空，維持既有規則。 |
| **6.11** | **中途斷線、重載與交易（Trading）** | - 斷線／重新整理：`reference/main.js` 已經在局中存檔/還原（`L904:94307, 97305`）保存 `dropSeed` 與 `dropsIdx`，並在結束時寫入 `late.rk.dr` 供 `gB()` 於 6 小時內自動補送。<br>- 永久斷線不重連：與現況相同，不會送出 `loot` op 也不會入倉。<br>- 交易（Trading）：只操作已寫入 `account.inventory` 的 `granted` 物品，資料結構完全不變，**零影響**。 |

---

## 7. 本設計明確「不做」的事項

- **不改動任何基礎掉率數值或品質機率曲線**（`ry`、`kl`、`un`、`Ue` 權重、`DT` 難度公式均維持原樣）。
- **不改動光柱視覺特效與 UI 樣式**（`reference/shared.js` 的 `addBeam` / `hJ` 屬於另一條並行任務，本設計直接透過 `dropPickup("drop" / "egg")` 無縫銜接既有光柱）。
- **不改動詞綴系統與交易系統**（`coffeeCompleteGear`、交易鎖定與投影邏輯維持現狀）。
- **不引入擊殺即時 WebSocket 或逐殺 HTTP API**。
- **不刪除舊版 `[nGear, nCard]` 結算相容路徑**（至少保留至所有進行中場次與測試過渡完成）。

---

## 8. 測試與驗證計畫（Phase B 實作後）

### 8.1 單元與引擎一致性測試（Node `.mjs`）
1. **新增 `scripts/test-accurate-drops.mjs`**：
   - 使用固定 `seed`、多組 `stage`（含 T1 `prontera`、T2 `geffen`、T3 Relic 關卡、Easy 模式、`t3 > 0`）、不同 `discovery`（`0`、`1.5`、`3.0`）與 `dropRateMult`（`1×`、`10×`）。
   - 模擬客戶端 `dropSeeded()` 邏輯收集每筆地面顯示的 `(kind, itemId, quality)` 與 `dropsIdx`，送入 `nativeTransaction(doc, { op: 'loot', ... }, run)`。
   - **斷言**：`granted.gear` 每一筆的 `(itemId, quality)` 與地面顯示清單**逐一完全相等**；`granted.cards` 與地面卡片完全相等；`granted.eggs` 與地面寵物蛋完全相等；詞綴仍由 `coffeeCompleteGear` 正常生成。
   - **拾取門檻（Pickup-Gating）斷言**：已生成但未撿取的裝備、卡片與寵物蛋**絕不核發**；僅實際撿取的索引（即使亂序撿取後排序上報）才會核發。
   - 測試 `coffeeDropGrade`（含自訂物品品質權重）與 `coffeeDropCard`（含卡片變體）在雙端使用 stream `7` 後結果 100% 一致。
   - 測試 Tab 7 `overrides`（`kill` scope 取代自然掉落、`@run` scope 結算獎勵）與 `qualityWeights` 動態覆蓋。
2. **防作弊負向測試**：
   - 重複 `gearIdx`（如 `[3, 3]`）、非遞增（`[5, 2]`）、越界（`0` 或 `> kills * lootRolls`）→ 拒絕 `400 loot.drops`。
   - 偽造未通過 `rr(seed, mob, idx, 0) < m` 的擊殺序號 → 拒絕 `400 loot.drops`。
   - 偽造未通過 `rr(seed, mob, idx, 1) < cardRate` 的卡片序號，或對無卡片怪物／Easy Boss 宣告卡片 → 拒絕 `400 loot.card`。
   - `gearDiscs.length !== gearIdx.length` 或 `disc < 0` / `disc > 3000` → 拒絕 `400 loot.drops`。
   - 驗證所有失敗案例皆不寫入帳號存檔與 `runs.result`。

### 8.2 整合測試（隔離式本地 PostgreSQL + `standalone.py`）
1. **新增或擴充 `scripts/test-loot.py`**（使用 `COFFEE_ISOLATED_TEST=1` 針對獨立測試 DB）：
   - 完整跑通 `POST /api/run`（帶 `sd: true`，取得 `seed`）→ 腳本化模擬擊殺、拾取、組裝 `dropsIdx` → `POST /api/op`（`op: 'loot'`）→ 驗證回傳 `granted` 與地面預期完全一致、重複送出同 `intent` 回傳 `again: true`、竄改 `dr` 回傳 `409 intent`。
   - 驗證吉芬頭目關卡同時有 `gearIdx` + `jewelDiscs`（`values[3]`）時，裝備與頭目寶石皆正確結算。
   - 驗證組隊流程（`gloot` → `gpick` → `gclaim`）中，房主地面掉落與最終隊員領取的裝備 `(itemId, quality)` 一致。
2. **既有回歸測試套件（必須全數維持 PASS）**：
   - `scripts/test-loot.py`（含舊版無 `sd` 計數模式向後相容）
   - `scripts/test-drop-rates.mjs`
   - `scripts/test-drop-rate-mult.mjs`
   - `scripts/test-geffen-jewels.mjs`
   - `scripts/test-party-api.py` / `scripts/test-party-expedition.py`
   - `scripts/test-gear-affixes.mjs` / `scripts/test-loot-ui.cjs`

---

## 9. 部署與線上驗證計畫（Phase B 核准後）

1. **分支與建置**：
   - 於 `loot-beams`（或合併 `loot-beams` 後的新功能分支，如 `accurate-drops`）進行 Phase B 實作。
   - 執行 `python3 scripts/prepare-client.py` 重新產出 `client/build/*` 與 `native-engine.mjs`。
   - 若需新增 DB 欄位（如 `localro.runs.drop_snapshot`），以冪等 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 遷移處理（或使用既有 `localro.services` 鍵值對，達成零 schema 風險）。
2. **部署前閘門（Gate）**：
   - 全數通過第 8 節的單元與隔離 DB 整合測試。
   - 確認 `GET /api/health` 回報 `ok: true` 與正確 `build` / `localVersion`。
3. **線上實機驗證**：
   - 以實際帳號開啟一場一般關卡（建議於 `/config` 暫時調高 `dropRateMult` 或使用頭目關卡加快出現紫／橘光柱）。
   - 記錄戰鬥中地面出現的具體掉落物（物品名稱、圖示、光柱顏色／品質，含裝備、卡片、若觸發則含寵物蛋與頭目寶石）。
   - 完成或結束該場次，比對結算畫面「Te llevas」與背包中標記 `NEW` 的裝備：確認每一件的 **物品名稱（`itemId`）與品質顏色（`quality`）100% 吻合**，且詞綴正常生成。
   - 重新整理瀏覽器驗證存檔持久化無誤，並確認 `/api/health` 無 500 錯誤日誌。

---

## 10. Phase B 實作交接清單（待使用者核准設計）

1. **`standalone.py`**：`POST /api/run` 在 `sd: true` 且非 `arena`/`story` 時產生並持久化 `drop_seed` 與經濟快照，於 `run_reply()` 回傳 `seed`（與必要覆蓋摘要）；`op: 'loot'` / `party_loot.roll` 將 `drop_seed` 與快照傳入 `nativeTransaction`。
2. **`scripts/native-api.js`**：在 `case 'loot'` 新增 Seeded 決定性驗證與核發路徑（重算 `rr`/`bP`/`jk`/`coffeeDropGrade`/`coffeeDropCard`、決定性蛋 stream `8/9`、支援 `values[3]` 寶石 `disc`），並保留無 `drop_seed` 的舊版相容路徑。
3. **`scripts/boss-jewels.js`**：當 `game.dropSeed !== null` 時，將頭目寶石 `disc` 寫入 `dropsIdx[mob][3]` 而非 `dropsBy[mob][2]`。
4. **`scripts/prepare-client.py` & `scripts/game-environment.js`**：
   - 確保 `dropSeeded()` 使用動態 `qualityWeights`（而非載入時靜態 `GS`）與確定性 `coffeeDropGrade` / `coffeeDropCard`（stream `7`）。
   - 於 `dropSeeded()` 加入決定性寵物蛋掉落（stream `8/9`）與 Tab 7 覆蓋同步處理。
5. **測試套件**：補齊 `scripts/test-accurate-drops.mjs` 與 `scripts/test-loot.py` 案例，執行完整回歸測試。
