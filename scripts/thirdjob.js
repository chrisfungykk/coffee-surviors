// The server owns eligibility, advancement and the before-image. Bind each
// request to the current account, character and visit to Prontera.
const coffeeMentor = (() => {
  const tr = (zh, en) => Be.lang === 'en' ? en : zh;
  const title = () => tr('三轉導師', 'Third Job Mentor');
  const close = () => ({label:tr('返回廣場','Back to plaza')});
  const enabled = () => coffeePhase3('thirdJob') && coffeePhase3('mentor');
  const name = path => tr(path.zh, path.en);
  const source = id => _e(id).name;
  const wave = id => id === 'second' ? tr('第二波','Second wave') :
    id === 'expanded' ? tr('擴充職業 · 提早開放','Expanded · Early release') : tr('經典職業','Classic');
  let busy = false;
  function eligiblePath(c) {
    return c.level === 99 && c.jobLevel === 70 && !c.promotion &&
      coffeeRules?.jobs?.[c.job] !== false && coffeeThirdJobs.find(p =>
        p.source === c.job && (!p.gender || p.gender === (c.look?.gender ?? 'm')) &&
        coffeePhase3(p.wave) && coffeeRules?.jobs?.[p.id] !== false);
  }
  function bind(city, id, action) {
    const npc = city.npcs.find(row => row.id === id);
    if (!npc) return;
    const label = npc.label;
    label.classList.add('p3-talk');
    label.tabIndex = 0;
    label.setAttribute('role','button');
    label.setAttribute('aria-label',action);
    label.onpointerdown = event => event.stopPropagation();
    label.onclick = event => {
      event.stopPropagation();
      city.moveTo(npc.x,npc.y);
    };
    label.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        label.click();
      }
    };
  }
  function sync(city, c) {
    if (!city || !c) return;
    const captain = city.npcs.find(n => n.id === 'captain');
    if (captain && !captain.label.classList.contains('p3-talk')) {
      bind(city,'captain',captain.action);
      if (!c.record?.runs && !c.stagesCleared?.length) {
        captain.label.classList.add('p3-ready');
        captain.label.dataset.hint = tr('首次遠征 · 普隆德拉原野','First trip · Prontera Field');
      }
    }
    const open = enabled() && !c.dev;
    let npc = city.npcs.find(n => n.id === 'mentor');
    if (!open && npc) {
      if (city.talkTo === npc) city.talkTo = null;
      npc.view.removeFromParent();
      npc.view.destroy({children:true});
      npc.label.remove();
      city.npcs.splice(city.npcs.indexOf(npc),1);
      return;
    }
    if (!open) return;
    if (!npc) {
      city.addNpc('mentor','npc_counselor',title(),tr('與三轉導師交談','Talk to the mentor'),
        158,590,0,()=>openMentor(c.id));
      npc = city.npcs.find(n => n.id === 'mentor');
      if (!npc) return;
      bind(city,'mentor',npc.action);
    }
    const path = eligiblePath(c);
    npc.label.classList.toggle('p3-ready', !!path);
    if (path) npc.label.dataset.hint = tr('可轉職 · ','Advance · ') + name(path);
    else delete npc.label.dataset.hint;
  }
  const valid = visit => visit.account === se && visit.city === ce && pc === visit.id;
  const show = (text, buttons=[close()]) => qe(title(),'<div class="p3-mentor">'+text+'</div>', buttons);
  function error(visit) {
    if (valid(visit)) show(tr('無法核對存檔。重新連線後再查看轉職結果。','Could not verify your save. Reconnect to check your job.'),
      [close(),{label:tr('重新核對','Check again'),primary:true,run:()=>openMentor(visit.id)}]);
  }
  function card(path) {
    const icon = re.manifest.icons[path.icon];
    return '<div class="p3-path"><img width="40" height="40" src="assets/'+icon+'" alt=""><div><small>'+
      source(path.source)+' · '+wave(path.wave)+'</small><strong>✦ '+name(path)+'</strong></div></div>';
  }
  function summary(state) {
    const metric = (label, value, goal) => '<span class="'+(value >= goal ? 'met' : '')+'">'+
      label+' <b>'+value+'</b> / '+goal+(value < goal ? ' · '+tr('尚欠 ','Need ')+(goal-value) : ' ✓')+'</span>';
    return '<div class="p3-check">'+metric('Base',state.base,99)+metric('Job',state.jobLevel,70)+'</div>';
  }
  async function fetchSave(visit) {
    const save = await et('GET','save');
    if (!valid(visit) || !Qo(visit.account.id,save.rev,save.doc)) return null;
    return st(visit.id);
  }
  async function openMentor(id) {
    if (busy || !ce) return;
    if (!se || Mt()) return show(tr('請先登入帳戶，再帶角色來找我。','Sign in before bringing your character to me.'));
    const visit = {account:se,city:ce,id};
    busy = true;
    try {
      await Ys(true);
      if (!valid(visit)) return;
      if (localSaveRetry || ih() || localSaveProblem) return error(visit);
      const state = await et('POST','thirdjob',{char:id});
      if (!valid(visit)) return;
      if (state.rev !== Kt(se.id).rev) {
        const refreshed = await fetchSave(visit);
        if (!refreshed || Kt(se.id).rev !== state.rev) return error(visit);
        await tc(id);
        if (!valid(visit)) return;
      }
      preview(visit,state);
    } catch { error(visit); }
    finally { busy=false; }
  }
  function preview(visit,state) {
    const c = st(visit.id);
    const path = coffeeThirdJobs.find(row => state.targets.includes(row.id));
    if (state.eligible && path) {
      const gain = path.wave === 'expanded' ? '5 → 7' : '6 → 7';
      show(card(path)+summary(state)+'<p>'+tr(
        '起始武器另計。自動技能欄 '+gain+'，Base 上限提高至 150。',
        'Auto skills '+gain+'. Your starting weapon is separate. Base cap rises to 150.')+'</p>',
        [close(),{label:tr('查看轉職內容','Review changes'),primary:true,run:()=>confirm(visit,state,path)}]);
      return;
    }
    const reasons = {
      already:tr('已完成三轉。可在訓練室試配七個自動技能。','You have advanced. Try seven auto skills in the Training Room.'),
      level:tr('先提升 Base 等級，再回來找我。','Raise your Base level, then come back.'),
      jobLevel:tr('再鍛鍊職業等級，三轉會保留你學會的天賦。','Raise your Job level. You keep your talents when you advance.'),
      source:tr('先找女武神完成轉生，再以轉生職業回來。忍者大師與神槍手大師可直接三轉。','Visit the Valkyrie and return as a transcendent job. Ninja and Gunslinger Masters advance directly.'),
      highNovice:tr('先找女武神選擇轉生職業。','Choose a transcendent job with the Valkyrie first.'),
      taekwon:tr('跆拳系列的下一階段尚未開放。','The next Taekwon jobs are still unavailable.'),
      waveDisabled:tr('這一波職業尚未開放。','This wave is currently closed.'),
      gender:tr('忍者分支需要有效的角色外觀。','Your ninja path needs a valid character appearance.'),
      jobDisabled:tr('這個職系暫停轉職。','Advancement is paused for this job.'),
      pendingRun:tr('先完成或結算這個角色的冒險。','Finish or settle this character’s adventure first.'),
    };
    const actions=[close()];
    const pending=state.pending;
    if (pending?.kind === 'checkpoint' && Ah(c.id)) {
      actions.push({label:tr('查看中斷的遠征','Review expedition'),primary:true,run:()=>j3(c)});
    } else if (pending?.kind === 'expedition') {
      actions.push({label:tr('核對遠征','Review expedition'),primary:true,run:()=> {
        ga(title(),'<p>'+Th(pending.stage)+'</p><p>'+tr('這一場沒有續玩存檔。結束後保留已入帳的物品與經驗，無法恢復未儲存的進度。','No checkpoint was saved. Ending this run keeps credited items and EXP. Unsaved progress cannot be recovered.')+'</p>',
          tr('結束遠征','End expedition'),()=>settle(visit,state),()=>preview(visit,state));
      }});
    } else if (pending?.kind === 'tower') {
      actions.push({label:tr('回到無盡之塔','Open the tower'),primary:true,run:()=>visit.city.npcs.find(n=>n.id==='tower')?.onTalk()});
    }
    const line=source(state.source)+(state.wave?' · '+wave(state.wave):'');
    const needs=state.reason==='already'?'':summary(state);
    show('<b>'+line+'</b>'+needs+'<p>'+(reasons[state.reason] ?? tr('導師暫停轉職服務。','Advancement is currently paused.'))+'</p>',actions);
  }
  function confirm(visit,state,path) {
    const points=Object.values(st(visit.id).talents??{}).reduce((n,v)=>n+v,0);
    ga(tr('確認三轉','Confirm advancement'),'<div class="p3-mentor">'+card(path)+
      '<div class="p3-check"><span>Base <b>'+state.base+'</b> ✓</span><span>Job <b>'+state.jobLevel+' → 1</b></span></div><p>'+
      tr('保留 '+points+' 點已投天賦、專精、素質、裝備與通關紀錄。','Keep all '+points+' spent talent points, specialization, stats, gear and clears.')+
      '</p><p>'+tr('新增 1 點三轉天賦。轉職後無法復原。','Gain your first third-job point. This change is permanent.')+'</p></div>',
      tr('確認三轉','Advance'),()=>choose(visit,state,path),()=>preview(visit,state));
  }
  async function settle(visit,state) {
    if (busy || !valid(visit)) return;
    busy=true;
    try {
      await et('PUT','save',{wid:K4(),rev:state.rev,run:state.pending.run,patch:{}});
      if (!await fetchSave(visit)) return;
    } catch { return error(visit); }
    finally { busy=false; }
    await openMentor(visit.id);
  }
  async function choose(visit,state,path) {
    if (busy || !valid(visit)) return;
    busy=true;
    try {
      let c;
      try {
        const result=await et('POST','thirdjob/choose',{char:visit.id,job:path.id,rev:state.rev});
        if (!valid(visit)) return;
        if (Qo(visit.account.id,result.rev,result.doc)) c=st(visit.id);
      } catch {
        // A lost response can follow a committed transaction. Read back once.
        // Never repeat the promotion automatically.
        if (valid(visit)) c=await fetchSave(visit);
      }
      if (!valid(visit)) return;
      if (!c || c.job !== path.id || c.localThirdJob?.job !== path.id || c.localThirdJob.source !== path.source) {
        return show(tr('存檔或轉職條件已改變。請重新核對。','Your save or eligibility changed. Check again.'),
          [close(),{label:tr('重新核對','Check again'),primary:true,run:()=>openMentor(visit.id)}]);
      }
      sync(ce,c);
      await tc(c.id);
      if (valid(visit)) show(card(path)+'<p>'+tr('三轉完成。你已取得第一點三轉天賦，現在可以帶七招出發。','You’ve advanced. Spend your first third-job point and take seven skills into battle.')+'</p>',
        [close(),{label:tr('查看角色','View character'),primary:true,run:()=>Te('lobby-char').click()}]);
    } catch { error(visit); }
    finally { busy=false; }
  }
  return {sync};
})();
