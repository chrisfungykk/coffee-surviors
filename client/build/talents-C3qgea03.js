import {applySkillLibrary,clearSkillLibrary} from "./coffee-skill-library.mjs";
import {applyTalents,requiredTalentRank} from "./coffee-talents.mjs";
/*! Copyright (c) 2026. All rights reserved. Build 7e733d390 2026-12-01T18:20:30.000Z. Unauthorized copying, modification, hosting or redistribution of this code is prohibited. */
import {
  J as firstJobs,c as promotions,s as setPreferences,o as observe,e as preferences,
  d as nodes,j as job,k as trees,L as jobSkills,f as pools,g as skills,
  i as spent,n as branchSpent,l as canRefund,w as canBuy,m as countColumns,
  r as requires,q as closedPath,P as rowCost,u as tierOpen,v as meetsRequirements,
  x as weaponName,coffeeJobCap,coffeeSpecJob,coffeeWaveDefaults,
} from './soul_linker-JI7_ZzFw.js';

const el=id=>document.getElementById(id);
const escape=value=>String(value).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[ch]);
const text=(zh,en)=>preferences.lang==='en'?en:zh;
const icons=new Map(), builds=new Map();
const roster=[...firstJobs,...promotions];
const icon=key=>icons.get(key)??'';
const jobIcon=j=>icon(j.third?.icon)||icon('job_'+j.id)||icon('job_'+j.base)||
  icon(skills[jobSkills[j.id]?.[0]]?.icon)||icon(skills[j.start]?.icon);
const jobTitle=j=>escape(j.name)+(j.nameF&&!j.third?' / '+escape(j.nameF):'');
const points=id=>builds.get(id)??builds.set(id,{}).get(id);
let current=firstJobs[0].id, settings={}, focus=null;
const enabled=j=>!j.third||((settings.phase3?.thirdJob??true)&&
  (settings.phase3?.[j.third.wave]??coffeeWaveDefaults[j.third.wave])&&
  settings.jobs?.[j.id]!==false&&settings.jobs?.[j.base]!==false);

function applySettings(id){
  // Match the game and server's per-entry merge. A null cancels any inherited edit.
  const read=key=>{
    const data={...settings[key]};
    for(const owner of new Set([coffeeSpecJob(id),id])){
      for(const [name,value] of Object.entries(settings.jobSkills?.[owner]?.[key]??{})){
        if(value==null)delete data[name];
        else data[name]=value;
      }
    }
    return data;
  };
  clearSkillLibrary(nodes,skills);
  applyTalents(nodes,read('talents'));
  applySkillLibrary(nodes,skills,read('skillLibrary'),read('skillSlots'),icons,read('treeLayout'));
}

function specialization(id){
  const rank=job(id).rank;
  if(rank!==2&&rank!==3)return;
  const selected=trees[id]?.findIndex((_,branch)=>branch!==3&&branchSpent(id,branch,points(id))>0);
  if(selected>=0)return selected;
}
function available(node){
  return canBuy(node,node.job,coffeeJobCap(node.job),points(node.job),specialization(node.job));
}
function edit(delta){
  const node=nodes[focus?.t];
  if(!node||node.job!==current||node.coffeeRemoved)return;
  const ranks=points(current);
  if(delta===1?!available(node):!canRefund(node,ranks))return;
  const next=(ranks[node.id]??0)+delta;
  if(next>0)ranks[node.id]=next;
  else delete ranks[node.id];
  drawJob();
  show(focus);
}
function instructions(j){
  const cap=coffeeJobCap(j.id), base=j.base?jobTitle(job(j.base)):'';
  if(j.third)return text('保留'+base+'的專精與 70 點天賦。新增 50 點可自由分配，自動技能增至 7 格。',
    'Keep your '+base+' specialization and 70 points. Spend 50 new points freely. You now have 7 automatic skill slots.');
  if(j.rank===3)return text('保留'+base+'天賦。選一項專精，與轉生技能共用 70 點。',
    'Keep your '+base+' talents. Choose one specialization and share 70 points with transcendent skills.');
  if(j.rank===2)return text('保留'+base+'天賦，再選一項專精。','Keep your '+base+' talents and choose one specialization.')+
    (cap>50?text('在古城可升至職業等級 70。',' Train in Glast Heim to reach Job Lv 70.'):'');
  return text('三條分支可自由配點。','Spend points freely across all three branches.');
}
function chooser(){
  const row=j=>{
    const children=promotions.filter(child=>child.base===j.id&&enabled(child));
    return `<li><button class="job" data-job="${j.id}" aria-pressed="${current===j.id}">
      <img src="${jobIcon(j)}" alt="">${jobTitle(j)}</button>
      ${children.length?'<ul>'+children.map(row).join('')+'</ul>':''}</li>`;
  };
  el('jobs').innerHTML='<ul>'+firstJobs.map(row).join('')+'</ul>';
}
function skillList(ids,title){
  const list=ids.filter(id=>skills[id]);
  if(!list.length)return '';
  return `<div class="skills"><b>${title}</b>${list.map(id=>
    `<button data-s="${id}" aria-label="${escape(skills[id].name)}"><img src="${icon(skills[id].icon)}" alt=""></button>`
  ).join('')}</div>`;
}
function branchBoard(id,branch,meta){
  const group=Object.values(nodes).filter(n=>n.job===id&&n.branch===branch&&!n.coffeeRemoved);
  const ranks=points(id), selected=specialization(id), off=selected!=null&&selected!==branch&&branch!==3;
  const col=n=>n.coffeePosition?.col??n.col, row=n=>n.coffeePosition?.row??n.row;
  const cols=Math.max(countColumns(id),...group.map(n=>col(n)+1));
  const rows=Math.max(1,...group.map(n=>row(n)+1));
  const x=n=>(col(n)+.5)*100,y=n=>(row(n)+.5)*100;
  const paid=branchSpent(id,branch,ranks);
  const lines=group.flatMap(node=>requires(node).map(key=>{
    const parent=nodes[key];
    if(!parent||parent.coffeeRemoved||parent.branch!==branch)return '';
    const on=(ranks[key]??0)>=requiredTalentRank(node,parent)&&!closedPath(node,ranks)&&!off;
    return `<path class="${on?'active':''}" d="M${x(parent)},${y(parent)} H${x(node)} V${y(node)}"/>`;
  })).join('');
  const gates=Array.from({length:rows},(_,i)=>{
    const rowNodes=group.filter(n=>row(n)===i);
    const cost=Math.min(...rowNodes.map(n=>n.coffeePoints??n.row*rowCost));
    return i&&rowNodes.length&&cost>0?`<div class="tier" style="top:${100*i/rows}%"><span>${cost}</span></div>`:'';
  }).join('');
  const tiles=group.map(n=>{
    const rank=ranks[n.id]??0;
    const state=rank>=n.maxRank?'maxed':rank?'some':closedPath(n,ranks)?'closed':
      off||!tierOpen(n,ranks)||!meetsRequirements(n,ranks)?'locked':available(n)?'can':'';
    return `<button class="talent ${n.learn?'learn':''} ${state}" data-t="${n.id}"
      aria-label="${escape(n.name)} ${rank}/${n.maxRank}" aria-pressed="${focus?.t===n.id}"
      style="left:${x(n)/cols}%;top:${y(n)/rows}%">
      <img src="${icon(n.icon)}" alt=""><span>${rank}/${n.maxRank}</span></button>`;
  }).join('');
  return `<section class="tree${off?' off':''}">
    <h3><img src="${icon(meta.icon)}" alt="">${escape(meta.name)}<small>${paid} ${text('點',paid===1?'pt':'pts')}</small></h3>
    <p>${escape(meta.desc)}</p>
    <div class="board-scroll"><div class="board" style="min-width:${cols*50}px;height:${rows*62}px">
      ${gates}<svg viewBox="0 0 ${cols*100} ${rows*100}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${tiles}</div></div></section>`;
}
function drawJob(){
  const j=job(current), cap=coffeeJobCap(current), group=trees[current]??[];
  const head=j.third?text('三轉','Third job'):j.rank===3?text('轉生','Transcendent'):
    j.rank===2?text('二轉','Second job'):text('一轉','First job');
  const assigned=Object.values(nodes).filter(n=>n.job===current&&n.learn&&!n.coffeeRemoved).map(n=>n.learn);
  const ids=(j.rank??1)>=2?[...new Set(assigned)]:[j.start,...(pools[current]??[]).filter(id=>id!==j.start&&skills[id]?.kind==='weapon')];
  const intro=j.third?text('新增技能','New skills'):text('職業技能','Class skills');
  const legacy=j.third&&j.third.wave==='expanded'?text('這些技能在大師階段已可習得，三轉後沿用。',
    'These skills unlock at Master rank in this game and carry over at promotion.'):'';
  const order=group.map((_,i)=>i);
  if(j.third)order.sort((a,b)=>Number(b===3)-Number(a===3));
  el('job').innerHTML=`
    <div class="jobhead"><img src="${jobIcon(j)}" alt=""><h2>${jobTitle(j)}</h2><small>${head}</small></div>
    ${j.base?`<button class="source" data-job="${j.base}">${text('來源職業','From')} · ${jobTitle(job(j.base))} ↗</button>`:''}
    <p>${instructions(j)}</p>
    ${skillList(ids,intro)}
    ${j.third?skillList(jobSkills[j.base]??[],text('繼承技能','Inherited skills')):''}
    ${legacy?'<p>'+legacy+'</p>':''}
    <div class="calc"><b>${text('已用點數','Spent')} · ${spent(points(current),current)}/${cap}</b>
      <button data-reset>${text('重設此職業','Reset job')}</button></div>
    ${order.map(index=>branchBoard(current,index,group[index])).join('')}`;
}
function render(){
  if(!['zh-TW','en'].includes(preferences.lang)){setPreferences({lang:'zh-TW'});return}
  document.documentElement.lang=preferences.lang;
  document.querySelectorAll('.lang button').forEach(button=>button.setAttribute('aria-pressed',button.dataset.l===preferences.lang));
  const title=text('天賦模擬器','Talent planner');
  document.title=title+' · myRagnarok';
  el('title').textContent=title;
  el('home').textContent=text('遊戲','Play');
  el('choose').textContent=text('選擇職業','Choose a job');
  el('lead').textContent=text('點選圖示查看效果，按 ＋ 或 − 試配點數。模擬結果不會改動角色。',
    'Tap an icon to inspect it. Use + or − to try a build without changing your character.');
  el('foot').textContent=text('綠框為可學習的技能，金框為已滿級的天賦。','Green borders mark skills. Gold marks a talent at its maximum rank.');
  chooser();drawJob();
  if(focus)show(focus);
}
function detail(node){
  const ranks=points(current), rank=ranks[node.id]??0;
  const warnings=[], details=[];
  const branch=trees[current][node.branch], chosen=specialization(current);
  const path=branch.paths?.[node.path];
  if(chosen!=null&&chosen!==node.branch&&node.branch!==3)
    warnings.push(text('已選其他專精','Another specialization is active'));
  if(node.weapons)details.push(node.weapons.map(weaponName).join(' / '));
  if(node.needsShield)details.push(text('需裝備盾牌','Requires a shield'));
  if(path)details.push(path.desc);
  if(!tierOpen(node,ranks)){
    const cost=node.coffeePoints??node.row*rowCost;
    warnings.push(text('此分支前列需 '+cost+' 點','Spend '+cost+' points in earlier rows'));
  }
  for(const key of requires(node)){
    const parent=nodes[key];
    if(!parent)continue;
    const need=requiredTalentRank(node,parent), have=ranks[key]??0;
    if(have<need)warnings.push(parent.name+' '+have+'/'+need);
  }
  const blocked=closedPath(node,ranks);
  if(blocked)warnings.push(text('已選路線','Selected path')+' · '+(branch.paths?.[blocked]?.name??blocked));
  if(spent(ranks,current)>=coffeeJobCap(current)&&rank<node.maxRank)
    warnings.push(text('已用完點數','No points left'));
  const level=rank||1;
  return `<div class="tip-head"><b>${escape(node.name)}</b> <strong>${rank}/${node.maxRank}</strong></div>
    ${level>1&&node.learn?'<p>'+escape(node.desc(1))+'</p>':''}
    <p>${escape(node.desc(level))}</p>
    ${rank>0&&rank<node.maxRank?'<p>'+text('下一級','Next')+' · '+escape(node.desc(rank+1))+'</p>':''}
    ${details.length?'<small>'+escape(details.join(' · '))+'</small>':''}
    ${warnings.length?'<p class="req">'+escape(warnings.join(' · '))+'</p>':''}
    <div class="adjust"><button data-change="-1" ${canRefund(node,ranks)?'':'disabled'}>− ${text('退點','Refund')}</button>
      <button data-change="1" ${available(node)?'':'disabled'}>＋ ${text('加點','Add point')}</button></div>`;
}
function selector(item){
  return item.t?'[data-t="'+item.t+'"]':'[data-s="'+item.s+'"]';
}
function show(item){
  const node=nodes[item.t], skill=skills[item.s];
  if(!node&&!skill)return;
  if(focus)document.querySelector(selector(focus))?.setAttribute('aria-pressed','false');
  focus=item;
  el('tip').innerHTML=`<button data-close aria-label="${text('關閉','Close')}">×</button>`+
    (node?detail(node):`<b>${escape(skill.name)}</b><p>${escape(skill.desc(1))}</p>`);
  el('tip').hidden=false;
  document.body.classList.add('inspecting');
  const target=document.querySelector(selector(item));
  if(target){
    target.setAttribute('aria-pressed','true');
    target.focus({preventScroll:true});
    const rect=target.getBoundingClientRect();
    if(rect.bottom>el('tip').getBoundingClientRect().top-12||rect.top<62)
      target.scrollIntoView({block:'center',inline:'nearest'});
  }
}
function close(){
  if(focus){
    const target=document.querySelector(selector(focus));
    target?.setAttribute('aria-pressed','false');
    target?.focus({preventScroll:true});
  }
  el('tip').hidden=true;
  document.body.classList.remove('inspecting');
  focus=null;
}
function navigate(id){
  if(!roster.some(j=>j.id===id))return;
  current=id;
  close();
  applySettings(id);
  history.replaceState(null,'','#'+id);
  el('chooser').open=false;
  render();
  el('job').focus({preventScroll:true});
  el('job').scrollIntoView({block:'start'});
}
function click(event){
  const button=event.target.closest('button');
  if(!button)return;
  const d=button.dataset;
  if(d.job)return navigate(d.job);
  if(d.l)return setPreferences({lang:d.l});
  if(d.t||d.s)return show(d);
  if(d.change)return edit(Number(d.change));
  if('close' in d)return close();
  if('reset' in d){close();builds.delete(current);drawJob();document.querySelector('[data-reset]')?.focus()}
}
function keyDown(event){
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key==='Escape'&&focus){event.preventDefault();close();return}
  const button=event.target.closest('[data-t]');
  if(!button||!['+','=','-'].includes(event.key))return;
  event.preventDefault();
  if(event.repeat)return;
  if(focus?.t!==button.dataset.t)show(button.dataset);
  edit(event.key==='-'?-1:1);
}
async function boot(){
  const [manifest,environment]=await Promise.all([
    fetch('assets/manifest.json').then(r=>r.json()),
    fetch('api/environment',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}))
  ]);
  for(const [key,path] of Object.entries(manifest.icons))icons.set(key,'assets/'+path);
  settings=environment.settings??{};
  const requested=(location.hash.slice(1)||new URLSearchParams(location.search).get('job')||'').toLowerCase();
  if(roster.some(j=>j.id===requested))current=requested;
  applySettings(current);
  document.addEventListener('click',click);
  document.addEventListener('keydown',keyDown);
  window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
  observe(render);
}
boot().catch(error=>{
  console.error(error);
  el('job').textContent=text('無法載入天賦資料，請重新整理。','Could not load talents. Reload to try again.');
});
