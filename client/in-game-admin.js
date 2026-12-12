(function () {
  'use strict';
  if (document.documentElement.classList.contains('mobile-required')) return;

  const TABS = [
    { id: 'debug', label: '角色除錯', keys: [], isDebug: true },
    { id: 'global', label: '1. 公告與倍率', keys: ['marquee', 'difficulty', 'refine', 'gradeAffixCounts'] },
    { id: 'stages', label: '2. 關卡設定', keys: ['stages', 'stageRules', 'stageMonsters'] },
    { id: 'jobs', label: '3. 職業開關', keys: ['jobs', 'jobSkills'] },
    { id: 'talents', label: '4. 天賦與技能槽', keys: ['talents', 'treeLayout', 'skillSlots'] },
    { id: 'skills', label: '5. 技能庫', keys: ['skillLibrary'] },
    { id: 'rewards', label: '6. 副本獎勵', keys: ['rewardRules'] },
    { id: 'drops', label: '7. 掉落機率', keys: ['drops', 'cardRates', 'equipmentRates'] },
    { id: 'items', label: '8. 裝備與卡片', keys: ['gearLibrary', 'cardLibrary'] },
    { id: 'creatures', label: '9. 怪物與寵物', keys: ['monsterLibrary', 'petLibrary'] },
    { id: 'economy', label: '10. 經濟與紀錄', keys: ['economyRules'] },
  ];

  const QUALITY_LABELS = ['0 普通', '1 精良', '2 稀有', '3 史詩', '4 傳說', '5 神話'];
  const ORE_LABELS = {
    '984': '神之金屬 (984)',
    '985': '鋁 (985)',
    '1010': '神之金屬原石 (1010)',
    '1011': '鋁原石 (1011)',
  };

  let state = null;
  let catalogs = null;
  let activeTab = 'debug';
  let currentCollector = null;

  const debugState = {
    meta: null,
    query: '',
    accounts: [],
    selectedAccount: null,
    selectedCharId: null,
    audit: [],
  };

  let triggerBtn, gateEl, gateInput, gateErr, overlayEl, revBadge, tabsEl, bodyEl, statusEl, applyBtn, resetBtn, reloadBtn;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  async function api(path, opts) {
    const res = await fetch('/api/config-panel/' + path, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    }, opts || {}));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || ('HTTP ' + res.status));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function loadCatalogs() {
    if (catalogs) return catalogs;
    const fetchJson = url => fetch(url, { credentials: 'same-origin' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    const [rules, talents, rewards, skills, items] = await Promise.all([
      fetchJson('/rules.json'),
      fetchJson('/config-assets/talents.json'),
      fetchJson('/config-assets/rewards.json'),
      fetchJson('/config-assets/skill-library.json'),
      fetchJson('/config-assets/item-library.json'),
    ]);
    catalogs = {
      stages: Object.keys((rules && rules.stages) || {}),
      monsters: Object.keys((rules && rules.monsters) || {}),
      items: (items && items.gear) || (rules && rules.items) || {},
      cards: (items && items.cards) || {},
      cardIds: ((rules && rules.cardIds) || []).map(String),
      pets: (items && items.pets) || {},
      monsterMeta: (items && items.monsters) || {},
      jobs: (talents && talents.jobs) || [],
      talentNodes: Object.keys((talents && talents.nodes) || {}),
      rewards: rewards || {},
      skills: (skills && skills.skills) || {},
    };
    return catalogs;
  }

  function setStatus(msg, kind) {
    statusEl.textContent = msg || '';
    statusEl.className = 'iga-status' + (kind ? ' ' + kind : '');
    reloadBtn.hidden = true;
  }

  function handleApiError(err, prefix) {
    if (err && err.status === 401) {
      overlayEl.hidden = true;
      openGate('登入已過期，請重新輸入通行碼');
      return;
    }
    setStatus((prefix ? prefix + '：' : '') + (err ? err.message : '未知錯誤'), 'err');
    if (err && err.status === 409) {
      reloadBtn.hidden = false;
    }
  }

  // ---- Friendly Control Builders (Zero raw JSON) ----

  function makeSliderField(opts) {
    const wrap = el('div', 'iga-field');
    const head = el('div', 'iga-field-head');
    head.append(el('span', 'iga-field-label', opts.label));

    const defText = opts.defaultVal === null || opts.defaultVal === undefined ? '自動/未覆寫' : String(opts.defaultVal);
    const meta = el('span', 'iga-field-meta', `預設: ${defText} | 範圍: ${opts.min} – ${opts.max}`);
    head.append(meta);
    wrap.append(head);

    const row = el('div', 'iga-slider-row');
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(opts.min);
    range.max = String(opts.max);
    range.step = String(opts.step || (opts.integer ? 1 : 0.1));

    const num = document.createElement('input');
    num.type = 'number';
    num.className = 'iga-slider-val';
    num.min = String(opts.min);
    num.max = String(opts.max);
    num.step = range.step;

    let current = opts.value;

    function syncUI(val) {
      current = val;
      if (val === null || val === undefined || val === '') {
        range.value = String(opts.defaultVal != null ? opts.defaultVal : opts.min);
        num.value = '';
        num.placeholder = opts.nullable ? '預設' : String(opts.min);
      } else {
        range.value = String(val);
        num.value = String(val);
      }
    }

    syncUI(current);

    range.oninput = () => {
      const v = opts.integer ? parseInt(range.value, 10) : parseFloat(range.value);
      syncUI(v);
      if (opts.onChange) opts.onChange(v);
    };

    num.onchange = () => {
      if (num.value === '' && opts.nullable) {
        syncUI(null);
        if (opts.onChange) opts.onChange(null);
        return;
      }
      let v = opts.integer ? parseInt(num.value, 10) : parseFloat(num.value);
      if (!Number.isFinite(v)) v = opts.defaultVal != null ? opts.defaultVal : opts.min;
      v = Math.min(opts.max, Math.max(opts.min, v));
      syncUI(v);
      if (opts.onChange) opts.onChange(v);
    };

    const resetFieldBtn = el('button', 'iga-btn sm', '↺ 預設');
    resetFieldBtn.type = 'button';
    resetFieldBtn.onclick = () => {
      const d = opts.defaultVal !== undefined ? opts.defaultVal : (opts.nullable ? null : opts.min);
      syncUI(d);
      if (opts.onChange) opts.onChange(d);
    };

    row.append(range, num, resetFieldBtn);
    wrap.append(row);
    return { el: wrap, getValue: () => current, setValue: syncUI };
  }

  function makeToggleField(opts) {
    const wrap = el('div', 'iga-field');
    const head = el('div', 'iga-field-head');
    head.append(el('span', 'iga-field-label', opts.label));

    const ctrl = el('div', 'iga-footer-actions');
    let current = opts.value;

    const btn = el('button', 'iga-toggle-btn');
    btn.type = 'button';

    function syncUI(val) {
      current = val;
      const isOn = Boolean(val);
      btn.className = 'iga-toggle-btn' + (isOn ? ' on' : '');
      btn.textContent = isOn ? (opts.onLabel || '啟用 (ON)') : (opts.offLabel || '停用 (OFF)');
    }
    syncUI(current);

    btn.onclick = () => {
      syncUI(!current);
      if (opts.onChange) opts.onChange(current);
    };

    ctrl.append(btn);
    if (opts.defaultVal !== undefined) {
      const rb = el('button', 'iga-btn sm', '↺ 預設');
      rb.type = 'button';
      rb.onclick = () => {
        syncUI(opts.defaultVal);
        if (opts.onChange) opts.onChange(current);
      };
      ctrl.append(rb);
    }
    head.append(ctrl);
    wrap.append(head);
    return { el: wrap, getValue: () => current, setValue: syncUI };
  }

  function makeChoiceField(opts) {
    const wrap = el('div', 'iga-field');
    const head = el('div', 'iga-field-head');
    head.append(el('span', 'iga-field-label', opts.label));
    if (opts.defaultVal !== undefined) {
      const rb = el('button', 'iga-btn sm', '↺ 預設');
      rb.type = 'button';
      rb.onclick = () => {
        syncUI(opts.defaultVal);
        if (opts.onChange) opts.onChange(current);
      };
      head.append(rb);
    }
    wrap.append(head);

    const row = el('div', 'iga-choices');
    let current = opts.value;
    const btns = [];

    function syncUI(val) {
      current = val;
      for (const item of btns) {
        item.btn.className = 'iga-choice-btn' + (item.value === current ? ' active' : '');
      }
    }

    for (const opt of opts.options) {
      const b = el('button', 'iga-choice-btn', opt.label);
      b.type = 'button';
      b.onclick = () => {
        syncUI(opt.value);
        if (opts.onChange) opts.onChange(opt.value);
      };
      btns.push({ value: opt.value, btn: b });
      row.append(b);
    }
    syncUI(current);
    wrap.append(row);
    return { el: wrap, getValue: () => current, setValue: syncUI };
  }

  function makeTextField(opts) {
    const wrap = el('div', 'iga-field');
    const head = el('div', 'iga-field-head');
    head.append(el('span', 'iga-field-label', opts.label));
    const rb = el('button', 'iga-btn sm', '↺ 預設');
    rb.type = 'button';
    head.append(rb);
    wrap.append(head);

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'iga-input';
    inp.value = opts.value || '';
    if (opts.maxLength) inp.maxLength = opts.maxLength;
    if (opts.placeholder) inp.placeholder = opts.placeholder;
    inp.oninput = () => { if (opts.onChange) opts.onChange(inp.value); };

    rb.onclick = () => {
      inp.value = opts.defaultVal || '';
      if (opts.onChange) opts.onChange(inp.value);
    };
    wrap.append(inp);
    return { el: wrap, getValue: () => inp.value };
  }

  function makeSelect(options, selectedValue) {
    const sel = document.createElement('select');
    sel.className = 'iga-select';
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      if (String(o.value) === String(selectedValue)) opt.selected = true;
      sel.append(opt);
    }
    return sel;
  }

  function makeSection(title, hint) {
    const sec = el('div', 'iga-section');
    const head = el('div', 'iga-section-head');
    head.append(el('h3', 'iga-section-title', title));
    sec.append(head);
    if (hint) sec.append(el('p', 'iga-hint', hint));
    return sec;
  }

  // ---- Tab Renderers ----

  function renderGlobalTab(root) {
    const s = state.settings;
    const draft = {
      marquee: s.marquee || '',
      difficulty: s.difficulty == null ? null : Number(s.difficulty),
      refine: clone(s.refine || {}),
      gradeAffixCounts: clone(s.gradeAffixCounts || {}),
    };

    const secTop = makeSection('公告與全域難度');
    secTop.append(makeTextField({
      label: '跑馬燈公告 (marquee，上限 240 字)',
      value: draft.marquee,
      maxLength: 240,
      placeholder: '留空則隱藏跑馬燈',
      defaultVal: '',
      onChange: v => { draft.marquee = v; },
    }).el);
    secTop.append(makeSliderField({
      label: '全域難度倍率 (difficulty)',
      value: draft.difficulty,
      min: 1,
      max: 20,
      step: 0.1,
      defaultVal: null,
      nullable: true,
      onChange: v => { draft.difficulty = v; },
    }).el);
    root.append(secTop);

    const secRef = makeSection('精煉成功率 (refine, +1 ~ +10)', '調整各精煉等級成功率（%），重設將恢復預設值。');
    const refGrid = el('div', 'iga-grid-2');
    const refDef = state.refineDefault || [100, 100, 100, 100, 90, 80, 60, 40, 30, 20];
    for (let i = 1; i <= 10; i++) {
      const k = String(i);
      refGrid.append(makeSliderField({
        label: `+${i} 精煉成功率 (%)`,
        value: draft.refine[k] != null ? draft.refine[k] : refDef[i - 1],
        min: 0,
        max: 100,
        step: 1,
        integer: true,
        defaultVal: refDef[i - 1],
        onChange: v => { draft.refine[k] = v; },
      }).el);
    }
    secRef.append(refGrid);
    root.append(secRef);

    const secAff = makeSection('品級詞綴數 (gradeAffixCounts)', '各裝備品級隨機抽取的詞綴條數（0–15）。');
    const affGrid = el('div', 'iga-grid-2');
    for (let g = 0; g < 6; g++) {
      const k = String(g);
      affGrid.append(makeSliderField({
        label: `品級 ${QUALITY_LABELS[g]}`,
        value: draft.gradeAffixCounts[k] != null ? draft.gradeAffixCounts[k] : null,
        min: 0,
        max: 15,
        step: 1,
        integer: true,
        nullable: true,
        defaultVal: null,
        onChange: v => { draft.gradeAffixCounts[k] = v; },
      }).el);
    }
    secAff.append(affGrid);
    root.append(secAff);

    return () => {
      const refineOut = {};
      for (let i = 1; i <= 10; i++) {
        const k = String(i);
        refineOut[k] = draft.refine[k] === refDef[i - 1] ? null : draft.refine[k];
      }
      return {
        marquee: draft.marquee,
        difficulty: draft.difficulty,
        refine: refineOut,
        gradeAffixCounts: draft.gradeAffixCounts,
      };
    };
  }

  function renderStagesTab(root) {
    const s = state.settings;
    const draftStages = clone(s.stages || {});
    const draftRules = clone(s.stageRules || {});
    const draftMobs = clone(s.stageMonsters || {});
    const removedStages = new Set();
    const removedRules = new Set();
    const removedMobs = new Set();

    const validStages = catalogs.stages.filter(id => id !== 'endless');
    const validMobStages = catalogs.stages.filter(id => id !== 'endless' && id !== 'mvp_arena');

    // 1. stages (difficulty multiplier per stage)
    const sec1 = makeSection('關卡難度倍率 (stages)', '覆寫單一關卡的難度倍率（1–20，無盡之塔除外）。');
    const list1 = el('div', 'iga-grid-2');
    function drawStages() {
      list1.replaceChildren();
      for (const sid of Object.keys(draftStages)) {
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', sid));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftStages[sid]; removedStages.add(sid); drawStages(); };
        head.append(del);
        card.append(head);
        card.append(makeSliderField({
          label: '難度倍率',
          value: draftStages[sid],
          min: 1,
          max: 20,
          step: 0.1,
          defaultVal: 1,
          onChange: v => { draftStages[sid] = v; },
        }).el);
        list1.append(card);
      }
    }
    const add1 = el('div', 'iga-add-bar');
    const sel1 = makeSelect(validStages.map(id => ({ value: id, label: id })));
    const btn1 = el('button', 'iga-btn primary', '+ 新增關卡倍率');
    btn1.type = 'button';
    btn1.onclick = () => {
      const sid = sel1.value;
      if (!sid) return;
      removedStages.delete(sid);
      if (draftStages[sid] == null) draftStages[sid] = 1;
      drawStages();
    };
    add1.append(sel1, btn1);
    sec1.append(add1, list1);
    drawStages();
    root.append(sec1);

    // 2. stageRules
    const sec2 = makeSection('關卡進階參數 (stageRules)', '覆寫單一關卡的裝分門檻、職業等級限制與經驗/怪物倍率。');
    const list2 = el('div', '');
    function drawRules() {
      list2.replaceChildren();
      for (const sid of Object.keys(draftRules)) {
        const rule = draftRules[sid] || {};
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', sid));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftRules[sid]; removedRules.add(sid); drawRules(); };
        head.append(del);
        card.append(head);
        const grid = el('div', 'iga-grid-3');
        const specs = [
          ['gsMin', '最低裝分', 0, 5000, 10, true],
          ['jobLvMin', '最低職業等級', 1, 99, 1, true],
          ['jobCap', '職業等級上限', 1, 99, 1, true],
          ['charExp', '角色經驗倍率', 0, 50, 0.1, false],
          ['jobExp', '職業經驗倍率', 0, 50, 0.1, false],
          ['mobHp', '怪物血量倍率', 0, 50, 0.1, false],
          ['mobDmg', '怪物傷害倍率', 0, 50, 0.1, false],
        ];
        for (const [k, lbl, lo, hi, st, isInt] of specs) {
          grid.append(makeSliderField({
            label: lbl,
            value: rule[k] != null ? rule[k] : null,
            min: lo,
            max: hi,
            step: st,
            integer: isInt,
            nullable: true,
            defaultVal: null,
            onChange: v => {
              if (v === null) delete rule[k];
              else rule[k] = v;
            },
          }).el);
        }
        card.append(grid);
        list2.append(card);
      }
    }
    const add2 = el('div', 'iga-add-bar');
    const sel2 = makeSelect(catalogs.stages.map(id => ({ value: id, label: id })));
    const btn2 = el('button', 'iga-btn primary', '+ 新增關卡參數');
    btn2.type = 'button';
    btn2.onclick = () => {
      const sid = sel2.value;
      if (!sid) return;
      removedRules.delete(sid);
      if (!draftRules[sid]) draftRules[sid] = {};
      drawRules();
    };
    add2.append(sel2, btn2);
    sec2.append(add2, list2);
    drawRules();
    root.append(sec2);

    // 3. stageMonsters
    const sec3 = makeSection('關卡出怪列表 (stageMonsters)', '自訂關卡出現的怪物清單（無盡之塔與 MVP 競技場除外）。');
    const list3 = el('div', '');
    function drawMobs() {
      list3.replaceChildren();
      for (const sid of Object.keys(draftMobs)) {
        const mobs = draftMobs[sid] || [];
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', sid));
        const del = el('button', 'iga-btn sm danger', '移除關卡覆寫');
        del.type = 'button';
        del.onclick = () => { delete draftMobs[sid]; removedMobs.add(sid); drawMobs(); };
        head.append(del);
        card.append(head);

        const tags = el('div', 'iga-tags');
        for (const mid of mobs) {
          const tag = el('span', 'iga-tag', mid);
          const x = el('button', '', '×');
          x.type = 'button';
          x.onclick = () => { draftMobs[sid] = mobs.filter(m => m !== mid); drawMobs(); };
          tag.append(x);
          tags.append(tag);
        }
        const mAdd = el('div', 'iga-add-bar');
        const mSel = makeSelect(catalogs.monsters.map(m => ({ value: m, label: m })));
        const mBtn = el('button', 'iga-btn sm primary', '+ 加入怪物');
        mBtn.type = 'button';
        mBtn.onclick = () => {
          if (mSel.value && !mobs.includes(mSel.value)) {
            mobs.push(mSel.value);
            drawMobs();
          }
        };
        mAdd.append(mSel, mBtn);
        card.append(tags, mAdd);
        list3.append(card);
      }
    }
    const add3 = el('div', 'iga-add-bar');
    const sel3 = makeSelect(validMobStages.map(id => ({ value: id, label: id })));
    const btn3 = el('button', 'iga-btn primary', '+ 新增關卡出怪');
    btn3.type = 'button';
    btn3.onclick = () => {
      const sid = sel3.value;
      if (!sid) return;
      removedMobs.delete(sid);
      if (!draftMobs[sid]) draftMobs[sid] = [];
      drawMobs();
    };
    add3.append(sel3, btn3);
    sec3.append(add3, list3);
    drawMobs();
    root.append(sec3);

    return () => {
      const outStages = clone(draftStages);
      for (const k of removedStages) outStages[k] = null;
      const outRules = clone(draftRules);
      for (const k of removedRules) outRules[k] = null;
      const outMobs = clone(draftMobs);
      for (const k of removedMobs) outMobs[k] = null;
      return { stages: outStages, stageRules: outRules, stageMonsters: outMobs };
    };
  }

  function renderJobsTab(root) {
    const s = state.settings;
    const draftJobs = clone(s.jobs || {});
    const draftJobSkills = clone(s.jobSkills || {});
    const clearedJobSkills = new Set();

    const sec1 = makeSection('職業啟用開關 (jobs)', '切換各職業是否開放選擇。');
    const grid = el('div', 'iga-grid-2');
    for (const j of catalogs.jobs) {
      const cur = draftJobs[j.id] !== undefined ? draftJobs[j.id] : true;
      grid.append(makeToggleField({
        label: `${j.name || j.id} (${j.id})`,
        value: cur,
        defaultVal: true,
        onLabel: '開放 (ON)',
        offLabel: '停用 (OFF)',
        onChange: v => { draftJobs[j.id] = v; },
      }).el);
    }
    sec1.append(grid);
    root.append(sec1);

    const sec2 = makeSection('職業專屬覆寫 (jobSkills)', '進階職業專屬天賦/技能樹覆寫請使用 /config 備用後台；此處可檢視並一鍵清除單一職業覆寫。');
    const activeKeys = Object.keys(draftJobSkills);
    if (!activeKeys.length) {
      sec2.append(el('p', 'iga-hint', '目前沒有任何職業專屬覆寫。'));
    } else {
      const list = el('div', 'iga-grid-2');
      for (const jid of activeKeys) {
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', jid));
        const clr = el('button', 'iga-btn sm danger', '清除覆寫');
        clr.type = 'button';
        clr.onclick = () => {
          clearedJobSkills.add(jid);
          delete draftJobSkills[jid];
          card.remove();
        };
        head.append(clr);
        card.append(head);
        card.append(el('p', 'iga-hint', '子項：' + Object.keys(draftJobSkills[jid] || {}).join(', ')));
        list.append(card);
      }
      sec2.append(list);
    }
    root.append(sec2);

    return () => {
      const outJS = {};
      for (const jid of clearedJobSkills) outJS[jid] = null;
      return { jobs: draftJobs, jobSkills: outJS };
    };
  }

  function renderTalentsTab(root) {
    const s = state.settings;
    const draftTalents = clone(s.talents || {});
    const draftLayout = clone(s.treeLayout || {});
    const draftSlots = clone(s.skillSlots || {});
    const remT = new Set(), remL = new Set(), remS = new Set();

    const nodeOpts = catalogs.talentNodes.map(n => ({ value: n, label: n }));
    const skillOpts = Object.keys(catalogs.skills).map(k => ({ value: k, label: `${catalogs.skills[k].name || k} (${k})` }));

    // talents
    const sec1 = makeSection('天賦節點覆寫 (talents)');
    const list1 = el('div', 'iga-grid-2');
    function drawT() {
      list1.replaceChildren();
      for (const nid of Object.keys(draftTalents)) {
        const rule = draftTalents[nid] || {};
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', nid));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftTalents[nid]; remT.add(nid); drawT(); };
        head.append(del);
        card.append(head);
        card.append(makeSliderField({
          label: '最大等級 (maxRank)',
          value: rule.maxRank != null ? rule.maxRank : null,
          min: 1, max: 50, step: 1, integer: true, nullable: true, defaultVal: null,
          onChange: v => { if (v === null) delete rule.maxRank; else rule.maxRank = v; },
        }).el);
        card.append(makeSliderField({
          label: '需求點數 (points)',
          value: rule.points != null ? rule.points : null,
          min: 0, max: 50, step: 1, integer: true, nullable: true, defaultVal: null,
          onChange: v => { if (v === null) delete rule.points; else rule.points = v; },
        }).el);
        list1.append(card);
      }
    }
    const add1 = el('div', 'iga-add-bar');
    const sel1 = makeSelect(nodeOpts);
    const btn1 = el('button', 'iga-btn primary', '+ 新增天賦覆寫');
    btn1.type = 'button';
    btn1.onclick = () => { if (sel1.value) { remT.delete(sel1.value); draftTalents[sel1.value] = draftTalents[sel1.value] || {}; drawT(); } };
    add1.append(sel1, btn1);
    sec1.append(add1, list1);
    drawT();
    root.append(sec1);

    // treeLayout
    const sec2 = makeSection('天賦樹版面 (treeLayout)');
    const list2 = el('div', 'iga-grid-2');
    function drawL() {
      list2.replaceChildren();
      for (const nid of Object.keys(draftLayout)) {
        const rule = draftLayout[nid] || {};
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', nid));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftLayout[nid]; remL.add(nid); drawL(); };
        head.append(del);
        card.append(head);
        for (const [k, hi] of [['row', 12], ['tier', 12], ['col', 6], ['points', 50]]) {
          card.append(makeSliderField({
            label: k, value: rule[k] != null ? rule[k] : null,
            min: 0, max: hi, step: 1, integer: true, nullable: true, defaultVal: null,
            onChange: v => { if (v === null) delete rule[k]; else rule[k] = v; },
          }).el);
        }
        list2.append(card);
      }
    }
    const add2 = el('div', 'iga-add-bar');
    const sel2 = makeSelect(nodeOpts);
    const btn2 = el('button', 'iga-btn primary', '+ 新增版面覆寫');
    btn2.type = 'button';
    btn2.onclick = () => { if (sel2.value) { remL.delete(sel2.value); draftLayout[sel2.value] = draftLayout[sel2.value] || {}; drawL(); } };
    add2.append(sel2, btn2);
    sec2.append(add2, list2);
    drawL();
    root.append(sec2);

    // skillSlots
    const sec3 = makeSection('技能槽對應 (skillSlots)');
    const list3 = el('div', 'iga-grid-2');
    function drawS() {
      list3.replaceChildren();
      for (const nid of Object.keys(draftSlots)) {
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', nid));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftSlots[nid]; remS.add(nid); drawS(); };
        head.append(del);
        card.append(head);
        const sSel = makeSelect(skillOpts, draftSlots[nid]);
        sSel.onchange = () => { draftSlots[nid] = sSel.value; };
        card.append(sSel);
        list3.append(card);
      }
    }
    const add3 = el('div', 'iga-add-bar');
    const sel3 = makeSelect(nodeOpts);
    const btn3 = el('button', 'iga-btn primary', '+ 新增技能槽覆寫');
    btn3.type = 'button';
    btn3.onclick = () => { if (sel3.value) { remS.delete(sel3.value); draftSlots[sel3.value] = skillOpts[0] ? skillOpts[0].value : ''; drawS(); } };
    add3.append(sel3, btn3);
    sec3.append(add3, list3);
    drawS();
    root.append(sec3);

    return () => {
      const oT = clone(draftTalents); for (const k of remT) oT[k] = null;
      const oL = clone(draftLayout); for (const k of remL) oL[k] = null;
      const oS = clone(draftSlots); for (const k of remS) oS[k] = null;
      return { talents: oT, treeLayout: oL, skillSlots: oS };
    };
  }

  function renderSkillsTab(root) {
    const draft = clone(state.settings.skillLibrary || {});
    const removed = new Set();
    const skillOpts = Object.keys(catalogs.skills).map(k => ({ value: k, label: `${catalogs.skills[k].name || k} (${k})` }));

    const sec = makeSection('技能庫數值覆寫 (skillLibrary)', '選擇技能後以滑桿微調冷卻、詠唱、傷害倍率、範圍或間隔。');
    const list = el('div', '');
    function draw() {
      list.replaceChildren();
      for (const sid of Object.keys(draft)) {
        const rule = draft[sid] || {};
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `${(catalogs.skills[sid] && catalogs.skills[sid].name) || sid} (${sid})`));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draft[sid]; removed.add(sid); draw(); };
        head.append(del);
        card.append(head);

        card.append(makeTextField({
          label: '技能名稱 (name)', value: rule.name || '', maxLength: 80, placeholder: '留空維持預設名稱', defaultVal: '',
          onChange: v => { if (!v) delete rule.name; else rule.name = v; },
        }).el);

        const grid = el('div', 'iga-grid-3');
        const specs = [
          ['cooldown', '冷卻 (秒)', 0.05, 600, 0.05],
          ['castTime', '詠唱 (秒)', 0, 60, 0.05],
          ['damage', '傷害倍率', 0, 100, 0.1],
          ['passivePower', '被動威力', 0, 100, 0.1],
          ['radius', '範圍 (px)', 10, 2000, 10],
          ['interval', '觸發間隔 (秒)', 0.05, 30, 0.05],
        ];
        for (const [k, lbl, lo, hi, st] of specs) {
          grid.append(makeSliderField({
            label: lbl, value: rule[k] != null ? rule[k] : null,
            min: lo, max: hi, step: st, nullable: true, defaultVal: null,
            onChange: v => { if (v === null) delete rule[k]; else rule[k] = v; },
          }).el);
        }
        card.append(grid);
        list.append(card);
      }
    }
    const add = el('div', 'iga-add-bar');
    const sel = makeSelect(skillOpts);
    const btn = el('button', 'iga-btn primary', '+ 新增技能覆寫');
    btn.type = 'button';
    btn.onclick = () => { if (sel.value) { removed.delete(sel.value); draft[sel.value] = draft[sel.value] || {}; draw(); } };
    add.append(sel, btn);
    sec.append(add, list);
    draw();
    root.append(sec);

    return () => {
      const out = clone(draft);
      for (const k of removed) out[k] = null;
      return { skillLibrary: out };
    };
  }

  function renderRewardsTab(root) {
    const draft = clone(state.settings.rewardRules || {});
    const removedScopes = new Set();
    const scopeOpts = [{ value: '*', label: '* (全關卡)' }].concat(catalogs.stages.map(s => ({ value: s, label: s })));
    const rewardKeys = Object.keys(catalogs.rewards);

    const sec = makeSection('副本獎勵與寶箱規則 (rewardRules)', '選擇套用範圍（全關卡或單一關卡）與獎勵項目，使用滑桿調整數值。');
    const list = el('div', '');
    function draw() {
      list.replaceChildren();
      for (const scope of Object.keys(draft)) {
        const entries = draft[scope] || {};
        for (const rkey of Object.keys(entries)) {
          const fields = entries[rkey] || {};
          const meta = (catalogs.rewards[rkey] && catalogs.rewards[rkey].fields) || {};
          const card = el('div', 'iga-row-card');
          card.style.marginBottom = '8px';
          const head = el('div', 'iga-row-head');
          head.append(el('span', 'iga-row-title', `[${scope}] ${rkey}`));
          const del = el('button', 'iga-btn sm danger', '移除');
          del.type = 'button';
          del.onclick = () => {
            delete entries[rkey];
            if (!Object.keys(entries).length) { delete draft[scope]; removedScopes.add(scope); }
            draw();
          };
          head.append(del);
          card.append(head);

          const grid = el('div', 'iga-grid-3');
          const fnames = Object.keys(meta).length ? Object.keys(meta) : Object.keys(fields);
          for (const fname of fnames) {
            const fspec = meta[fname] || { min: 0, max: 1000, integer: false };
            grid.append(makeSliderField({
              label: fname,
              value: fields[fname] != null ? fields[fname] : null,
              min: fspec.min,
              max: fspec.max,
              step: fspec.integer ? 1 : 0.1,
              integer: Boolean(fspec.integer),
              nullable: true,
              defaultVal: null,
              onChange: v => { if (v === null) delete fields[fname]; else fields[fname] = v; },
            }).el);
          }
          card.append(grid);
          list.append(card);
        }
      }
    }
    const add = el('div', 'iga-add-bar');
    const sSel = makeSelect(scopeOpts);
    const rSel = makeSelect(rewardKeys.map(k => ({ value: k, label: k })));
    const btn = el('button', 'iga-btn primary', '+ 新增獎勵規則');
    btn.type = 'button';
    btn.onclick = () => {
      const sc = sSel.value, rk = rSel.value;
      if (!sc || !rk) return;
      removedScopes.delete(sc);
      draft[sc] = draft[sc] || {};
      draft[sc][rk] = draft[sc][rk] || {};
      draw();
    };
    add.append(sSel, rSel, btn);
    sec.append(add, list);
    draw();
    root.append(sec);

    return () => {
      const out = clone(draft);
      for (const sc of removedScopes) if (!(sc in out)) out[sc] = null;
      return { rewardRules: out };
    };
  }

  function renderDropsTab(root) {
    const s = state.settings;
    const draftDrops = clone(s.drops || {});
    const draftCards = clone(s.cardRates || {});
    const draftEquip = clone(s.equipmentRates || {});
    const remD = new Set(), remC = new Set(), remE = new Set();

    const itemOpts = Object.keys(catalogs.items).map(id => ({ value: id, label: `${(catalogs.items[id] && catalogs.items[id].name) || id} (${id})` }));
    const cardOpts = catalogs.cardIds.map(id => ({ value: id, label: `${(catalogs.cards[id] && catalogs.cards[id].name) || 'Card'} (${id})` }));
    const srcOpts = [{ value: '@run', label: '@run (通關)' }].concat(catalogs.monsters.map(m => ({ value: m, label: m })));

    // drops
    const sec1 = makeSection('裝備掉落機率 (drops)');
    const list1 = el('div', 'iga-grid-2');
    function drawD() {
      list1.replaceChildren();
      for (const iid of Object.keys(draftDrops)) {
        const rule = draftDrops[iid];
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `${(catalogs.items[iid] && catalogs.items[iid].name) || iid} (${iid})`));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftDrops[iid]; remD.add(iid); drawD(); };
        head.append(del);
        card.append(head);
        card.append(makeChoiceField({
          label: '觸發時機 (scope)', value: rule.scope || 'run', defaultVal: 'run',
          options: [{ value: 'run', label: '通關 (run)' }, { value: 'kill', label: '擊殺 (kill)' }],
          onChange: v => { rule.scope = v; },
        }).el);
        card.append(makeSliderField({
          label: '掉落機率 (%)', value: rule.rate ?? 1, min: 0, max: 100, step: 0.1, defaultVal: 1,
          onChange: v => { rule.rate = v; },
        }).el);
        card.append(makeChoiceField({
          label: '指定品級 (quality)', value: rule.quality ?? null, defaultVal: null,
          options: [{ value: null, label: '預設' }].concat(QUALITY_LABELS.map((l, idx) => ({ value: idx, label: l }))),
          onChange: v => { if (v === null) delete rule.quality; else rule.quality = v; },
        }).el);
        list1.append(card);
      }
    }
    const add1 = el('div', 'iga-add-bar');
    const sel1 = makeSelect(itemOpts);
    const btn1 = el('button', 'iga-btn primary', '+ 新增裝備掉落');
    btn1.type = 'button';
    btn1.onclick = () => { if (sel1.value) { remD.delete(sel1.value); draftDrops[sel1.value] = draftDrops[sel1.value] || { scope: 'run', rate: 5 }; drawD(); } };
    add1.append(sel1, btn1);
    sec1.append(add1, list1);
    drawD();
    root.append(sec1);

    // cardRates
    const sec2 = makeSection('卡片掉落機率 (cardRates)');
    const list2 = el('div', 'iga-grid-2');
    function drawC() {
      list2.replaceChildren();
      for (const cid of Object.keys(draftCards)) {
        const rule = draftCards[cid];
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `卡片 ${cid}`));
        const del = el('button', 'iga-btn sm danger', '移除');
        del.type = 'button';
        del.onclick = () => { delete draftCards[cid]; remC.add(cid); drawC(); };
        head.append(del);
        card.append(head);
        card.append(makeChoiceField({
          label: '觸發時機 (scope)', value: rule.scope || 'kill', defaultVal: 'kill',
          options: [{ value: 'run', label: '通關 (run)' }, { value: 'kill', label: '擊殺 (kill)' }],
          onChange: v => { rule.scope = v; },
        }).el);
        card.append(makeSliderField({
          label: '掉落機率 (%)', value: rule.rate ?? 1, min: 0, max: 100, step: 0.1, defaultVal: 1,
          onChange: v => { rule.rate = v; },
        }).el);
        list2.append(card);
      }
    }
    const add2 = el('div', 'iga-add-bar');
    const sel2 = makeSelect(cardOpts);
    const btn2 = el('button', 'iga-btn primary', '+ 新增卡片掉落');
    btn2.type = 'button';
    btn2.onclick = () => { if (sel2.value) { remC.delete(sel2.value); draftCards[sel2.value] = draftCards[sel2.value] || { scope: 'kill', rate: 1 }; drawC(); } };
    add2.append(sel2, btn2);
    sec2.append(add2, list2);
    drawC();
    root.append(sec2);

    // equipmentRates
    const sec3 = makeSection('裝備細項掉落 (equipmentRates)', '針對特定裝備與來源怪物設定各品級掉落率（0–100%）。');
    const list3 = el('div', '');
    function drawE() {
      list3.replaceChildren();
      for (const iid of Object.keys(draftEquip)) {
        const sources = draftEquip[iid] || {};
        for (const src of Object.keys(sources)) {
          const grades = sources[src] || {};
          const card = el('div', 'iga-row-card');
          card.style.marginBottom = '8px';
          const head = el('div', 'iga-row-head');
          head.append(el('span', 'iga-row-title', `裝備 ${iid} ← ${src}`));
          const del = el('button', 'iga-btn sm danger', '移除');
          del.type = 'button';
          del.onclick = () => {
            delete sources[src];
            if (!Object.keys(sources).length) { delete draftEquip[iid]; remE.add(iid); }
            drawE();
          };
          head.append(del);
          card.append(head);
          const grid = el('div', 'iga-grid-3');
          for (let g = 0; g < 6; g++) {
            const gk = String(g);
            grid.append(makeSliderField({
              label: QUALITY_LABELS[g] + ' (%)', value: grades[gk] != null ? grades[gk] : null,
              min: 0, max: 100, step: 0.1, nullable: true, defaultVal: null,
              onChange: v => { if (v === null) delete grades[gk]; else grades[gk] = v; },
            }).el);
          }
          card.append(grid);
          list3.append(card);
        }
      }
    }
    const add3 = el('div', 'iga-add-bar');
    const eItemSel = makeSelect(itemOpts);
    const eSrcSel = makeSelect(srcOpts);
    const btn3 = el('button', 'iga-btn primary', '+ 新增細項掉落');
    btn3.type = 'button';
    btn3.onclick = () => {
      if (!eItemSel.value || !eSrcSel.value) return;
      remE.delete(eItemSel.value);
      draftEquip[eItemSel.value] = draftEquip[eItemSel.value] || {};
      draftEquip[eItemSel.value][eSrcSel.value] = draftEquip[eItemSel.value][eSrcSel.value] || {};
      drawE();
    };
    add3.append(eItemSel, eSrcSel, btn3);
    sec3.append(add3, list3);
    drawE();
    root.append(sec3);

    return () => {
      const oD = clone(draftDrops); for (const k of remD) oD[k] = null;
      const oC = clone(draftCards); for (const k of remC) oC[k] = null;
      const oE = clone(draftEquip); for (const k of remE) oE[k] = null;
      return { drops: oD, cardRates: oC, equipmentRates: oE };
    };
  }

  function renderItemsTab(root) {
    const s = state.settings;
    const draftGear = clone(s.gearLibrary || {});
    const draftCard = clone(s.cardLibrary || {});
    const remG = new Set(), remC = new Set();

    const gearOpts = Object.keys(catalogs.items).map(id => ({ value: id, label: `${(catalogs.items[id] && catalogs.items[id].name) || id} (${id})` }));
    const cardOpts = Object.keys(catalogs.cards).map(id => ({ value: id, label: `${(catalogs.cards[id] && catalogs.cards[id].name) || id} (${id})` }));

    const sec1 = makeSection('裝備目錄覆寫 (gearLibrary)', '進階自訂（如上傳 PNG 圖示或自訂詞綴池）請使用 /config 備用後台。');
    const list1 = el('div', '');
    function drawG() {
      list1.replaceChildren();
      for (const id of Object.keys(draftGear)) {
        const rule = draftGear[id] || {};
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `裝備 ${id}`));
        const del = el('button', 'iga-btn sm danger', '移除覆寫');
        del.type = 'button';
        del.onclick = () => { delete draftGear[id]; remG.add(id); drawG(); };
        head.append(del);
        card.append(head);
        card.append(makeTextField({
          label: '名稱 (name)', value: rule.name || '', maxLength: 80, defaultVal: '',
          onChange: v => { if (!v) delete rule.name; else rule.name = v; },
        }).el);
        card.append(makeToggleField({
          label: '停用此裝備 (disabled)', value: Boolean(rule.disabled), defaultVal: false,
          onLabel: '已停用', offLabel: '正常啟用',
          onChange: v => { rule.disabled = v; },
        }).el);
        card.append(makeChoiceField({
          label: '階級 (tier)', value: rule.tier ?? null, defaultVal: null,
          options: [{ value: null, label: '預設' }, { value: 1, label: 'T1' }, { value: 2, label: 'T2' }, { value: 3, label: 'T3' }],
          onChange: v => { if (v === null) delete rule.tier; else rule.tier = v; },
        }).el);
        const grid = el('div', 'iga-grid-3');
        rule.base = rule.base || {};
        for (const stat of ['atk', 'matk', 'def']) {
          grid.append(makeSliderField({
            label: `基礎 ${stat.toUpperCase()}`, value: rule.base[stat] != null ? rule.base[stat] : null,
            min: 0, max: 5000, step: 1, integer: true, nullable: true, defaultVal: null,
            onChange: v => { if (v === null) delete rule.base[stat]; else rule.base[stat] = v; },
          }).el);
        }
        card.append(grid);
        list1.append(card);
      }
    }
    const add1 = el('div', 'iga-add-bar');
    const sel1 = makeSelect(gearOpts);
    const btn1 = el('button', 'iga-btn primary', '+ 編輯既有裝備');
    btn1.type = 'button';
    btn1.onclick = () => { if (sel1.value) { remG.delete(sel1.value); draftGear[sel1.value] = draftGear[sel1.value] || {}; drawG(); } };
    add1.append(sel1, btn1);
    sec1.append(add1, list1);
    drawG();
    root.append(sec1);

    const sec2 = makeSection('卡片目錄覆寫 (cardLibrary)');
    const list2 = el('div', '');
    function drawC() {
      list2.replaceChildren();
      for (const id of Object.keys(draftCard)) {
        const rule = draftCard[id] || {};
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `卡片 ${id}`));
        const del = el('button', 'iga-btn sm danger', '移除覆寫');
        del.type = 'button';
        del.onclick = () => { delete draftCard[id]; remC.add(id); drawC(); };
        head.append(del);
        card.append(head);
        card.append(makeTextField({
          label: '名稱 (name)', value: rule.name || '', maxLength: 80, defaultVal: '',
          onChange: v => { if (!v) delete rule.name; else rule.name = v; },
        }).el);
        card.append(makeToggleField({
          label: '停用此卡片 (disabled)', value: Boolean(rule.disabled), defaultVal: false,
          onLabel: '已停用', offLabel: '正常啟用',
          onChange: v => { rule.disabled = v; },
        }).el);
        card.append(makeChoiceField({
          label: '階級 (tier)', value: rule.tier ?? null, defaultVal: null,
          options: [{ value: null, label: '預設' }, { value: 1, label: 'T1' }, { value: 2, label: 'T2' }, { value: 3, label: 'T3' }],
          onChange: v => { if (v === null) delete rule.tier; else rule.tier = v; },
        }).el);
        list2.append(card);
      }
    }
    const add2 = el('div', 'iga-add-bar');
    const sel2 = makeSelect(cardOpts);
    const btn2 = el('button', 'iga-btn primary', '+ 編輯既有卡片');
    btn2.type = 'button';
    btn2.onclick = () => { if (sel2.value) { remC.delete(sel2.value); draftCard[sel2.value] = draftCard[sel2.value] || {}; drawC(); } };
    add2.append(sel2, btn2);
    sec2.append(add2, list2);
    drawC();
    root.append(sec2);

    return () => {
      const oG = clone(draftGear);
      for (const id of Object.keys(oG)) {
        if (oG[id] && oG[id].base && !Object.keys(oG[id].base).length) delete oG[id].base;
      }
      for (const k of remG) oG[k] = null;
      const oC = clone(draftCard); for (const k of remC) oC[k] = null;
      return { gearLibrary: oG, cardLibrary: oC };
    };
  }

  function renderCreaturesTab(root) {
    const s = state.settings;
    const draftMobs = clone(s.monsterLibrary || {});
    const draftPets = clone(s.petLibrary || {});
    const remM = new Set(), remP = new Set();

    const mobOpts = Object.keys(catalogs.monsterMeta).map(id => ({ value: id, label: `${(catalogs.monsterMeta[id] && catalogs.monsterMeta[id].name) || id} (${id})` }));
    const petOpts = Object.keys(catalogs.pets).map(id => ({ value: id, label: `${(catalogs.pets[id] && catalogs.pets[id].name) || id} (${id})` }));

    const sec1 = makeSection('怪物目錄覆寫 (monsterLibrary)');
    const list1 = el('div', '');
    function drawM() {
      list1.replaceChildren();
      for (const id of Object.keys(draftMobs)) {
        const rule = draftMobs[id] || {};
        const card = el('div', 'iga-row-card');
        card.style.marginBottom = '8px';
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `怪物 ${id}`));
        const del = el('button', 'iga-btn sm danger', '移除覆寫');
        del.type = 'button';
        del.onclick = () => { delete draftMobs[id]; remM.add(id); drawM(); };
        head.append(del);
        card.append(head);
        card.append(makeTextField({
          label: '名稱 (name)', value: rule.name || '', maxLength: 80, defaultVal: '',
          onChange: v => { if (!v) delete rule.name; else rule.name = v; },
        }).el);
        card.append(makeToggleField({
          label: '停用 (disabled)', value: Boolean(rule.disabled), defaultVal: false,
          onLabel: '已停用', offLabel: '正常啟用',
          onChange: v => { rule.disabled = v; },
        }).el);
        const grid = el('div', 'iga-grid-3');
        rule.stats = rule.stats || {};
        for (const [sk, lbl, lo, hi] of [['level', '等級', 1, 200], ['hp', '血量', 1, 500000], ['atk', '攻擊', 0, 50000], ['def', '防禦', 0, 5000]]) {
          grid.append(makeSliderField({
            label: lbl, value: rule.stats[sk] != null ? rule.stats[sk] : null,
            min: lo, max: hi, step: 1, integer: true, nullable: true, defaultVal: null,
            onChange: v => { if (v === null) delete rule.stats[sk]; else rule.stats[sk] = v; },
          }).el);
        }
        card.append(grid);
        list1.append(card);
      }
    }
    const add1 = el('div', 'iga-add-bar');
    const sel1 = makeSelect(mobOpts);
    const btn1 = el('button', 'iga-btn primary', '+ 編輯既有怪物');
    btn1.type = 'button';
    btn1.onclick = () => { if (sel1.value) { remM.delete(sel1.value); draftMobs[sel1.value] = draftMobs[sel1.value] || {}; drawM(); } };
    add1.append(sel1, btn1);
    sec1.append(add1, list1);
    drawM();
    root.append(sec1);

    const sec2 = makeSection('寵物目錄覆寫 (petLibrary)');
    const list2 = el('div', 'iga-grid-2');
    function drawP() {
      list2.replaceChildren();
      for (const id of Object.keys(draftPets)) {
        const rule = draftPets[id] || {};
        const card = el('div', 'iga-row-card');
        const head = el('div', 'iga-row-head');
        head.append(el('span', 'iga-row-title', `寵物 ${id}`));
        const del = el('button', 'iga-btn sm danger', '移除覆寫');
        del.type = 'button';
        del.onclick = () => { delete draftPets[id]; remP.add(id); drawP(); };
        head.append(del);
        card.append(head);
        card.append(makeTextField({
          label: '名稱 (name)', value: rule.name || '', maxLength: 80, defaultVal: '',
          onChange: v => { if (!v) delete rule.name; else rule.name = v; },
        }).el);
        card.append(makeToggleField({
          label: '停用 (disabled)', value: Boolean(rule.disabled), defaultVal: false,
          onLabel: '已停用', offLabel: '正常啟用',
          onChange: v => { rule.disabled = v; },
        }).el);
        list2.append(card);
      }
    }
    const add2 = el('div', 'iga-add-bar');
    const sel2 = makeSelect(petOpts);
    const btn2 = el('button', 'iga-btn primary', '+ 編輯既有寵物');
    btn2.type = 'button';
    btn2.onclick = () => { if (sel2.value) { remP.delete(sel2.value); draftPets[sel2.value] = draftPets[sel2.value] || {}; drawP(); } };
    add2.append(sel2, btn2);
    sec2.append(add2, list2);
    drawP();
    root.append(sec2);

    return () => {
      const oM = clone(draftMobs);
      for (const id of Object.keys(oM)) {
        if (oM[id] && oM[id].stats && !Object.keys(oM[id].stats).length) delete oM[id].stats;
      }
      for (const k of remM) oM[k] = null;
      const oP = clone(draftPets); for (const k of remP) oP[k] = null;
      return { monsterLibrary: oM, petLibrary: oP };
    };
  }

  function renderEconomyTab(root) {
    const draft = clone(state.settings.economyRules || {});

    const sec1 = makeSection('商店與重設費用 (economyRules)');
    const g1 = el('div', 'iga-grid-2');
    const intSpecs = [
      ['weaponPrice', '武器價格'],
      ['specResetCost', '流派重設費用'],
      ['towerResetCost', '無盡之塔重設費用'],
      ['petAccCost', '寵物飾品費用'],
      ['jewelCraftKafra', '寶石合成卡普拉幣'],
      ['jewelCraftDust', '寶石合成星塵'],
    ];
    for (const [k, lbl] of intSpecs) {
      g1.append(makeSliderField({
        label: lbl, value: draft[k] != null ? draft[k] : null,
        min: 0, max: 1000000, step: 100, integer: true, nullable: true, defaultVal: null,
        onChange: v => { if (v === null) draft[k] = null; else draft[k] = v; },
      }).el);
    }
    sec1.append(g1);
    root.append(sec1);

    const sec2 = makeSection('基礎掉落率', '卡片同寵物蛋嘅基礎掉落機率。下面四個數值係百分比（5 = 每 100 次擊殺大約跌 5 次）。上面嘅倍率會將打怪自然掉落（卡片、寵物蛋、裝備）一齊乘大；第 7 頁逐件設定嘅機率唔受倍率影響。');
    const tagRow = el('div', 'iga-tags');
    const multBadge = el('span', 'iga-badge', '掉寶率 ×1.0');
    const effText = el('span', 'iga-field-meta', '');
    tagRow.append(multBadge, effText);
    sec2.append(tagRow);
    function fmtPct(x){ return String(Math.round(x * 10) / 10); }
    function updateDropTag(){
      const mult = draft.dropRateMult != null ? draft.dropRateMult : 1;
      multBadge.textContent = `掉寶率 ×${fmtPct(mult)}`;
      multBadge.classList.toggle('online', mult > 1);
      const parts = [['cardMobRate', '小怪卡片'], ['cardBossRate', '王怪卡片'], ['eggMobRate', '小怪寵物蛋'], ['eggBossRate', '王怪寵物蛋']].map(([k, lbl]) => {
        const base = draft[k];
        if (base == null) return `${lbl} 預設`;
        return `${lbl} ${fmtPct(Math.min(100, base * 100 * mult))}%`;
      });
      effText.textContent = `實際：${parts.join(' · ')}`;
    }
    sec2.append(makeSliderField({
      label: '掉寶率倍率', value: draft.dropRateMult != null ? draft.dropRateMult : 1,
      min: 1, max: 5, step: 0.1, defaultVal: 1,
      onChange: v => { draft.dropRateMult = v; updateDropTag(); },
    }).el);
    const g2 = el('div', 'iga-grid-2');
    for (const [k, lbl] of [['cardMobRate', '小怪卡片率'], ['cardBossRate', '王怪卡片率'], ['eggMobRate', '小怪寵物蛋率'], ['eggBossRate', '王怪寵物蛋率']]) {
      g2.append(makeSliderField({
        label: lbl + ' (%)', value: draft[k] != null ? Math.round(draft[k] * 1000) / 10 : null,
        min: 0, max: 100, step: 0.1, nullable: true, defaultVal: null,
        onChange: v => { if (v === null) draft[k] = null; else draft[k] = v / 100; updateDropTag(); },
      }).el);
    }
    sec2.append(g2);
    updateDropTag();
    root.append(sec2);

    const sec3 = makeSection('礦石價格 (orePrices)');
    const g3 = el('div', 'iga-grid-2');
    const ores = clone(draft.orePrices || {});
    for (const ok of Object.keys(ORE_LABELS)) {
      g3.append(makeSliderField({
        label: ORE_LABELS[ok], value: ores[ok] != null ? ores[ok] : null,
        min: 0, max: 1000000, step: 100, integer: true, nullable: true, defaultVal: null,
        onChange: v => { if (v === null) delete ores[ok]; else ores[ok] = v; },
      }).el);
    }
    sec3.append(g3);
    root.append(sec3);

    if (Array.isArray(state.auditRecent) && state.auditRecent.length) {
      const secA = makeSection('最近設定變更紀錄');
      const wrap = el('div', 'iga-table-wrap');
      const tbl = el('table', 'iga-table');
      tbl.innerHTML = '<thead><tr><th>Rev</th><th>時間</th><th>IP</th><th>變更鍵</th><th>備註</th></tr></thead><tbody></tbody>';
      const tb = tbl.querySelector('tbody');
      for (const r of state.auditRecent) {
        const tr = document.createElement('tr');
        for (const val of [r.revision, r.changed_at, r.ip, (r.changed_keys || []).join(', '), r.note || '']) {
          const td = document.createElement('td');
          td.textContent = val == null ? '' : String(val);
          tr.append(td);
        }
        tb.append(tr);
      }
      wrap.append(tbl);
      secA.append(wrap);
      root.append(secA);
    }

    return () => {
      const out = clone(draft);
      if (Object.keys(ores).length) out.orePrices = ores;
      else if (state.settings.economyRules && state.settings.economyRules.orePrices) out.orePrices = null;
      return { economyRules: out };
    };
  }

  // ---- Debug Controller Tab ----

  async function ensureDebugLoaded() {
    if (!debugState.meta) debugState.meta = await api('debug/meta');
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
    renderActiveTab();
  }

  function renderDebugTab(root) {
    if (!debugState.meta) {
      root.append(el('p', 'iga-hint', '載入角色除錯控制器中…'));
      ensureDebugLoaded()
        .then(() => { if (activeTab === 'debug') renderActiveTab(); })
        .catch(err => handleApiError(err, '載入除錯控制器失敗'));
      return null;
    }
    if (!debugState.meta.enabled) {
      root.append(el('p', 'iga-error', '此伺服器的角色除錯控制器已停用（COFFEE_DEBUG_CONTROLLER=0）。'));
      return null;
    }

    // Account search
    const secAcc = makeSection('選擇帳號與角色');
    const searchForm = document.createElement('form');
    searchForm.className = 'iga-add-bar';
    const qInput = document.createElement('input');
    qInput.className = 'iga-input';
    qInput.placeholder = '搜尋帳號或角色名稱（留空顯示最近 25 筆）';
    qInput.value = debugState.query;
    const qBtn = el('button', 'iga-btn primary', '搜尋');
    qBtn.type = 'submit';
    searchForm.onsubmit = async e => {
      e.preventDefault();
      debugState.query = qInput.value.trim();
      try {
        const res = await api('debug/accounts?q=' + encodeURIComponent(debugState.query));
        debugState.accounts = res.rows || [];
        renderActiveTab();
      } catch (err) {
        handleApiError(err, '搜尋失敗');
      }
    };
    searchForm.append(qInput, qBtn);
    secAcc.append(searchForm);

    const wrap = el('div', 'iga-table-wrap');
    const tbl = el('table', 'iga-table');
    tbl.innerHTML = '<thead><tr><th>ID</th><th>帳號</th><th>狀態</th><th>角色</th><th>操作</th></tr></thead><tbody></tbody>';
    const tb = tbl.querySelector('tbody');
    for (const a of debugState.accounts) {
      const tr = document.createElement('tr');
      const tdId = el('td', '', String(a.id));
      const tdName = el('td', '', a.name);
      const tdSt = document.createElement('td');
      tdSt.append(el('span', 'iga-badge' + (a.online ? ' online' : ''), a.online ? '在線' : '離線'));
      const summary = (a.characters || []).map(c => `${c.name || c.id} (${c.job} Lv.${c.level})`).join('、') || '無角色';
      const tdCh = el('td', '', summary);
      const tdAct = document.createElement('td');
      const vBtn = el('button', 'iga-btn sm primary', '編輯');
      vBtn.type = 'button';
      vBtn.onclick = () => selectDebugAccount(a.id).catch(err => handleApiError(err, '載入帳號失敗'));
      tdAct.append(vBtn);
      tr.append(tdId, tdName, tdSt, tdCh, tdAct);
      tb.append(tr);
    }
    wrap.append(tbl);
    secAcc.append(wrap);
    root.append(secAcc);

    let collector = null;
    if (debugState.selectedAccount) {
      const acc = debugState.selectedAccount;
      const secEdit = makeSection(`編輯角色 — ${acc.name} (#${acc.id}, rev ${acc.rev})`);
      if (!acc.characters.length) {
        secEdit.append(el('p', 'iga-hint', '此帳號尚無角色。'));
      } else {
        const pills = el('div', 'iga-choices');
        for (const c of acc.characters) {
          const p = el('button', 'iga-choice-btn' + (c.id === debugState.selectedCharId ? ' active' : ''), `${c.name || c.id} (${c.job} Lv.${c.level})`);
          p.type = 'button';
          p.onclick = () => { debugState.selectedCharId = c.id; renderActiveTab(); };
          pills.append(p);
        }
        secEdit.append(pills);

        const ch = acc.characters.find(c => c.id === debugState.selectedCharId) || acc.characters[0];
        const draft = {
          job: ch.job,
          spec: ch.spec ?? null,
          level: ch.level ?? 1,
          jobLevel: ch.jobLevel ?? 1,
          exp: ch.exp ?? 0,
          jobExp: ch.jobExp ?? 0,
          stats: Object.assign({ str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, ch.stats || {}),
          clearTalents: false,
          note: '',
        };

        const clearToggle = makeToggleField({
          label: `清空天賦 (目前節點數：${ch.talentsCount ?? 0}；切換職業/流派時自動開啟)`,
          value: false,
          defaultVal: false,
          onLabel: '套用時清空',
          offLabel: '保留天賦',
          onChange: v => { draft.clearTalents = v; },
        });

        const jobField = el('div', 'iga-field');
        jobField.append(el('span', 'iga-field-label', '職業 (job)'));
        const currentRank = debugState.meta.jobs.find(j => j.id === draft.job)?.rank;
        const editableJobs = debugState.meta.jobs.filter(j => j.id === ch.job || (currentRank !== 4 && j.rank !== 4));
        const jobSel = makeSelect(editableJobs.map(j => ({ value: j.id, label: `${j.name} (${j.id})` })), draft.job);
        jobSel.onchange = () => {
          draft.job = jobSel.value;
          renderLevels();
          if (draft.job !== ch.job) { draft.clearTalents = true; clearToggle.setValue(true); }
        };
        jobField.append(jobSel);
        secEdit.append(jobField);

        secEdit.append(makeChoiceField({
          label: '流派 (spec)',
          value: draft.spec,
          defaultVal: null,
          options: [{ value: null, label: '未選擇' }, { value: 0, label: '流派 0' }, { value: 1, label: '流派 1' }, { value: 2, label: '流派 2' }],
          onChange: v => {
            draft.spec = v;
            if (draft.spec !== (ch.spec ?? null)) { draft.clearTalents = true; clearToggle.setValue(true); }
          },
        }).el);

        const gLv = el('div', 'iga-grid-2');
        function renderLevels() {
          const job = editableJobs.find(j => j.id === draft.job);
          const min = job.rank === 4 ? 99 : 1;
          gLv.replaceChildren(makeSliderField({
            label: '等級 (Base)', value: draft.level, min, max: job.baseLevelCap, step: 1, integer: true, defaultVal: min,
            onChange: v => { draft.level = v; },
          }).el, makeSliderField({
            label: '職業等級 (Job)', value: draft.jobLevel, min: 1, max: job.jobLevelCap, step: 1, integer: true, defaultVal: 1,
            onChange: v => { draft.jobLevel = v; },
          }).el);
        }
        renderLevels();
        secEdit.append(gLv);
        const gExp = el('div', 'iga-grid-2');
        gExp.append(makeSliderField({
          label: '經驗 (exp)', value: draft.exp, min: 0, max: 1000000000, step: 1, integer: true, defaultVal: 0,
          onChange: v => { draft.exp = v; },
        }).el);
        gExp.append(makeSliderField({
          label: '職業經驗 (jobExp)', value: draft.jobExp, min: 0, max: 1000000000, step: 1, integer: true, defaultVal: 0,
          onChange: v => { draft.jobExp = v; },
        }).el);
        secEdit.append(gExp);

        const gStats = el('div', 'iga-grid-3');
        for (const sk of debugState.meta.statKeys) {
          gStats.append(makeSliderField({
            label: sk.toUpperCase(), value: draft.stats[sk] ?? 1, min: 1, max: 99, step: 1, integer: true, defaultVal: 1,
            onChange: v => { draft.stats[sk] = v; },
          }).el);
        }
        secEdit.append(gStats);
        secEdit.append(clearToggle.el);
        secEdit.append(makeTextField({
          label: '變更備註 (選填)', value: '', maxLength: 200, placeholder: '例如：測試巫師技能傷害', defaultVal: '',
          onChange: v => { draft.note = v; },
        }).el);

        collector = async () => {
          const res = await api('debug/character', {
            method: 'POST',
            body: JSON.stringify({
              accountId: acc.id,
              rev: acc.rev,
              characterId: ch.id,
              changes: {
                job: draft.job,
                spec: draft.spec,
                level: draft.level,
                jobLevel: draft.jobLevel,
                exp: draft.exp,
                jobExp: draft.jobExp,
                stats: draft.stats,
                clearTalents: draft.clearTalents,
              },
              note: draft.note.trim(),
            }),
          });
          acc.rev = res.rev;
          const idx = acc.characters.findIndex(x => x.id === ch.id);
          if (idx >= 0) acc.characters[idx] = res.character;
          const audRes = await api('debug/audit');
          debugState.audit = audRes.rows || [];
          renderActiveTab();
          setStatus(`已更新角色 ${ch.name || ch.id}（rev ${res.rev}）；若在線請重新整理頁面。`, 'ok');
        };
      }
      root.append(secEdit);
    }

    if (debugState.audit.length) {
      const secAud = makeSection('最近角色除錯紀錄');
      const aw = el('div', 'iga-table-wrap');
      const at = el('table', 'iga-table');
      at.innerHTML = '<thead><tr><th>時間</th><th>帳號</th><th>角色</th><th>狀態</th><th>備註</th></tr></thead><tbody></tbody>';
      const ab = at.querySelector('tbody');
      for (const r of debugState.audit) {
        const tr = document.createElement('tr');
        const after = r.after_state || {};
        const sum = `${after.job || '?'} spec=${after.spec ?? 'null'} Lv.${after.level ?? '?'}/${after.jobLevel ?? '?'}`;
        for (const v of [r.changed_at, `${r.account_name || '?'} (#${r.account_id})`, r.character_id, sum, r.note || '']) {
          tr.append(el('td', '', v == null ? '' : String(v)));
        }
        ab.append(tr);
      }
      aw.append(at);
      secAud.append(aw);
      root.append(secAud);
    }

    return collector;
  }

  // ---- Core Panel Lifecycle ----

  function renderTabs() {
    tabsEl.replaceChildren();
    for (const t of TABS) {
      const b = el('button', 'iga-tab' + (t.isDebug ? ' debug-tab' : '') + (t.id === activeTab ? ' active' : ''), t.label);
      b.type = 'button';
      b.onclick = () => { activeTab = t.id; renderTabs(); renderActiveTab(); };
      tabsEl.append(b);
    }
  }

  function renderActiveTab() {
    bodyEl.replaceChildren();
    currentCollector = null;
    const tab = TABS.find(t => t.id === activeTab);
    if (!tab) return;

    resetBtn.hidden = Boolean(tab.isDebug);
    applyBtn.textContent = tab.isDebug ? '套用角色變更' : '套用此分頁設定';

    if (tab.id === 'debug') {
      currentCollector = renderDebugTab(bodyEl);
      applyBtn.disabled = !currentCollector;
      return;
    }

    applyBtn.disabled = false;
    if (!state) return;

    const map = {
      global: renderGlobalTab,
      stages: renderStagesTab,
      jobs: renderJobsTab,
      talents: renderTalentsTab,
      skills: renderSkillsTab,
      rewards: renderRewardsTab,
      drops: renderDropsTab,
      items: renderItemsTab,
      creatures: renderCreaturesTab,
      economy: renderEconomyTab,
    };
    if (map[tab.id]) currentCollector = map[tab.id](bodyEl);
  }

  async function openPanel() {
    setStatus('載入設定中…');
    overlayEl.hidden = false;
    try {
      await loadCatalogs();
      state = await api('state');
      revBadge.textContent = 'Rev ' + state.revision;
      renderTabs();
      renderActiveTab();
      setStatus('已連線至伺服器設定（Revision ' + state.revision + '）', 'ok');
    } catch (err) {
      handleApiError(err, '載入失敗');
    }
  }

  function openGate(msg) {
    gateErr.textContent = msg || '';
    gateInput.value = '';
    gateEl.hidden = false;
    setTimeout(() => gateInput.focus(), 30);
  }

  async function onTriggerClick() {
    try {
      const s = await api('session');
      if (s && s.unlocked) {
        await openPanel();
      } else {
        openGate('');
      }
    } catch (_) {
      openGate('');
    }
  }

  function mountDOM() {
    if (document.getElementById('iga-trigger')) return;

    // Bottom HUD bar trigger button (inside #lobby-actions, next to #lobby-options)
    triggerBtn = el('button', 'ro-btn');
    triggerBtn.id = 'iga-trigger';
    triggerBtn.type = 'button';
    triggerBtn.setAttribute('aria-label', '管理與除錯面板');
    triggerBtn.title = '開啟遊戲管理與除錯面板';
    triggerBtn.innerHTML = '🛠<span class="desktop-only"> 管理</span>';
    triggerBtn.onclick = onTriggerClick;

    // 1234 Code Gate modal
    gateEl = el('div', '');
    gateEl.id = 'iga-gate';
    gateEl.hidden = true;
    const gCard = el('div', 'iga-gate-card');
    gCard.append(el('h2', '', 'myRagnarok 管理面板'));
    gCard.append(el('p', 'iga-gate-desc', '請輸入管理通行碼（1234）以開啟遊戲參數設定與角色除錯控制器。'));
    const gForm = document.createElement('form');
    gateInput = document.createElement('input');
    gateInput.className = 'iga-gate-input';
    gateInput.type = 'password';
    gateInput.inputMode = 'numeric';
    gateInput.autocomplete = 'off';
    gateInput.placeholder = '輸入通行碼';
    gateInput.required = true;
    const gActs = el('div', 'iga-gate-actions');
    const gCancel = el('button', 'iga-btn', '取消');
    gCancel.type = 'button';
    gCancel.onclick = () => { gateEl.hidden = true; };
    const gSubmit = el('button', 'iga-btn primary', '解鎖');
    gSubmit.type = 'submit';
    gActs.append(gCancel, gSubmit);
    gateErr = el('p', 'iga-error');
    gForm.append(gateInput, gActs, gateErr);
    gForm.onsubmit = async e => {
      e.preventDefault();
      gateErr.textContent = '';
      try {
        await api('unlock', { method: 'POST', body: JSON.stringify({ code: gateInput.value }) });
        gateEl.hidden = true;
        await openPanel();
      } catch (err) {
        gateErr.textContent = '解鎖失敗：' + err.message;
      }
    };
    gCard.append(gForm);
    gateEl.append(gCard);

    // Main Overlay Modal
    overlayEl = el('div', '');
    overlayEl.id = 'iga-overlay';
    overlayEl.hidden = true;
    overlayEl.onclick = e => { if (e.target === overlayEl) overlayEl.hidden = true; };

    const modal = el('div', 'iga-modal');
    const header = el('header', 'iga-header');
    const hLeft = el('div', 'iga-header-left');
    hLeft.append(el('h2', 'iga-title', 'myRagnarok 管理與除錯面板'));
    revBadge = el('span', 'iga-badge', 'Rev -');
    hLeft.append(revBadge);

    const hActs = el('div', 'iga-header-actions');
    const lockBtn = el('button', 'iga-btn sm', '鎖定');
    lockBtn.type = 'button';
    lockBtn.onclick = async () => {
      await api('logout', { method: 'POST' }).catch(() => {});
      overlayEl.hidden = true;
    };
    const closeBtn = el('button', 'iga-btn sm', '✕ 關閉');
    closeBtn.type = 'button';
    closeBtn.onclick = () => { overlayEl.hidden = true; };
    hActs.append(lockBtn, closeBtn);
    header.append(hLeft, hActs);

    tabsEl = el('nav', 'iga-tabs');
    bodyEl = el('div', 'iga-body');

    const footer = el('footer', 'iga-footer');
    statusEl = el('div', 'iga-status', '');
    const fActs = el('div', 'iga-footer-actions');
    reloadBtn = el('button', 'iga-btn sm', '重新載入');
    reloadBtn.type = 'button';
    reloadBtn.hidden = true;
    reloadBtn.onclick = () => openPanel();

    resetBtn = el('button', 'iga-btn danger', '重設此分頁');
    resetBtn.type = 'button';
    resetBtn.onclick = async () => {
      const tab = TABS.find(t => t.id === activeTab);
      if (!tab || tab.isDebug || !state) return;
      try {
        const res = await api('reset', {
          method: 'POST',
          body: JSON.stringify({ revision: state.revision, keys: tab.keys }),
        });
        state.revision = res.revision;
        state.settings = res.settings;
        revBadge.textContent = 'Rev ' + state.revision;
        renderActiveTab();
        setStatus('已將此分頁重設為預設值（Revision ' + state.revision + '）', 'ok');
      } catch (err) {
        handleApiError(err, '重設失敗');
      }
    };

    applyBtn = el('button', 'iga-btn primary', '套用設定');
    applyBtn.type = 'button';
    applyBtn.onclick = async () => {
      const tab = TABS.find(t => t.id === activeTab);
      if (!tab || !currentCollector) return;
      try {
        if (tab.isDebug) {
          await currentCollector();
          return;
        }
        const changes = currentCollector();
        const res = await api('update', {
          method: 'POST',
          body: JSON.stringify({ revision: state.revision, changes, note: 'in-game:' + tab.id }),
        });
        state.revision = res.revision;
        state.settings = res.settings;
        revBadge.textContent = 'Rev ' + state.revision;
        renderActiveTab();
        setStatus('已套用並生效（Revision ' + state.revision + '）', 'ok');
      } catch (err) {
        handleApiError(err, '套用失敗');
      }
    };

    fActs.append(reloadBtn, resetBtn, applyBtn);
    footer.append(statusEl, fActs);

    modal.append(header, tabsEl, bodyEl, footer);
    overlayEl.append(modal);

    // Keyboard isolation while modal/gate is open
    const stopKeys = e => {
      if (!overlayEl.hidden || !gateEl.hidden) {
        if (e.key === 'Escape') {
          overlayEl.hidden = true;
          gateEl.hidden = true;
          e.stopPropagation();
          return;
        }
        if (overlayEl.contains(e.target) || gateEl.contains(e.target)) {
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', stopKeys, true);
    window.addEventListener('keyup', stopKeys, true);

    const lobbyActions = document.getElementById('lobby-actions');
    if (lobbyActions) {
      const lobbyOptions = document.getElementById('lobby-options');
      if (lobbyOptions && lobbyOptions.parentNode === lobbyActions) {
        lobbyOptions.insertAdjacentElement('afterend', triggerBtn);
      } else {
        lobbyActions.appendChild(triggerBtn);
      }
    }

    document.body.append(gateEl, overlayEl);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountDOM, { once: true });
  } else {
    mountDOM();
  }
})();
