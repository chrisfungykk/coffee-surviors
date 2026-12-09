// Phase 2 Design-Direction Preview Overlay — myRagnarok
// Appended to the main bundle by scripts/prepare-client.py; shares module scope
// with reference/main.js (uses gt, ve, qe). Strictly READ-ONLY: zero save writes,
// zero API calls, zero mutations to account or character data.
const coffeePhase2Preview = (() => {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return { open() {}, close() {} };
  }

  const DIRECTIONS = [
    {
      id: "original",
      label: "原版",
      summary: "藍白金 RO 經典視窗、圓角金邊、日間標準字體"
    },
    {
      id: "bold",
      label: "大膽",
      summary: "橘金標題列、襯線粗體、粗框方角、黃昏彈跳動態"
    },
    {
      id: "minimal",
      label: "簡約",
      summary: "扁平淺灰、細線大留白、輕字重、洗白淡入質感"
    },
    {
      id: "ultimate",
      label: "極致",
      summary: "深藍黑夜幕、金色雙框、襯線字體與原版怒雷強擊 STR 轉生過場"
    }
  ];

  const TABS = [
    { id: "rebirth", label: "轉生流程" },
    { id: "jobs", label: "轉生職業" },
    { id: "stages", label: "第 4 階關卡" },
    { id: "skills", label: "轉生技能樹" },
    { id: "functions", label: "功能選擇" },
    { id: "diagrams", label: "架構圖表" }
  ];

  const TRANS_JOB_GROUPS = [
    {
      line: "劍士系",
      jobs: [
        { id: "lord_knight", name: "騎士領主", en: "Lord Knight", from: "騎士", sig: "螺旋擊刺（Spiral Pierce）", note: "高爆發近戰突刺與狂怒之槍，轉生後保留全部騎士技能並解鎖第 6 技能欄。" },
        { id: "paladin", name: "聖殿十字軍", en: "Paladin", from: "十字軍", sig: "聖音（Battle Chant）／連續盾擊", note: "兼顧聖屬性範圍壓制與團隊祝福，Job Lv 上限提升至 70。" }
      ]
    },
    {
      line: "法師系",
      jobs: [
        { id: "high_wizard", name: "超魔導師", en: "High Wizard", from: "巫師", sig: "魔力增幅（Mystical Amplification）／重力原野", note: "強化全元素大法輸出與續航，搭配吸魂術與暗壁輔助。" },
        { id: "professor", name: "智者", en: "Professor", from: "賢者", sig: "雙倍投擲（Double Casting）／心神互換", note: "元素領域與連發施法核心，強化控場與 SP 循環。" }
      ]
    },
    {
      line: "弓箭手系",
      jobs: [
        { id: "sniper", name: "神射手", en: "Sniper", from: "獵人", sig: "銳利射擊（Focused Arrow Strike）／狙殺瞄準", note: "貫穿直線高爆擊輸出與獵鷹突擊強化，機動性大幅提升。" },
        { id: "clown", name: "搞笑藝人", en: "Clown (♂)", from: "吟遊詩人", sig: "奧義箭亂舞（Vulcan Arrow）／命運的塔羅牌", note: "男性弓手轉生路線，保留全演奏曲目並新增單體連射爆發。" },
        { id: "gypsy", name: "冷豔舞姬", en: "Gypsy (♀)", from: "舞孃", sig: "奧義箭亂舞（Vulcan Arrow）／命運的塔羅牌", note: "女性弓手轉生路線，與搞笑藝人共享轉生技能樹並延續舞蹈光環。" }
      ]
    },
    {
      line: "商人系",
      jobs: [
        { id: "whitesmith", name: "神工匠", en: "Whitesmith", from: "鐵匠", sig: "手推車終結技（Cart Termination）／凶砍最大值", note: "強化手推車衝擊與武器破壞效果，近戰輸出曲線顯著拉升。" },
        { id: "creator", name: "創造者", en: "Creator", from: "鍊金術師", sig: "強酸火煙瓶投擲（Acid Demonstration）", note: "高倍率屬性煉金輸出與全方位化學保護（後期波次技能於 Phase 2 同步實裝）。" }
      ]
    },
    {
      line: "服事系",
      jobs: [
        { id: "high_priest", name: "神官", en: "High Priest", from: "祭司", sig: "聖母之祈福（Assumptio）／神聖殿堂", note: "團隊防禦與續航核心，保留全祭司回復與驅魔體系。" },
        { id: "champion", name: "武術宗師", en: "Champion", from: "武僧", sig: "猛虎硬爬山／伏虎拳／氣絕崩擊", note: "連技銜接與蓄氣效率提升，阿修羅霸凰拳循環更流暢。" }
      ]
    },
    {
      line: "盜賊系",
      jobs: [
        { id: "assassin_cross", name: "十字刺客", en: "Assassin Cross", from: "刺客", sig: "致命塗毒（Enchant Deadly Poison）／心靈震波", note: "高倍率毒屬爆發與拳刃專精強化，兼具近距範圍隕石斬。" },
        { id: "stalker", name: "神行太保", en: "Stalker", from: "流氓", sig: "潛行（Chase Walk）／自由保護（Preserve）", note: "靈活潛行與卸除全裝備控場，保護抄襲技能不被覆蓋。" }
      ]
    }
  ];

  const LOCKED_NON_CANON = [
    { name: "陽炎／朧", from: "忍者宗師", reason: "無轉生形態（正史）" },
    { name: "反抗軍", from: "神槍手宗師", reason: "無轉生形態（正史）" }
  ];

  const T4_STAGES = [
    {
      id: "niflheim",
      name: "尼芙菲姆（Niflheim）",
      status: "active",
      badge: "Phase 2 正式開放",
      levels: "Lv 61–70",
      theme: "不死／影子（亡者國度）",
      mvp: "亡靈君主（Lord of Death）",
      gs: 600,
      episode: "Episode 8（正史時間線早於轉生，無時代錯置）",
      rewards: "第 4 階裝備（T4）、亡靈君主首領卡片、新寵物蛋、翡翠掉落擴充"
    },
    {
      id: "abyss_lake",
      name: "深淵湖（Abyss Lake）",
      status: "held",
      badge: "Phase 2 暫緩（備選）",
      levels: "Lv 61–70",
      theme: "龍族（湖底迷宮）",
      mvp: "迪塔勒泰晤勒斯（Detale）",
      gs: 620,
      episode: "Episode 11.3 後期內容（保留作後續階段備選）",
      rewards: "暫未於 Phase 2 實裝；保留作未來第 4 階／第 5 階擴充候選"
    },
    {
      id: "glast_depths",
      name: "葛拉斯海姆深層（Glast Heim Depths）",
      status: "held",
      badge: "Phase 2 暫緩（備選）",
      levels: "Lv 61–70",
      theme: "不死／惡魔（沿用古城深處）",
      mvp: "黑暗之王變體",
      gs: 640,
      episode: "Phase 2 備選方案（已決定採用尼芙菲姆為主地圖）",
      rewards: "暫未於 Phase 2 實裝；僅於功能選擇表單列為可選備案"
    }
  ];

  const SKILL_TREES = {
    lord_knight: {
      name: "騎士領主",
      rank1: ["狂擊 Lv 10", "怒爆 Lv 10", "單手劍／雙手劍修練 Lv 10", "挑釁 Lv 10", "霸體 Lv 10"],
      rank2: ["連刺攻擊 Lv 10", "騎乘攻擊 Lv 10", "怪物互擊 Lv 10", "反擊 Lv 5", "雙手劍攻擊速度增加 Lv 10"],
      trans: [
        { name: "靈氣劍（Aura Blade）", max: 5, later: false },
        { name: "雙手劍格擋（Parrying）", max: 10, later: false },
        { name: "集中攻擊（Concentration）", max: 5, later: false },
        { name: "極速回復（Relax）", max: 1, later: false },
        { name: "狂怒之槍（Frenzy）", max: 1, later: false },
        { name: "螺旋擊刺（Spiral Pierce）", max: 5, later: false },
        { name: "傷害增壓（Traumatic Blow）", max: 5, later: false },
        { name: "巧打（Vital Strike）", max: 10, later: false }
      ]
    },
    high_wizard: {
      name: "超魔導師",
      rank1: ["火箭術／冰箭術／雷擊術 Lv 10", "禪心 Lv 10", "暗之障壁 Lv 10", "心靈爆破 Lv 10"],
      rank2: ["暴風雪 Lv 10", "怒雷強擊 Lv 10", "隕石術 Lv 10", "雷鳴術 Lv 10", "水球術 Lv 5"],
      trans: [
        { name: "吸魂術（Soul Drain）", max: 10, later: false },
        { name: "念力連擊（Stave Crasher）", max: 1, later: false },
        { name: "魔力增幅（Mystical Amplification）", max: 10, later: false },
        { name: "火狩念力連擊（Napalm Vulcan）", max: 5, later: false },
        { name: "魔擊術解除（Ganbantein）", max: 1, later: true },
        { name: "重力原野（Gravitation Field）", max: 5, later: true }
      ]
    },
    sniper: {
      name: "神射手",
      rank1: ["二連矢 Lv 10", "箭雨 Lv 10", "鶚梟之眼 Lv 10", "蒼鷹之眼 Lv 10", "心神凝聚 Lv 10"],
      rank2: ["閃電衝擊 Lv 5", "馴鷹術 Lv 1", "定位陷阱 Lv 5", "爆散陷阱 Lv 5"],
      trans: [
        { name: "狙殺瞄準（Falcon Eyes）", max: 10, later: false },
        { name: "獵鷹突擊（Falcon Assault）", max: 5, later: false },
        { name: "銳利射擊（Focused Arrow Strike）", max: 5, later: false },
        { name: "風之步（Wind Walker）", max: 10, later: false }
      ]
    },
    high_priest: {
      name: "神官",
      rank1: ["治癒術 Lv 10", "天使之賜福 Lv 10", "加速術 Lv 10", "光之障壁 Lv 1"],
      rank2: ["光耀之堂 Lv 10", "十字驅魔攻擊 Lv 10", "霸邪之陣 Lv 10", "聖母之頌歌 Lv 5"],
      trans: [
        { name: "聖母之祈福（Assumptio）", max: 5, later: false },
        { name: "神聖殿堂（Basilica）", max: 5, later: false },
        { name: "冥想（Meditatio）", max: 10, later: false },
        { name: "魔力減免（Mana Recharge）", max: 5, later: true }
      ]
    },
    assassin_cross: {
      name: "十字刺客",
      rank1: ["二刀連擊 Lv 10", "殘影 Lv 10", "隱匿 Lv 10", "施毒 Lv 10"],
      rank2: ["音速投擲 Lv 10", "無影之牙 Lv 5", "偽裝 Lv 10", "毒性散播 Lv 10"],
      trans: [
        { name: "高階拳刃修練（Advanced Katar Mastery）", max: 5, later: false },
        { name: "致命塗毒（Enchant Deadly Poison）", max: 5, later: false },
        { name: "心靈震波（Soul Destroyer）", max: 10, later: false },
        { name: "黑暗瞬間（Meteor Assault）", max: 10, later: false },
        { name: "製作毒藥（Create Deadly Poison）", max: 1, later: false }
      ]
    },
    creator: {
      name: "創造者",
      rank1: ["金錢攻擊 Lv 10", "手推車攻擊 Lv 1", "大聲吶喊 Lv 1"],
      rank2: ["投擲藥水 Lv 5", "火煙瓶投擲 Lv 5", "強酸攻擊 Lv 5", "化學武器保護 Lv 5"],
      trans: [
        { name: "細長藥水投擲（Slim Potion Pitcher）", max: 10, later: true },
        { name: "所有化學保護（Full Protection）", max: 5, later: true },
        { name: "強酸火煙瓶投擲（Acid Demonstration）", max: 10, later: true }
      ]
    }
  };

  const FUNCTION_GROUPS = [
    {
      title: "核心轉生系統（1 項）",
      items: [
        { id: "f1", name: "轉生系統", desc: "達到 Base 99 / Job 50 並完成轉生試煉劇情「影子對決」，可找女武神轉生為初心者。", def: true }
      ]
    },
    {
      title: "轉生職業路線（7 項）",
      items: [
        { id: "f2", name: "轉生職業 — 騎士系", desc: "騎士領主、聖殿十字軍。", def: true },
        { id: "f3", name: "轉生職業 — 法師系", desc: "超魔導師、智者。", def: true },
        { id: "f4", name: "轉生職業 — 服事系", desc: "神官、武術宗師。", def: true },
        { id: "f5", name: "轉生職業 — 弓箭手系", desc: "神射手、搞笑藝人、冷豔舞姬。", def: true },
        { id: "f6", name: "轉生職業 — 盜賊系", desc: "十字刺客、神行太保。", def: true },
        { id: "f7", name: "轉生職業 — 商人系", desc: "神工匠、創造者。", def: true },
        { id: "f8", name: "轉生職業 — 忍者／神槍手", desc: "陽炎／朧、反抗軍（無轉生形態，正史）。", def: false }
      ]
    },
    {
      title: "第 4 階關卡（3 項）",
      items: [
        { id: "f9", name: "第 4 階關卡 — 尼芙菲姆", desc: "Lv 61–70 新巔峰關卡（不死／影子，MVP 亡靈君主，GS 600）。", def: true },
        { id: "f10", name: "第 4 階關卡 — 深淵湖", desc: "Lv 61–70 備選關卡（龍族，GS 620）。", def: false },
        { id: "f11", name: "第 4 階關卡 — 葛拉斯海姆深層", desc: "Lv 61–70 備選關卡（沿用現有地圖，GS 640）。", def: false }
      ]
    },
    {
      title: "特效、裝備與後期擴充（6 項）",
      items: [
        { id: "f12", name: "轉生技能特效", desc: "以 GRF 原始 .str / .wav 呈現轉生技能（v2.3 模式）。", def: true },
        { id: "f13", name: "T4 裝備階級", desc: "第 4 階裝備、寶石孔與翡翠適用範圍擴充。", def: true },
        { id: "f14", name: "新首領卡片", desc: "T4 首領的新卡片與掉落。", def: true },
        { id: "f15", name: "新寵物蛋", desc: "T4 首領的新寵物蛋。", def: true },
        { id: "f16", name: "無盡之塔擴充", desc: "超過 100 層的新里程碑與染料。", def: false },
        { id: "f17", name: "MVP 競技場擴充", desc: "新首領組合與季節賞金。", def: false }
      ]
    }
  ];

  // In-memory / sessionStorage-only state (never touches account save)
  function loadSessionDir() {
    try {
      const saved = sessionStorage.getItem("p2_preview_dir");
      if (DIRECTIONS.some((d) => d.id === saved)) return saved;
    } catch (_) {}
    return "original";
  }

  function saveSessionDir(dir) {
    try {
      sessionStorage.setItem("p2_preview_dir", dir);
    } catch (_) {}
  }

  function defaultFnState() {
    const map = {};
    for (const g of FUNCTION_GROUPS) {
      for (const it of g.items) map[it.id] = it.def;
    }
    return map;
  }

  const state = {
    open: false,
    dir: loadSessionDir(),
    compareMode: false,
    tab: "rebirth",
    rebirthStep: "npc", // "npc" | "confirm" | "cinematic" | "done"
    rebirthEligible: true,
    showExplainer: false,
    selectedJob: "lord_knight",
    selectedStage: "niflheim",
    skillJob: "lord_knight",
    skillRank: "trans", // "r1" | "r2" | "trans"
    fnState: defaultFnState()
  };

  // --- STR Canvas Player for 極致 direction (str_lord, no audio) ---
  const STR_BASE = "./assets/str/str_lord/";
  const STR_STILL_FRAME = 185; // Peak fire-pillar burst frame in str_lord/str.json
  let strCache = null; // { data, images: Map<string, HTMLImageElement>, bounds }
  let strRaf = 0;

  function stopStrPlayback() {
    if (strRaf) {
      cancelAnimationFrame(strRaf);
      strRaf = 0;
    }
  }

  async function loadStrLord() {
    if (strCache) return strCache;
    const resp = await fetch(STR_BASE + "str.json", { cache: "force-cache" });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const data = await resp.json();
    const texNames = new Set();
    for (const layer of data.layers || []) {
      for (const t of layer.tex || []) texNames.add(t);
    }
    const images = new Map();
    await Promise.all(
      [...texNames].map(
        (name) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              images.set(name, img);
              resolve();
            };
            img.onerror = () => reject(new Error("Failed to load " + name));
            img.src = STR_BASE + name;
          })
      )
    );
    const xs = [];
    const ys = [];
    for (const layer of data.layers || []) {
      for (const k of layer.keys || []) {
        if (k.t === 0 && Array.isArray(k.pos)) {
          xs.push(k.pos[0]);
          ys.push(k.pos[1]);
        }
      }
    }
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 200;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxY = ys.length ? Math.max(...ys) : 200;
    const bounds = {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      span: Math.max(maxX - minX, maxY - minY, 200)
    };
    strCache = { data, images, bounds };
    return strCache;
  }

  function findKeys(layer, frame) {
    let n = null;
    let r = null;
    for (const k of layer.keys || []) {
      if (k.f > frame) break;
      if (k.t === 0) {
        n = k;
        r = null;
      } else if (n !== null && k.f === n.f) {
        r = k;
      }
    }
    return [n, r];
  }

  function interp(n, r, frame, key) {
    const v0 = n[key];
    if (!r) return v0;
    const dt = frame - n.f;
    const v1 = r[key];
    if (Array.isArray(v0)) {
      return v0.map((a, idx) => a + v1[idx] * dt);
    }
    return v0 + v1 * dt;
  }

  function texIndex(n, r, frame, ntex) {
    if (ntex <= 1) return 0;
    let g = n.af || 0;
    const b = (r && r.ani) || 0;
    const x = (r && r.d) || 0;
    const dt = r ? frame - n.f : 0;
    if (r && b === 1) g = (n.af || 0) + (r.af || 0) * dt;
    else if (b === 2) g = Math.min((n.af || 0) + x * dt, ntex - 1);
    else if (b === 3) g = ((n.af || 0) + x * dt) % ntex;
    else if (b === 4) g = ((((n.af || 0) - x * dt) % ntex) + ntex) % ntex;
    return Math.max(0, Math.min(ntex - 1, Math.floor(g)));
  }

  function drawStrFrame(ctx, w, h, bundle, frame) {
    const { data, images, bounds } = bundle;
    const scale = (Math.min(w, h) * 0.85) / bounds.span;
    const ox = w / 2 - bounds.cx * scale;
    const oy = h / 2 - bounds.cy * scale;

    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.62, 10, w * 0.5, h * 0.55, w * 0.65);
    bg.addColorStop(0, "#1c2848");
    bg.addColorStop(0.65, "#0b1122");
    bg.addColorStop(1, "#050811");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (const layer of data.layers || []) {
      const [n, r] = findKeys(layer, frame);
      if (!n) continue;
      if (!r && frame - n.f >= 1) continue;
      const c = interp(n, r, frame, "c");
      const alpha = Math.max(0, Math.min(1, c[3] / 255));
      if (alpha <= 0.01) continue;
      const ti = texIndex(n, r, frame, (layer.tex || []).length);
      const img = images.get(layer.tex[ti]);
      if (!img) continue;

      const pos = interp(n, r, frame, "pos");
      const xy = interp(n, r, frame, "xy");
      const ang = interp(n, r, frame, "a") || 0;
      const left = xy[0];
      const right = xy[1];
      const top = xy[4];
      const bottom = xy[7];
      const rw = (right - left) * scale;
      const rh = (bottom - top) * scale;
      if (rw <= 1 || rh <= 1) continue;

      const ccx = ox + (pos[0] + (left + right) / 2) * scale;
      const ccy = oy + (pos[1] + (top + bottom) / 2) * scale;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = n.add ? "lighter" : "source-over";
      ctx.translate(ccx, ccy);
      if (ang) ctx.rotate((ang * Math.PI) / 180);
      ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }
  }

  function drawStrFallback(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#080e1c";
    ctx.fillRect(0, 0, w, h);
    const pillar = ctx.createLinearGradient(w * 0.34, 0, w * 0.66, 0);
    pillar.addColorStop(0, "rgba(212,166,68,0)");
    pillar.addColorStop(0.35, "rgba(232,145,42,0.75)");
    pillar.addColorStop(0.5, "rgba(255,243,196,0.95)");
    pillar.addColorStop(0.65, "rgba(232,145,42,0.75)");
    pillar.addColorStop(1, "rgba(212,166,68,0)");
    ctx.fillStyle = pillar;
    ctx.fillRect(w * 0.32, 0, w * 0.36, h);

    ctx.strokeStyle = "#d4a644";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.78, w * 0.28, h * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function startStrCinematic() {
    stopStrPlayback();
    const canvas = document.getElementById("p2-str-canvas");
    const statusEl = document.getElementById("p2-str-status");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    if (statusEl) statusEl.textContent = "載入原版怒雷強擊 STR（無音效）…";

    loadStrLord()
      .then((bundle) => {
        if (!document.getElementById("p2-str-canvas")) return;
        const fps = bundle.data.fps || 60;
        const endFrame = Math.min(STR_STILL_FRAME, bundle.data.maxKey || STR_STILL_FRAME);
        const startTs = performance.now();
        if (statusEl) statusEl.textContent = "原版 STR 演出播放中（無音效）…";

        const tick = (now) => {
          if (!state.open || state.dir !== "ultimate" || state.rebirthStep !== "cinematic") {
            stopStrPlayback();
            return;
          }
          const elapsed = (now - startTs) / 1000;
          const frame = Math.min(endFrame, elapsed * fps);
          drawStrFrame(ctx, w, h, bundle, frame);
          if (frame < endFrame) {
            strRaf = requestAnimationFrame(tick);
          } else {
            strRaf = 0;
            if (statusEl) statusEl.textContent = "✦ 轉生聖焰定格（str_lord 第 " + endFrame + " 影格 · 無音效）";
          }
        };
        strRaf = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!document.getElementById("p2-str-canvas")) return;
        drawStrFallback(ctx, w, h);
        if (statusEl) statusEl.textContent = "STR 素材載入失敗，已切換靜態聖焰光柱備援（無音效）";
      });
  }

  // --- HTML Escaping ---
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  }

  function findJob(id) {
    for (const g of TRANS_JOB_GROUPS) {
      for (const j of g.jobs) {
        if (j.id === id) return { ...j, line: g.line };
      }
    }
    return { ...TRANS_JOB_GROUPS[0].jobs[0], line: TRANS_JOB_GROUPS[0].line };
  }

  // --- Renderers for each tab ---
  function renderRebirthTab() {
    const elig = state.rebirthEligible;
    const isUltimate = state.dir === "ultimate";

    if (state.rebirthStep === "confirm") {
      return `
        <div class="p2-panel">
          <h2>轉生確認 — 女武神的誓約</h2>
          <p>確認將目前角色轉生為 <strong>初心者（High Novice）</strong>？此操作無法復原（目前為設計預覽，不會寫入存檔）。</p>
          <div class="p2-keep-grid">
            <div class="p2-panel">
              <h3>保留項目</h3>
              <ul class="p2-keep-list">
                <li><strong>已通關關卡 / MVP 擊殺紀錄：保留</strong></li>
                <li><strong>卡芙拉點數：保留</strong></li>
                <li>帳號倉庫、背包物品、卡片、寵物、已解鎖染料與其他角色：保留</li>
              </ul>
            </div>
            <div class="p2-panel">
              <h3>重置項目</h3>
              <ul class="p2-keep-list">
                <li>Base Lv / Job Lv 重置為 <strong>1 / 1</strong></li>
                <li>天賦點數與二轉專精重置</li>
                <li>已穿戴裝備自動卸下至帳號背包</li>
              </ul>
            </div>
          </div>
          <div class="p2-btn-row">
            <button type="button" class="p2-btn" data-p2-act="rebirth-back">取消</button>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" data-p2-act="rebirth-confirm">
              ${isUltimate ? "確認轉生（播放原版 STR 過場）" : "確認轉生"}
            </button>
          </div>
        </div>
      `;
    }

    if (state.rebirthStep === "cinematic") {
      return `
        <div class="p2-str-stage">
          <div class="p2-str-meta">
            <strong>極致方向限定 · 轉生過場演出</strong>
            <span id="p2-str-status">準備播放…</span>
          </div>
          <canvas id="p2-str-canvas" class="p2-str-canvas" width="460" height="460" aria-label="原版怒雷強擊 STR 轉生過場畫面"></canvas>
          <div class="p2-btn-row" style="width:100%">
            <button type="button" class="p2-btn" data-p2-act="str-replay">重播過場</button>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" data-p2-act="rebirth-finish">檢視轉生結果 →</button>
          </div>
        </div>
      `;
    }

    if (state.rebirthStep === "done") {
      return `
        <div class="p2-panel p2-panel-gold">
          <h2>✦ 已轉生 · 初心者（High Novice）</h2>
          <p>女武神已賜予新生祝福！你的角色現已成為初心者，<strong>可立即選擇對應的轉生職業，無需重練初心者（無 High Novice 練等期）</strong>。</p>
        </div>
        <div class="p2-panel">
          <h3>選擇轉生職業前的入場限制</h3>
          <ul class="p2-checklist">
            <li><span>第 3 階關卡（T3）／無盡之塔／MVP 競技場</span><span class="p2-check-mark fail">選擇轉生職業前禁止進入</span></li>
            <li><span>已通關關卡 / MVP 擊殺紀錄</span><span class="p2-check-mark pass">已保留</span></li>
            <li><span>卡芙拉點數 / 倉庫 / 寵物 / 卡片</span><span class="p2-check-mark pass">已保留</span></li>
          </ul>
          <div class="p2-btn-row">
            <button type="button" class="p2-btn" data-p2-act="rebirth-reset">重新演示轉生流程</button>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" data-p2-act="go-jobs">立即選擇轉生職業 →</button>
          </div>
        </div>
      `;
    }

    // Default step: Valkyrie NPC
    return `
      <div class="p2-split">
        <div class="p2-panel">
          <h2>女武神（普隆德拉廣場）</h2>
          <p>「歷經百戰的冒險者啊，若你已達到二轉巔峰並戰勝自身的影子，我將引導你踏入轉生殿堂。」</p>
          <p class="p2-muted">位置：普隆德拉廣場遠征隊長旁。轉生免收 Zeny，改為通過專屬單人試煉劇情「影子對決」。</p>
          <div class="p2-btn-row">
            <button type="button" class="p2-btn" data-p2-act="toggle-eligible">
              ${elig ? "模擬未達條件狀態" : "切換回已達條件"}
            </button>
            <button type="button" class="p2-btn" data-p2-act="toggle-explainer">
              ${state.showExplainer ? "隱藏轉生說明" : "什麼是轉生？"}
            </button>
            <button type="button" class="p2-btn" data-p2-act="native-qe">原生 NPC 對話框預覽</button>
          </div>
          ${
            state.showExplainer
              ? `<div class="p2-panel p2-panel-gold" style="margin-top:10px">
                  <h3>轉生機制重點</h3>
                  <p>1. 轉生後重置 Base/Job 等級為 1/1，並立即挑選對應轉生職業（無 High Novice 練等期）。</p>
                  <p>2. 選擇轉生職業前，初心者不可進入 T3、無盡之塔與 MVP 競技場。</p>
                  <p>3. 轉生職業獲得 +25% HP/SP、Job Lv 上限 70（+20 技能點）與第 6 技能欄。</p>
                </div>`
              : ""
          }
        </div>
        <div class="p2-panel">
          <h3>轉生條件檢核</h3>
          <ul class="p2-checklist">
            <li>
              <span><strong>Base Lv 99</strong>（目前：${elig ? "Lv 99" : "Lv 92"}）</span>
              <span class="p2-check-mark ${elig ? "pass" : "fail"}">${elig ? "✓ 達成" : "✗ 尚差 7 級"}</span>
            </li>
            <li>
              <span><strong>Job Lv 50</strong>（目前：${elig ? "Job 50" : "Job 44"}）</span>
              <span class="p2-check-mark ${elig ? "pass" : "fail"}">${elig ? "✓ 達成" : "✗ 尚差 6 級"}</span>
            </li>
            <li>
              <span><strong>轉生試煉劇情「影子對決」</strong><br><span class="p2-muted">專屬試煉關卡，頭目為玩家自身二轉職業的影子鏡像；難度：困難（Lv 99 / Job 50 成形配裝、單人）</span></span>
              <span class="p2-check-mark ${elig ? "pass" : "fail"}">${elig ? "✓ 已通關" : "✗ 未完成"}</span>
            </li>
            <li>
              <span><strong>經典 12 條二轉路線</strong>（騎士／十字軍／巫師等）</span>
              <span class="p2-check-mark pass">✓ 符合</span>
            </li>
          </ul>
          <div class="p2-btn-row">
            <span class="p2-muted">${elig ? "全部條件已達成，可申請轉生。" : "尚未達成全部條件，無法申請轉生。"}</span>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" data-p2-act="rebirth-open-confirm" ${elig ? "" : "disabled"}>
              申請轉生 →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderJobsTab() {
    const cur = findJob(state.selectedJob);
    const listHtml = TRANS_JOB_GROUPS.map(
      (g) => `
        <div class="p2-line-group">
          <div class="p2-line-label">${esc(g.line)}</div>
          ${g.jobs
            .map(
              (j) => `
            <button type="button" class="p2-job-row${j.id === state.selectedJob ? " selected" : ""}" data-p2-job="${j.id}">
              <span><strong>${esc(j.name)}</strong> <span class="p2-muted">(${esc(j.from)} →)</span></span>
              <span class="p2-pill">轉生</span>
            </button>`
            )
            .join("")}
        </div>`
    ).join("");

    const lockedHtml = `
      <div class="p2-line-group">
        <div class="p2-line-label">非轉生時代路線（鎖定）</div>
        ${LOCKED_NON_CANON.map(
          (l) => `
          <button type="button" class="p2-job-row locked" disabled aria-disabled="true">
            <span><strong>${esc(l.name)}</strong> <span class="p2-muted">(${esc(l.from)})</span></span>
            <span class="p2-pill warn">${esc(l.reason)}</span>
          </button>`
        ).join("")}
      </div>
    `;

    return `
      <div class="p2-split">
        <div class="p2-panel" data-p2-navlist="jobs">
          <h3>13 轉生職業（台灣 RO 線上版原名）</h3>
          <p class="p2-muted">可用方向鍵 ↑↓ 移動、Enter 選取。</p>
          ${listHtml}
          ${lockedHtml}
        </div>
        <div class="p2-panel">
          <h2>${esc(cur.name)} <span class="p2-muted">${esc(cur.en)}</span></h2>
          <p><strong>進階來源：</strong>${esc(cur.line)} · ${esc(cur.from)} → ${esc(cur.name)}</p>
          <p><strong>代表技能：</strong>${esc(cur.sig)}</p>
          <p>${esc(cur.note)}</p>
          <div class="p2-panel p2-panel-gold" style="margin-top:12px">
            <h3>轉生職業共通加成</h3>
            <ul class="p2-keep-list">
              <li>最大 HP / SP 提升 <strong>+25%</strong></li>
              <li>Job Lv 上限 50 → <strong>70</strong>（額外 <strong>+20</strong> 技能點）</li>
              <li>技能欄由 <strong>5 → 6 格</strong>（保留原二轉全部技能並疊加轉生新技能）</li>
              <li>轉生後僅能選擇對應自身二轉的路線；選畢即生效，免練初心者</li>
            </ul>
          </div>
          <div class="p2-btn-row">
            <span class="p2-muted">預覽模式：選取僅切換說明，不變更角色資料。</span>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" data-p2-act="go-skills" data-job="${esc(cur.id)}">查看技能樹 →</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderStagesTab() {
    const stg = T4_STAGES.find((s) => s.id === state.selectedStage) || T4_STAGES[0];
    const isHeld = stg.status === "held";
    return `
      <div class="p2-split">
        <div class="p2-panel" data-p2-navlist="stages">
          <h3>第 4 階關卡（Lv 61–70）</h3>
          ${T4_STAGES.map(
            (s) => `
            <button type="button" class="p2-stage-item${s.id === stg.id ? " selected" : ""}${s.status === "held" ? " held" : ""}" data-p2-stage="${s.id}">
              <span class="p2-stage-head">
                <span>${esc(s.name)}</span>
                <span class="p2-pill ${s.status === "active" ? "ok" : "warn"}">${esc(s.badge)}</span>
              </span>
              <span class="p2-muted">${esc(s.levels)} · GS 閘 ${s.gs} · MVP：${esc(s.mvp)}</span>
            </button>`
          ).join("")}
        </div>
        <div class="p2-panel">
          <h2>${esc(stg.name)}</h2>
          <p><span class="p2-pill ${isHeld ? "warn" : "ok"}">${esc(stg.badge)}</span></p>
          <ul class="p2-checklist">
            <li><span>建議等級</span><strong>${esc(stg.levels)}</strong></li>
            <li><span>屬性主題</span><strong>${esc(stg.theme)}</strong></li>
            <li><span>關卡 MVP</span><strong>${esc(stg.mvp)}</strong></li>
            <li><span>GS 入場閘</span><strong>GS ${stg.gs}</strong></li>
            <li><span>時間線說明</span><span>${esc(stg.episode)}</span></li>
            <li><span>主要產出</span><span>${esc(stg.rewards)}</span></li>
          </ul>
          <h3 style="margin-top:12px">入場檢核條件</h3>
          <ul class="p2-checklist">
            <li><span>已就職轉生職業（初心者禁止進入 T3 / 塔 / 競技場 / T4）</span><span class="p2-check-mark pass">✓ 必要</span></li>
            <li><span>已通關葛拉斯海姆（Lv 51–60）</span><span class="p2-check-mark pass">✓ 必要</span></li>
            <li><span>裝備分數 GS ≥ ${stg.gs}</span><span class="p2-check-mark ${isHeld ? "fail" : "pass"}">${isHeld ? "Phase 2 未開放" : "✓ GS 600 門檻"}</span></li>
          </ul>
          <div class="p2-btn-row">
            <span class="p2-muted">${isHeld ? "此關卡已決定於 Phase 2 暫緩，保留作備選地圖。" : "尼芙菲姆為 Phase 2 正式第 4 階關卡。"}</span>
            <span class="p2-spacer"></span>
            <button type="button" class="p2-btn primary" disabled>${isHeld ? "Phase 2 鎖定中" : "出發（設計預覽）"}</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderSkillsTab() {
    const tree = SKILL_TREES[state.skillJob] || SKILL_TREES.lord_knight;
    const jobBtns = Object.entries(SKILL_TREES)
      .map(
        ([id, info]) =>
          `<button type="button" class="p2-btn${id === state.skillJob ? " primary" : ""}" data-p2-skilljob="${id}">${esc(info.name)}</button>`
      )
      .join("");

    let bodyHtml = "";
    if (state.skillRank === "r1") {
      bodyHtml = `
        <p class="p2-muted">一轉技能為唯讀摘要（轉生後完整保留，不重複佔用新點數介面）。</p>
        <ul class="p2-checklist">
          ${tree.rank1.map((s) => `<li><span>${esc(s)}</span><span class="p2-pill">一轉唯讀</span></li>`).join("")}
        </ul>`;
    } else if (state.skillRank === "r2") {
      bodyHtml = `
        <p class="p2-muted">二轉技能為唯讀摘要（轉生職業保留全部二轉技能並疊加轉生新技能）。</p>
        <ul class="p2-checklist">
          ${tree.rank2.map((s) => `<li><span>${esc(s)}</span><span class="p2-pill">二轉唯讀</span></li>`).join("")}
        </ul>`;
    } else {
      bodyHtml = `
        <table class="p2-skill-table">
          <thead>
            <tr><th>轉生技能</th><th>上限</th><th>波次標記</th></tr>
          </thead>
          <tbody>
            ${tree.trans
              .map(
                (sk) => `
              <tr>
                <td><strong>${esc(sk.name)}</strong></td>
                <td>Lv ${sk.max}</td>
                <td>${sk.later ? '<span class="p2-pill warn">後期波次 †（Phase 2 同步實裝）</span>' : '<span class="p2-pill ok">Episode 9 原生</span>'}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    }

    return `
      <div class="p2-panel p2-panel-gold">
        <div class="p2-stat-strip">
          <span class="p2-pill ok">+25% HP / SP</span>
          <span class="p2-pill ok">+20 技能點（Job Lv 上限 70）</span>
          <span class="p2-pill ok">技能欄 5 → 6 格</span>
        </div>
      </div>
      <div class="p2-panel">
        <h3>選擇預覽職業</h3>
        <div class="p2-rank-tabs">${jobBtns}</div>
        <div class="p2-rank-tabs" role="tablist" aria-label="職業階級分頁">
          <button type="button" class="p2-btn${state.skillRank === "r1" ? " primary" : ""}" data-p2-rank="r1">一轉（唯讀摘要）</button>
          <button type="button" class="p2-btn${state.skillRank === "r2" ? " primary" : ""}" data-p2-rank="r2">二轉（唯讀摘要）</button>
          <button type="button" class="p2-btn${state.skillRank === "trans" ? " primary" : ""}" data-p2-rank="trans">轉生技能（${esc(tree.name)}）</button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderFunctionsTab() {
    const allIds = Object.keys(state.fnState);
    const onCount = allIds.filter((k) => state.fnState[k]).length;
    const total = allIds.length;

    const groupsHtml = FUNCTION_GROUPS.map(
      (g) => `
      <div class="p2-panel p2-fn-group">
        <h3>${esc(g.title)}</h3>
        ${g.items
          .map((it) => {
            const checked = !!state.fnState[it.id];
            return `
            <label class="p2-fn-row">
              <input type="checkbox" data-p2-fn="${it.id}" ${checked ? "checked" : ""}>
              <span class="p2-fn-info">
                <span class="p2-fn-title">
                  <span>${esc(it.name)}</span>
                  <span class="p2-pill ${it.def ? "ok" : "warn"}">預設：${it.def ? "開" : "關"}</span>
                </span>
                <span class="p2-muted">${esc(it.desc)}</span>
              </span>
            </label>`;
          })
          .join("")}
      </div>`
    ).join("");

    return `
      <div class="p2-panel p2-panel-gold p2-fn-header">
        <div>
          <strong>Phase 2 功能範圍預覽（4 群組 · 共 ${total} 項）</strong>
          <div class="p2-muted">預設 12 開 / 5 關（關閉：忍者／神槍手、深淵湖、葛拉斯海姆深層、無盡之塔 F100+、MVP 競技場擴充）。</div>
        </div>
        <div class="p2-btn-row" style="margin-top:0">
          <span class="p2-pill ok" id="p2-fn-count">已選 ${onCount}/${total} 項</span>
          <button type="button" class="p2-btn" data-p2-act="fn-reset">重設預設（12/17）</button>
        </div>
      </div>
      ${groupsHtml}
    `;
  }

  function renderDiagramsTab() {
    return `
      <div class="p2-panel">
        <h3>職業轉生進階路線圖（phase2-progression.svg）</h3>
        <div class="p2-diagram-frame">
          <img src="./assets/phase2-diagrams/phase2-progression.svg" alt="Phase 2 職業轉生進階路線圖">
        </div>
      </div>
      <div class="p2-panel">
        <h3>第 1–4 階關卡與 GS 門檻曲線（phase2-tier-curve.svg）</h3>
        <div class="p2-diagram-frame">
          <img src="./assets/phase2-diagrams/phase2-tier-curve.svg" alt="Phase 2 第 1–4 階關卡與 GS 門檻曲線圖">
        </div>
      </div>
    `;
  }

  function renderCompareView() {
    return `
      <div class="p2-panel p2-panel-gold">
        <strong>四種設計方向並排對照（同一轉生確認畫面）</strong>
        <p class="p2-muted">每張卡片即時套用該方向的真實樣式系統；點選「套用」即可將該方向切換至主預覽。</p>
      </div>
      <div class="p2-compare-grid">
        ${DIRECTIONS.map(
          (dir) => `
          <article class="p2-compare-card" data-dir="${dir.id}">
            <div class="p2-mini-title">
              <span>◆ 女武神轉生 — ${esc(dir.label)}</span>
              ${dir.id === state.dir ? '<span class="p2-preview-badge">目前使用</span>' : ""}
            </div>
            <div class="p2-mini-body">
              <p class="p2-compare-diff"><strong>差異：</strong>${esc(dir.summary)}</p>
              <p><strong>Base Lv 99 · Job Lv 50 · 影子對決 ✓</strong></p>
              <p class="p2-muted">保留：已通關關卡 / MVP 擊殺紀錄、卡芙拉點數。轉生後立即選擇轉生職業（免練初心者）。</p>
              ${
                dir.id === "ultimate"
                  ? '<p class="p2-muted">✦ 確認轉生時播放原版怒雷強擊 STR 過場動畫（無音效）。</p>'
                  : ""
              }
            </div>
            <div class="p2-compare-foot">
              <span class="p2-muted">${esc(dir.label)}方向</span>
              <button type="button" class="p2-btn primary" data-p2-apply-dir="${dir.id}">套用</button>
            </div>
          </article>`
        ).join("")}
      </div>
    `;
  }

  function render() {
    const root = document.getElementById("phase2-preview");
    if (!root) return;
    const win = root.querySelector(".p2-window");
    if (!win) return;

    if (state.dir !== "ultimate" || state.rebirthStep !== "cinematic" || state.compareMode || state.tab !== "rebirth") {
      stopStrPlayback();
    }

    win.setAttribute("data-dir", state.dir);

    const dirBar = root.querySelector("#p2-dir-bar");
    if (dirBar) {
      dirBar.innerHTML =
        DIRECTIONS.map(
          (d) =>
            `<button type="button" class="p2-dir-btn${!state.compareMode && state.dir === d.id ? " active" : ""}" data-p2-dir="${d.id}" aria-pressed="${!state.compareMode && state.dir === d.id}">${esc(d.label)}</button>`
        ).join("") +
        `<button type="button" class="p2-dir-btn${state.compareMode ? " active" : ""}" data-p2-act="toggle-compare" aria-pressed="${state.compareMode}">四風格對照</button>`;
    }

    const tabsEl = root.querySelector("#p2-tabs");
    if (tabsEl) {
      tabsEl.style.display = state.compareMode ? "none" : "";
      tabsEl.innerHTML = TABS.map(
        (t) =>
          `<button type="button" role="tab" class="p2-tab${state.tab === t.id ? " active" : ""}" aria-selected="${state.tab === t.id}" data-p2-tab="${t.id}">${esc(t.label)}</button>`
      ).join("");
    }

    const bodyEl = root.querySelector("#p2-body");
    if (bodyEl) {
      if (state.compareMode) {
        bodyEl.innerHTML = renderCompareView();
      } else if (state.tab === "rebirth") {
        bodyEl.innerHTML = renderRebirthTab();
      } else if (state.tab === "jobs") {
        bodyEl.innerHTML = renderJobsTab();
      } else if (state.tab === "stages") {
        bodyEl.innerHTML = renderStagesTab();
      } else if (state.tab === "skills") {
        bodyEl.innerHTML = renderSkillsTab();
      } else if (state.tab === "functions") {
        bodyEl.innerHTML = renderFunctionsTab();
      } else if (state.tab === "diagrams") {
        bodyEl.innerHTML = renderDiagramsTab();
      }
    }

    if (state.open && !state.compareMode && state.tab === "rebirth" && state.dir === "ultimate" && state.rebirthStep === "cinematic") {
      startStrCinematic();
    }
  }

  function setDirection(dirId) {
    if (!DIRECTIONS.some((d) => d.id === dirId)) return;
    state.dir = dirId;
    state.compareMode = false;
    saveSessionDir(dirId);
    if (state.rebirthStep === "cinematic" && dirId !== "ultimate") {
      state.rebirthStep = "done";
    }
    render();
  }

  function open() {
    state.open = true;
    render();
    if (typeof gt === "function") {
      gt("phase2-preview");
    } else {
      const el = document.getElementById("phase2-preview");
      if (el) el.classList.remove("hidden");
    }
    const firstTab = document.querySelector("#phase2-preview .p2-tab.active, #phase2-preview .p2-close-btn");
    if (firstTab) firstTab.focus();
  }

  function close() {
    state.open = false;
    stopStrPlayback();
    if (typeof ve === "function") {
      ve("phase2-preview");
    } else {
      const el = document.getElementById("phase2-preview");
      if (el) el.classList.add("hidden");
    }
    const trigger = document.getElementById("lobby-p2-preview");
    if (trigger) trigger.focus();
  }

  function wire() {
    const trigger = document.getElementById("lobby-p2-preview");
    if (trigger) {
      trigger.addEventListener("click", open);
    }

    const root = document.getElementById("phase2-preview");
    if (!root) return;

    root.addEventListener("click", (e) => {
      if (e.target === root) {
        close();
        return;
      }

      const closeBtn = e.target.closest("[data-p2-close]");
      if (closeBtn) {
        close();
        return;
      }

      const dirBtn = e.target.closest("[data-p2-dir]");
      if (dirBtn) {
        setDirection(dirBtn.dataset.p2Dir);
        return;
      }

      const applyBtn = e.target.closest("[data-p2-apply-dir]");
      if (applyBtn) {
        setDirection(applyBtn.dataset.p2ApplyDir);
        return;
      }

      const tabBtn = e.target.closest("[data-p2-tab]");
      if (tabBtn) {
        state.tab = tabBtn.dataset.p2Tab;
        state.compareMode = false;
        render();
        return;
      }

      const jobBtn = e.target.closest("[data-p2-job]");
      if (jobBtn && !jobBtn.disabled) {
        state.selectedJob = jobBtn.dataset.p2Job;
        render();
        return;
      }

      const stageBtn = e.target.closest("[data-p2-stage]");
      if (stageBtn) {
        state.selectedStage = stageBtn.dataset.p2Stage;
        render();
        return;
      }

      const skillJobBtn = e.target.closest("[data-p2-skilljob]");
      if (skillJobBtn) {
        state.skillJob = skillJobBtn.dataset.p2Skilljob;
        render();
        return;
      }

      const rankBtn = e.target.closest("[data-p2-rank]");
      if (rankBtn) {
        state.skillRank = rankBtn.dataset.p2Rank;
        render();
        return;
      }

      const actEl = e.target.closest("[data-p2-act]");
      if (!actEl) return;
      const act = actEl.dataset.p2Act;
      if (act === "toggle-compare") {
        state.compareMode = !state.compareMode;
        render();
      } else if (act === "toggle-eligible") {
        state.rebirthEligible = !state.rebirthEligible;
        render();
      } else if (act === "toggle-explainer") {
        state.showExplainer = !state.showExplainer;
        render();
      } else if (act === "rebirth-open-confirm") {
        if (state.rebirthEligible) {
          state.rebirthStep = "confirm";
          render();
        }
      } else if (act === "rebirth-back") {
        state.rebirthStep = "npc";
        render();
      } else if (act === "rebirth-confirm") {
        state.rebirthStep = state.dir === "ultimate" ? "cinematic" : "done";
        render();
      } else if (act === "str-replay") {
        startStrCinematic();
      } else if (act === "rebirth-finish") {
        state.rebirthStep = "done";
        render();
      } else if (act === "rebirth-reset") {
        state.rebirthStep = "npc";
        render();
      } else if (act === "go-jobs") {
        state.tab = "jobs";
        render();
      } else if (act === "go-skills") {
        const j = actEl.dataset.job;
        if (j && SKILL_TREES[j]) state.skillJob = j;
        state.tab = "skills";
        state.skillRank = "trans";
        render();
      } else if (act === "fn-reset") {
        state.fnState = defaultFnState();
        render();
      } else if (act === "native-qe" && typeof qe === "function") {
        close();
        qe(
          "女武神（設計預覽）",
          "<p>「達 Base Lv 99、Job Lv 50 並通過轉生試煉『影子對決』後，即可在此轉生為初心者並立即選擇轉生職業。」</p><p><small>※ 設計預覽：唯讀模式，不會變更任何存檔或角色資料。</small></p>",
          [{ label: "返回 Phase 2 預覽", primary: true, run: () => open() }]
        );
      }
    });

    root.addEventListener("change", (e) => {
      const fnInput = e.target.closest("input[data-p2-fn]");
      if (fnInput) {
        state.fnState[fnInput.dataset.p2Fn] = !!fnInput.checked;
        const allIds = Object.keys(state.fnState);
        const onCount = allIds.filter((k) => state.fnState[k]).length;
        const countEl = document.getElementById("p2-fn-count");
        if (countEl) countEl.textContent = `已選 ${onCount}/${allIds.length} 項`;
      }
    });

    // Keyboard support: Esc closes; Arrow keys move focus; Enter selects
    window.addEventListener(
      "keydown",
      (e) => {
        if (!state.open) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
          return;
        }
        if (!root.contains(document.activeElement)) return;

        // Tab bar Left/Right arrow navigation
        if (document.activeElement.classList.contains("p2-tab") && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          const tabs = [...root.querySelectorAll(".p2-tab")];
          const idx = tabs.indexOf(document.activeElement);
          if (idx >= 0) {
            const next = tabs[(idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
            next.focus();
          }
          return;
        }

        // Selectable card/row Up/Down arrow navigation
        const navContainer = document.activeElement.closest("[data-p2-navlist]");
        if (navContainer && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          const items = [...navContainer.querySelectorAll("button:not(:disabled)")];
          const idx = items.indexOf(document.activeElement);
          if (idx >= 0) {
            const next = items[(idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
            next.focus();
          }
        }
      },
      true
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire, { once: true });
  } else {
    wire();
  }

  return { open, close, setDirection };
})();
