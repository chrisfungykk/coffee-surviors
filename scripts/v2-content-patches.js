// Phase 1 content, itemization, and drop-table updates for Coffee 2.0.
(function applyCoffeeV2ContentPatches() {
  const addDrops = (mob, entries) => {
    const list = qi[mob] ?? (qi[mob] = []);
    for (const entry of entries) {
      if (!list.some(d => d.id === entry.id)) list.push({ ...entry });
    }
  };
  const addJobs = (ids, job) => {
    for (const id of ids) {
      const item = Ae[id];
      if (!item) continue;
      if (!Array.isArray(item.jobs)) item.jobs = [];
      if (!item.jobs.includes(job)) item.jobs.push(job);
    }
  };

  // Taekwon starter weapon (1801) & weapon types (1801, 1806)
  if (Ae[1801]) {
    Ae[1801].starter = true;
    Ae[1801].wtype = '너클';
    Ae[1801].base = { atk: 28, matk: 0, def: 0, wlv: 1, elv: 1 };
  }
  if (Ae[1806]) {
    Ae[1806].wtype = '너클';
  }

  // Star Gladiator -> Books; Soul Linker -> Rods & Mage-eligible Daggers
  addJobs([1550, 1553, 1555, 1557, 1558], 'star_gladiator');
  addJobs([1601, 1602, 1604, 1607, 1610, 1612, 1613, 1648, 1663], 'soul_linker');
  for (const [id, item] of Object.entries(Ae)) {
    if (item && item.slot === 'weapon' && item.wtype === '단검' && Array.isArray(item.jobs) && item.jobs.includes('mage')) {
      if (!item.jobs.includes('soul_linker')) item.jobs.push('soul_linker');
    }
  }
  addJobs([13030], 'soul_linker');

  // Tarou mini-boss card drops (4028)
  for (const id of ['tarou_bite', 'tarou_plague', 'tarou_burrow']) {
    if (!dg[id]) dg[id] = 4028;
  }

  // Poporing gear drops
  addDrops('poporing', [{ id: 2305, rate: 30 }, { id: 2608, rate: 15 }]);

  // Books (1550, 1553, 1555, 1557, 1558)
  addDrops('munak', [{ id: 1550, rate: 12 }]);
  addDrops('sohee', [{ id: 1553, rate: 10 }]);
  addDrops('elder_willow', [{ id: 1555, rate: 10 }]);
  addDrops('flora', [{ id: 1555, rate: 10 }]);
  addDrops('moonlight', [{ id: 1557, rate: 80 }]);
  addDrops('osiris', [{ id: 1558, rate: 80 }]);

  // Knuckles & Taekwon (1801, 1806, 1803, 1805, 1809, 1812, 1813)
  addDrops('rocker', [{ id: 1801, rate: 25 }]);
  addDrops('wolf', [{ id: 1806, rate: 20 }]);
  addDrops('skeleton_general', [{ id: 1806, rate: 90 }]);
  addDrops('bigfoot', [{ id: 1803, rate: 18 }]);
  addDrops('bon_gun', [{ id: 1805, rate: 15 }]);
  addDrops('kobold_3', [{ id: 1809, rate: 10 }]);
  addDrops('vagabond_wolf', [{ id: 1812, rate: 80 }]);
  addDrops('kobold_leader', [{ id: 1813, rate: 60 }]);

  // Instruments (1901, 1905, 1909, 1913) & Whips (1950, 1954, 1958, 1964)
  addDrops('vocal', [{ id: 1901, rate: 150 }, { id: 1950, rate: 150 }]);
  addDrops('obeaune', [{ id: 1901, rate: 15 }, { id: 1950, rate: 15 }]);
  addDrops('nine_tail', [{ id: 1905, rate: 15 }, { id: 1954, rate: 15 }]);
  addDrops('cat_o_nine_tail', [{ id: 1905, rate: 90 }, { id: 1954, rate: 90 }]);
  addDrops('petite_sky', [{ id: 1909, rate: 12 }, { id: 1958, rate: 12 }]);
  addDrops('hyegun', [{ id: 1909, rate: 90 }, { id: 1958, rate: 90 }]);
  addDrops('kraken', [{ id: 1913, rate: 70 }, { id: 1964, rate: 70 }]);
  addDrops('osiris', [{ id: 1913, rate: 70 }, { id: 1964, rate: 70 }]);

  // Katars (1252, 1254, 1256, 1262)
  addDrops('cramp', [{ id: 1252, rate: 15 }]);
  addDrops('skel_soldier', [{ id: 1254, rate: 15 }]);
  addDrops('argiope', [{ id: 1256, rate: 12 }]);
  addDrops('osiris', [{ id: 1262, rate: 90 }]);

  // Ninja & Gunslinger (13001, 13006, 13007, 13301, 13303, 13150, 13156, 13160)
  addDrops('the_paper', [{ id: 13301, rate: 20 }]);
  addDrops('skel_archer', [{ id: 13301, rate: 20 }]);
  addDrops('dokebi', [{ id: 13007, rate: 15 }]);
  addDrops('kobold', [{ id: 13006, rate: 10 }]);
  addDrops('wanderer', [{ id: 13001, rate: 60 }, { id: 13303, rate: 60 }]);
  addDrops('goblin_king', [{ id: 13001, rate: 60 }, { id: 13303, rate: 60 }]);
  addDrops('pirate_skel', [{ id: 13150, rate: 25 }]);
  addDrops('goblin_steamrider', [{ id: 13156, rate: 90 }]);
  addDrops('goblin_king_t', [{ id: 13160, rate: 70 }]);
  addDrops('osiris', [{ id: 13160, rate: 70 }]);

  // Orc Skeleton & Osiris MVP drops
  addDrops('orc_skeleton', [{ id: 1309, rate: 15 }, { id: 1152, rate: 12 }, { id: 2608, rate: 15 }]);
  addDrops('osiris', [
    { id: 2264, rate: 200 }, { id: 1262, rate: 90 }, { id: 1558, rate: 80 },
    { id: 1913, rate: 70 }, { id: 1964, rate: 70 }, { id: 13160, rate: 70 },
    { id: 2357, rate: 60 }, { id: 2678, rate: 60 }, { id: 2679, rate: 60 }
  ]);

  // Glast Heim Sanctum MVPs (orc_hero & baphomet)
  if (Xe.baphomet) Xe.baphomet.lootRolls = 3;
  addDrops('orc_hero', [
    { id: 2299, rate: 180 }, { id: 1363, rate: 100 }, { id: 2357, rate: 70 },
    { id: 2115, rate: 70 }, { id: 2678, rate: 60 }
  ]);
  addDrops('baphomet', [
    { id: 2256, rate: 200 }, { id: 1466, rate: 120 }, { id: 2357, rate: 90 },
    { id: 2524, rate: 80 }, { id: 2421, rate: 80 }, { id: 2678, rate: 80 },
    { id: 2679, rate: 80 }, { id: 1262, rate: 70 }, { id: 1558, rate: 70 }
  ]);

  // Extended Class Awakening weapon eligibility (ninja_master & gunslinger_master)
  for (const item of Object.values(Ae)) {
    if (!item || !Array.isArray(item.jobs)) continue;
    if (item.jobs.includes('ninja') && !item.jobs.includes('ninja_master')) item.jobs.push('ninja_master');
    if (item.jobs.includes('gunslinger') && !item.jobs.includes('gunslinger_master')) item.jobs.push('gunslinger_master');
  }
})();
