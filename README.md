# Coffee 2.0

Coffee 是可自行架設的多人遊戲。**加入別人的遊戲，只要開啟房主給你的網址。**

## 在 Windows 開服

**[下載 Coffee-1.0-Setup.exe（約 202 MiB）](https://github.com/hauserJr/coffee-surviors/releases/download/coffee-1.0-2026.12.06.2/Coffee-1.0-Setup.exe)**

**[完整安裝包與後台功能說明](https://github.com/hauserJr/coffee-surviors/releases/tag/coffee-1.0-2026.12.06.2)** · ** [下載完整 ZIP（安裝器＋離線說明）](https://github.com/hauserJr/coffee-surviors/releases/download/coffee-1.0-2026.12.06.2/Coffee-1.0-Windows-Full.zip)**

用瀏覽器下載即可，無須安裝 Git 或 Git LFS。首次安裝需要網路。

**這個安裝包提供：** 遊戲、素材、獨立管理後台、安裝工具及服務啟動設定。可自行開服、邀請玩家、調整遊戲內容及匯入相容玩家存檔。
**本次修正：** 補上後台卡片圖片路由，修正卡片目錄、標題與編輯預覽圖片全部 404 的問題。安裝視窗保留預填目的地與自動建立資料夾功能。
**安裝器簽章：** 目前 EXE 尚未取得受信任的程式碼簽章，Windows 可能顯示 SmartScreen 提示。這項提示尚未解決；SHA-256 只驗證下載檔案一致性，不能代替簽章或安全判定。
**完整操作說明：** [本版變更與後台逐項操作程序](docs/releases/coffee-1.0-2026.12.06.2.md)。各功能均列出目的、操作步驟、預期結果及注意事項。

1. 雙擊 `Coffee-1.0-Setup.exe`。
2. 在安裝視窗按「開始安裝」。預設位置為 `%LOCALAPPDATA%\Coffee 2.0`，資料夾會自動建立。
3. 依畫面提示完成安裝。
4. 開啟啟動視窗顯示的網址。

**安裝位置不是來源檔案：** EXE 已內含遊戲、素材與管理後台。不需要先下載程式碼或準備資料夾。需要換位置時，按「變更位置」；例如安裝到 `D:\Games\Coffee 2.0`。更新舊版時，改選原本的安裝資料夾。

| 頁面 | 預設網址 | 第一次使用 |
|---|---|---|
| 遊戲 | [localhost:8788](http://localhost:8788/) | 註冊玩家帳號 |
| 本機後台 | [127.0.0.1:8789](http://127.0.0.1:8789/) | 建立管理員帳號和密碼 |

**下次開服** ，雙擊安裝資料夾內的 `Start-Coffee.cmd`。

**邀請朋友** ，在後台選「臨時遊戲網址」→「開啟連線」。驗證成功後，複製網址給玩家。持有網址的人都能註冊。結束分享時，按「關閉連線」。

## 用 Git 下載完整專案

Git LFS 儲存大型檔案。本專案只用它存放 Windows 安裝器。原始碼 ZIP 會略過安裝器。

1. 安裝 [Git for Windows](https://git-scm.com/download/win)。
2. 開啟 PowerShell，執行 `git lfs version`。若找不到 LFS，安裝 [Git LFS](https://git-lfs.com/)，再重開 PowerShell。
3. 在要存放專案的目錄執行以下指令。

```powershell
git lfs install
git clone --branch master https://github.com/hauserJr/coffee-surviors.git
cd coffee-surviors
git lfs pull
git lfs ls-files
```

**成功時** ，清單會顯示 `* installer/Coffee-1.0-Setup.exe`。雙擊該檔案，選擇目前的專案資料夾。

<details>
<summary><strong>安裝器太小、下載失敗或無法啟動</strong></summary>

| 狀況 | 做法 |
|---|---|
| EXE 只有幾百個位元組，或清單顯示 `-` | 這是 LFS 指標。用上方下載連結重抓。已有 Git 專案時，在根目錄執行 `git lfs install` 和 `git lfs pull`。 |
| GitHub 顯示 403 或 404 | 登入有權讀取此專案的帳號。再開啟 [安裝器頁面](https://github.com/hauserJr/coffee-surviors/blob/master/installer/Coffee-1.0-Setup.exe)，選 **Download raw file** 。 |
| LFS 回報找不到物件 | 請維護者從保有完整 EXE 的電腦補傳物件。 |
| 安裝器找不到 Python | 在 Windows 修復或安裝 Python 3.10 以上版本，再執行安裝器。 |

要核對下載內容，在專案根目錄執行以下指令。兩個 SHA-256 值應相同，字母大小寫可忽略。

```powershell
git show HEAD:installer/Coffee-1.0-Setup.exe
(Get-FileHash .\installer\Coffee-1.0-Setup.exe -Algorithm SHA256).Hash
```

第一個指令顯示 Git 指標。比對 `oid sha256:` 後面的值。

</details>

<details>
<summary><strong>維護者如何上傳新版 EXE</strong></summary>

專案已用 [Git LFS 追蹤安裝器](.gitattributes)。請保留檔名和路徑。

### 上傳新版安裝器

1. 使用上方從 GitHub 複製的專案。執行 `git remote -v`，確認 `origin` 指向本頁的 GitHub 專案。
2. 切到 `master`，再執行 `git pull --ff-only`。
3. 用新版 EXE 取代 `installer/Coffee-1.0-Setup.exe`。
4. 在專案根目錄執行以下指令。

```powershell
git lfs install --local
git add -- installer/Coffee-1.0-Setup.exe
git commit -m "Update Windows installer" -- installer/Coffee-1.0-Setup.exe
git push origin master
```

推送時，Git LFS 會上傳 EXE。若分支受保護，請推送到新分支，再建立 Pull Request。

**驗證發布** ，從 GitHub 重新下載 EXE，核對 SHA-256。若遠端缺少物件，在有完整檔案的 GitHub 專案根目錄執行 `git lfs push --all origin master`。


</details>

## 管理與開發

<details>
<summary><strong>更新伺服器或搬移玩家</strong></summary>

1. 停止遊戲服務。
2. 備份 PostgreSQL 資料庫、`.env` 和自訂補丁。
3. 執行新版安裝器，選擇原專案資料夾。
4. 啟動後，登入並核對角色與裝備。

保留 Docker 資料卷。只複製專案資料夾，無法搬移資料庫。

單一玩家搬家時，在目的地主機雙擊 `Move-Coffee.cmd`。詳見 [玩家搬移步驟](CHARACTER-TRANSFER.md)。

</details>

後台的「遊戲設定」提供裝備目錄、卡片目錄、寵物目錄、怪物目錄、精煉成功率與副本難度。

要比較裝備傷害，在主城選「傷害測試副本」。調整裝備或精鍊後，查看總傷害和 DPS。離場時，系統會丟棄本場試配。

[開發說明](DEVELOPMENT.md) · [地圖與職業設計範例](.agents/skills/coffee-game-designer/SKILL.md)

<details>
<summary>English · Windows quick start</summary>

1. Download the EXE from the link at the top of this page.
2. Open the EXE and click 「開始安裝」. The installer creates the default folder automatically.
3. Follow the instructions on the screen.
4. Open the game or admin address shown in the startup window.

To start the server again, open `Start-Coffee.cmd`. To join a game, open the host’s link. For a Git clone, install Git LFS and run the commands above.

</details>

<details>
<summary>日本語 · Windows で始める</summary>

1. このページ上部のリンクから EXE をダウンロードします。
2. EXE を開き、「開始安裝」を押します。既定のインストール先は自動で作成されます。
3. 画面の案内に従います。
4. 起動画面に表示されたゲームまたは管理画面の URL を開きます。

次回は `Start-Coffee.cmd` で起動します。参加するだけなら、ホストから届いた URL を開きます。Git で取得する場合は Git LFS をインストールし、上記のコマンドを実行します。

</details>
