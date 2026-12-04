# Coffee 1.0 核心玩法與程式索引

以下路徑均從遊戲專案根目錄起算。資料表提供基礎值；同一怪物在波次、難度設定或組隊倍率不同時，實戰值也會改變。

## 一場遊戲的三層成長

| 狀態與壽命 | 玩家在此層做的決定 | 新機制要接的位置 |
| --- | --- | --- |
| 永久角色與帳號 | 選職業、分六素質、配天賦與裝備。角色的 Base Lv、Job Lv 分開成長，帳號背包保存物品實例。 | 穿戴查職業、部位、實例 UID 與持有者。角色成長查 `characters.v1`；背包、卡片、材料查 `account.v1`。 |
| 單場副本 | 角色帶入配裝，走位、攻擊、擊殺、收集經驗，選本場技能、寶箱與神祇。 | 將短效狀態綁本場。改動技能後，以實際選牌、命中和屬性重算核對效果。 |
| 離場與結算 | 擊殺來源、戰果與伺服器開場設定決定可領收益。劇情、組隊選裝、塔層有自己的進度。 | 視覺掉落、可領物和永久存檔逐一對帳。重送同一次領取、斷線後恢復、換角色再開一場，都要能對應到同一場或全新場次。 |

## 地圖、怪物與戰鬥

- **空間。** `client/assets/maps/<map>/map.json` 描述地形、模型、碰撞檔及其網格尺寸。以 `byalan_field` 為例，地形 140 × 140、碰撞 280 × 280。做窄路、跳區、王房時，從可走格驗證出生點、導航、投射物與退路。地圖預覽圖位於 `client/assets/stages/`。
- **關卡。** `client/rules.json` 的 `stages[stageId]` 連結地圖、音樂、波次、頭目時間、`runLength`、`jobCap` 與 `jobExp`。`story` 是進度清單，內含建議等級、裝備分數門檻及頭目。解鎖另查引擎的 `gsOk`、`mvpOk`、`jobOk`、`storyOk`。普通關卡進入最終頭目流程時可能清場並切換時鐘；`runLength` 不能直接當成通關判定。劇情、塔層、競技場各自讀專屬流程。
- **波次。** 時間使用秒，普通波依 `from <= waveTime < to` 選取，使用生成累積量抽取怪物。可由 `pool` 或混合池抽選。難度、隊伍人數倍率與開場漸進係數會影響生成率與同場數量門檻；王戰、暫停刷怪與緩衝期可中止普通生成。怪潮及召喚另計。粗估供給用「秒數 × 每秒生成」；實測記錄峰值與擊殺數。後台額外怪物會併入每一波，所以只想在末波登場的怪物要寫在特定波的池裡。
- **怪物。** `monsters[id]` 提供 level、hp、speed、damage、exp、radius。可選欄位如 `boss`、`fuse`、`hatch` 由對應行為讀取。`spawnEnemy` 會套用場內成長、菁英與組隊等規則；一般怪的 HP、攻擊、經驗各可受不同倍率影響。`stage.ramp` 可將前段值逐漸拉回完整倍率。舉例，現有海域的 `ramp.full=450`、`ramp.hp=.27`、`early.hp=.25`，起始波的 ramp HP 分量為 0.0675，450 秒時為 1。最終 HP 還要套用其他層。
- **頭目。** `bosses[].t/id` 負責何時出場；招式、召喚、血量門檻行為在執行引擎內另行登錄。搜尋 `kraken_leg` 可追到一般召喚與半血召喚。設計至少交代預警、命中形狀、出招後空檔、近戰可站處，以及同場其他技能能否封死退路。
- **戰鬥回饋。** 移動、命中、施法、持續傷害、暫停分別有狀態與時間。查 `hurtPlayer`、`ignite`、`logDamage`、`rollChoices`。例如燃燒會把前一段未結算的剩餘傷害帶入後續計算；設計刷新或疊層前須指定同目標重複命中的結果。

## 角色、技能與單場經濟

- **三種等級。** 永久 Base Lv 決定可分配素質預算；Job Lv 牽涉天賦點與職業進度；副本 Lv 決定當場升級選擇與技能神祇階段。六素質換算、合法配點範例見職業參考。
- **副本升級。** 當前等級 L 的下一級需求為 `max(4, ceil((6 + 7L + 0.8L²) × min(1, 0.35 + 0.65(L−1)/24)))`。例：Lv.1 需 5，Lv.10 需 93。每次升級給一次選擇。屬性重算時，當場等級對傷害乘上 `1 + 0.03(L−1)`，對最大 HP 乘上 `1 + 0.005(L−1)`。以實際帶裝角色的總值衡量新技能。
- **技能池。** `rollChoices` 組合新技能與既有技能升級，通常最多三張；沒有合適選擇時有備用藥水。首選有職業起始技能邏輯；職業、已學技能、武器、盾牌、放逐和欄位都會影響候選。一般一轉最多四個技能欄，二轉五個。屬性重算從職業基底開始，套入配裝、本場道具、被動與增益、六素質換算及副本等級，最後處理上限。例如此步驟將寶箱折扣與常駐減傷各限制在 60%，迴避限制在 50%。
- **寶箱。** 普通定價為 `round((30 + 25n + 1.5n²) × (1 − 折扣))`，n 是已開數。無折扣前兩箱為 30、57 Zeny。競技場可指定價格。抽選讀取已佔用槽、放逐和適用性；開箱流程另有免費機率、空候選處理。輸入欄位及單位見 `admin/rewards.json`。
- **技能神祇。** 一般副本在 Lv.20 且有適用技能時可指定技能；綁定後 Lv.20／30／40 的基礎階數為 1／2／3。技能神祇使用 `skill` 槽；寶箱神器使用 `deity` 槽。塔模式另有抽取流程。後台的 `deity.<技能>.ranks` 是效果階數倍率。
- **測試場。** `scripts/damage-training.js` 的 `coffeeRunEditor` 以「當場等級 − 起始等級 − 已選次數」計算剩餘技能選擇。寶箱數與 Zeny 由固定種子的參考波次經濟估算；降級或重置會重建場次。測試場能隔離技能表現；新地圖的刷怪、寶箱供給與實際通關要進該地圖驗證。
- **掉落。** 基礎查 `drops`、`cardDrops`、`petDrops`、`qualities`。來源資格、品質選擇、是否可領是不同步驟。品質表有六級，基本權重不等同每殺一怪的百分比。新增召喚或孵化怪時查 `nativeRunMonsterPool` 的遞迴來源，再決定是否發獎。像綠寶石這類限定資源另有關卡、頭目和次數規則。

## 找到實作與驗證入口

| 需求 | 從哪裡追 | 如何驗收 |
| --- | --- | --- |
| 新地圖、怪物、頭目行為 | 先讀 `client/rules.json` 快照，再對照 `native-engine.mjs` 的 `preservedRules`、`spawnEnemy`、`nativeRunMonsterPool`；素材查 `client/assets/manifest.json`。 | 實進新圖，測可走格、各波交界、頭目出場與死亡、失敗離場；組隊另測同步。 |
| 新職業、技能、天賦 | 共用規則在 `client/build/soul_linker-JI7_ZzFw.js`；同類技能 ID 可追到建構器、標籤及天賦。`admin/talents.json`、`admin/rewards.json` 是可讀目錄。 | `scripts/test-gameplay-skills.mjs`、`scripts/test-talent-rules.mjs`、`scripts/test-equipment-rules.mjs`。查候選、命中、派生素質及重載配裝。 |
| 後台規則與場內效果 | `scripts/environment.py` 驗證輸入，`scripts/game-environment.js` 選場次規則，`client/build/coffee-rewards.mjs` 依欄位合併全域與關卡覆寫。 | `scripts/test-dungeon-rewards.mjs`、`scripts/test-admin-ingame.cjs`；測預設、單關覆寫、還原，再開另一場檢查。 |
| 永久掉落與領取 | `standalone.py`、`scripts/native-ledger.mjs`、`nativeTransaction`、`scripts/party_loot.py`。劇情選獎另查 `scripts/story-save.js`；塔層查 `tower.py`。 | `scripts/test-drop-rates.mjs`、`scripts/test-geffen-jewels.mjs`、`scripts/test-party-expedition.py` 和 `scripts/test-gameplay-restart.py`。 |
| 生成後的程式與目錄 | `scripts/prepare-client.py` 從 `reference/main.js`、`reference/shared.js` 與本地擴充產生瀏覽器和模擬引擎；天賦與獎勵目錄各有 `scripts/export-*-catalog.mjs`。 | 找到可重建的來源再修改。重新產生後，對照客戶端顯示、模擬及伺服器判定。部分大型測試需要先產生 `var/` 內對應的 fixture，查各測試開頭。 |
