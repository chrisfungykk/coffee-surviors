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
