// Librarian NPC guides for Coffee 2.0 (2nd jobs, drop tables, special modes & x3 speed).
const coffeeWikiPromotion = {
  id: 'promotion',
  name: () => S('Ascenso a 2nd job', '2nd Job Advancement', '二轉與職業進階', 'Promoção 2ª Classe', '二次職と専門化'),
  sub: () => S('Requisitos, especialización y jobs extendidos', 'Requirements, specs & extended jobs', '轉職條件、三系專精與擴充職業', 'Requisitos, especialização e classes estendidas', '転職条件・専門ツリー・拡張職'),
  face: () => vt(lo('job_knight')),
  render: () => [
    ra(
      S('Ascenso a 2nd Job', '2nd Job Advancement', '二轉與職業進階指南', 'Promoção 2ª Classe', '二次職と専門化'),
      S('De Payon Cave al Castillo de Prontera', 'From Payon Cave to Prontera Castle', '從斐揚洞窟到普隆德拉城：完整轉職與專精規則', 'Da Caverna de Payon ao Castelo', 'フェイヨン洞窟からプロンテラ城へ'),
      '2nd Job',
      { art: xs('prt_castle') }
    ),
    Le(
      S('Lista de verificación', 'Promotion Checklist', '轉職四步檢核', 'Checklist de Promoção', '転職チェックリスト'),
      Wa(
        ['步驟', '條件與說明'],
        [
          ['1. 通關斐揚洞窟', '擊敗斐揚洞窟（payon_cave）MVP「月夜貓（Moonlight Flower）」。'],
          ['2. Job Lv 50', '一轉職業達 Job Lv 50（50 點一轉天賦永久保留）。'],
          ['3. 裝備評分 GS 185+', '穿戴裝備達 GS 185 以上即可報名普隆德拉城。'],
          ['4. 普隆德拉城二轉', '完成 90 秒故事戰（對決高階獸人），領取巡邏徽章並選擇二轉職業；忍者與神槍手亦可突破為宗師（Rank 2）解鎖第 5 技能欄與無盡之塔！'],
        ]
      )
    ),
    Le(
      S('Especialización y reinicio', 'Specialization & Reset Rules', '三系專精與重置規則', 'Especialização e Reset', '専門ツリーとリセット'),
      Oe('二轉後 Job Lv 重置為 1/50，解鎖第 5 主動技能欄。可從 3 個專精分支擇一投入 50 點（習得 2 個新主動技能，A/B 路線互斥）。隨時可在角色面板花費 200 卡普拉點數重置專精，不會遺失一轉天賦。')
      + '<p><a class="ro-btn wk-link" href="talents.html" target="_blank" rel="noopener">🌳 在天賦模擬器查看全職業天賦樹</a></p>'
    ),
  ].join(''),
};

const coffeeWikiDroptable = {
  id: 'droptable',
  name: () => S('Tabla de drops', 'Drop Tables', '掉落總覽與機率', 'Tabela de Drops', 'ドロップ率一覧'),
  sub: () => S('Monstruos, MVPs, huevos y ajustes del servidor', 'Monsters, MVPs, eggs & server rates', '怪物、MVP、寵物蛋與伺服器加成', 'Monstros, MVPs, ovos e taxas do servidor', 'モンスター・MVP・卵・サーバー倍率'),
  face: () => vt(Ee(2246)),
  render: () => {
    const liveDrops = Object.keys(coffeeRules?.drops || {});
    const liveCards = Object.keys(coffeeRules?.cardRates || {});
    const liveNote = (liveDrops.length || liveCards.length)
      ? `目前伺服器啟用自訂倍率：裝備 ${liveDrops.length} 項、卡片 ${liveCards.length} 項。`
      : '目前採用官方標準掉落率。';
    return [
      ra(
        S('Tabla de drops', 'Drop Tables & Rates', '全服掉落與機率總表', 'Tabela de Drops', 'ドロップ率一覧'),
        S('Armas de 2nd job, MVPs T3 y mascotas secretas', '2nd-job weapons, T3 MVPs & secret pets', '二轉專屬武器、T3 頭目綠寶石、隱藏寵物蛋與即時倍率', 'Armas 2ª classe e MVPs T3', '二次職武器・T3 MVP・レアペット'),
        'Loot',
        { art: xs('pyramid'), tone: 'wk-tone-green' }
      ),
      Le('二轉與擴充職業武器掉落來源', Wa(
        ['武器類型', '代表掉落怪物 / MVP'],
        [
          ['書本（賢者／牧師／拳聖）', '殭屍（1550）、鬼女（1553）、長老樹精／食人花（1555）、月夜貓（1557）、俄塞里斯（1558）'],
          ['拳套與跆拳武器', '搖滾蝗蟲（1801）、狼／骷髏將軍（1806）、大腳熊（1803）、妖道（1805）、犬妖（1809）、流浪之狼（1812）、犬妖首領（1813）'],
          ['樂器與鞭子（詩人／舞孃）', '聲波蝗蟲／人魚（1901/1950）、九尾狐／貓尾（1905/1954）、天龍／玄陰（1909/1958）、海神／俄塞里斯（1913/1964）'],
          ['拳刃（刺客）', '邪骸浪人／惡鼠（1252）、骷髏士兵（1254）、螳螂（1256）、俄塞里斯（1262）'],
          ['忍者與神槍手武器', '紙妖／骷髏弓箭手（13301）、妖君（13007）、犬妖（13006）、浪人／哥布靈王（13001/13303）、海盜之王手下（13150）、蒸氣哥布靈（13156）、王座哥布靈王／俄塞里斯（13160）'],
        ]
      )),
      Le('T3 巔峰副本與頭目綠寶石', Wa(
        ['副本', '入場門檻', '主要頭目與特色掉落'],
        [
          ['夢羅克金字塔（Lv 41–50）', 'GS 380', '幽靈波利、浪人、惡魔波利、俄塞里斯（2 次頭目擲骰、T3 綠寶石、專屬武器與俄塞里斯寵物蛋）'],
          ['古城巴風特聖域（Lv 51–60）', 'GS 460', '幽靈波利、獸人英雄（4143 卡）、巴風特（3 次頭目擲骰、4147 卡、T3 綠寶石與巴風特寵物蛋）'],
        ]
      )),
      Le('伺服器即時倍率覆寫', Sa(liveNote)),
    ].join('');
  },
};

const coffeeWikiFeatures = {
  id: 'features30',
  name: () => S('Modos especiales', 'Special Modes', '訓練室、競技場與倍速', 'Modos Especiais', '特別モードと倍速'),
  sub: () => S('Sala de daño, Desafío Ms008 y modo x3', 'Training room, Ms008 Arena & x3 speed', '傷害測試副本、Ms008 挑戰與 x3 無損掉落', 'Sala de treino, Arena Ms008 e modo x3', 'ダメージ検証・Ms008挑戦・x3倍速'),
  face: () => or('⚡'),
  render: () => [
    ra(
      S('Modos especiales', 'Special Modes & x3 Speed', '訓練室、競技場、交易與 x3 倍速', 'Modos Especiais', '特別モードと倍速'),
      S('Guía rápida de Coffee 2.0', 'Coffee 2.0 quick guide', 'Coffee 2.0 新增玩法與實用功能總覽', 'Guia rápido Coffee 2.0', 'Coffee 2.0 クイックガイド'),
      '2.0'
    ),
    Le('⚡ x1 / x2 / x3 倍速模式（無損掉落）', Oe('單人出發前切換 x2 或 x3 倍速時，不再扣減裝備、卡片與寵物蛋基礎掉落率（完整保留 100% 難度戰利品倍率）。請注意怪物移動、攻擊與紅圈預警亦會同步加速 2×／3×。')),
    Le('🎯 傷害測試副本 2.0（Damage Training Room）', Oe('向遠征隊長點選「傷害測試副本」，可自由調整等級、技能與精鍊，支援切換木樁目標（群怪波利／無屬性 MVP／不死俄塞里斯／惡魔巴風特／T3 菁英群）、檢視各技能 DPS 佔比、重置傷害統計與試裝寵物，離開後完全不影響正式存檔。')),
    Le('👑 Ms008 競技場與無盡之塔染色', Oe('Ms008 競技場首次通關可由郵差領取巴風特卡片［獎品］，每週通關再領 500 卡普拉點數與 30 寶石粉塵！無盡之塔開放第 15（Bronze Sentry）、30（Black Guard）、50（Blood Savage）、75（Shadow）、100（Royal Gold）層造型師染色解鎖。')),
    Le('🤝 玩家交易指南（支援精煉礦石）', Oe('在普隆德拉廣場點擊其他玩家選「交易」，可交易未穿戴非初始裝備（最多 20 件）、卡片、卡普拉點數與精煉礦石（神之金屬 984、鋁 985、強化金屬 1010/1011，單項上限 999）。雙方須依序按「鎖定」與「確認交易」。')),
  ].join(''),
};

function coffeeWikiEntries() {
  return [
    a3, P9, q9, I9, R9, B9, N9, O9, Q9, F9,
    coffeeWikiPromotion,
    z9, H9, tK, nK,
    coffeeWikiDroptable,
    oK, G9,
    coffeeWikiFeatures,
    U9, K9, V9, W9, X9,
  ];
}
