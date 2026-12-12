# 斯普倫迪德 · 三轉職業圖鑑

[實作紀錄](phase-3-implementation.md) · [T5 舊批次](phase-3-runs.csv) · [第二波複測](phase-3-retests.csv) · [訓練數據](phase-3-practice.csv) · [技能 ID 同上限](../../admin/third-skills.json)

![16 職手機畫面](phase-3-mobile/field-guide.png)

## 點樣睇數據

- 每個職業嘅五招按登記次序排列。A、B 嘅三位數字對應下表同一行嘅技能次序，例如 145 係第一、第四、第五招。括號係三招投滿嘅天賦總點數。節點 ID 為 `職業ID.3.技能ID`。兩條忍者分支按角色外觀分流。全部路線保留舊天賦同裝備，三轉由 Job 1 另賺一點，升到 Job 50 有 50 點。
- 實測用 `node scripts/phase3-practice.mjs`。Base 99、Job 50、GS 640、固定種子 20261212，素質依次為 STR 20、AGI 15、VIT 21、INT 17、DEX 26、LUK 9。普通攻擊加三招本場 Lv 1，60 秒內原生傷害記錄嘅總和除以 60。前方 85 單位放一隻固定血量嘅捕蟲堇，群組另加兩隻，左右各相隔 65。測試唔扣玩家 HP，無法反映治療、防禦同走位價值。
- T5 欄另外用同一種子嘅自由抽卡實戰，完整選牌同結算見 CSV。保留原先 16 場結果，再列出三個陣亡職業改配搭後嘅複測。呢批同固定技能練習用唔同素質。截圖係 Chromium 手機模擬，角色資料由測試建立，中央裁圖保持原有像素。

## 兩套配搭嘅單體及三目標每秒傷害

| 來源 → 三轉 | 技能 1 至 5 | A · 單體／三隻 | B · 單體／三隻 | T5 首測 → 複測 |
| --- | --- | ---: | ---: | --- |
| `lord_knight` → 盧恩騎士<br>Rune Knight | 龍之氣息、音速衝擊、百矛穿刺、致命爆裂、千年神盾 | 123（30）<br>41,040／62,451 | 145（16）<br>22,473／53,093 | 通關 689.33 s |
| `paladin` → 皇家禁衛隊<br>Royal Guard | 聚集、加農砲長矛、月光迴旋斬、盾擊、創世之光 | 124（20）<br>33,756／33,756 | 135（20）<br>26,026／62,512 | 通關 705.85 s |
| `high_wizard` → 咒術士<br>Warlock | 四屬性漩渦、碧血隕石、凍僵、連鎖電擊、地牛翻身 | 124（20）<br>17,245／52,373 | 235（15）<br>17,218／38,870 | 通關 747.58 s |
| `sniper` → 遊俠<br>Ranger | 箭雨風暴、狼咬、瞄準標靶、集束陷阱、燃燒陷阱 | 123（25）<br>58,703／81,571 | 145（20）<br>32,012／90,965 | 通關 697.38 s |
| `high_priest` → 大主教<br>Arch Bishop | 謳歌、高階治癒術、慈悲之心、審判、淨化 | 124（25）<br>24,840／39,514 | 135（24）<br>8,176／21,947 | 通關 701.75 s |
| `assassin_cross` → 十字斬首者<br>Guillotine Cross | 迴旋刀刃、迴旋十字斬、十字斬、毒霧擴散、毒耐性弱化 | 123（15）<br>48,196／63,578 | 145（15）<br>37,075／64,664 | 通關 714.35 s |
| `whitesmith` → 機械工匠<br>Mechanic | 加農砲、機體修復、戰斧颶風、寒冰噴射、中性防護罩 | 124（13）<br>26,683／73,631 | 135（13）<br>28,072／74,403 | 通關 757.8 s |
| `ninja_master` → 陽炎<br>Kagerou | 影子武士、虛無飄渺、影子踐踏、殘影、十六夜斷魂 | 125（15）<br>18,811／18,811 | 134（15）<br>24,204／65,618 | 通關 713.85 s |
| `ninja_master` → 朧<br>Oboro | 歪曲的新月、朧月幻影、紅月、殘影、十六夜斷魂 | 135（15）<br>20,036／20,036 | 124（15）<br>17,338／42,648 | 通關 719.3 s |
| `gunslinger_master` → 反抗軍<br>Rebellion | 螺旋射擊、重型彈頭、瞬間反擊、破壞之聲、粉碎風暴 | 123（11）<br>66,595／86,882 | 345（11）<br>40,095／125,409 | 陣亡 498.2 s → 通關 698.6 s |
| `champion` → 修羅<br>Sura | 虎砲、雙龍腳、大纏崩捶、天羅地網、雷光彈 | 123（30）<br>52,777／104,755 | 345（20）<br>27,775／81,014 | 通關 700.4 s |
| `professor` → 妖術師<br>Sorcerer | 魔力拳、超自然波、鑽石星塵、召喚火精靈、召喚水精靈 | 124（18）<br>41,546／64,843 | 235（13）<br>18,222／51,052 | 通關 773.1 s |
| `stalker` → 魅影追蹤者<br>Shadow Chaser | 繁殖、三角射擊、混沌恐慌、虛擊炸彈、暗影型態 | 125（25）<br>26,019／61,914 | 234（23）<br>35,468／93,114 | 通關 707.37 s |
| `creator` → 基因學者<br>Geneticist | 手推車加農砲、手推車龍捲風、瘋狂火焰、爆炸孢子、荊棘之牆 | 124（25）<br>31,272／85,894 | 235（20）<br>27,011／73,696 | 通關 703.53 s |
| `clown` → 宮廷樂師<br>Maestro | 朝風車突擊之力、巨大共鳴、金屬狂怒、芮雷露之露、大暴雨 | 123（20）<br>18,022／33,076 | 245（15）<br>16,374／39,774 | 陣亡 493.33 s → 通關 733.52 s |
| `gypsy` → 浪姬舞者<br>Wanderer | 搖擺舞蹈、巨大共鳴、金屬狂怒、芮雷露之露、大暴雨 | 123（20）<br>12,229／24,114 | 245（15）<br>15,411／35,087 | 陣亡 353.4 s → 通關 753.42 s |

## 招式同繼承

來源職技能跟返舊節點。新表只列三轉技能，唔重發十字斬及其他已學招式。下表數字依次係技能編號同天賦上限。遊戲內嘅冷卻同戰鬥互動經過改編。專用素材同音效見 [技能素材](phase-3-effects.md)，其餘由技能類型、屬性同引擎產生視覺效果。

| 職業 ID | 操作重點 | 技能 ID · 編號／上限 |
| --- | --- | --- |
| `rune_knight` | 騎龍引怪再轉身吐息。第三枚符文引爆。 | `rk_dragonbreath` · 2008／10<br>`rk_sonicwave` · 2002／10<br>`rk_hundredspear` · 2004／10<br>`rk_ignitionbreak` · 2006／5<br>`rk_millenniumshield` · 2011／1 |
| `royal_guard` | 騎獅鷲。單人陣型同時提高傷害同減傷。 | `lg_banding` · 2319／5<br>`lg_cannonspear` · 2307／5<br>`lg_moonslasher` · 2320／5<br>`lg_shieldpress` · 2310／10<br>`lg_rayofgenesis` · 2321／10 |
| `warlock` | 先儲四球，四屬性依次命中。 | `wl_tetravortex` · 2217／10<br>`wl_crimsonrock` · 2211／5<br>`wl_jackfrost` · 2204／5<br>`wl_chainlightning` · 2214／5<br>`wl_earthstrain` · 2216／5 |
| `ranger` | 騎狼走位，箭雨額外提供移速。 | `ra_arrowstorm` · 2233／10<br>`ra_wugbite` · 2244／5<br>`ra_aimedbolt` · 2236／10<br>`ra_clusterbomb` · 2239／5<br>`ra_firingtrap` · 2253／5 |
| `arch_bishop` | 以聖屬攻擊配合護盾，機甲內隊友收唔到外來治療。 | `ab_adoramus` · 2040／10<br>`ab_highnessheal` · 2051／5<br>`ab_praefatio` · 2045／10<br>`ab_judex` · 2038／10<br>`ab_renovatio` · 2050／4 |
| `guillotine_cross` | 旋轉蓄力，斬擊消耗層數。毒可持續扣血。 | `gc_rollingcutter` · 2036／5<br>`gc_crossripperslasher` · 2037／5<br>`gc_crossimpact` · 2022／5<br>`gc_poisonsmoke` · 2032／5<br>`gc_venompressure` · 2031／5 |
| `mechanic` | 用催化劑開砲或修復。落機補充較快。 | `nc_armscannon` · 2261／5<br>`nc_repair` · 2275／5<br>`nc_axetornado` · 2280／5<br>`nc_coldslower` · 2260／3<br>`nc_neutralbarrier` · 2273／3 |
| `kagerou` | 以提高迴避同近身爆破換取走位空間。 | `kg_kagemusya` · 3025／5<br>`kg_kyomu` · 3024／5<br>`kg_kagehumi` · 3023／5<br>`ko_zanzou` · 3012／5<br>`ko_setsudan` · 3005／5 |
| `oboro` | 用幻術配合忍術，選擇爆破或單體。 | `ob_zangetsu` · 3026／5<br>`ob_oborogensou` · 3027／5<br>`ob_akaitsuki` · 3029／5<br>`ko_zanzou` · 3012／5<br>`ko_setsudan` · 3005／5 |
| `rebellion` | 用貫穿同群射保持距離。 | `rl_mass_spiral` · 2553／5<br>`rl_slugshot` · 2570／5<br>`rl_qd_shot` · 2559／1<br>`rl_h_mine` · 2562／5<br>`rl_s_storm` · 2557／5 |
| `sura` | 累積氣球，再用虎砲消耗全部氣球。 | `sr_tigercannon` · 2330／10<br>`sr_dragoncombo` · 2326／10<br>`sr_fallenempire` · 2329／10<br>`sr_skynetblow` · 2327／5<br>`sr_rideinlightning` · 2518／5 |
| `sorcerer` | 火精靈增傷，水精靈減傷，後者取代前者。 | `so_spellfist` · 2445／10<br>`so_psychic_wave` · 2449／5<br>`so_diamonddust` · 2447／5<br>`so_summon_agni` · 2457／3<br>`so_summon_aqua` · 2458／3 |
| `shadow_chaser` | 複製只限音速衝擊同致命爆裂，兩者輪替。 | `sc_reproduce` · 2285／10<br>`sc_triangleshot` · 2288／10<br>`sc_maelstrom` · 2302／3<br>`sc_feintbomb` · 2304／10<br>`sc_shadowform` · 2287／5 |
| `geneticist` | 手推車令加農砲增傷，地面攻擊分三段。 | `gn_cartcannon` · 2477／5<br>`gn_cart_tornado` · 2476／10<br>`gn_demonic_fire` · 2485／5<br>`gn_spore_explosion` · 2481／10<br>`gn_wallofthorn` · 2482／5 |
| `maestro` | 戰歌增加傷害。演奏時巨大共鳴會額外暈眩近敵。 | `mi_rush_windmill` · 2381／5<br>`wm_great_echo` · 2426／5<br>`wm_metalicsound` · 2413／10<br>`wm_lerads_dew` · 2431／5<br>`wm_severe_rainstorm` · 2418／5 |
| `wanderer` | 舞曲增加移速，可同守護曲一齊演奏。 | `wa_swing_dance` · 2350／5<br>`wm_great_echo` · 2426／5<br>`wm_metalicsound` · 2413／10<br>`wm_lerads_dew` · 2431／5<br>`wm_severe_rainstorm` · 2418／5 |
