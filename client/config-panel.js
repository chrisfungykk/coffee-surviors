const TABS = [
  { id: 'global', label: '1. 公告與全域倍率', keys: ['marquee', 'difficulty', 'refine', 'gradeAffixCounts'] },
  { id: 'stages', label: '2. 關卡難度與怪物', keys: ['stages', 'stageMonsters', 'stageRules'] },
  { id: 'jobs', label: '3. 職業與二轉設定', keys: ['jobs', 'jobSkills'] },
  { id: 'talents', label: '4. 天賦樹與版面', keys: ['talents', 'treeLayout', 'skillSlots'] },
  { id: 'skills', label: '5. 技能庫與神祇', keys: ['skillLibrary'] },
  { id: 'rewards', label: '6. 副本獎勵與寶箱', keys: ['rewardRules'] },
  { id: 'drops', label: '7. 裝備與卡片掉落', keys: ['drops', 'cardRates', 'equipmentRates'] },
  { id: 'items', label: '8. 裝備與卡片目錄', keys: ['gearLibrary', 'cardLibrary'] },
  { id: 'creatures', label: '9. 怪物與寵物目錄', keys: ['monsterLibrary', 'petLibrary'] },
  { id: 'economy', label: '10. 經濟與變更紀錄', keys: ['economyRules'] },
  { id: 'phase2', label: '11. 轉生（Phase 2）', keys: ['phase2'] },
  { id: 'phase3', label: '12. Phase 3 功能選擇', keys: ['phase3'] },
  { id: 'debug', label: '13. 角色除錯控制器', keys: [] },
];

const debugState = {
  meta: null,
  query: '',
  accounts: [],
  selectedAccount: null,
  selectedCharId: null,
  audit: [],
};

let state = null;
let activeTab = 'global';

const $ = id => document.getElementById(id);

async function api(path, opts = {}) {
  const res = await fetch('/api/config-panel/' + path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

function setStatus(msg) { $('status-bar').textContent = msg; }

async function loadState() {
  state = await api('state');
  $('rev-badge').textContent = 'Revision: ' + state.revision;
  $('gate').hidden = true;
  $('workspace').hidden = false;
  renderTabs();
  renderTabContent();
}

function renderTabs() {
  const nav = $('tabs');
  nav.replaceChildren();
  for (const t of TABS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = t.label;
    if (t.id === activeTab) btn.className = 'active';
    btn.onclick = () => { activeTab = t.id; renderTabs(); renderTabContent(); };
    nav.append(btn);
  }
}

function renderTabContent() {
  const root = $('tab-content');
  root.replaceChildren();
  const tab = TABS.find(t => t.id === activeTab);
  if (tab.id === 'debug') {
    renderDebugTab(root);
    return;
  }
  if (tab.id === 'phase2') {
    renderPhase2Tab(root);
    return;
  }
  if (tab.id === 'phase3') return renderPhase3Tab(root);
  const editors = {};
  for (const key of tab.keys) {
    const grp = document.createElement('div');
    grp.className = 'field-group';
    const lbl = document.createElement('label');
    lbl.textContent = key;
    grp.append(lbl);
    const val = state.settings[key];
    if (key === 'marquee') {
      const inp = document.createElement('input');
      inp.value = val || '';
      inp.maxLength = 240;
      editors[key] = () => inp.value;
      grp.append(inp);
    } else if (key === 'difficulty') {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.step = '0.1';
      inp.min = '1';
      inp.max = '20';
      inp.placeholder = '留空使用預設值';
      inp.value = val == null ? '' : String(val);
      editors[key] = () => inp.value === '' ? null : Number(inp.value);
      grp.append(inp);
    } else {
      const ta = document.createElement('textarea');
      ta.value = JSON.stringify(val ?? {}, null, 2);
      editors[key] = () => JSON.parse(ta.value || '{}');
      grp.append(ta);
    }
    root.append(grp);
  }
  const actions = document.createElement('div');
  actions.className = 'topbar-actions';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn primary';
  saveBtn.textContent = '儲存此分頁設定';
  saveBtn.onclick = async () => {
    try {
      const changes = {};
      for (const k of tab.keys) changes[k] = editors[k]();
      const res = await api('update', {
        method: 'POST',
        body: JSON.stringify({ revision: state.revision, changes, note: tab.id }),
      });
      state.revision = res.revision;
      state.settings = res.settings;
      $('rev-badge').textContent = 'Revision: ' + state.revision;
      setStatus('已儲存並生效（Revision ' + state.revision + '）');
    } catch (err) {
      setStatus('儲存失敗：' + err.message);
    }
  };
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn danger';
  resetBtn.textContent = '重設此分頁為預設';
  resetBtn.onclick = async () => {
    try {
      const res = await api('reset', {
        method: 'POST',
        body: JSON.stringify({ revision: state.revision, keys: tab.keys }),
      });
      state.revision = res.revision;
      state.settings = res.settings;
      $('rev-badge').textContent = 'Revision: ' + state.revision;
      renderTabContent();
      setStatus('已重設分頁為預設值');
    } catch (err) {
      setStatus('重設失敗：' + err.message);
    }
  };
  actions.append(saveBtn, resetBtn);
  root.append(actions);

  if (tab.id === 'economy' && Array.isArray(state.auditRecent)) {
    const h = document.createElement('h3');
    h.textContent = '最近變更紀錄';
    const tbl = document.createElement('table');
    tbl.innerHTML = '<thead><tr><th>Rev</th><th>時間</th><th>IP</th><th>變更鍵</th><th>備註</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector('tbody');
    for (const r of state.auditRecent) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${r.revision}</td><td>${r.changed_at}</td><td>${r.ip}</td><td>${(r.changed_keys || []).join(', ')}</td><td>${r.note || ''}</td>`;
      tb.append(tr);
    }
    root.append(h, tbl);
  }
}

const phase3Groups = [
  ['角色進階', [
    ['thirdJob', '三轉系統', '符合資格的職業達 Base 99、Job 70 後可三轉。'],
    ['classic', '經典七職', '盧恩騎士、皇家禁衛隊、咒術士、遊俠、大主教、十字斬首者、機械工匠。'],
    ['second', '第二波六職', '修羅、妖術師、魅影追蹤者、基因學者、宮廷樂師、浪姬舞者。', 'v3.2'],
    ['expanded', '忍者與神槍手', '提早開放陽炎、朧和反抗軍。'],
    ['taekwon', '跆拳與初心者', '星帝、靈魂收割者和超級初心者。', '後續版本'],
    ['mentor', '三轉導師', '在普隆德拉廣場提供三轉服務。關閉後暫停所有新三轉。'],
  ]],
  ['第五階遠征', [
    ['splendide', '斯普倫迪德', '需三轉、裝分 640，並以該角色通過尼芙菲姆。'],
    ['manuk', '馬努克', '沙法族地區，原設計等級 71–100。', '後續版本'],
    ['dicastes', '艾爾狄卡斯', '斯卡拉巴洞窟，原設計等級 101–150。', '後續版本'],
    ['abyssLake', '深淵湖', '龍族地區，原設計等級 61–70。', '後續版本'],
  ]],
  ['技能與掉落', [
    ['skillEffects', '三轉技能特效', '控制施法與命中特效，傷害照常計算。'],
    ['t5Gear', 'T5 裝備', '開放第五階裝備、寶石孔與翡翠。'],
    ['bossCards', '首領卡片', '第五階首領有機會掉落專屬卡片。'],
    ['petEggs', '寵物蛋', '第五階首領有機會掉落寵物蛋。'],
  ]],
  ['其他設定', [
    ['languageCleanup', '介面語言', '保留繁體中文及英文，預設繁體中文。', '隨建置生效'],
    ['towerBeyond100', '無盡之塔', '追加 100 層以上的里程碑和染料。', 'Phase 4'],
    ['arenaExtensions', 'MVP 競技場', '追加首領組合和季節賞金。', 'Phase 4'],
  ]],
];

function renderPhase3Tab(root) {
  const {phase3Defaults: defaults, settings, revision, phase3Release} = state;
  const draft = {...settings.phase3};
  const make = (type, text, cls) => {
    const el = document.createElement(type);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const summary = make('p', '', 'notice');
  summary.setAttribute('aria-live', 'polite');
  const refresh = () => {
    const on = Object.values({...defaults, ...draft}).filter(Boolean).length;
    summary.textContent = 'v' + phase3Release + ' · 已選 ' + on + ' / ' + Object.keys(defaults).length +
      ' 項。調整只影響新操作，已持有的職業和物品會保留。後續版本的選項只會儲存偏好。';
  };
  root.append(summary);
  refresh();
  for (const [title, rows] of phase3Groups) {
    root.append(make('h3', title));
    for (const [key, name, detail, release] of rows) {
      const label = make('label', '', 'phase3-row');
      const box = make('input');
      box.type = 'checkbox';
      box.name = key;
      box.checked = draft[key] ?? defaults[key];
      box.onchange = () => {
        // Explicit false is meaningful on upgrade. Leave untouched keys absent.
        draft[key] = box.checked;
        refresh();
      };
      const copy = make('span');
      copy.append(make('strong', name), make('small', detail));
      const status = make('span', (release ? release + ' · ' : '') + (defaults[key] ? '預設開' : '預設關'));
      label.append(box, copy, status);
      root.append(label);
    }
  }
  const actions = make('div', '', 'topbar-actions phase3-actions');
  const save = make('button', '儲存此分頁設定', 'btn primary');
  const reset = make('button', '重設此分頁為預設', 'btn danger');
  const feedback = make('span');
  feedback.setAttribute('role', 'status');
  async function submit(clear) {
    const body = clear ? {revision, keys:['phase3']} : {revision, changes:{phase3:draft}, note:'phase3'};
    save.disabled = reset.disabled = true;
    try {
      const result = await api(clear ? 'reset' : 'update', {method:'POST', body:JSON.stringify(body)});
      if (state.revision !== revision) return;
      Object.assign(state, result);
      $('rev-badge').textContent = 'Revision: ' + state.revision;
      if (activeTab === 'phase3') renderTabContent();
      setStatus((clear ? '已重設' : '已儲存') + ' Phase 3 設定（Revision ' + state.revision + '）');
    } catch (err) {
      feedback.textContent = err.message;
      save.disabled = reset.disabled = false;
    }
  }
  save.onclick = () => submit(false);
  reset.onclick = () => submit(true);
  actions.append(save, reset, feedback);
  root.append(actions);
}

// --- Phase 2 轉生功能選擇 (17 functions, 12 ON / 5 OFF by default) ---
// Decided 2026-12-09 (Q11: /config tab first). Friendly toggles, no raw JSON.
// `lines` is stored per 2nd job (12 keys); each line group maps to 2 jobs.
const PHASE2_DEFAULTS = {
  rebirth: true,
  lines: { knight: true, crusader: true, wizard: true, sage: true, hunter: true, bard: true, priest: true, monk: true, assassin: true, rogue: true, blacksmith: true, alchemist: true },
  ninjaGunslinger: false,
  niflheim: true, abyssLake: false, glastHeimDepths: false,
  transSkills: true, t4Gear: true, bossCards: true, petEggs: true,
  towerBeyond100: false, arenaExtensions: false,
};
const PHASE2_GROUPS = [
  { title: '轉生系統', items: [
    { key: 'rebirth', label: '轉生系統', desc: '女武神轉生、影子對決試煉。關閉後無人可以轉生。' },
  ] },
  { title: '轉生職業線', items: [
    { line: ['knight', 'crusader'], label: '騎士系', desc: '騎士領主、聖殿十字軍' },
    { line: ['wizard', 'sage'], label: '法師系', desc: '超魔導師、智者' },
    { line: ['priest', 'monk'], label: '服事系', desc: '神官、武術宗師' },
    { line: ['hunter', 'bard'], label: '弓箭手系', desc: '神射手、搞笑藝人／冷豔舞姬' },
    { line: ['assassin', 'rogue'], label: '盜賊系', desc: '十字刺客、神行太保' },
    { line: ['blacksmith', 'alchemist'], label: '商人系', desc: '神工匠、創造者' },
    { key: 'ninjaGunslinger', label: '忍者／神槍手線', desc: '陽炎／朧、反抗軍 — 正史無轉生形態，預設關閉' },
  ] },
  { title: '第 4 階關卡', items: [
    { key: 'niflheim', label: '尼芙菲姆', desc: 'Lv 61–70，MVP 亡靈君主' },
    { key: 'abyssLake', label: '深淵湖', desc: '備選關卡，預設關閉' },
    { key: 'glastHeimDepths', label: '葛拉斯海姆深層', desc: '備選關卡，預設關閉' },
  ] },
  { title: '轉生內容', items: [
    { key: 'transSkills', label: '轉生技能特效', desc: 'GRF 原版 .str / .wav 特效' },
    { key: 't4Gear', label: 'T4 裝備階級', desc: '第 4 階裝備掉落與精煉' },
    { key: 'bossCards', label: '新首領卡片', desc: '尼芙菲姆首領卡片' },
    { key: 'petEggs', label: '新寵物蛋', desc: '尼芙菲姆寵物蛋' },
  ] },
  { title: '擴充（Phase 4 預留）', items: [
    { key: 'towerBeyond100', label: '無盡之塔 F100 之後', desc: '暫無內容，預設關閉' },
    { key: 'arenaExtensions', label: 'MVP 競技場擴充', desc: '暫無內容，預設關閉' },
  ] },
];

function phase2Effective() {
  const raw = state.settings.phase2 || {};
  return {
    ...PHASE2_DEFAULTS,
    ...raw,
    lines: { ...PHASE2_DEFAULTS.lines, ...(raw.lines || {}) },
  };
}

function phase2CountOn(v) {
  let n = 0;
  if (v.rebirth) n += 1;
  for (const g of PHASE2_GROUPS[1].items) {
    if (g.line) { if (g.line.every(j => v.lines[j])) n += 1; }
    else if (v[g.key]) n += 1;
  }
  for (const gi of [2, 3, 4]) for (const it of PHASE2_GROUPS[gi].items) if (v[it.key]) n += 1;
  return n;
}

function renderPhase2Tab(root) {
  const draft = phase2Effective();
  const summary = document.createElement('p');
  summary.className = 'status-bar';
  const refreshSummary = () => {
    const on = phase2CountOn(draft);
    summary.textContent = `已選 ${on}/17 項功能開啟（預設 12 開 5 關）。關閉「轉生系統」會同時停用全部轉生職業線；單獨關閉某職業線只影響該線。`;
  };
  root.append(summary);
  refreshSummary();

  for (const group of PHASE2_GROUPS) {
    const h = document.createElement('h3');
    h.textContent = group.title;
    root.append(h);
    const row = document.createElement('div');
    row.className = 'topbar-actions';
    const allOn = document.createElement('button');
    allOn.type = 'button';
    allOn.className = 'btn';
    allOn.textContent = '全開';
    const allOff = document.createElement('button');
    allOff.type = 'button';
    allOff.className = 'btn';
    allOff.textContent = '全關';
    allOn.onclick = () => { setGroup(group, true); };
    allOff.onclick = () => { setGroup(group, false); };
    row.append(allOn, allOff);
    root.append(row);
    const list = document.createElement('div');
    list.className = 'field-group';
    for (const item of group.items) {
      const wrap = document.createElement('label');
      wrap.className = 'checkbox-row';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      const get = () => item.line ? item.line.every(j => draft.lines[j]) : !!draft[item.key];
      const set = (val) => {
        if (item.line) for (const j of item.line) draft.lines[j] = val;
        else draft[item.key] = val;
      };
      chk.checked = get();
      chk.onchange = () => { set(chk.checked); refreshSummary(); };
      const txt = document.createElement('span');
      txt.textContent = item.label + (item.desc ? ' — ' + item.desc : '');
      wrap.append(chk, txt);
      list.append(wrap);
      item._chk = chk;
      item._get = get;
    }
    root.append(list);
    group._setAll = (val) => {
      for (const item of group.items) {
        if (item.line) for (const j of item.line) draft.lines[j] = val;
        else draft[item.key] = val;
        if (item._chk) item._chk.checked = item._get();
      }
      refreshSummary();
    };
  }
  function setGroup(group, val) { if (group._setAll) group._setAll(val); }

  const actions = document.createElement('div');
  actions.className = 'topbar-actions';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn primary';
  saveBtn.textContent = '儲存此分頁設定';
  saveBtn.onclick = async () => {
    try {
      const res = await api('update', {
        method: 'POST',
        body: JSON.stringify({ revision: state.revision, changes: { phase2: draft }, note: 'phase2' }),
      });
      state.revision = res.revision;
      state.settings = res.settings;
      $('rev-badge').textContent = 'Revision: ' + state.revision;
      setStatus('已儲存並生效（Revision ' + state.revision + '）');
    } catch (err) {
      setStatus('儲存失敗：' + err.message);
    }
  };
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn danger';
  resetBtn.textContent = '重設此分頁為預設';
  resetBtn.onclick = async () => {
    try {
      const res = await api('reset', {
        method: 'POST',
        body: JSON.stringify({ revision: state.revision, keys: ['phase2'] }),
      });
      state.revision = res.revision;
      state.settings = res.settings;
      $('rev-badge').textContent = 'Revision: ' + state.revision;
      renderTabContent();
      setStatus('已重設分頁為預設值');
    } catch (err) {
      setStatus('重設失敗：' + err.message);
    }
  };
  actions.append(saveBtn, resetBtn);
  root.append(actions);
}

$('unlock-form').onsubmit = async e => {
  e.preventDefault();
  $('gate-error').textContent = '';
  try {
    await api('unlock', { method: 'POST', body: JSON.stringify({ code: $('code-input').value }) });
    await loadState();
  } catch (err) {
    $('gate-error').textContent = '解鎖失敗：' + err.message;
  }
};

$('btn-logout').onclick = async () => {
  await api('logout', { method: 'POST' });
  $('workspace').hidden = true;
  $('gate').hidden = false;
  $('code-input').value = '';
};

$('btn-reset-all').onclick = async () => {
  if (!confirm('確定要將所有 23 項遊戲參數恢復為預設值嗎？')) return;
  try {
    const res = await api('reset', { method: 'POST', body: JSON.stringify({ revision: state.revision, keys: '*' }) });
    state.revision = res.revision;
    state.settings = res.settings;
    $('rev-badge').textContent = 'Revision: ' + state.revision;
    renderTabContent();
    setStatus('已恢復全服預設值');
  } catch (err) {
    setStatus('重設失敗：' + err.message);
  }
};

$('btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify(state.settings, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'coffee-2.0-config-rev' + state.revision + '.json';
  a.click();
};

$('btn-import').onclick = async () => {
  const text = prompt('貼上匯出的設定 JSON：');
  if (!text) return;
  try {
    const parsed = JSON.parse(text);
    const res = await api('update', { method: 'POST', body: JSON.stringify({ revision: state.revision, changes: parsed, note: 'import' }) });
    state.revision = res.revision;
    state.settings = res.settings;
    $('rev-badge').textContent = 'Revision: ' + state.revision;
    renderTabContent();
    setStatus('已匯入設定');
  } catch (err) {
    setStatus('匯入失敗：' + err.message);
  }
};

api('session').then(s => { if (s.unlocked) return loadState(); }).catch(() => {});

function tdText(text) {
  const td = document.createElement('td');
  td.textContent = text == null ? '' : String(text);
  return td;
}

async function ensureDebugLoaded() {
  if (!debugState.meta) {
    debugState.meta = await api('debug/meta');
  }
  if (!debugState.meta.enabled) return;
  const [accRes, audRes] = await Promise.all([
    api('debug/accounts?q=' + encodeURIComponent(debugState.query)),
    api('debug/audit'),
  ]);
  debugState.accounts = accRes.rows || [];
  debugState.audit = audRes.rows || [];
}

async function selectDebugAccount(accountId) {
  const detail = await api('debug/account/' + accountId);
  debugState.selectedAccount = detail;
  if (!detail.characters.some(c => c.id === debugState.selectedCharId)) {
    debugState.selectedCharId = detail.characters[0] ? detail.characters[0].id : null;
  }
  renderTabContent();
}

function renderDebugTab(root) {
  if (!debugState.meta) {
    const p = document.createElement('p');
    p.textContent = '載入角色除錯控制器中…';
    root.append(p);
    ensureDebugLoaded()
      .then(() => { if (activeTab === 'debug') renderTabContent(); })
      .catch(err => setStatus('載入除錯控制器失敗：' + err.message));
    return;
  }
  if (!debugState.meta.enabled) {
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = '此伺服器的角色除錯控制器已停用（COFFEE_DEBUG_CONTROLLER=0）。';
    root.append(p);
    return;
  }

  const searchForm = document.createElement('form');
  searchForm.className = 'debug-search';
  const qInput = document.createElement('input');
  qInput.placeholder = '搜尋帳號名稱或角色名稱（留空顯示最近 25 筆）';
  qInput.value = debugState.query;
  const qBtn = document.createElement('button');
  qBtn.type = 'submit';
  qBtn.className = 'btn primary';
  qBtn.textContent = '搜尋';
  searchForm.onsubmit = async e => {
    e.preventDefault();
    debugState.query = qInput.value.trim();
    try {
      const accRes = await api('debug/accounts?q=' + encodeURIComponent(debugState.query));
      debugState.accounts = accRes.rows || [];
      renderTabContent();
    } catch (err) {
      setStatus('搜尋失敗：' + err.message);
    }
  };
  searchForm.append(qInput, qBtn);
  root.append(searchForm);

  const accTbl = document.createElement('table');
  accTbl.innerHTML = '<thead><tr><th>ID</th><th>帳號</th><th>狀態</th><th>角色</th><th>操作</th></tr></thead><tbody></tbody>';
  const accBody = accTbl.querySelector('tbody');
  for (const a of debugState.accounts) {
    const tr = document.createElement('tr');
    tr.append(tdText(a.id), tdText(a.name));
    const stTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge' + (a.online ? ' online' : '');
    badge.textContent = a.online ? '在線' : '離線';
    stTd.append(badge);
    tr.append(stTd);
    const charSummary = (a.characters || []).map(c => `${c.name || c.id} (${c.job} Lv.${c.level})`).join('、') || '無角色';
    tr.append(tdText(charSummary));
    const actTd = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = '檢視';
    btn.onclick = () => selectDebugAccount(a.id).catch(err => setStatus('載入帳號失敗：' + err.message));
    actTd.append(btn);
    tr.append(actTd);
    accBody.append(tr);
  }
  root.append(accTbl);

  if (debugState.selectedAccount) {
    const acc = debugState.selectedAccount;
    const h = document.createElement('h3');
    h.textContent = `帳號：${acc.name} (#${acc.id}, rev ${acc.rev})`;
    root.append(h);

    if (!acc.characters.length) {
      const empty = document.createElement('p');
      empty.textContent = '此帳號尚無角色。';
      root.append(empty);
    } else {
      const pills = document.createElement('div');
      pills.className = 'char-pills';
      for (const c of acc.characters) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'char-pill' + (c.id === debugState.selectedCharId ? ' active' : '');
        pill.textContent = `${c.name || c.id} (${c.job} Lv.${c.level} / JLv.${c.jobLevel})`;
        pill.onclick = () => { debugState.selectedCharId = c.id; renderTabContent(); };
        pills.append(pill);
      }
      root.append(pills);

      const ch = acc.characters.find(c => c.id === debugState.selectedCharId) || acc.characters[0];
      const grid = document.createElement('div');
      grid.className = 'debug-grid';

      const jobWrap = document.createElement('div');
      const jobLbl = document.createElement('label');
      jobLbl.textContent = '職業 (job)';
      const jobSel = document.createElement('select');
      for (const j of debugState.meta.jobs) {
        const opt = document.createElement('option');
        opt.value = j.id;
        opt.textContent = `${j.name} (${j.id})`;
        if (j.id === ch.job) opt.selected = true;
        opt.disabled = j.id !== ch.job && (j.rank === 4 || debugState.meta.jobs.find(job => job.id === ch.job)?.rank === 4);
        jobSel.append(opt);
      }
      jobWrap.append(jobLbl, jobSel);

      const specWrap = document.createElement('div');
      const specLbl = document.createElement('label');
      specLbl.textContent = '流派 (spec)';
      const specSel = document.createElement('select');
      for (const [val, label] of [['', '未選擇 (null)'], ['0', '0'], ['1', '1'], ['2', '2']]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = label;
        if ((ch.spec == null && val === '') || String(ch.spec) === val) opt.selected = true;
        specSel.append(opt);
      }
      specWrap.append(specLbl, specSel);

      const makeNumField = (label, value, min, max) => {
        const wrap = document.createElement('div');
        const lbl = document.createElement('label');
        lbl.textContent = label;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = String(min);
        inp.max = String(max);
        inp.value = String(value ?? min);
        wrap.append(lbl, inp);
        return { wrap, inp, lbl };
      };

      const lvl = makeNumField('Base', ch.level, 1, 99);
      const jlvl = makeNumField('Job', ch.jobLevel, 1, 50);
      const syncCaps = () => {
        const job = debugState.meta.jobs.find(j => j.id === jobSel.value);
        lvl.inp.min = String(job.rank === 4 ? 99 : 1);
        lvl.inp.max = String(job.baseLevelCap);
        jlvl.inp.max = String(job.jobLevelCap);
        lvl.lbl.textContent = `等級 (Base ${lvl.inp.min}–${lvl.inp.max})`;
        jlvl.lbl.textContent = `職業等級 (Job 1–${jlvl.inp.max})`;
        lvl.inp.required = jlvl.inp.required = true;
      };
      syncCaps();
      const exp = makeNumField('經驗 (exp)', ch.exp, 0, 1000000000);
      const jexp = makeNumField('職業經驗 (jobExp)', ch.jobExp, 0, 1000000000);
      grid.append(jobWrap, specWrap, lvl.wrap, jlvl.wrap, exp.wrap, jexp.wrap);
      root.append(grid);

      const statsGrid = document.createElement('div');
      statsGrid.className = 'debug-stats-grid';
      const statInputs = {};
      for (const sk of debugState.meta.statKeys) {
        const f = makeNumField(sk.toUpperCase(), (ch.stats || {})[sk] ?? 1, 1, 99);
        statInputs[sk] = f.inp;
        statsGrid.append(f.wrap);
      }
      root.append(statsGrid);

      const clearRow = document.createElement('div');
      clearRow.className = 'checkbox-row';
      const clearChk = document.createElement('input');
      clearChk.type = 'checkbox';
      clearChk.id = 'debug-clear-talents';
      const clearLbl = document.createElement('label');
      clearLbl.htmlFor = 'debug-clear-talents';
      clearLbl.textContent = `清空天賦 (目前節點數：${ch.talentsCount ?? 0}；切換職業或流派時會自動勾選)`;
      clearRow.append(clearChk, clearLbl);
      root.append(clearRow);

      const onJobOrSpecChange = () => {
        const specVal = specSel.value === '' ? null : Number(specSel.value);
        if (jobSel.value !== ch.job || specVal !== (ch.spec ?? null)) {
          clearChk.checked = true;
        }
      };
      jobSel.onchange = () => { syncCaps(); onJobOrSpecChange(); };
      specSel.onchange = onJobOrSpecChange;

      const noteGrp = document.createElement('div');
      noteGrp.className = 'field-group';
      const noteLbl = document.createElement('label');
      noteLbl.textContent = '變更備註 (選填)';
      const noteInp = document.createElement('input');
      noteInp.maxLength = 200;
      noteInp.placeholder = '例如：測試巫師流派 0 技能傷害';
      noteGrp.append(noteLbl, noteInp);
      root.append(noteGrp);

      const actions = document.createElement('div');
      actions.className = 'topbar-actions';
      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'btn primary';
      applyBtn.textContent = '套用角色變更';
      applyBtn.onclick = async () => {
        if (!lvl.inp.reportValidity() || !jlvl.inp.reportValidity()) return;
        try {
          const stats = {};
          for (const sk of debugState.meta.statKeys) stats[sk] = parseInt(statInputs[sk].value, 10);
          const changes = {
            job: jobSel.value,
            spec: specSel.value === '' ? null : parseInt(specSel.value, 10),
            level: parseInt(lvl.inp.value, 10),
            jobLevel: parseInt(jlvl.inp.value, 10),
            exp: parseInt(exp.inp.value, 10),
            jobExp: parseInt(jexp.inp.value, 10),
            stats,
            clearTalents: clearChk.checked,
          };
          const res = await api('debug/character', {
            method: 'POST',
            body: JSON.stringify({
              accountId: acc.id,
              rev: acc.rev,
              characterId: ch.id,
              changes,
              note: noteInp.value.trim(),
            }),
          });
          acc.rev = res.rev;
          const idx = acc.characters.findIndex(x => x.id === ch.id);
          if (idx >= 0) acc.characters[idx] = res.character;
          const audRes = await api('debug/audit');
          debugState.audit = audRes.rows || [];
          renderTabContent();
          setStatus(`已更新角色 ${ch.name || ch.id}（rev ${res.rev}）；若玩家在線請重新整理頁面。`);
        } catch (err) {
          setStatus('套用失敗：' + err.message);
        }
      };
      const reloadBtn = document.createElement('button');
      reloadBtn.type = 'button';
      reloadBtn.className = 'btn';
      reloadBtn.textContent = '重新載入帳號';
      reloadBtn.onclick = () => selectDebugAccount(acc.id).catch(err => setStatus('重新載入失敗：' + err.message));
      actions.append(applyBtn, reloadBtn);
      root.append(actions);
    }
  }

  const ah = document.createElement('h3');
  ah.textContent = '最近角色除錯紀錄';
  const atbl = document.createElement('table');
  atbl.innerHTML = '<thead><tr><th>時間</th><th>帳號</th><th>角色 ID</th><th>IP</th><th>變更後狀態</th><th>備註</th></tr></thead><tbody></tbody>';
  const abody = atbl.querySelector('tbody');
  for (const r of debugState.audit) {
    const tr = document.createElement('tr');
    const after = r.after_state || {};
    const summary = `${after.job || '?'} spec=${after.spec ?? 'null'} Lv.${after.level ?? '?'}/${after.jobLevel ?? '?'} T=${after.talentsCount ?? 0}`;
    tr.append(
      tdText(r.changed_at),
      tdText(`${r.account_name || '?'} (#${r.account_id})`),
      tdText(r.character_id),
      tdText(r.ip),
      tdText(summary),
      tdText(r.note || ''),
    );
    abody.append(tr);
  }
  root.append(ah, atbl);
}
