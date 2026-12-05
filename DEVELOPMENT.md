# Coffee 1.0 開發說明

## 修改遊戲

1. 在 \`scripts/\` 修改對應的遊戲邏輯。
2. 執行 \`python scripts/prepare-client.py\`。這會更新瀏覽器和伺服器共用的遊戲程式。
3. 在獨立的測試環境驗證設定、戰鬥和存檔。

## 建立 Windows 安裝器

1. 確認 \`tools/windows-setup/source-files.txt\` 列出要發布的檔案。
2. 在 Windows 執行下列指令。

\`\`\`powershell
python tools/windows-setup/build-release.py release
python scripts/test-release-package.py --exe release/Coffee-1.0-Setup.exe
\`\`\`

3. 測試通過後，把 EXE 放入 \`installer/\`。
4. 依 [發布步驟](README.md) 上傳安裝器。

不要提交玩家存檔、資料庫備份、密碼或 \`.env\`。


## 2026-12-06：安裝目的地與獨立 EXE 驗證
**根因與漏測：**舊版雙擊只顯示沒有預設位置的 FolderBrowserDialog，未明示這是目的地，也沒說資料夾會自動建立。舊 test-release-package.py 只呼叫 --extract，freshInstall 的結果名稱超出了實際只驗解壓的範圍。
**讀寫鏈與不變條件：**雙擊 EXE → CoffeeSetup.SetupWindow(DefaultInstallFolder()) → InstallFolder 驗證 → Install 解開內嵌 coffee.zip → 原有環境檢查及啟動。僅改目的地介面；不改遊戲、資料庫或環境安裝規則。預設目的地為目前使用者 LocalApplicationData/Coffee 1.0，確認後由 Install 自動建目錄。更新仍須選原遊戲資料夾。拒絕磁碟根目錄、非空無關目錄、檔案及既有路徑連結。
**最小案例：**scripts/test-installer-destination.ps1 從實際 EXE 載入目的地視窗，操作真實 WinForms 控制項，驗預填目的地、新路徑、既有遊戲、錯誤與修正並輸出原生畫面。scripts/test-release-package.py 只把 EXE 複製到隔離 Downloads，再驗解壓、來源雜湊、客戶端準備、升級保留資料與拒絕無關目錄。它不再把解壓驗證稱為完整系統安裝。
**待驗收與版本：**必要命令為 python scripts/test-release-package.py --exe installer/Coffee-1.0-Setup.exe；結果與畫面記於私人 var/installer-destination-verification。原生目的地控制項已完成預填、新路徑、既有目錄、拒絕與修正測試；正式 EXE 的套件驗收結果以本輪私人驗收報告為準。完整 Windows 新機依賴下載與啟動仍需另行驗收。使用者電腦實際報錯原因沒有錯誤畫面可確認，不把介面缺陷等同來源檔缺失。


## 2026-12-06：後台卡片圖片路由
**根因：**admin/art.json 的 119 個卡片項目對應 110 張唯一圖片，均已在已發布 EXE 內，內容與來源 hash 相同。scripts/admin.py:application 的 /art/{group}/{name} 白名單漏掉 cards，導致圖片全數 404。
**讀寫鏈與不變條件：**卡片目錄／標題／編輯預覽 → artBook.cards → /art/cards/<name> → 正式 aiohttp art handler → client/assets/cards。只新增 cards 群組；不改登入、玩家存檔、卡片數值或掉落。既有檔名格式與群組、路徑限制保持。
**漏測原因與回歸：**既有 test-console-pages.cjs 對非列出路徑回傳 204，未檢查真實圖片 HTTP 狀態或解碼。新增 scripts/test-admin-art.py 以正式 application 與真實 HTTP 驗 119 圖片項目、相鄰資產群組及非法路徑拒絕。修正前重現 119 個 404，修正後 3 案通過。scripts/test-admin-art.cjs 使用實際目錄程式及正式 HTTP 圖片路由，驗全部卡片、頁面標題及編輯圖片；不接觸資料庫。
**最小集合：**具專案依賴的 Python 執行 scripts/test-admin-art.py；以相同 application 啟動該腳本 --serve 後執行 node scripts/test-admin-art.cjs。發布另驗實際 EXE 解出的來源及圖片，不以工作目錄成功代替安裝包；證據在私人 var/card-art-* 及發布驗收報告。此集合未接入 CI，仍由發布者執行。
**發布與限制：**伺服器的 Python 路由在容器映像中，僅重整頁面或只複製 client 素材不足以更新；以新版安裝器更新既有目錄並重建服務。保留資料庫與自訂設定。SmartScreen 為獨立簽章／信譽項目，目前無可用正式憑證；使用者已允許先發布未簽章的卡片修正版。不得把自簽或略過提示記為已修正。
