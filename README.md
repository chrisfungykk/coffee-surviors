# 咖啡版 1.0

**Windows 安裝／更新 EXE：**到 [GitHub Releases](https://github.com/hauserJr/coffee-surviors/releases) 下載 `Coffee-1.0-Setup.exe`。雙擊後選擇安裝目錄；更新時選原本含有 `Start-Coffee.cmd` 的遊戲目錄。安裝器保留既有 `.env`、`var/` 與自訂 `patches/`，更新程式後啟動原有啟動流程。需要完整來源檔時可下載同頁的 `Coffee-1.0.zip`。
**發布檔位置：**EXE 與 ZIP 由 `tools/windows-setup/build-release.py` 從 Git 已提交的 HEAD 建置，存於忽略的 `var/release/`，透過 Releases 附件分發，不把二進位檔加入 Git。

## 第一次在新電腦啟動

1. 在 GitHub 選擇 `coffee-1.0` 分支，點 **Code → Download ZIP**。將整份 ZIP 解壓縮到自己的使用者帳戶可寫入的資料夾。
2. 安裝 Python 3（建議 3.12 或更新版本）及 Docker Desktop。Windows 請啟用 WSL 2，使用 Linux 容器。開啟 Docker Desktop，等引擎就緒。第一次啟動需要網路下載容器映像與後端套件。
3. Windows 雙擊 `Start-Coffee.cmd`，macOS 雙擊 `Start-Coffee.command`。啟動器會產生遊戲規則、建立本機設定，並啟動 PostgreSQL 與遊戲服務。
4. 等啟動視窗顯示網址，在瀏覽器開啟 [本機遊戲](http://127.0.0.1:8788/)。若自行設定過連接埠，請使用視窗顯示的網址。第一次遊玩可以直接註冊帳號、建立角色。

遊戲資源隨 ZIP 提供。Node.js、PostgreSQL 和後端的 Python 套件由 Docker 安裝。

## 角色與存檔

要匯入先前匯出的角色，先啟動遊戲，再開啟 `Move-Coffee.cmd`（Windows）或 `Move-Coffee.command`（macOS）。詳細步驟見解壓縮資料夾中的 [玩家搬家教學](咖啡_玩家搬家教學.html)。

帳號與遊戲進度儲存在本機 Docker 的 PostgreSQL 資料卷。請妥善保管專案根目錄的 `.env` 與資料庫備份。把專案 ZIP 複製到另一台電腦會建立全新的遊戲環境。
