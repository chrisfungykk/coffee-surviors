'use strict';
const $=id=>document.getElementById(id);
const field=(id,name)=>$(id).elements.namedItem(name);
let env,page=0,account=null,intent=null,setupMode=false,activePage='';
const pages={
  difficulty:['遊戲設定','副本難度'], equipment:['遊戲設定','裝備掉落'], cards:['遊戲設定','卡片掉落'],
  refine:['遊戲設定','精煉成功率'], broadcast:['伺服器營運','跑馬燈'], players:['伺服器營運','玩家與派發'], patches:['伺服器營運','環境補丁']
};
function status(message,error=false){
  const area=$('console').hidden?$('auth-status'):$('status');
  area.textContent=message;area.classList.toggle('error',error);
}
function showAccess(setup){
  setupMode=setup;activePage='';env=null;account=null;intent=null;
  menu(false);$('loading').hidden=true;$('console').hidden=true;$('access').hidden=false;
  $('login').reset();$('confirm-row').hidden=!setup;field('login','confirmation').disabled=!setup;field('login','confirmation').required=setup;
  field('login','password').autocomplete=setup?'new-password':'current-password';
  field('login','password').minLength=setup?8:1;
  $('access-title').textContent=setup?'建立管理員帳號':'管理員登入';
  $('access-submit').textContent=setup?'建立帳號並登入':'登入';
  $('access-note').textContent=setup?'第一次使用，請設定帳號與至少 8 個字的密碼。':'使用這台伺服器的管理員帳號登入。';
  $('auth-status').textContent='';$('status').textContent='';
  document.title=$('access-title').textContent+'｜Coffee RO';
}
async function api(path,body){
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',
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
  for(const value of cells){const td=document.createElement('td');if(value instanceof Node)td.append(value);else td.textContent=value;tr.append(td)}
  parent.append(tr);
}
function button(text,fn){
  const b=document.createElement('button');b.textContent=text;
  b.onclick=()=>Promise.resolve(fn()).catch(e=>status(e.message,true));return b;
}
const chosen=id=>{
  const raw=field(id,'item').value.trim(),key=raw.split(' · ')[0];
  const catalog=id==='cardRates'?env.cards:env.items;
  if(Object.hasOwn(catalog,key))return key;
  const matches=Object.keys(catalog).filter(i=>catalog[i]===raw);
  if(matches.length===1)return matches[0];
  throw Error('請從清單選擇名稱或輸入編號');
};
function cap(){const stage=field('difficulty','stage').value;field('difficulty','cap').value=(stage?env.settings.stages[stage]:env.settings.difficulty)??''}
function drop(id){
  let rule;
  try{rule=env.settings[id][chosen(id)]}catch{}
  field(id,'rate').value=rule?.rate??rule??'';
  field(id,'scope').value=rule?.scope??'run';
}
function emptyRow(body,text,columns){
  const cell=body.insertRow().insertCell();cell.colSpan=columns;cell.className='empty';cell.textContent=text;
}
function renderLists(){
  const caps=$('caps-list');caps.replaceChildren();
  row(caps,['全部副本',env.settings.difficulty==null?'遊戲預設':env.settings.difficulty+' 倍']);
  for(const [stage,value] of Object.entries(env.settings.stages))row(caps,[env.stages[stage]||stage,value+' 倍']);
  for(const id of ['drops','cardRates']){
    const list=$(id+'-list'),catalog=id==='drops'?env.items:env.cards;list.replaceChildren();
    for(const [item,rule] of Object.entries(env.settings[id])){
      const name=item+' · '+(catalog[item]||item);
      const edit=button(name,()=>{field(id,'item').value=name;drop(id);field(id,'rate').focus()});
      row(list,[edit,rule?.scope==='kill'?'每隻來源怪物':'每場結算',(rule?.rate??rule)+'%']);
    }
    if(!list.rows.length)emptyRow(list,'目前全部使用遊戲預設掉落率',3);
  }
}
function render(){
  renderLists();cap();drop('drops');drop('cardRates');field('announce','message').value=env.settings.marquee;
  const grid=document.querySelector('.rates');grid.replaceChildren();
  env.refineDefault.forEach((rate,i)=>{
    const l=document.createElement('label');l.textContent='+'+(i+1)+' (%)';
    const input=document.createElement('input');Object.assign(input,{type:'number',min:'0',max:'100',step:'any',name:String(i+1),placeholder:String(rate),value:env.settings.refine[i+1]??''});l.append(input);grid.append(l);
  });
}
async function save(changes){
  try{Object.assign(env,await api('environment',{revision:env.revision,changes}));render();status('已儲存設定')}
  catch(e){if(e.message.includes('重新載入')){env=await api('environment');render()}throw e}
}
async function roster(){
  const result=await api('players?q='+encodeURIComponent(field('search','q').value)+'&page='+page);
  $('counts').textContent='已註冊 '+result.total+' 人　線上 '+result.online+' 人';
  $('roster').replaceChildren();
  result.rows.forEach(p=>row($('roster'),[p.id,p.name,p.online?'在線上':'離線',button('派發',()=>{
    account=p.id;intent=null;$('gift').reset();giftKind();$('gift').hidden=false;$('recipient').textContent='收件人　'+p.name+'（'+p.id+'）';field('gift','kind').focus()
  })]));
  $('prev').disabled=page===0;$('next').disabled=!result.more;
}
async function files(){
  const result=await api('patches');$('files').replaceChildren();
  const labels={installed:'已安裝',pending:'待安裝',changed:'內容已變更',missing:'檔案缺失'};
  for(const f of result.files)row($('files'),[button(f.filename,async()=>{
    const data=await api('patch?filename='+encodeURIComponent(f.filename));$('source').hidden=false;$('source').textContent=data.content
  }),labels[f.state],f.installedAt||'—']);
}
function menu(open){
  $('console').classList.toggle('menu-open',open);$('shade').hidden=!open;$('open-menu').setAttribute('aria-expanded',String(open));
  if(open)document.querySelector('nav a[aria-current=page]')?.focus();
}
$('open-menu').onclick=()=>menu(true);
$('shade').onclick=()=>{menu(false);$('open-menu').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('console').classList.contains('menu-open'))$('shade').click()});
async function showConsole(username){
  env=await api('environment');
  activePage=location.pathname.split('/')[2]||'difficulty';
  if(!Object.hasOwn(pages,activePage))activePage='difficulty';
  const path='/console/'+activePage;
  if(location.pathname!==path)history.replaceState(null,'',path);
  const [group,title]=pages[activePage];
  $('operator').textContent=username;$('group').textContent=group;$('page-title').textContent=title;document.title=title+'｜Coffee RO';
  document.querySelectorAll('[data-page]').forEach(el=>el.hidden=el.dataset.page!==activePage);
  document.querySelectorAll('nav a').forEach(a=>{if(a.pathname===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const stages=field('difficulty','stage');stages.replaceChildren(new Option('全部副本',''));
  Object.entries(env.stages).forEach(([id,name])=>stages.add(new Option(name+' · '+id,id)));
  for(const catalog of ['items','cards'])$(catalog).replaceChildren(...Object.entries(env[catalog]).map(([id,name])=>new Option(name,id+' · '+name)));
  render();$('access').hidden=true;$('loading').hidden=true;$('console').hidden=false;status('');
  if(activePage==='players')await roster();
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
field('difficulty','stage').onchange=cap;
const numeric=input=>input.value===''?null:Number(input.value);
submit('difficulty',()=>{const k=field('difficulty','stage').value,v=numeric(field('difficulty','cap'));return save(k?{stages:{[k]:v}}:{difficulty:v})});
for(const id of ['drops','cardRates']){
  field(id,'item').oninput=()=>drop(id);
  submit(id,()=>{
    const rate=numeric(field(id,'rate')),scope=field(id,'scope').value;
    return save({[id]:{[chosen(id)]:rate===null?null:{rate,scope}}});
  });
}
submit('refine',()=>save({refine:Object.fromEntries([...document.querySelectorAll('.rates input')].map(n=>[n.name,numeric(n)]))}));
submit('announce',()=>save({marquee:field('announce','message').value.trim()}));
submit('search',async()=>{page=0;await roster()});
$('prev').onclick=()=>{page--;roster().catch(e=>status(e.message,true))};
$('next').onclick=()=>{page++;roster().catch(e=>status(e.message,true))};
function giftKind(){
  const pet=field('gift','kind').value!=='gear';
  for(const name of ['item','quantity']){
    const input=field('gift',name);input.disabled=pet;input.closest('label').hidden=pet;
  }
}
field('gift','kind').onchange=giftKind;
submit('gift',async()=>{
  const kind=field('gift','kind').value;
  const data=kind==='gear'?{account,item:Number(chosen('gift')),quantity:Number(field('gift','quantity').value)}:{account,pet:kind};
  const key=JSON.stringify(data);
  if(intent?.key!==key)intent={key,id:crypto.randomUUID()};
  const result=await api('gifts',{...data,requestId:intent.id});
  status('已派送至玩家 '+data.account+' 的遊戲信箱。郵件編號 '+result.id);
  if(account===data.account){intent=null;$('gift').hidden=true}
});
submit('upload',async()=>{
  const input=field('upload','file'),f=input.files[0];if(f.size>65536)throw Error('檔案超過 64 KiB');
  await api('patches',{filename:f.name,content:await f.text()});input.value='';await files();env=await api('environment');render();status('補丁已安裝');
});
setInterval(()=>{if(env&&activePage==='players'&&!document.hidden)roster().catch(e=>status(e.message,true))},20000);

boot();
