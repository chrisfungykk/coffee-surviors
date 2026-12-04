'use strict';
let artBook, talentBook;
async function loadArt(skills) {
  async function get(file) {
    const res=await fetch('/assets/'+file,{cache:'no-cache'});
    if(!res.ok)throw Error('無法載入遊戲圖鑑');
    return res.json();
  }
  [artBook,talentBook]=await Promise.all([artBook||get('art.json'),talentBook||(skills?get('talents.json'):null)]);
}
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function picture(src,label='') {
  if(Array.isArray(src)){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),img=document.createElementNS(ns,'image');
    const [w,h,size]=artBook.sheet;
    svg.setAttribute('viewBox',[...src,size,size].join(' '));svg.setAttribute('aria-hidden','true');
    img.setAttribute('href','/assets/monsters.png');img.setAttribute('width',w);img.setAttribute('height',h);
    svg.append(img);return svg;
  }
  if(!src)return el('span',label,'art-fallback');
  const img=el('img');img.src=src;img.alt='';img.loading='lazy';return img;
}
const fold=s=>String(s).normalize('NFKC').toLocaleLowerCase().trim();
function matches(query,text){
  const name=fold(text);
  return fold(query).split(/\s+/).every(part=>{
    if(name.includes(part))return true;
    let i=0;for(const ch of name)if(ch===part[i]&&++i===part.length)return true;
    return !part;
  });
}
function tile(entry,onPick){
  const btn=el('button',null,'asset-tile');btn.type='button';btn.dataset.id=entry.id;
  const figure=el('span',null,'asset-figure');figure.append(picture(entry.img,entry.symbol));
  btn.append(figure,el('strong',entry.name));
  if(entry.detail)btn.append(el('small',entry.detail));
  if(entry.facts){
    const facts=el('dl',null,'catalog-facts');
    for(const [label,value] of entry.facts)facts.append(el('dt',label),el('dd',value));
    btn.append(facts);
  }
  if(entry.meter!==undefined){
    const track=el('span',null,'rate-track'),fill=el('span');
    track.setAttribute('aria-hidden','true');fill.style.width=entry.meter+'%';track.append(fill);btn.append(track);
  }
  if(entry.custom)btn.append(el('span','已自訂','custom-label'));
  if(entry.grades){const list=el('dl',null,'drop-grades');for(const [name,rate] of entry.grades)list.append(el('dt',name),el('dd',rate));btn.append(list)}
  if(entry.selected!=null)btn.setAttribute('aria-pressed',String(entry.selected));
  if(entry.disabled)btn.disabled=true;
  btn.onclick=()=>onPick(entry,btn);
  return btn;
}
function gallery(host,entries,onPick,{label='搜尋名稱或編號',filter=false,search=true}={}){
  const oldText=host.querySelector('input[type=search]')?.value||'';
  const wasFiltered=host.querySelector('input[type=checkbox]')?.checked||false;
  host.replaceChildren();
  const bar=el('div',null,'gallery-tools'),box=el('input');box.type='search';box.placeholder=label;box.setAttribute('aria-label',label);box.value=oldText;
  const check=el('input');check.type='checkbox';check.checked=wasFiltered;
  if(search)bar.append(box);
  if(filter){const lbl=el('label');lbl.append(check,'只看已自訂');bar.append(lbl)}
  const count=el('small');count.setAttribute('aria-live','polite');bar.append(count);
  const grid=el('div',null,'asset-grid');const more=el('button','顯示更多','more-assets');more.type='button';
  host.append(bar,grid,more);
  let limit=48;
  function draw(){
    const rows=entries.filter(x=>(!filter||!check.checked||x.custom)&&matches(box.value,x.name+' '+x.id+' '+(x.keywords||'')));
    count.textContent=rows.length+' 筆';grid.replaceChildren(...rows.slice(0,limit).map(x=>tile(x,onPick)));
    if(!rows.length)grid.append(el('p','找不到符合的項目。','muted'));
    more.hidden=rows.length<=limit;
  }
  box.oninput=check.onchange=()=>{limit=48;draw()};box.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
  more.onclick=()=>{limit+=48;draw()};draw();
}
function resetButton(parent,action,title='恢復預設值'){
  const button=el('button',title,'field-reset');button.type='button';button.onclick=action;parent.append(button);return button;
}
function inputField(parent,title,value,options={},baseline){
  const label=el('label',title),input=el('input');Object.assign(input,{type:'number',step:'any',value:value??''},options);label.append(input);parent.append(label);
  if(baseline!==undefined){const pair=el('div',null,'field-pair');parent.append(pair);pair.append(label);const reset=resetButton(pair,()=>{input.value=String(baseline);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));input.dispatchEvent(new Event('restore-default'))},'還原此欄');reset.title=title+'恢復預設值'}
  return input;
}
function readNumber(field){return field.value===''?null:Number(field.value)}
function edit(entry,build){
  const dialog=$('editor'),body=$('edit-body'),confirm=$('edit-confirm');
  dialog.dataset.pageEditor=activePage;
  dialog.classList.remove('equipment-editor');
  $('edit-title').dataset.context=pages[activePage][1];
  $('edit-form').querySelector('.equipment-reset-all')?.remove();
  $('edit-title').textContent=entry.name;$('edit-art').replaceChildren(picture(entry.img,entry.symbol));
  body.replaceChildren();$('edit-error').textContent='';confirm.disabled=false;confirm.textContent='確認套用';
  const commit=build(body);dialog.showModal();
  $('edit-form').onsubmit=async event=>{
    event.preventDefault();confirm.disabled=true;$('edit-error').textContent='';
    try{await commit();dialog.close()}catch(error){$('edit-error').textContent=error.message}finally{confirm.disabled=false}
  };
}
function qualityField(parent,value,random){
  const label=el('label','裝備品質'),select=el('select');select.name='quality';
  if(random)select.add(new Option('依遊戲規則隨機',''));
  env.qualities.forEach((name,index)=>select.add(new Option(name,String(index))));
  select.value=String(value??(random?'':0));label.append(select);parent.append(label);return select;
}
function dropEntries(kind) {
  const isCard=kind==='cardRates',names=isCard?env.cards:env.items,images=isCard?artBook.cards:artBook.items;
  return Object.entries(names).map(([id,name])=>{
    const rule=env.settings[kind][id], custom=rule!=null;
    if(!isCard)return {id,name,img:images[id],custom:custom||!!env.settings.equipmentRates?.[id],...equipmentSummary(id)};
    const sources=nativeCardRates(id);
    const facts=custom?[[rule.scope==='kill'?'每隻來源怪物':'每場結算',displayRate(rule.rate??rule)]]:
      sources.map(([key,r])=>[env.monsters[key],displayRate(r.rate)]);
    return {id,name,img:images[id],custom,detail:'#'+id,keywords:sources.map(([key])=>key+' '+env.monsters[key]).join(' '),
      facts:facts.length?facts:[['無原始來源','0%']]};
  });
}
function nativeCardRates(id){return Object.entries(env.cardSources).filter(([,r])=>String(r.id)===String(id))}
function editDrop(kind,item){
  edit(item,body=>{
    const current=env.settings[kind][item.id],parent=body;
    if(kind==='drops'){
      $('editor').classList.add('equipment-editor');
      $('edit-title').dataset.context='裝備掉落 / #'+item.id;
      body=el('details',null,'common-drop-rule');
      body.append(el('summary','共用掉落規則（所有品級）'));
    }
    const isCard=kind==='cardRates',sources=isCard?nativeCardRates(item.id):[],rates=[...new Set(sources.map(([,r])=>r.rate))];
    if(isCard){
      const section=el('section',null,'source-ledger'),facts=el('dl',null,'catalog-facts');
      for(const [key,r] of sources)facts.append(el('dt',env.monsters[key]),el('dd',displayRate(r.rate)));
      if(!sources.length)facts.append(el('dt','無原始來源'),el('dd','0%'));
      section.append(el('h3','原始掉落來源'),facts,el('p','一般難度、無尋寶加成。','help'));parent.append(section);
      body=el('section',null,'editor-fields');body.append(el('h3','掉落設定'));parent.append(body);
    }
    const label=el('label','判定時機'),scope=el('select');
    const baseline=isCard&&rates.length===1?rates[0]:0;
    scope.add(new Option('遊戲預設','native'));scope.add(new Option('每場結算','run'));scope.add(new Option('每隻來源怪物','kill'));
    scope.value=current==null?'native':current?.scope??'run';label.append(scope);body.append(label);
    const rate=inputField(body,isCard&&rates.length<=1?'掉落機率（%）':'共用自訂機率（%）',current?.rate??current??baseline,{name:'rate',min:0,max:100,required:true});
    const quality=kind==='drops'?qualityField(body,current?.quality,true):null;
    if(!isCard)body.append(el('p','遊戲預設依來源與品級判定掉落。額外每場掉落預設為 0%。','help'));
    const resetCommon=()=>{scope.value='native';rate.value=baseline;if(quality)quality.value=''};
    rate.oninput=()=>{if(scope.value==='native')scope.value=isCard?'kill':'run'};
    if(quality)quality.onchange=()=>{if(scope.value==='native'&&quality.value!=='')scope.value='run';grades?.refresh()};
    scope.onchange=()=>{if(scope.value==='native')resetCommon();grades?.refresh()};
    const rule=()=>scope.value==='native'?null:{scope:scope.value,rate:Number(rate.value),...(quality&&quality.value!==''?{quality:Number(quality.value)}:{})};
    const grades=kind==='drops'?equipmentRateEditor(parent,item.id,rule):null;
    if(grades){
      parent.append(body);
      const footer=$('edit-form').querySelector('footer');
      const reset=resetButton(footer,()=>{resetCommon();grades.reset()},'還原整件裝備');
      reset.classList.add('equipment-reset-all');
      reset.setAttribute('aria-label','恢復此裝備全部預設值');
      footer.prepend(reset);
    }else resetButton(body,resetCommon);
    if(grades)for(const control of [scope,rate,quality])control.addEventListener('input',grades.refresh);
    return ()=>save({[kind]:{[item.id]:rule()},...(grades?{equipmentRates:{[item.id]:grades.value()}}:{})});
  });
}
function stageDefault(id){return id?(env.settings.difficulty??env.stageDefaults[id]):env.difficultyDefault}
function stageEntries(){
  return [{id:'',name:'全部副本',symbol:'全部',detail:(env.settings.difficulty??env.difficultyDefault)+' 倍單人上限'},...Object.entries(env.stages).map(([id,name])=>{
    const count=env.settings.stageMonsters[id]?.length??0,cap=env.settings.stages[id];
    return {id,name,img:artBook.stages[id]??artBook.monsters[artBook.nativeMonsters[id]?.[0]],symbol:'副本',custom:cap!=null||count>0,detail:((cap??stageDefault(id))+' 倍上限')+(count?' · 新增 '+count+' 種怪物':'')};
  })];
}
function editStage(item){
  edit(item,body=>{
    const id=item.id,base=stageDefault(id),current=id?env.settings.stages[id]:env.settings.difficulty;
    const cap=inputField(body,'最高難度倍率',current??base,{name:'cap',min:1,max:20,step:.01,required:true},base);
    if(!id)body.append(el('p','遊戲預設單人上限 '+env.difficultyDefault+' 倍、隊伍 '+env.partyDifficultyDefault+' 倍。劇情與競技場預設為 1 倍。','help'));
    else body.append(el('p','恢復後採用'+(env.settings.difficulty!=null?'全域設定':'副本原始設定')+' '+base+' 倍。','help'));
    let inherit=current==null,resetMonsters=()=>{};
    cap.oninput=()=>{inherit=false};cap.addEventListener('restore-default',()=>{inherit=true});
    const selected=new Set(env.settings.stageMonsters[id]||[]);
    if(id&&id!=='mvp_arena'&&id!=='endless'){
      body.append(el('h3','副本怪物'),el('p','已勾選的額外怪物會加入一般出怪波次，沿用該怪原有的掉落表。','help'));
      const original=new Set(artBook.nativeMonsters[id]),host=el('div'),entries=Object.entries(env.monsters).map(([key,name])=>({
        id:key,name,img:artBook.monsters[key],selected:original.has(key)||selected.has(key),disabled:original.has(key),detail:original.has(key)?'原有怪物':selected.has(key)?'已加入':'可加入'
      }));
      host.className='monster-gallery';body.append(host);
      const draw=()=>gallery(host,entries,(m,b)=>{if(selected.has(m.id))selected.delete(m.id);else selected.add(m.id);
        m.selected=selected.has(m.id);m.detail=m.selected?'已加入':'可加入';b.setAttribute('aria-pressed',String(m.selected));b.querySelector('small').textContent=m.detail;
      },{label:'搜尋怪物名稱或代號'});draw();
      resetMonsters=()=>{selected.clear();for(const m of entries){m.selected=original.has(m.id);m.detail=m.selected?'原有怪物':'可加入'}draw()};
    }
    resetButton(body,()=>{cap.value=base;inherit=true;resetMonsters()});
    const limit=()=>inherit?null:Number(cap.value);
    return ()=>save(id?{stages:{[id]:limit()},...(['mvp_arena','endless'].includes(id)?{}:{stageMonsters:{[id]:selected.size?[...selected]:null}})}:{difficulty:limit()});
  });
}
function showGiftChoices(recipient){
  const host=$('gift-gallery'),pet={id:'dark_snake_lord',name:'墨蛇君',img:artBook.monsters.dark_snake_lord_pet,detail:'寵物'};
  gallery(host,[pet,...Object.entries(env.items).map(([id,name])=>({id,name,img:artBook.items[id],detail:'裝備 · '+id}))],entry=>{
    edit(entry,body=>{
      body.append(el('p',$('recipient').textContent));
      const qty=entry===pet?null:inputField(body,'派發數量',1,{name:'quantity',min:1,max:100,step:1,required:true});
      const quality=qty?qualityField(body,0,false):null;
      if(qty)resetButton(body,()=>{qty.value='1';quality.value='0'});
      return async()=>{
        const data=qty?{account:recipient,item:Number(entry.id),quantity:Number(qty.value),quality:Number(quality.value)}:{account:recipient,pet:entry.id};
        const key=JSON.stringify(data);if(intent?.key!==key)intent={key,id:crypto.randomUUID()};
        const res=await api('gifts',{...data,requestId:intent.id});intent=null;$('gift').hidden=true;status('已送至玩家信箱 · '+entry.name+(qty?' · '+env.qualities[Number(quality.value)]+' × '+qty.value:'')+' · 郵件編號 '+res.id);
      };
    });
  },{label:'搜尋裝備、寵物名稱或編號'});
}
function renderCatalogPage(page){
  if(page==='difficulty'){
    const [global,...stages]=stageEntries(),host=$('stage-gallery');
    let defaults=host.querySelector('.stage-default'),maps=host.querySelector('.stage-maps');
    if(!maps){defaults=el('div',null,'stage-default');maps=el('div',null,'stage-maps');host.append(defaults,maps)}
    defaults.replaceChildren(tile({...global,symbol:'×',detail:'單人難度上限',facts:[['目前倍率',String(env.settings.difficulty??env.difficultyDefault)+' ×']]},editStage));
    gallery(maps,stages,editStage,{label:'搜尋副本名稱或代號',filter:true});
  }
  if(page==='equipment'||page==='cards'){
    const kind=page==='cards'?'cardRates':'drops';
    gallery($(page==='cards'?'card-gallery':'equipment-gallery'),dropEntries(kind),x=>editDrop(kind,x),{filter:true});
  }
  if(page==='refine'){
    const entries=env.refineDefault.map((rate,i)=>({id:String(i+1),name:'精煉 +'+(i+1),img:artBook.ores[i<4?1010:i<7?1011:984],detail:(env.settings.refine[i+1]??rate)+'%',meter:env.settings.refine[i+1]??rate,custom:env.settings.refine[i+1]!=null}));
    gallery($('refine-gallery'),entries,x=>edit(x,body=>{
      if(Number(x.id)>=8){const ores=el('div',null,'ore-pair');ores.append(picture(artBook.ores[984]),'武器',picture(artBook.ores[985]),'防具');body.append(ores)}
      const standard=env.refineDefault[Number(x.id)-1];
      const rate=inputField(body,'成功率（%）',env.settings.refine[x.id]??standard,{min:0,max:100,required:true});
      const preview=el('div',null,'refine-preview'),meter=el('meter');
      meter.min=0;meter.max=100;meter.setAttribute('aria-label','精煉成功率預覽');
      preview.append(el('span','遊戲預設 '+standard+'%'),meter);body.append(preview);
      const update=()=>{meter.value=rate.valueAsNumber||0};rate.oninput=update;update();
      resetButton(body,()=>{rate.value=standard;update()});
      return ()=>save({refine:{[x.id]:Number(rate.value)===standard?null:Number(rate.value)}});
    }),{search:false});
  }
  if(page==='skills')renderSkillPage();
  if(page==='rewards')renderRewards();
}
document.addEventListener('DOMContentLoaded',()=>{for(const id of ['edit-close','edit-cancel'])$(id).onclick=()=>$('editor').close()});
