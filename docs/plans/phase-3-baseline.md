# Phase 3 首批驗證紀錄

2026-12-12 · `phase-3-mobile` @ `6d8c1b5` · 包 0／1 · 手機版

發版起點為 `rename-myragnarok` @ `9bfab4b4d824aa0e3880d8dafee658a9cfcbe732`。設計稿沿用 `phase-3-design` @ `e7ae8eb`。開發用獨立 worktree 同臨時 PostgreSQL 18.7。未改線上服務、玩家存檔或發版分支。原始參考檔留喺本機，建置無需讀 GRF 或 ZIP。

[實作範圍](phase-3-implementation-plan.md) · [逐級收益、職系配裝、戰鬥及 T5 場數比較](phase-3-exp-study.md) · [覆核紀錄](../reviews/phase-3-game-design-review.md)

## 可以重跑嘅證據

喺有上述起點 commit 嘅 repo 根目錄執行。兩次建置比對 11 個輸出嘅 SHA-256，包括主程式、共用程式、獨立天賦、伺服器引擎、關卡及目錄。建置器以 UTF-8 bytes 寫入，避免 Windows 覆寫整個主程式嘅換行。基線驗證由 Git 將必要檔案解去臨時目錄，唔會切換分支。

```powershell
rtk python scripts/verify-phase3.py --baseline
rtk node scripts/phase3-exp-study.mjs --combat
rtk node scripts/test-equipment-rules.mjs
rtk node scripts/test-starter-rules.mjs
rtk node scripts/test-second-job-rules.mjs
rtk node scripts/test-gameplay-skills.mjs
rtk node scripts/test-build-interactions.mjs
```

`test-starter-rules` 先產生初始角色，`test-gameplay-skills` 再產生 `var/gameplay-builds.json`。原生模擬關閉瀏覽器跨頁通道，測試完成可以正常離開。瀏覽器仍然保留原本嘅跨頁行為。

| 驗證 | v3.0 起點 | 本分支 |
| --- | --- | --- |
| 關卡 EXP／Phase 2 存檔 | 15／28 通過 | 原有案例繼續通過，額外測等差、職業上限、升級餘額、重連同設定還原 |
| 劇情 | 船 18、城堡 32 | 同一批通過，包含兩邊權威驗證 |
| 轉生／倉庫 | 29／11 通過 | 同一批通過 |
| 環境設定 | 9 項有 2 項失敗 | 9 項通過。核對現行 11 類引擎設定支援空更新、拒絕錯誤類型，另驗獨立寵物郵件每封各加一份，同封重送只計一次 |
| 騎士領主普通儲存 | 70 → 55，刪氣刃斬 5 點同格擋 10 點，驗證器仍接受 | 70 → 70。共通分支唔再推斷成專精 3。付費轉專精只重設專屬路線，保留共通分支 |
| 舊檔及穿戴 | 13 個舊版讀寫案例、19 種種子掉落 | 31 個讀寫案例、68 種種子掉落，另驗 39 職 × 2 種外觀 × 308 件裝備 × 2 種綁定狀態 |

[舊檔](../../scripts/fixtures/phase3/legacy.json) 固定種子 20261212、設定 revision 1、角色及裝備 UID。包括 98／70、99／69、99／70、兩條 99／50 擴充線、高等初心者同 639／640 × 已清／未清尼芙菲姆。輸出 `var/phase3-fixtures-v30.json`、`var/phase3-fixtures.json` 比較逐項天賦、已穿裝及掉落。15 條前置職系可用 T3 裝砌出 600、T4 裝砌出 640。舊角色嘅 2264 頭飾成功精煉多一級可由 639 變成 640。可穿戴同可入場分開驗，兩條擴充線仍要等三轉後先可入尼芙菲姆。

## 資料庫同手機

先將 `standalone-schema.sql` 套用到獨立測試庫，將 `DATABASE_URL`、`REBIRTH_TEST_DSN`、`STORAGE_TEST_DSN` 指向同一個拋棄式資料庫，設 `COFFEE_ISOLATED_TEST=1`。倉庫測試會清空測試庫倉庫，唔可以用玩家資料庫。逐個套件順序跑。

```powershell
rtk python scripts/test-rebirth.py
rtk python scripts/test-storage.py
rtk python scripts/test-environment.py
rtk python scripts/test-cache-headers.py
rtk python scripts/test-phase3-persistence.py
```

九個樣本逐個註冊獨立測試帳戶，再放入舊檔，經登入、一般存檔、重送同回讀核對。擴充線另開古城場次，固定擊殺令兩職由 Job 50 升至 51，餘額同為 3。缺少場次證明嘅成長提交會收到 400，附上場次後只記一次，舊版提交收到 409。登出再登入仍然保留收入同配裝。呢個邊界測試刻意重複同一怪物，戰鬥實收另見 EXP 比較。

啟動本機測試服務，`COFFEE_UI_URL` 設為 `http://127.0.0.1:<port>`。安裝 Python Playwright 同 Chromium，另裝 Pillow 同 zxing-cpp 可直接解碼截圖。

```powershell
rtk python scripts/test-mobile-entry.py
```

- 桌面 1440×900 同窄視窗都唔載入遊戲，預先有通行碼記錄亦一樣。可連線網址只將網站來源編成 QR，唔帶查詢參數、登入資料或頁內位置。回環位址會提示改用手機可達嘅網址。裝置判定控制瀏覽器入口，唔取代伺服器認證。
- Chromium 390×844 繁中、844×390 英文逐一驗錯誤通行碼、正確通行碼、登入選項、重載。通行碼頁按原定保留繁中。另一個舊忍者大師角色經帳戶登入、名單、廣場隊長、古城、一般難度進入實戰。手機實機幀率、Safari 同真人操作時間未量度。
- 舊版有 12 個職業 ID 缺獨立身體。渲染時優先用原有專屬部件，其次沿職系揀身體同裝備部件，高等初心者暫用劍士。古城選關圖沿用本機吉芬城堡夜景。尚未製作新三轉外觀。

| 手機通行碼 | 舊角色選關 | 入場後 |
| --- | --- | --- |
| ![繁中手機通行碼](../reviews/phase-3-mobile/iphone-gate.webp) | ![古城選關同擴充職 Job 70 提示](../reviews/phase-3-mobile/glast.webp) | ![忍者大師進入古城，計時器及小地圖分開](../reviews/phase-3-mobile/glast-live.webp) |

[直向繁中登入](../reviews/phase-3-mobile/iphone-signin.webp) · [橫向英文登入](../reviews/phase-3-mobile/android-signin.webp)

## 下一個驗收點

兩條擴充線已可賺到 Job 70，現有單一路線可用點數仍有限。包 2 先驗正式轉職、重送、過期版本及帳戶鎖。包 3 補齊可花點數同第七格嘅實際取捨。本批只喺測試程序註冊 rank 4 及 T5 候選波次。導師、正式 T5、三轉裝備同 v3.1／v3.2 發版另按計劃驗收。
