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
