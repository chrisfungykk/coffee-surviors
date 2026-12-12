# 三轉技能特效核對

核對本機提供的 `data.grf`、roBrowserLegacy 的 `src/DB/Skills/SkillEffect.js` 及 `src/DB/Effects/EffectTable.js`。技能編號、等級上限和遊戲內 ID 見 [第三職技能表](../../admin/third-skills.json)。以下四招有專用轉換件。其餘三轉技能沿用共用效果。

| Aegis 名 | 編號 | MaxLevel | 遊戲內 ID | 施法及命中時機 |
| --- | ---: | ---: | --- | --- |
| RK_DRAGONBREATH | 2008 | 10 | `rk_dragonbreath` | 判斷扇形內目標後觸發 587。每次最多三團紫焰，跟隨仍在場的目標，聲音只播一次。 |
| RA_ARROWSTORM | 2233 | 10 | `ra_arrowstorm` | 746 落在鎖定區域。即時傷害從效果第 13 幀起播，約 33 ms 後第一排箭落地。第二排是視覺延續。 |
| WL_TETRAVORTEX | 2217 | 10 | `wl_tetravortex` | 四顆元素球齊備才起手。805 在參考表中是變色函式，遊戲將變色限制在施法光柱，保留角色原有的受擊顏色。804 音效播一次。火、水、風、地分別在 0、120、240、360 ms 命中。每道光柱在下一段命中時開始淡出，330 ms 結束。 |
| NC_ARMSCANNON | 2261 | 5 | `nc_armscannon` | 機甲內消耗一枚催化劑後，同步播放角色身上的 `ef_nc_armscannon_cast` 上層與目標區域的爆炸。採用既有 `gunfire` 音效。 |

四招均沿用原有傷害判定，沒有新增飛行碰撞。首次進場只預載當前職業用到的專用貼圖。低特效設定沿用遊戲的數量限制，關閉 `phase3.skillEffects` 會一併停用這組專用視覺和聲音。

## 檔案來源及輸出

每個效果的輸出在 `client/assets/str/<名稱>/`，包含 `str.json` 和各層使用的 PNG。STR 來源路徑以 `data/texture/effect/` 為根目錄。漩渦來源在 `mineffect/new_tetravortex/`，下表以 `T/` 簡寫。

| 名稱 | 來源 | 幀率 | 末幀鍵 | PNG 數 |
| --- | --- | ---: | ---: | ---: |
| `str_dragon_breath` | `data/sprite/이팩트/m_ef05.spr` 與同名 ACT | 每幀 75 ms | 9 | 8 |
| `str_arrowstorm` | `arrowstorm.str` | 60 | 90 | 3 |
| `str_tetra_cast` | `T/new_tetravortex_cast/new_tetravortex_cast.str` | 60 | 60 | 3 |
| `str_tetra_fire` | `T/new_tetravortex_fire/new_tetravortex_fire.str` | 60 | 45 | 6 |
| `str_tetra_water` | `T/new_tetravortex_water/new_tetravortex_water.str` | 60 | 54 | 7 |
| `str_tetra_wind` | `T/new_tetravortex_wind/new_tetravortex_wind.str` | 60 | 60 | 6 |
| `str_tetra_earth` | `T/new_tetravortex_earth/new_tetravortex_earth.str` | 60 | 45 | 6 |
| `str_armscannon_cast` | `new_armscannon/new_armscannon_cast/new_armscannon_cast.str` | 60 | 40 | 8 |
| `str_armscannon` | `mineffect/new_armscannon/new_armscannon_explosion/armscannon_explosion.str` | 60 | 50 | 25 |

龍息從 ACT 取出 42 至 49 號圖，保留最後一幀的重複停留、原始偏移及透明色。結尾補一個透明鍵。新 STR 的角度由每圈 1024 單位換算成度，保留偏離圖片中心的旋轉軸。原有 STR 的旋轉方式維持不變。箭雨 STR 標頭的末幀鍵為 90，最後一個有內容的圖層在 49 結束。

`data/wav/dragon_breath.wav` 和 `data/wav/effect/wl_tetravortex.wav` 輸出至 `client/assets/sounds/` 同名檔案。既有 `arrowstorm.wav` 與 `data/wav/arrowstorm.wav` 逐位元組相同。三個檔案皆為 22,050 Hz 單聲道 16 位元 PCM。

## 驗證

1. 本機素材轉換用 `python scripts/phase3-fx-assets.py <private>`。參數為本機存放 `data.grf` 和 `muse-workspace/grf_extract.py` 的目錄。原始素材和解壓用的暫存檔留在該目錄內。一般建置直接用轉換結果。
2. `python scripts/test-phase3-fx.py --sheet` 通過。以深色背景抽取 45 幀，檢查九組貼圖的透明通道、可見範圍、清單和三個音檔。圖中標示原始幀號，方便比對。各列按畫幅縮放。
3. `python scripts/prepare-client.py` 後執行 `node scripts/test-phase3-fx.mjs` 通過。用斯普倫迪德原生戰鬥模擬核對武器起手、技能音效呼叫、龍息跟隨、箭雨旋轉中心、四段元素命中與變色、關閉特效前後傷害一致。`node scripts/test-third-combat.mjs` 的 16 組職業測試亦通過。
4. 本次驗證使用離線合成及無畫面的戰鬥模擬。實機全隊混戰時的可讀性、音量與幀率仍待確認。

![深色背景上的三轉效果抽幀](phase-3-effects.png)
