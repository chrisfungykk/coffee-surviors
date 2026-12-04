# 原始碼清理紀錄
**範圍：**master 保留原有管理後台、組隊遠征及遊戲規則；不以 coffee-1.0 整包覆蓋。遠端 README 的修改先以 fast-forward 保留。
**權威與入口：**`Start-Coffee.ps1`／`.command` 呼叫 `scripts/prepare-client.py` 產生 `client/` 與 `native-engine.mjs`；Docker 執行 `standalone.py`，遊戲來源為 client，管理來源為 admin 及 scripts/admin.py/environment.py。舊 public、db.py/game.py/server.py/schema.sql 與 import-art/map-export 原型不在這條執行鏈。
**安全清理：**`scripts/obsolete-files.sha256` 指定228個已知舊原型。產生器只移除內容雜湊符合、位於專案內且沒有連結轉向的檔案；文字模式核對CRLF正規化後雜湊。內容不同、自訂及目錄外檔案保留。執行前確認沒有自訂差異；移除約61.2MiB，不改玩家資料、.env、Git歷史或資料庫。
**最小驗證：**`py -3 -X utf8 scripts/test-obsolete-cleanup.py` 在真正暫存目錄執行同一個清理AST，測已知文字／二進位刪除、空目錄清理、自訂檔與目錄逃逸保留。先重現無清理區塊的失敗，新增後通過。`py -3 -X utf8 scripts/prepare-client.py` 執行真正清理；逐檔比較client/admin與伺服器來源雜湊，不以舊原型刪除冒充遊戲邏輯變更。另跑既有 test-deployment.py。
**發布與回復：**清理結果提交至 master；clone/ZIP不再包含舊原型。來源由Git保存，不建立程式備份。既有安裝再次執行啟動器時只清除已知且未修改的舊檔；無schema變更。本輪Docker引擎未啟動，未宣稱重新跑服務或完整遊戲驗收。必要規則尚未接入CI，由執行代理依此紀錄驗證。
