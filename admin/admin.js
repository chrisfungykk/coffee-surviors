'use strict';
const $=id=>document.getElementById(id);
const field=(id,name)=>$(id).elements.namedItem(name);
let env,page=0,account=null,intent=null,setupMode=false,activePage='';
const pages={
  dashboard:['伺服器營運','伺服器儀錶板'],
  share:['伺服器營運','臨時遊戲網址'],
  gearbook:['遊戲設定','裝備目錄'],cardbook:['遊戲設定','卡片目錄'],petbook:['遊戲設定','寵物目錄'],mobbook:['遊戲設定','怪物目錄'],
  difficulty:['遊戲設定','副本難度'],
  refine:['遊戲設定','精煉成功率'], broadcast:['伺服器營運','跑馬燈'], players:['伺服器營運','玩家與派發'], patches:['伺服器營運','環境補丁']
};
function status(message,error=false){
  const area=$('console').hidden?$('auth-status'):$('status');
  area.textContent=message;area.classList.toggle('error',error);
}
function showAccess(setup){
  stopDashboard();
  $('import-player-form').reset();$('player-import').open=false;
  if($('editor').open)$('editor').close();$('gift').hidden=true;
  setupMode=setup;activePage='';env=null;account=null;intent=null;
  menu(false);$('loading').hidden=true;$('console').hidden=true;$('access').hidden=false;
  $('login').reset();$('confirm-row').hidden=!setup;field('login','confirmation').disabled=!setup;field('login','confirmation').required=setup;
  field('login','password').autocomplete=setup?'new-password':'current-password';
  field('login','password').minLength=setup?8:1;
  $('access-title').textContent=setup?'建立管理員帳號':'管理員登入';
  $('access-submit').textContent=setup?'建立帳號並登入':'登入';
  $('access-note').textContent=setup?'第一次使用，請設定帳號與至少 8 個字的密碼。':'使用這台伺服器的管理員帳號登入。';
  $('auth-status').textContent='';$('status').textContent='';
  document.title=$('access-title').textContent+'｜myRagnarok';
}
async function api(path,body,signal){
  const response=await fetch('/api/'+path,{signal,method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',
    headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  if(response.status===401&&!$('console').hidden)showAccess(false);
  const data=await response.json();
  if(!response.ok){const error=new Error(data.error||'請求失敗');error.status=response.status;throw error}
  return data;
}
function submit(id,work){
  $(id).onsubmit=async event=>{
    event.preventDefault();
    const button=$(id).querySelector('button');button.disabled=true;
    try{await work()}catch(error){status(error.message,true)}finally{button.disabled=false}
  };
}
function row(parent,cells){
  const tr=document.createElement('tr');
  const heads=parent.closest('table').tHead.rows[0].cells;
  cells.forEach((value,i)=>{const td=document.createElement('td');td.dataset.label=heads[i].textContent;if(value instanceof Node)td.append(value);else td.textContent=value;tr.append(td)});
  parent.append(tr);
}
function emptyRow(parent,message){
  const cell=parent.insertRow().insertCell();cell.colSpan=parent.closest('table').tHead.rows[0].cells.length;
  cell.className='empty';cell.textContent=message;
}
function stateBadge(label,state){
  const badge=el('span',label,'state-badge');badge.dataset.state=state;return badge;
}
function button(text,fn){
  const b=document.createElement('button');b.textContent=text;
  b.onclick=()=>Promise.resolve(fn()).catch(e=>status(e.message,true));return b;
}
function render(){
  if(activePage==='broadcast'){field('announce','message').value=env.settings.marquee;previewMessage()}
  if(env&&collectionBook&&artBook){
    for(const [kind,field] of [['gear','items'],['monsters','monsters'],['cards','cards']]){
      if(!env[field]||Array.isArray(env[field]))continue;
      for(const x of resourceEntries(kind))env[field][x.id]=x.name;
    }
    if(resourcePages[activePage])renderResources(resourcePages[activePage]);
  }
  if(env)renderCatalogPage(activePage);
}
async function save(changes){
  try{Object.assign(env,await api('environment',{revision:env.revision,changes}));render();status('已儲存設定')}
  catch(e){if(e.message.includes('重新載入')){env=await api('environment');render()}throw e}
}
async function roster(){
  const result=await api('players?q='+encodeURIComponent(field('search','q').value)+'&page='+page);
  $('counts').replaceChildren(el('span','已註冊 '+result.total+' 人'),stateBadge('線上 '+result.online+' 人','online'));
  $('roster').replaceChildren();
  result.rows.forEach(p=>{
    const player=el('span',null,'player-name');player.append(p.name);
    for(const id of p.jobs??[]){
      const job=talentBook.jobs.find(j=>j.id===id);if(job){const icon=picture(artBook.icons[job.icon]);icon.alt=job.name;icon.title=job.name;player.append(icon)}
    }
    row($('roster'),[p.id,player,stateBadge(p.online?'在線上':'離線',p.online?'online':'offline'),button('派發',()=>{
    account=p.id;intent=null;showGiftChoices(p.id,p.name,p.pets)

  })]);});
  if(!result.rows.length)emptyRow($('roster'),'沒有符合的玩家');
  $('prev').disabled=page===0;$('next').disabled=!result.more;
}
async function files(){
  const result=await api('patches');$('files').replaceChildren();
  const labels={installed:'已安裝',pending:'待安裝',changed:'內容已變更',missing:'檔案缺失'};
  for(const f of result.files)row($('files'),[button(f.filename,async()=>{
    const data=await api('patch?filename='+encodeURIComponent(f.filename));$('source').hidden=false;$('source').textContent=data.content
  }),stateBadge(labels[f.state]||f.state,f.state),f.installedAt||'—']);
  if(!result.files.length)emptyRow($('files'),'目前沒有補丁');
}
function menu(open){
  $('console').classList.toggle('menu-open',open);$('shade').hidden=!open;$('open-menu').setAttribute('aria-expanded',String(open));
  if(open)document.querySelector('nav a[aria-current=page]')?.focus();
}
$('open-menu').onclick=()=>menu(true);
$('shade').onclick=()=>{menu(false);$('open-menu').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('console').classList.contains('menu-open'))$('shade').click()});
async function showConsole(username){
  activePage=location.pathname.split('/')[2]||'dashboard';
  if(!Object.hasOwn(pages,activePage))activePage='dashboard';
  if(!['share','dashboard'].includes(activePage)){
    env=await api('environment');
    if(!collectionBook){const response=await fetch('/assets/item-library.json',{cache:'no-cache'});if(!response.ok)throw Error('目錄載入失敗');collectionBook=await response.json()}
  }
  const path='/console/'+activePage;
  if(location.pathname!==path)history.replaceState(null,'',path);
  const [group,title]=pages[activePage];
  $('operator').textContent=username;$('group').textContent=group;$('page-title').textContent=title;document.title=title+'｜myRagnarok';
  document.querySelectorAll('[data-page]').forEach(el=>el.hidden=el.dataset.page!==activePage);
  document.querySelectorAll('nav a').forEach(a=>{if(a.pathname===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  $('page-icon').src=document.querySelector('nav a[aria-current="page"] img').src;
  if(!['broadcast','patches','share','dashboard'].includes(activePage))await loadArt(activePage==='players');
  if(['gearbook','players'].includes(activePage)&&!skillBook){const res=await fetch('/assets/skill-library.json?v=3');if(!res.ok)throw Error('無法載入技能資料');skillBook=await res.json()}
  render();$('access').hidden=true;$('loading').hidden=true;$('console').hidden=false;status('');
  if(activePage==='players'){
    await roster();
    const area=document.querySelector('[data-page="players"]');
    if(!area.querySelector('#inventory-inspect')){
      const box=el('details'),panel=el('div');box.id='inventory-inspect';
      box.append(el('summary','玩家庫存與修復紀錄'),panel);area.append(box);
      box.ontoggle=()=>{if(box.open)inventoryPage(panel)};
    }
  }
  if(activePage==='dashboard')dashboardPage();
  if(activePage==='share')await sharePage();
  if(activePage==='patches')await files();
}
async function boot(){
  try{
    const session=await api('session');
    if(session.username)await showConsole(session.username);else showAccess(session.setupRequired);
  }catch(e){
    if(!$('console').hidden){status(e.message,true);return}
    $('loading').hidden=false;$('loading').firstChild.textContent='無法載入管理後台。';$('retry').hidden=false;
  }
}
submit('login',async()=>{
  const username=field('login','username').value.trim(),password=field('login','password').value;
  if(setupMode&&password!==field('login','confirmation').value)throw Error('兩次輸入的密碼不同。');
  try{
    const result=await api(setupMode?'setup':'login',{username,password});
    $('login').reset();await showConsole(result.username);
  }catch(e){if(e.status===409)await boot();throw e}
});
$('logout').onclick=async()=>{try{await api('logout',{});location.replace('/')}catch(e){status(e.message,true)}};
$('retry').onclick=boot;
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function previewMessage(){
  const input=field('announce','message'),message=input.value.trim();
  $('message-count').textContent=input.value.length+' / '+input.maxLength;
  $('message-preview').textContent=message||'跑馬燈已關閉';
  $('message-preview').classList.toggle('inactive',!message);
}
field('announce','message').oninput=previewMessage;
$('reset-announce').onclick=()=>{field('announce','message').value='';previewMessage();status('已恢復預設（關閉跑馬燈），儲存公告後生效')};
submit('announce',()=>save({marquee:field('announce','message').value.trim()}));
submit('search',async()=>{page=0;await roster()});
$('prev').onclick=()=>{page--;roster().catch(e=>status(e.message,true))};
$('next').onclick=()=>{page++;roster().catch(e=>status(e.message,true))};
submit('upload',async()=>{
  const input=field('upload','file'),f=input.files[0];if(f.size>65536)throw Error('檔案超過 64 KiB');
  await api('patches',{filename:f.name,content:await f.text()});input.value='';await files();env=await api('environment');render();status('補丁已安裝');
});
setInterval(()=>{if(env&&activePage==='players'&&!document.hidden)roster().catch(e=>status(e.message,true))},20000);

boot();
