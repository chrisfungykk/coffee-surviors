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

const coffeeWikiRebirth = {
  id: 'rebirth',
  name: () => S('Ascenso transcendente', 'Transcendent Rebirth', '轉生指南', 'Renascimento Transcendente', '転生ガイド'),
  sub: () => S('Requisitos, la Valkyrie y Niflheim', 'Requirements, the Valkyrie & Niflheim', '轉生條件、女武神與尼芙菲姆', 'Requisitos, a Valkyrie e Niflheim', '転生条件・ヴァルキリー・ニヴルヘイム'),
  face: () => or('✦'),
  render: () => [
    ra(
      S('Ascenso transcendente', 'Transcendent Rebirth', '轉生指南', 'Renascimento Transcendente', '転生ガイド'),
      S('De 2nd job a trabajo transcendente', 'From 2nd job to transcendent job', '從二轉到轉生職業：條件、流程與第 4 階', 'Da 2ª classe ao trabalho transcendente', '二次職から転生職へ'),
      '3.0',
      { art: xs('niflheim') }
    ),
    Le(
      S('Lista de verificación', 'Rebirth Checklist', '轉生四步檢核', 'Checklist de Renascimento', '転生チェックリスト'),
      Wa(
        ['步驟', '條件與說明'],
        [
          ['1. 二轉職業 Base 99 / Job 50', '12 個經典二轉職業（騎士、十字軍、巫師、賢者、獵人、吟遊詩人、祭司、武僧、刺客、盜賊、鐵匠、鍊金術士）達到 Base Lv 99、Job Lv 50。忍者／神槍手、跆拳系無轉生形態。'],
          ['2. 通過影子對決試煉', '影子對決（Shadow Duel）：單人試煉關卡，對手是你自己二轉職業的影子鏡像，難度為配裝滿級水準。通關後才可轉生，不收費用。'],
          ['3. 找普隆德拉廣場女武神', '在普隆德拉廣場遠征隊長旁邊找女武神（Valkyrie）對話，確認轉生。'],
          ['4. 即時選擇轉生職業', '轉生為高等初心者（Lv 1 / Job 1）後即時選擇轉生職業，不用練高等初心者。詩人線按性別分流：男角→搞笑藝人，女角→冷豔舞姬。'],
        ]
      )
    ),
    Le(
      S('Qué se conserva y qué se pierde', 'What You Keep & Lose', '保留與失去', 'O que se mantém e o que se perde', '残るもの・失うもの'),
      Wa(
        ['項目', '內容'],
        [
          ['保留', '裝備、卡片、卡芙拉點數、倉庫、已通關關卡、MVP 擊殺紀錄。'],
          ['失去', '等級、屬性、天賦、專精、已裝備的裝備（會回到背包）。'],
        ]
      )
    ),
    Le(
      S('Trabajos transcendentes', 'Transcendent Jobs', '轉生職業一覽（台灣原版名）', 'Trabalhos transcendentes', '転生職一覧'),
      Wa(
        ['職業線', '轉生職業'],
        [
          ['騎士系', '騎士領主、聖殿十字軍'],
          ['法師系', '超魔導師、智者'],
          ['服事系', '神官、武術宗師'],
          ['弓箭手系', '神射手、搞笑藝人、冷豔舞姬'],
          ['盜賊系', '十字刺客、神行太保'],
          ['商人系', '神工匠、創造者'],
          ['忍者／神槍手', '無轉生形態（正史）：陽炎／朧、反抗軍維持原線。'],
        ]
      )
    ),
    Le(
      S('Bonos de transcendido', 'Transcendent Bonuses', '轉生加成', 'Bônus de transcendido', '転生ボーナス'),
      Oe('轉生後 HP +25%，Job 上限提升至 70（+20 技能點），技能欄位 5 → 6 格。轉生職業保留一轉＋二轉天賦樹（50＋50 點），再加金色「轉生技能」分支，共 62 個轉生技能（Episode 9 主體＋後期追加技能，後者於圖鑑標示為後期追加）。')
    ),
    Le(
      S('Tier 4: Niflheim', 'Tier 4: Niflheim', '第 4 階：尼芙菲姆', 'Tier 4: Niflheim', '第4階：ニヴルヘイム'),
      Oe('第 4 階關卡尼芙菲姆（Lv 61–70，不死／影子），入場須轉生職業、GS 600，並先擊敗古城頭目。最終頭目為亡靈君主（Lord of Death）。尼芙菲姆掉落第 4 階裝備、亡靈君主卡片、亡靈君主／鬼火寵物蛋，頭目亦掉落綠寶石。')
    ),
    Le(
      S('Límites del High Novice', 'High Novice Limits', '高等初心者限制', 'Limites do High Novice', 'ハイ・ノービスの制限'),
      Oe('未選擇轉生職業前，高等初心者無法進入第 3 階、第 4 階關卡、無盡之塔與 MVP 競技場。關卡卡片會顯示原因，不會彈出錯誤；選好轉生職業後即解除限制。')
      + '<p><a class="ro-btn wk-link" href="talents.html" target="_blank" rel="noopener">🌳 在天賦模擬器查看轉生職業天賦樹</a></p>'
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
      S('Guía rápida de myRagnarok', 'myRagnarok quick guide', 'myRagnarok 新增玩法與實用功能總覽', 'Guia rápido myRagnarok', 'myRagnarok クイックガイド'),
      '2.0'
    ),
    Le('⚡ x1 / x2 / x3 倍速模式（無損掉落）', Oe('單人出發前切換 x2 或 x3 倍速時，不再扣減裝備、卡片與寵物蛋基礎掉落率（完整保留 100% 難度戰利品倍率）。請注意怪物移動、攻擊與紅圈預警亦會同步加速 2×／3×。')),
    Le('🎯 傷害測試副本 2.0（Damage Training Room）', Oe('向遠征隊長點選「傷害測試副本」，可自由調整等級、技能與精鍊，支援切換木樁目標（群怪波利／無屬性 MVP／不死俄塞里斯／惡魔巴風特／T3 菁英群）、檢視各技能 DPS 佔比、重置傷害統計與試裝寵物，離開後完全不影響正式存檔。')),
    Le('👑 Ms008 競技場與無盡之塔染色', Oe('Ms008 競技場首次通關可由郵差領取巴風特卡片［獎品］，每週通關再領 500 卡普拉點數與 30 寶石粉塵！無盡之塔開放第 15（Bronze Sentry）、30（Black Guard）、50（Blood Savage）、75（Shadow）、100（Royal Gold）層造型師染色解鎖。')),
    Le('🤝 玩家交易指南（支援精煉礦石）', Oe('在普隆德拉廣場點擊其他玩家選「交易」，可交易未穿戴非初始裝備（最多 20 件）、卡片、卡普拉點數與精煉礦石（神之金屬 984、鋁 985、強化金屬 1010/1011，單項上限 999）。雙方須依序按「鎖定」與「確認交易」。')),
  ].join(''),
};

const coffeeWikiThirdJob = {
  id:'thirdjob',
  name:()=>Be.lang==='en'?'Third jobs':'三轉指南',
  sub:()=>Be.lang==='en'?'Mentor, inherited talents and seven skills':'三轉導師、天賦繼承與七個技能欄',
  face:()=>vt(Tt('npc_counselor',.7)),
  render:()=>{
    const t=(zh,en)=>Be.lang==='en'?en:zh;
    const rows=coffeeThirdJobs.filter(p=>coffeePhase3(p.wave)&&coffeeRules?.jobs?.[p.id]!==false)
      .map(p=>[_e(p.source).name+(p.gender==='m'?t('（男）',' (M)'):p.gender==='f'?t('（女）',' (F)'):''),t(p.zh,p.en)]);
    return ra(coffeeWikiThirdJob.name(),coffeeWikiThirdJob.sub(),'✦',{art:xs('prontera')})+
      Le(t('廣場的三轉導師','The mentor in Prontera'),Oe(t(
        'Base 99、Job 70 後，在普隆德拉廣場女武神旁找三轉導師。忍者大師與神槍手大師可以直接三轉。這些擴充職業在本作提前登場。',
        'At Base 99 and Job 70, find the mentor by the Valkyrie. Ninja Masters and Gunslinger Masters advance directly. These expanded jobs arrive early in this adaptation.')))+
      Le(t('繼承與升級','What carries over'),Oe(t(
        '保留 Base、裝備、天賦、專精、素質與通關紀錄。新職業由 Job 1 開始，每級有 1 點三轉天賦，最多 50 點。Base 上限提高至 150。起始武器以外可再學七招自動技能。',
        'Keep your Base level, gear, talents, specialization, stats and clears. Earn one third-job point per Job level from 1 to 50. Base now reaches 150. Learn seven auto skills in addition to your starting weapon.')))+
      Le(t('第一點天賦','Your first point'),Oe(t(
        '只投資一招三轉技能時，首次選技會提供這招。可以先在訓練室試招，再決定第七格留給清怪還是自保。',
        'Invest in one third-job move to see it in your opening draft. Try it in training before choosing between crowd control and protection for slot seven.')))+
      (coffeePhase3('splendide')?Le(t('斯普倫迪德 · T5','Splendide · Tier 5'),Oe(t(
        '以同一角色通關尼芙菲姆，完成三轉並達到裝備分數 640。兩條溪流各有三處淺灘。看到紅色圓環時可退到中心，直線預警則往側面移動。尼德霍格的影子為本作改編。',
        'Clear Niflheim with this character, advance to a third job and reach gear score 640. Each stream has three crossings. Step into the clear center of a red ring or sidestep a line. Nidhogg’s Shadow is adapted for this game.'))):'')+
      Le(t('兩種回城方法','Two ways home'),Oe(t(
        '單人遠征時，「儲存進度並離開」可保留場次。選「結算並回城」可帶走已賺取的經驗值和已拾取的戰利品。本場選技會重設。',
        'On a solo expedition, Save and leave keeps your checkpoint. Settle and return banks earned EXP and collected loot, then resets your skill picks.')))+
      (coffeePhase3('thirdJob')&&coffeePhase3('mentor')&&rows.length ? Le(t('開放職系','Available jobs'),Wa([t('原職業','Current job'),t('三轉','Third job')],rows)):'');
  },
};

function coffeeWikiEntries() {
  return [
    a3, P9, q9, I9, R9, B9, N9, O9, Q9, F9,
    coffeeWikiPromotion,
    coffeeWikiRebirth,
    coffeeWikiThirdJob,
    z9, H9, tK, nK,
    coffeeWikiDroptable,
    oK, G9,
    coffeeWikiFeatures,
    U9, K9, V9, W9, X9,
  ];
}
