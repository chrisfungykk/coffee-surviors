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
];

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
  if (!confirm('確定要將所有 22 項遊戲參數恢復為預設值嗎？')) return;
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
