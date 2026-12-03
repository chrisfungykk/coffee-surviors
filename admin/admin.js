'use strict';
const $=id=>document.getElementById(id);
const field=(id,name)=>$(id).elements.namedItem(name);
let token='',env,page=0,account=null,tab='balance',intent=null;
const status=(message,error=false)=>{ $('status').textContent=message;$('status').classList.toggle('error',error) };
async function api(path,body){
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{
    Authorization:'Bearer '+token,...body?{'Content-Type':'application/json'}:{}
  },body:body?JSON.stringify(body):undefined});
  if(response.status===401){token='';$('console').hidden=true;$('login').hidden=false;$('logout').hidden=true}
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'請求失敗');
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
function render(){
  cap();drop('drops');drop('cardRates');field('announce','message').value=env.settings.marquee;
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
async function select(name){
  tab=name;
  for(const el of document.querySelectorAll('section'))el.hidden=el.id!==name;
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===name)));
  if(name==='players')await roster();if(name==='patches')await files();
}
submit('login',async()=>{
  const input=field('login','token');
  const pasted=input.value.trim();
  const assignment=/^(?:export\s+)?COFFEE_ADMIN_TOKEN\s*=\s*(.*)$/.exec(pasted);
  token=assignment?assignment[1].trim().replace(/^(["'])(.*)\1$/,'$2'):pasted;
  env=await api('environment');input.value='';
  const s=field('difficulty','stage');s.replaceChildren(new Option('全部副本',''));
  Object.entries(env.stages).forEach(([id,name])=>s.add(new Option(name+' · '+id,id)));
  for(const catalog of ['items','cards'])$(catalog).replaceChildren(...Object.entries(env[catalog]).map(([id,name])=>new Option(name,id+' · '+name)));
  $('console').hidden=false;$('login').hidden=true;$('logout').hidden=false;render();await select('balance');status('');
});
$('logout').onclick=()=>location.reload();
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>select(b.dataset.tab).catch(e=>status(e.message,true)));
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
setInterval(()=>{if(token&&tab==='players'&&!document.hidden)roster().catch(e=>status(e.message,true))},20000);
