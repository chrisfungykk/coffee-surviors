'use strict';
const settlementSource='@run';
const sourceName=id=>id===settlementSource?'每場結算':env.monsters[id];
function equipmentSourceList(id,edits,globalRule=env.settings.drops[id]){
  const natural=env.equipmentSources[id]??{};
  let ids=Object.keys(natural);
  if(globalRule?.scope==='kill'&&!ids.length)ids=Object.keys(env.monsters).filter(m=>Object.values(env.equipmentSources).some(pool=>pool[m]));
  return [...new Set([...ids,...Object.keys(edits),settlementSource])];
}
const displayRate=n=>Number(n.toPrecision(5)).toLocaleString('en-US',{maximumFractionDigits:10})+'%';
function equipmentBaseRates(id,source,relic,globalRule){
  const natural=env.equipmentSources[id]??{},entry=natural[source];
  let chance=entry?.chance??0,rolls=entry?.rolls??1;
  if(globalRule!=null){
    const each=globalRule.scope==='kill';
    const eligible=each?(source!==settlementSource&&(entry||(!Object.keys(natural).length&&Object.values(env.equipmentSources).some(pool=>pool[source])))):source===settlementSource;
    chance=eligible?(globalRule.rate??globalRule)/100:0;rolls=1;
  }
  const floor=env.monsterQualityFloor[source]??0;
  const weights=env.qualityWeights.map((w,i)=>i>=floor?w:0),sum=weights.reduce((a,b)=>a+b,0);
  return weights.map((w,q)=>{
    const fixed=globalRule?.quality??(relic?weights.length-1:undefined);
    const weight=fixed==null?w/sum:Number(q===fixed);
    return -100*Math.expm1(rolls*Math.log1p(-Math.min(1,chance*weight)));
  });
}
function equipmentSummary(id){
  const edits=env.settings.equipmentRates?.[id]??{},sources=equipmentSourceList(id,edits);
  const byQuality=env.qualities.map(()=>[]);let monsters=0;
  for(const source of sources){
    const rates=equipmentBaseRates(id,source,false,env.settings.drops[id]).map((n,q)=>edits[source]?.[q]??n);
    if(source!==settlementSource&&rates.some(n=>n>0))monsters++;
    rates.forEach((n,q)=>{if(n>0)byQuality[q].push(n)});
  }
  const range=a=>!a.length?'0%':Math.min(...a)===Math.max(...a)?displayRate(a[0]):displayRate(Math.min(...a))+'–'+displayRate(Math.max(...a));
  return {detail:monsters+' 種來源怪物 · 一般階級',grades:env.qualities.map((name,q)=>[name,range(byQuality[q])])};
}
function equipmentRateEditor(body,id,currentRule){
  const edits=structuredClone(env.settings.equipmentRates?.[id]??{});
  const overview=el('section',null,'drop-overview'),panel=el('section',null,'drop-panel');
  body.append(overview,panel);
  const heading=el('div',null,'drop-section-heading'),tierLabel=el('label','預覽副本階級'),tier=el('select');
  tier.add(new Option('一般階級','normal'));
  tier.add(new Option('Tier '+env.relicTier+' 以上','relic'));
  tierLabel.append(tier);
  heading.append(el('h3','掉落來源'),tierLabel);

  const table=el('table',null,'drop-table'),header=table.createTHead().insertRow(),rows=table.createTBody();
  table.setAttribute('aria-label','各來源的品級掉落率');
  for(const name of ['來源','狀態',...env.qualities]){
    const cell=el('th',name);cell.scope='col';header.append(cell);
  }
  overview.append(heading,table);

  const panelHeading=el('div',null,'drop-section-heading'),sourceLabel=el('label','選擇或新增掉落來源'),which=el('select');
  which.add(new Option('每場結算',settlementSource));
  for(const [mob,name] of Object.entries(env.monsters).sort((a,b)=>a[1].localeCompare(b[1],'zh-Hant')))which.add(new Option(name+' ('+mob+')',mob));
  sourceLabel.append(which);panelHeading.append(el('h3','編輯掉落率'),sourceLabel);
  const editor=el('div',null,'drop-fields'),actions=el('div',null,'drop-actions');
  panel.append(panelHeading,editor,actions);
  const hint=el('small',null,'drop-hint');
  actions.append(hint);
  const disable=resetButton(actions,()=>{
    edits[which.value]=Object.fromEntries(env.qualities.map((_,q)=>[q,0]));
    refresh();
  },'停用此來源');
  const restore=resetButton(actions,()=>{delete edits[which.value];refresh()},'還原此來源');
  const selectedSources=()=>equipmentSourceList(id,edits,currentRule());
  which.value=selectedSources()[0];
  const baseRates=source=>equipmentBaseRates(id,source,tier.value==='relic',currentRule());

  function drawSources(){
    const fragment=document.createDocumentFragment();
    for(const source of new Set([...selectedSources(),which.value])){
      const row=el('tr'),cell=el('th'),choose=el('button',null,'drop-source');
      cell.scope='row';choose.type='button';choose.dataset.source=source;
      choose.setAttribute('aria-pressed',String(which.value===source));
      const names=el('span',null,'drop-source-name');
      names.append(el('strong',sourceName(source)??source));
      if(source!==settlementSource)names.append(el('small',source));
      const icon=el('span',null,'drop-source-art');
      icon.setAttribute('aria-hidden','true');
      if(artBook.monsters[source])icon.append(picture(artBook.monsters[source]));
      else icon.textContent=source===settlementSource?'◆':'·';
      choose.append(icon,names);cell.append(choose);row.append(cell);
      const rates=baseRates(source).map((n,q)=>edits[source]?.[q]??n);
      const active=rates.some(n=>n>0),status=el('td',null,'drop-state-cell');
      status.append(el('span',active?'會掉落':'不掉落','drop-state'+(active?' active':'')));
      row.append(status);
      env.qualities.forEach((name,q)=>{
        const cell=el('td',null,'drop-rate'),label=el('span',name,'drop-mobile-grade');
        label.setAttribute('aria-hidden','true');
        cell.append(label,el('span',displayRate(rates[q]),rates[q]===0?'zero':''));
        row.append(cell);
      });
      row.classList.toggle('selected',which.value===source);fragment.append(row);
    }
    rows.replaceChildren(fragment);
  }
  rows.addEventListener('click',event=>{
    const button=event.target.closest('button[data-source]');
    if(!button)return;
    which.value=button.dataset.source;
    refresh();
    which.focus({preventScroll:true});
    if(panelHeading.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom)
      panel.scrollIntoView({block:'start'});
  });
  function clearGrade(source,q){
    if(edits[source]){
      delete edits[source][q];
      if(!Object.keys(edits[source]).length)delete edits[source];
    }
  }
  const inputs=env.qualities.map((name,q)=>{
    const box=el('div',null,'drop-field'),label=el('label',name,'drop-quality');
    label.dataset.quality=q;label.htmlFor='drop-grade-'+q;
    const wrap=el('div',null,'drop-percent'),rate=el('input'),unit=el('span','%');
    Object.assign(rate,{id:label.htmlFor,type:'number',min:0,max:100,step:'any',inputMode:'decimal'});
    rate.dataset.grade=q;rate.setAttribute('aria-label',name+' (%)');unit.setAttribute('aria-hidden','true');
    const reset=resetButton(box,()=>{clearGrade(which.value,q);refresh();rate.focus()},'還原');
    reset.setAttribute('aria-label','還原'+name+'預設值');
    wrap.append(rate,unit);box.prepend(label);box.append(wrap);editor.append(box);
    rate.oninput=()=>{
      if(rate.value==='')clearGrade(which.value,q);
      else if(rate.validity.valid)(edits[which.value]??={})[q]=Number(rate.value);
      drawSources();updateActions();
    };
    rate.onblur=()=>{
      if(rate.value===''&&!rate.validity.badInput)
        rate.value=Number(baseRates(which.value)[q].toPrecision(8));
    };
    return {rate,reset};
  });
  function updateActions(){
    const overrides=edits[which.value]??{};
    disable.disabled=env.qualities.every((_,q)=>overrides[q]===0);
    restore.disabled=!Object.keys(overrides).length;
    inputs.forEach(({reset},q)=>{reset.disabled=overrides[q]==null});
    const canDrop=baseRates(which.value).some((n,q)=>(overrides[q]??n)>0);
    if(!canDrop)hint.textContent='提高任一品級機率即可開放掉落。自訂值適用所有副本階級。';
    else hint.textContent=which.value===settlementSource?'該場有擊殺才判定。自訂值適用所有副本階級。':'每次擊倒至少掉一件的機率，尋寶加成為零。自訂值適用所有副本階級。';
  }
  function refresh(){
    const base=baseRates(which.value);
    inputs.forEach(({rate,reset},q)=>{
      rate.value=edits[which.value]?.[q]??Number(base[q].toPrecision(8));
      reset.title='預設 '+displayRate(base[q]);
    });
    drawSources();updateActions();
  }
  tier.onchange=refresh;which.onchange=refresh;refresh();
  return {reset:()=>{for(const s of Object.keys(edits))delete edits[s];which.value=selectedSources()[0];refresh()},refresh,value:()=>Object.keys(edits).length?edits:null};
}
