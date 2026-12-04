Feature: 完整1.0後台與同版安裝
  Scenario: 從分支全新取得與啟動
    Given 從GitHub的coffee-1.0分支取得全新來源
    When 在隔離Compose專案執行正式啟動入口
    Then 遊戲與管理後台都可連線且未登入時不得讀取管理設定
  Scenario: 後台交易到玩家結果
    Given 管理員以已建立的帳號密碼登入且有合成玩家
    When 修改掉率與公告並派發禮物
    Then 玩家看見公告且禮物只領取一次並可保存重登
  Scenario: 發布包與私人資料保留
    Given EXE與ZIP來自相同分支提交
    When 從隔離專案執行 EXE 並使用 Start-Coffee.cmd 建置目前原始碼
    Then 顯示啟動進度、保留原設定與存檔，找不到專案時顯示錯誤
