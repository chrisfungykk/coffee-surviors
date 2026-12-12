# Phase 3 手機實作紀錄

2026-12-12 · 本機候選版 · [計劃](../plans/phase-3-implementation-plan.md) · [逐場數據](phase-3-runs.csv) · [技能素材](phase-3-effects.md)

## 手機試玩路線

用已經完成尼芙菲姆嘅 Base 99／Job 70 騎士領主，帶 GS 640 裝備去普隆德拉。點女武神旁邊嘅三轉導師。確認前先取消一次，再入預覽。確認後應該見到原有 70 點天賦、裝備同專精，Job 1 另有一點。只投一招時，只要呢招符合裝備及技能規則，而且權重為正，首次選技就會見到佢。起始武器佔最左邊一格，分隔線右邊仲有七格。

| [轉職前](phase-3-mobile/confirm.png) | [角色頁](phase-3-mobile/sheet.png) | [龍騎](phase-3-mobile/meadow.png) | [落地](phase-3-mobile/foot.png) |
| --- | --- | --- | --- |
| ![保留項目](phase-3-mobile/confirm.png) | ![騎乘身體](phase-3-mobile/sheet.png) | ![騎龍](phase-3-mobile/meadow.png) | ![步行](phase-3-mobile/foot.png) |

斯普倫迪德中央係石製羅盤，左右兩道溪流各有三個淺灘。引怪時可以繞外圈，王戰要預留橫移空間。尼德霍格的影子用固定次序出招，睇腳位同青色逃生提示。直線、圓環、圓形分別有 2.25、2.60、2.35 秒預警，命中後最少有 2.4 秒空檔。呢個王戰係本作改編。

| [直線](phase-3-mobile/boss-zh-TW-0.png) | [圓環](phase-3-mobile/boss-zh-TW-1.png) | [圓形](phase-3-mobile/boss-zh-TW-2.png) |
| --- | --- | --- |
| ![側移](phase-3-mobile/boss-zh-TW-0.png) | ![留在圈內](phase-3-mobile/boss-zh-TW-1.png) | ![離開中心](phase-3-mobile/boss-zh-TW-2.png) |

![英文橫向王戰](phase-3-mobile/boss-en-2.png)

單人暫停有兩個選擇。「儲存進度並離開」保留場次。「結算並回城」顯示永久經驗值、拾取數量同本場重設項目。組隊掉落要等伺服器分配。存檔點結算會先核對伺服器狀態，再交回已拾取物品嘅索引。

| [離場前](phase-3-mobile/preview.png) | [存檔點](phase-3-mobile/checkpoint.png) | [已結算](phase-3-mobile/settled.png) |
| --- | --- | --- |
| ![預覽](phase-3-mobile/preview.png) | ![存檔點結算](phase-3-mobile/checkpoint.png) | ![永久收益](phase-3-mobile/settled.png) |

## v3.1 可重現結果

由 `rename-myragnarok` 嘅 `9bfab4b` 開始，設計資料沿用 `e7ae8eb`。第一段交付係 `phase-3-mobile` 嘅 `ee97438`，轉職及關卡整合喺 `phase-3-thirdjob`。正式部署要另外核准。原始 GRF、壓縮檔、測試資料庫同登入資料唔入 Git。

- 伺服器測試用獨立 PostgreSQL 18。11 個設定、15 個三轉交易、9 個入場同結算、29 個轉生、11 個倉庫、2 個隊伍同 5 個存檔權限案例通過。測試包括雙分頁同時確認、回滾、停用期間恢復舊場次，同一筆結算重送。
- 兩條手機旅程都用真實 HTTP 同資料庫。確認轉職後截斷回覆，經讀檔辨識已成功。直向 Chromium 觸控測試嘅即時結算帶走 2,750 Base EXP，存檔點結算帶走 3,850。兩次重載都保留原有 70 點。測試透過程式呼叫正式關卡入口，靜態素材從同一份 checkout 讀取。
- 16 條路線都能以合法裝達到 T4 GS 640、T5 GS 800。80 個職業主動節點對應 74 招。包括首點及滿點、方向、機甲內外治療、魔導機甲催化劑、四種元素傷害、毒、精靈替換、製造金幣及金塊。金幣令 100 Zeny 變 110，金塊令拾取半徑增加，兩者可共存。
- 王戰截圖使用合成角色並提早召王。16 職身體測試用真實瀏覽器載入同一張地圖，再按職業配七招。手機模擬無法證明 Safari 實機速度、音效播放、耗電、低記憶體重載，亦無法代替首次玩家可用性試玩。

## 收益同第七格

以下按九場中位數整理。兩職用 GS 640、同一組素質、Job 50，Base 99／107／125 各試三個種子。測試用遊戲原生戰鬥邏輯，固定走位同選卡策略，唔開無敵。每分鐘中位數按每場獨立計。三個等級用同樣素質，並無花掉後續升級多出嘅點數。

| 職業 | 地圖 | 勝場 | 秒數 | Base EXP | Base 每分鐘 | 第七格秒數 | 受傷 | 催化劑 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 盧恩騎士 | T4 | 9/9 | 697.35 | 32,788 | 2,826 | 57.58 | 12,631 | 0 |
| 盧恩騎士 | T5 | 9/9 | 705.73 | 13,167,475 | 1,116,367 | 78.65 | 17,218 | 0 |
| 機械工匠 | T4 | 9/9 | 740.02 | 32,891 | 2,668 | 60.38 | 22,547 | 50 |
| 機械工匠 | T5 | 9/9 | 744.37 | 13,095,975 | 1,055,602 | 73.82 | 24,888 | 89 |

保留 B 組。普通怪戰鬥等級 100，EXP 計算等級跟隨玩家，`mobExp=275`。相同種子下，Base 107、125 收益冇跌。全清約 194–195 場可以賺到 25.5 億 Base EXP。假如陣亡、走位或者裝備改變，實際場數會唔同。Job 50 測試記錄係原始收益，滿級後唔會再入帳。Job 1 另試第一招，盧恩騎士 501.77 秒陣亡仍升到 Job 20，機械工匠 704.85 秒清關升到 Job 23。

六對 Base 107 場次保留相同頭六格、同一個時點實際抽到嘅選擇。龍息相對靈氣劍快 28.71 秒。格擋相對霸體少受 3,357 傷害，慢 2.33 秒。機械工匠有一場換成武器強化快 19.12 秒，代價係多受 5,441 傷害。選卡後會影響之後嘅候選同擊殺次序，呢組比較只反映成場配搭。

CSV 嘅 benchmark 係上述 36 場，pairs 係 12 場，第七格以 slots 最後一項為準。roster 係 16 職單一種子，tuned 係三職改用較闊走位同 DEX 配搭。job1 只投一點。各批按開發順序執行，基準組早於技能特效同製造金幣修訂。留白表示當批無收集該欄。bags 只計原生模擬拾到嘅裝備，線上掉落另做伺服器驗證。

## 建置、更新同回退

1. 喺乾淨工作樹跑 `python scripts/verify-phase3.py --baseline`。主程式同 native engine 由固定 reference 加上補丁產生，native engine 唔入 Git。要先建置先可以跑 `docker build`。
2. `node scripts/phase3-battles.mjs` 跑兩職對照。分別加 `--pair`、`--fresh`、`--roster`、`--tuned` 跑額外批次。結果喺 `var/phase3-battles/`。觸控流程見 `scripts/test-phase3-journey.py` 同 `--checkpoint`。王戰同全職業畫面見 `scripts/test-phase3-boss-ui.py` 同 `scripts/test-phase3-roster.py`。
3. 素材來源係用戶本機提供嘅資料。角色、騎乘、五種新地圖怪同王用 `scripts/phase3-art.py` 轉出 44 張動作圖集。宮廷樂師同浪姬舞者各用現有一款身體。地形由 `scripts/phase3-meadow.py` 根據三塊草地及道路貼圖繪製，重用項目內嘅吉芬模型同水面，連碰撞、縮圖同卡面一齊產生。音樂由 `scripts/phase3-music.py` 合成 32 小節，約 66 秒。一般建置直接使用轉換成品。
4. 只喺隔離測試庫用 `COFFEE_ISOLATED_TEST=1` 跑 `scripts/test-phase3-upgrade.py`。3.1 先產生兩個帳戶，再用 `pg_dump -Fc` 備份同 `pg_restore --exit-on-error` 還原至新庫。3.2 對還原庫再跑一次。另一組兩邊都加 `--off`。
5. 未寫新格式前可回復經驗證嘅舊版。有 rank 4、Base 100+ 或 T5 存檔後只關閉新轉職、第二波同 T5 入場，留低相容程式畀現有玩家讀檔同結算。逐角修復前比對目前 revision、進階前備份同其後合法收益。
