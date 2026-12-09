// Phase 2 rebirth — Valkyrie NPC, Shadow Duel trial, transcendent job select,
// 極致 STR cinematic, and the transcendent damage multiplier.
// Appended to the main bundle by scripts/prepare-client.py; shares module
// scope with reference/main.js, so it uses the same helpers (et, Pt, Qo,
// st, gt, ve, d, qe, ga, _e, K1, ce, se, ZP, coffeeRules, re).
//
// Server ops (scripts/rebirth.py): POST /api/rebirth {char} and
// POST /api/rebirth/choose {char, job}. Both bump the account rev and return
// the fresh doc; we apply it with Qo() so the next PUT /api/save is clean.
//
// Visual direction: the rebirth flow uses 極致 (dark night + gold + the
// original Lord of Vermilion STR cinematic); the job select itself is 原版.
const coffeeRebirth = (() => {
  // 2nd job -> transcendent job ids. Mirrors scripts/rebirth.py TRANS.
  const TRANS = {
    knight: ["lord_knight"], crusader: ["paladin"],
    wizard: ["high_wizard"], sage: ["professor"],
    hunter: ["sniper"], bard: ["clown", "gypsy"],
    priest: ["high_priest"], monk: ["champion"],
    assassin: ["assassin_cross"], rogue: ["stalker"],
    blacksmith: ["whitesmith"], alchemist: ["creator"],
  };
  // Trans jobs grouped by line for the job-select cards (Taiwan names via _e().name).
  const LINES = [
    { key: "knight", jobs: ["lord_knight"] },
    { key: "crusader", jobs: ["paladin"] },
    { key: "wizard", jobs: ["high_wizard"] },
    { key: "sage", jobs: ["professor"] },
    { key: "hunter", jobs: ["sniper"] },
    { key: "bard", jobs: ["clown", "gypsy"] },
    { key: "priest", jobs: ["high_priest"] },
    { key: "monk", jobs: ["champion"] },
    { key: "assassin", jobs: ["assassin_cross"] },
    { key: "rogue", jobs: ["stalker"] },
    { key: "blacksmith", jobs: ["whitesmith"] },
    { key: "alchemist", jobs: ["creator"] },
  ];
  // Per-job dmg_more (myRagnarok-assigned tuning in the 1.2-2.3 range, High
  // Priest excepted as a support class). These are NOT Midgard's exact
  // per-job numbers — game_data.gdc is script-encrypted and the table is not
  // extractable; the values are archetype-assigned pending user review.
  // Total trans multiplier = 1.2 x dmg_more (the 1.2 is the trans step over
  // the job2 x1.1 baseline; there is no engine x1.1 multiplier to double).
  const DMG_MORE = {
    lord_knight: 1.8, paladin: 1.6, high_wizard: 2.1, professor: 1.5,
    sniper: 2.0, clown: 1.4, gypsy: 1.4, whitesmith: 1.7, creator: 1.6,
    high_priest: null, champion: 1.9, assassin_cross: 2.3, stalker: 1.5,
  };
  // Trans damage hook (ZP is the soul bundle's `ha` hook registry).
  try {
    if (typeof ZP !== "undefined" && ZP && Array.isArray(ZP.damageMult)) {
      ZP.damageMult.push((game) => {
        const def = game && game.classDef;
        if (!def || (def.rank ?? 1) < 3) return 1;
        const more = DMG_MORE[def.id];
        return more ? 1.2 * more : 1.2;
      });
    }
  } catch (_) { /* damage hook is best-effort; the rest of rebirth still works */ }

  let charId = null;
  let onBack = null;
  let busy = false;
  let wired = false;

  // Trans job -> its 2nd-job line, so lineEnabled() works for both ids.
  const TRANS_BASE = {
    lord_knight: "knight", paladin: "crusader",
    high_wizard: "wizard", professor: "sage",
    sniper: "hunter", clown: "bard", gypsy: "bard",
    high_priest: "priest", champion: "monk",
    assassin_cross: "assassin", stalker: "rogue",
    whitesmith: "blacksmith", creator: "alchemist",
  };
  // --- function selection (settings.phase2, from coffeeRules; default ON) ---
  function phase2() { return (typeof coffeeRules !== "undefined" && coffeeRules && coffeeRules.phase2) || {}; }
  function enabled() { return phase2().rebirth !== false; }
  function lineEnabled(jobId) {
    const lines = phase2().lines;
    const base = TRANS_BASE[jobId] || jobId;
    return !lines || lines[base] !== false;
  }
  function niflheimEnabled() { return phase2().niflheim !== false; }

  function accountId() { return se ? se.id : null; }
  function char() { return charId ? st(charId) : null; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  }
  function jobName(id) {
    try { return _e(id).name || id; } catch (_) { return id; }
  }
  function jobIcon(id) {
    const base = (_e(id) || {}).base;
    return (re.icons.get("job_" + id) || (base && re.icons.get("job_" + base)) || re.icons.get("job_knight") || "");
  }
  function isTransJob(id) { return (_e(id) || {}).rank === 3; }
  function isHighNovice(id) { return id === "high_novice"; }

  function eligibility(c) {
    const job = c.job;
    const base = (c.localRebirth && c.localRebirth.base) || job;
    const transOptions = (TRANS[base] || []).filter(lineEnabled);
    return {
      isTrans: isTransJob(job),
      isNovice: isHighNovice(job),
      canRebirth: TRANS[base] !== undefined && !isTransJob(job) && !isHighNovice(job),
      baseLevelOk: (c.level ?? 0) >= 99,
      jobLevelOk: (c.jobLevel ?? 0) >= 50,
      trialOk: (c.stagesCleared ?? []).includes("shadow_duel"),
      transOptions,
      base,
    };
  }

  function reqRow(ok, text) {
    return `<span class="stg-req ${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${esc(text)}</span>`;
  }

  function explainerHtml() {
    return `<div class="info-panel">${d(
      "La Valkyrie te devuelve a Novicio Superior (Nv 1 / Job 1) y eliges tu trabajo transcendido al momento. Conservas: inventario, cartas, puntos Kafra, almacén, stages superados y MVPs vencidos. Pierdes: niveles, stats, talentos, especialización y equipo puesto (vuelve al inventario). HP +25%, Job máximo 70 (+20 puntos de skill), 6 ranuras de skill.",
      "The Valkyrie returns you to High Novice (Lv 1 / Job 1) and you pick your transcendent job right away. You keep: inventory, cards, Kafra Points, storage, cleared stages, and defeated MVPs. You lose: levels, stats, talents, spec, and equipped gear (it returns to your inventory). HP +25%, Job cap 70 (+20 skill points), 6 skill slots.",
      "女武神會令你轉生為高等初心者（Lv 1 / Job 1），並即時選擇轉生職業。保留：裝備、卡片、卡芙拉點數、倉庫、已通關關卡、已擊敗 MVP。失去：等級、屬性、天賦、專精、已裝備的裝備（會回到背包）。HP +25%，Job 上限 70（+20 技能點），技能欄位 6 格。",
      "A Valquíria te devolve a Noviço Superior (Nv 1 / Job 1) e você escolhe seu trabalho transcendente na hora. Você mantém: inventário, cartas, Pontos Kafra, armazém, fases concluídas e MVPs vencidos. Você perde: níveis, atributos, talentos, especialização e o equipamento vestido (volta ao inventário). HP +25%, Job máximo 70 (+20 pontos de skill), 6 slots de skill.",
      "ヴァルキリーはあなたをハイ・ノービス（Lv 1 / Job 1）に戻し、すぐに転生職を選べます。残るもの：装備、カード、カプラポイント、倉庫、クリア済みステージ、倒したMVP。失うもの：レベル、ステータス、タレント、専精、装備中の装備（インベントリに戻ります）。HP +25%、Job上限70（スキルポイント+20）、スキルスロット6枠。"
    )}</div>`;
  }

  function openValkyrie() {
    const c = char();
    if (!c) return;
    const e = eligibility(c);
    if (e.isTrans) {
      const rows = [
        reqRow(true, d("Ya eres un trabajo transcendido", "You are already a transcendent job", "你已經是轉生職業", "Você já é um trabalho transcendente", "あなたはすでに転生職です")),
      ];
      qe(d("Valkyrie", "Valkyrie", "女武神", "Valquíria", "ヴァルキリー"),
        `<p>${d("Tu camino ya está trascendido. El cuarto escalón te espera en Niflheim.", "Your path is already transcendent. The fourth tier awaits in Niflheim.", "你的道路已經轉生。第 4 階在尼芙菲姆等你。", "Seu caminho já é transcendente. O quarto degrau espera em Niflheim.", "あなたの道はすでに転生しています。第4階はニヴルヘイムで待っています。")}</p><div>${rows.join("")}</div>`,
        [{ label: d("Ver Niflheim", "See Niflheim", "查看尼芙菲姆", "Ver Niflheim", "ニヴルヘイムを見る"), primary: true, run: () => { if (niflheimEnabled()) { try { gt("stages"); } catch (_) {} } } },
         { label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる") }]);
      return;
    }
    if (e.isNovice) {
      openJobSelect();
      return;
    }
    if (!e.canRebirth) {
      qe(d("Valkyrie", "Valkyrie", "女武神", "Valquíria", "ヴァルキリー"),
        `<p>${d("Solo las 12 clases de segundo trabajo pueden renacer. Las líneas Taekwon, Ninja y Gunslinger no tienen forma transcendido.", "Only the 12 classic 2nd jobs can rebirth. The Taekwon, Ninja, and Gunslinger lines have no transcendent form.", "只有 12 個經典二轉職業可以轉生。跆拳、忍者與神槍手系沒有轉生形態。", "Só as 12 classes de segundo trabalho podem renascer. As linhas Taekwon, Ninja e Gunslinger não têm forma transcendente.", "転生できるのは12の古典的二次職だけです。テコン、忍者、ガンスリンガー系に転生形態はありません。")}</p>`,
        [{ label: d("Entendido", "Understood", "明白", "Entendido", "わかりました"), primary: true }]);
      return;
    }
    const rows = [
      reqRow(e.baseLevelOk, d(`Base Nv 99 (tienes ${c.level})`, `Base Lv 99 (you have ${c.level})`, `Base Lv 99（你現在 ${c.level}）`, `Base Nv 99 (você tem ${c.level})`, `Base Lv 99（現在 ${c.level}）`)),
      reqRow(e.jobLevelOk, d(`Job Nv 50 (tienes ${c.jobLevel})`, `Job Lv 50 (you have ${c.jobLevel})`, `Job Lv 50（你現在 ${c.jobLevel}）`, `Job Nv 50 (você tem ${c.jobLevel})`, `Job Lv 50（現在 ${c.jobLevel}）`)),
      reqRow(e.trialOk, d("Prueba de la sombra: Duelo de Sombras", "Shadow trial: Shadow Duel", "轉生試煉：影子對決", "Prova da sombra: Duelo das Sombras", "転生試練：影の決闘")),
      reqRow(true, d(`Trabajo: ${jobName(c.job)}`, `Job: ${jobName(c.job)}`, `職業：${jobName(c.job)}`, `Trabalho: ${jobName(c.job)}`, `職業：${jobName(c.job)}`)),
    ];
    const ready = e.baseLevelOk && e.jobLevelOk && e.trialOk;
    const buttons = [];
    if (!e.trialOk) {
      buttons.push({ label: d("Empezar el Duelo de Sombras", "Start the Shadow Duel", "開始影子對決", "Começar o Duelo das Sombras", "影の決闘を始める"), primary: true, run: () => startTrial() });
    }
    buttons.push({ label: d("¿Qué es la trascendencia?", "What is Transcendent?", "什麼是轉生？", "O que é a transcendência?", "転生とは？"), run: () => qe(d("¿Qué es la trascendencia?", "What is Transcendent?", "什麼是轉生？", "O que é a transcendência?", "転生とは？"), explainerHtml(), [{ label: d("Volver", "Back", "返回", "Voltar", "戻る"), primary: true, run: () => openValkyrie() }]) });
    if (ready) {
      buttons.push({ label: d("Confirmar trascendencia", "Confirm Rebirth", "確認轉生", "Confirmar renascimento", "転生を確認"), primary: true, run: () => confirmRebirth() });
    }
    buttons.push({ label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる") });
    qe(d("Valkyrie", "Valkyrie", "女武神", "Valquíria", "ヴァルキリー"),
      `<p>${d("Has llegado al final de tu camino. ¿Estás listo para renacer?", "You have reached the end of your path. Are you ready to be reborn?", "你已經走到這條路的盡頭。準備好轉生了嗎？", "Você chegou ao fim do seu caminho. Está pronto para renascer?", "あなたはこの道の終わりにたどり着きました。転生する準備はできていますか？")}</p><div>${rows.join("")}</div>${ready ? "" : `<p class="muted">${d("Cumple todos los requisitos para poder renacer.", "Meet every requirement to rebirth.", "滿足所有條件後才可以轉生。", "Cumpra todos os requisitos para renascer.", "すべての条件を満たすと転生できます。")}</p>`}`,
      buttons);
  }

  function confirmRebirth() {
    const c = char();
    if (!c) return;
    ga(d("Confirmar trascendencia", "Confirm Rebirth", "確認轉生", "Confirmar renascimento", "転生を確認"),
      `<p>${d("Esta acción no se puede deshacer.", "This cannot be undone.", "此操作無法復原。", "Isto não pode ser desfeito.", "この操作は元に戻せません。")}</p>${explainerHtml()}`,
      d("Confirmar", "Confirm", "確認轉生", "Confirmar", "確認"),
      () => doRebirth());
  }

  async function doRebirth() {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "rebirth", { char: charId });
      if (r && r.doc && typeof r.rev === "number" && accountId()) Qo(accountId(), r.rev, r.doc);
      if (onBack) onBack();
      showCinematic(() => openJobSelect());
    } catch (err) {
      qe(d("No se pudo renacer", "Could not rebirth", "無法轉生", "Não foi possível renascer", "転生できませんでした"),
        `<p>${esc(err && err.code ? String(err.code) : d("Error del servidor", "Server error", "伺服器錯誤", "Erro do servidor", "サーバーエラー"))}</p>`,
        [{ label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる"), primary: true }]);
    } finally { busy = false; }
  }

  function startTrial() {
    const c = char();
    if (!c) return;
    if (ce && typeof ce.inParty === "function" && ce.inParty()) {
      qe(d("Grupo", "Party", "隊伍", "Grupo", "パーティー"),
        d("Las historias se juegan en solitario: sal del grupo para jugarla.", "Trials are played solo: leave the party to play it.", "試煉只能單人進行：請先離開隊伍。", "As provas são jogadas sozinho: saia do grupo para jogar.", "試練はソロ専用です。パーティーを抜けてください。"),
        [{ label: d("Vale", "OK", "好", "OK", "OK"), primary: true }]);
      return;
    }
    try { K1(st(charId), "shadow_duel"); } catch (_) {
      qe(d("No se pudo empezar la prueba", "Could not start the trial", "無法開始試煉", "Não foi possível começar a prova", "試練を開始できませんでした"),
        `<p>${d("Vuelve a hablar con la Valkyrie.", "Talk to the Valkyrie again.", "請再與女武神對話。", "Fale com a Valquíria novamente.", "ヴァルキリーにもう一度話しかけてください。")}</p>`,
        [{ label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる"), primary: true }]);
    }
  }

  // --- job select (原版 cards; matching line gold-bordered) ---
  function openJobSelect() {
    const c = char();
    if (!c) return;
    const e = eligibility(c);
    const gender = (c.look && c.look.gender) || "m";
    const base = e.base;
    const mine = (TRANS[base] || []).filter((id) => {
      if (base !== "bard") return true;
      return gender === "f" ? id === "gypsy" : id === "clown";
    }).filter(lineEnabled);
    xr("rebirth-jobs-note").innerHTML = `<b>✦ ${esc(jobName(c.job))}</b> — ${d(
      "Elige tu trabajo transcendido. Solo tu línea está disponible.",
      "Pick your transcendent job. Only your line is available.",
      "選擇你的轉生職業。只有你的職業線可以選擇。",
      "Escolha seu trabalho transcendente. Só sua linha está disponível.",
      "転生職を選んでください。自分の職業ラインだけが選べます。"
    )}`;
    const cards = [];
    for (const line of LINES) {
      for (const id of line.jobs) {
        if (line.key === "bard") {
          if (gender === "f" && id !== "gypsy") continue;
          if (gender !== "f" && id !== "clown") continue;
        }
        const isMine = mine.includes(id);
        const on = isMine && lineEnabled(id);
        const icon = jobIcon(id);
        cards.push(`<button class="rebirth-job${on ? " mine" : ""}" data-job="${esc(id)}"${on ? "" : " disabled"}>` +
          (icon ? `<img src="${esc(icon)}" alt="">` : "") +
          `<b>${esc(jobName(id))}</b>` +
          `<small>${on ? d("Tu línea", "Your line", "你的職業線", "Sua linha", "あなたのライン") : d("Otra línea", "Another line", "其他職業線", "Outra linha", "他のライン")}</small>` +
          `</button>`);
      }
    }
    // Locked ninja / gunslinger lines (Q5: no transcendent form, official RO).
    for (const [label, note] of [
      [d("Kagerou / Oboro", "Kagerou / Oboro", "陽炎／朧", "Kagerou / Oboro", "カゲロウ／オボロ"), d("Sin forma transcendido (canon)", "No transcendent form (canon)", "無轉生形態（正史）", "Sem forma transcendente (canon)", "転生形態なし（正史）")],
      [d("Rebellion", "Rebellion", "反抗軍", "Rebellion", "リベリオン"), d("Sin forma transcendido (canon)", "No transcendent form (canon)", "無轉生形態（正史）", "Sem forma transcendente (canon)", "転生形態なし（正史）")],
    ]) {
      cards.push(`<button class="rebirth-job locked" disabled><b>${esc(label)}</b><small>${esc(note)}</small></button>`);
    }
    xr("rebirth-jobs-grid").innerHTML = cards.join("");
    xr("rebirth-cinematic").classList.add("hidden");
    xr("rebirth-jobs").classList.remove("hidden");
    gt("rebirth");
  }

  async function chooseJob(jobId) {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "rebirth/choose", { char: charId, job: jobId });
      if (r && r.doc && typeof r.rev === "number" && accountId()) Qo(accountId(), r.rev, r.doc);
      ve("rebirth");
      if (onBack) onBack();
      try { H.play("ef_angelus", 0.6); } catch (_) {}
      qe(d("¡Trascendido!", "Transcendent!", "已轉生！", "Transcendente!", "転生完了！"),
        `<p>${d(`Te has convertido en ${jobName(jobId)}.`, `You have become ${jobName(jobId)}.`, `你已成為${jobName(jobId)}！`, `Você se tornou ${jobName(jobId)}.`, `${jobName(jobId)}になりました。`)}</p>`,
        [{ label: d("Vale", "OK", "好", "OK", "OK"), primary: true }]);
    } catch (err) {
      qe(d("No se pudo elegir el trabajo", "Could not pick the job", "無法選擇職業", "Não foi possível escolher o trabalho", "職業を選べませんでした"),
        `<p>${esc(err && err.code ? String(err.code) : d("Error del servidor", "Server error", "伺服器錯誤", "Erro do servidor", "サーバーエラー"))}</p>`,
        [{ label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる"), primary: true }]);
    } finally { busy = false; }
  }

  // --- 極致 STR cinematic (adapted from the removed Phase 2 direction preview) ---
  const STR_BASE = "./assets/str/str_lord/";
  const STR_STILL_FRAME = 185;
  let strCache = null;
  let strRaf = 0;
  let cineDone = null;

  function stopStrPlayback() {
    if (strRaf) { cancelAnimationFrame(strRaf); strRaf = 0; }
  }
  async function loadStrLord() {
    if (strCache) return strCache;
    const resp = await fetch(STR_BASE + "str.json", { cache: "force-cache" });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const data = await resp.json();
    const texNames = new Set();
    for (const layer of data.layers || []) for (const t of layer.tex || []) texNames.add(t);
    const images = new Map();
    await Promise.all([...texNames].map((name) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { images.set(name, img); resolve(); };
      img.onerror = () => reject(new Error("Failed to load " + name));
      img.src = STR_BASE + name;
    })));
    const xs = [], ys = [];
    for (const layer of data.layers || []) for (const k of layer.keys || []) {
      if (k.t === 0 && Array.isArray(k.pos)) { xs.push(k.pos[0]); ys.push(k.pos[1]); }
    }
    const bounds = {
      cx: (Math.min(...xs) + Math.max(...xs)) / 2,
      cy: (Math.min(...ys) + Math.max(...ys)) / 2,
      span: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 200),
    };
    strCache = { data, images, bounds };
    return strCache;
  }
  function findKeys(layer, frame) {
    let n = null, r = null;
    for (const k of layer.keys || []) {
      if (k.f > frame) break;
      if (k.t === 0) { n = k; r = null; }
      else if (n !== null && k.f === n.f) { r = k; }
    }
    return [n, r];
  }
  function interp(n, r, frame, key) {
    const v0 = n[key];
    if (!r) return v0;
    const dt = frame - n.f, v1 = r[key];
    if (Array.isArray(v0)) return v0.map((a, idx) => a + v1[idx] * dt);
    return v0 + v1 * dt;
  }
  function texIndex(n, r, frame, ntex) {
    if (ntex <= 1) return 0;
    let g = n.af || 0;
    const b = (r && r.ani) || 0, x = (r && r.d) || 0, dt = r ? frame - n.f : 0;
    if (r && b === 1) g = (n.af || 0) + (r.af || 0) * dt;
    else if (b === 2) g = Math.min((n.af || 0) + x * dt, ntex - 1);
    else if (b === 3) g = ((n.af || 0) + x * dt) % ntex;
    else if (b === 4) g = ((((n.af || 0) - x * dt) % ntex) + ntex) % ntex;
    return Math.max(0, Math.min(ntex - 1, Math.floor(g)));
  }
  function drawStrFrame(ctx, w, h, bundle, frame) {
    const { data, images, bounds } = bundle;
    const scale = (Math.min(w, h) * 0.85) / bounds.span;
    const ox = w / 2 - bounds.cx * scale, oy = h / 2 - bounds.cy * scale;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.62, 10, w * 0.5, h * 0.55, w * 0.65);
    bg.addColorStop(0, "#1c2848"); bg.addColorStop(0.65, "#0b1122"); bg.addColorStop(1, "#050811");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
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
      const pos = interp(n, r, frame, "pos"), xy = interp(n, r, frame, "xy");
      const ang = interp(n, r, frame, "a") || 0;
      const rw = (xy[1] - xy[0]) * scale, rh = (xy[7] - xy[4]) * scale;
      if (rw <= 1 || rh <= 1) continue;
      const ccx = ox + (pos[0] + (xy[0] + xy[1]) / 2) * scale;
      const ccy = oy + (pos[1] + (xy[4] + xy[7]) / 2) * scale;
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
    ctx.fillStyle = "#080e1c"; ctx.fillRect(0, 0, w, h);
    const pillar = ctx.createLinearGradient(w * 0.34, 0, w * 0.66, 0);
    pillar.addColorStop(0, "rgba(212,166,68,0)");
    pillar.addColorStop(0.35, "rgba(232,145,42,0.75)");
    pillar.addColorStop(0.5, "rgba(255,243,196,0.95)");
    pillar.addColorStop(0.65, "rgba(232,145,42,0.75)");
    pillar.addColorStop(1, "rgba(212,166,68,0)");
    ctx.fillStyle = pillar; ctx.fillRect(w * 0.32, 0, w * 0.36, h);
    ctx.strokeStyle = "#d4a644"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.78, w * 0.28, h * 0.08, 0, 0, Math.PI * 2); ctx.stroke();
  }
  function showCinematic(next) {
    cineDone = next || null;
    xr("rebirth-jobs").classList.add("hidden");
    xr("rebirth-cinematic").classList.remove("hidden");
    gt("rebirth");
    stopStrPlayback();
    const canvas = xr("rebirth-str-canvas");
    const statusEl = xr("rebirth-str-status");
    if (!canvas) { if (cineDone) cineDone(); return; }
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    if (statusEl) statusEl.textContent = d("Cargando el STR original de Lord of Vermilion (sin sonido)…", "Loading the original Lord of Vermilion STR (no audio)…", "載入原版怒雷強擊 STR（無音效）…", "Carregando o STR original de Lord of Vermilion (sem som)…", "原版ロード・オブ・ヴァーミリオンSTRを読み込み中（無音）…");
    loadStrLord().then((bundle) => {
      if (!document.getElementById("rebirth-str-canvas")) return;
      const fps = bundle.data.fps || 60;
      const endFrame = Math.min(STR_STILL_FRAME, bundle.data.maxKey || STR_STILL_FRAME);
      const startTs = performance.now();
      if (statusEl) statusEl.textContent = d("Reproduciendo el STR original (sin sonido)…", "Playing the original STR (no audio)…", "原版 STR 演出播放中（無音效）…", "Reproduzindo o STR original (sem som)…", "原版STRを再生中（無音）…");
      const tick = (now) => {
        if (xr("rebirth-cinematic").classList.contains("hidden")) { stopStrPlayback(); return; }
        const elapsed = (now - startTs) / 1000;
        const frame = Math.min(endFrame, elapsed * fps);
        drawStrFrame(ctx, w, h, bundle, frame);
        if (frame < endFrame) {
          strRaf = requestAnimationFrame(tick);
        } else {
          strRaf = 0;
          if (statusEl) statusEl.textContent = "✦ " + d("Llama sagrada de la trascendencia (str_lord, sin sonido)", "Transcendent sacred flame (str_lord, no audio)", "轉生聖焰定格（str_lord · 無音效）", "Chama sagrada da transcendência (str_lord, sem som)", "転生の聖炎（str_lord・無音）");
        }
      };
      strRaf = requestAnimationFrame(tick);
    }).catch(() => {
      if (!document.getElementById("rebirth-str-canvas")) return;
      drawStrFallback(ctx, w, h);
      if (statusEl) statusEl.textContent = d("No se pudo cargar el STR: columna de llamas estática (sin sonido)", "STR failed to load: static flame pillar fallback (no audio)", "STR 素材載入失敗，已切換靜態聖焰光柱備援（無音效）", "Falha ao carregar o STR: pilar de chamas estático (sem som)", "STRの読み込みに失敗：静的な炎の柱に切り替え（無音）");
    });
  }
  function cineNext() {
    stopStrPlayback();
    const done = cineDone;
    cineDone = null;
    if (done) done();
  }

  function wire() {
    if (wired) return;
    wired = true;
    xr("rebirth-cine-next").onclick = () => cineNext();
    xr("rebirth-jobs-close").onclick = () => close();
    xr("rebirth-jobs-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-job]");
      if (!btn || btn.disabled) return;
      const jobId = btn.dataset.job;
      ga(d("Elegir trabajo transcendido", "Pick transcendent job", "選擇轉生職業", "Escolher trabalho transcendente", "転生職を選ぶ"),
        `<p>${d(`Te convertirás en ${jobName(jobId)}.`, `You will become ${jobName(jobId)}.`, `你將成為${jobName(jobId)}。`, `Você se tornará ${jobName(jobId)}.`, `${jobName(jobId)}になります。`)}</p>`,
        d("Confirmar", "Confirm", "確認", "Confirmar", "確認"),
        () => chooseJob(jobId));
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !xr("rebirth").classList.contains("hidden")) close();
    });
  }

  function open(a, back) {
    charId = a;
    onBack = back || null;
    wire();
    if (!enabled()) {
      qe(d("Valkyrie", "Valkyrie", "女武神", "Valquíria", "ヴァルキリー"),
        `<p>${d("La trascendencia está desactivada en este servidor.", "Rebirth is disabled on this server.", "此伺服器的轉生系統已關閉。", "O renascimento está desativado neste servidor.", "このサーバーでは転生は無効です。")}</p>`,
        [{ label: d("Cerrar", "Close", "關閉", "Fechar", "閉じる"), primary: true }]);
      return;
    }
    openValkyrie();
  }

  function close() {
    stopStrPlayback();
    ve("rebirth");
    const back = onBack;
    onBack = null;
    if (back) back();
  }

  return { open, close, enabled, lineEnabled, niflheimEnabled, openJobSelect, chooseJob };
})();
