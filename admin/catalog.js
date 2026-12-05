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
  if(entry.grades){
    const list=el('dl',null,'drop-grades');
    for(const [name,rate,precise] of entry.grades){
      const value=el('dd',rate);
      if(precise&&precise!==rate)value.title=precise;
      list.append(el('dt',name),value);
    }
    btn.append(list);
  }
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
  $('edit-title').dataset.context=pages[activePage][1];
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
function showGiftChoices(recipient,name,owned=[]){
  edit({name:'派送至 '+name},body=>{
    const tabs=el('div',null,'gallery-tools'),grid=el('div'),selection=el('p','請選擇贈禮');
    body.append(tabs,grid,selection);
    const quantity=inputField(body,'數量',1,{min:1,max:100,step:1,required:true}),quality=qualityField(body,0,false);
    let kind,selected;
    const destination=librarySelect(body,'寵物派送方式',[['mail','派送到信箱'],['collection','直接加入收藏（保留出戰設定）']],'mail');
    const direct=()=>kind==='pets'&&destination.value==='collection';
    const update=()=>{
      destination.parentElement.hidden=kind!=='pets';
      quantity.disabled=quantity.parentElement.hidden=direct();
      $('edit-confirm').textContent=direct()?'加入寵物收藏':'派送到信箱';
    };
    destination.onchange=update;
    function tab(k){
      kind=k;update();selected=null;selection.textContent='請選擇贈禮';quality.parentElement.hidden=k!=='gear';
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.kind===k));
      gallery(grid,resourceEntries(k).filter(e=>!e.rule.disabled),entry=>{selected=entry;selection.textContent='已選擇 '+entry.name+' · '+(entry.displayId??entry.id)+(kind==='pets'&&owned?.includes(entry.id)?' · 已收藏':'')},{label:'搜尋名稱或編號'});
    }
    for(const k of ['gear','pets','cards']){const b=el('button',collections[k][1]);b.type='button';b.dataset.kind=k;b.onclick=()=>tab(k);tabs.append(b)}
    tab('gear');$('edit-confirm').textContent='派送到信箱';
    return async()=>{
      if(!selected)throw Error('請先選擇贈禮');
      const data={account:recipient,quantity:direct()?1:Number(quantity.value),delivery:direct()?'collection':'mail',...(kind==='gear'?{item:Number(selected.id),quality:Number(quality.value)}:kind==='cards'?{card:Number(selected.id)}:{pet:selected.id})};
      const key=JSON.stringify(data);if(intent?.key!==key)intent={key,id:crypto.randomUUID()};
      const receipt=await api('gifts',{...data,requestId:intent.id});intent=null;
      if(direct()){
        status(name+' 已收藏 '+selected.name+(receipt.owned?' · 未重複派發':' · 紀錄 '+receipt.id));
        await roster();return;
      }
      status(name+' 的信箱已收到 '+selected.name+' × '+quantity.value+' · 郵件 '+receipt.id);
    };
  });
}
function renderCatalogPage(page){
  if(page==='difficulty'){
    const [global,...stages]=stageEntries(),host=$('stage-gallery');
    let defaults=host.querySelector('.stage-default'),maps=host.querySelector('.stage-maps');
    if(!maps){defaults=el('div',null,'stage-default');maps=el('div',null,'stage-maps');host.append(defaults,maps)}
    defaults.replaceChildren(tile({...global,symbol:'×',detail:'單人難度上限',facts:[['目前倍率',String(env.settings.difficulty??env.difficultyDefault)+' ×']]},editStage));
    gallery(maps,stages,editStage,{label:'搜尋副本名稱或代號',filter:true});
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
}
document.addEventListener('DOMContentLoaded',()=>{for(const id of ['edit-close','edit-cancel'])$(id).onclick=()=>$('editor').close()});

function librarySelect(host,label,options,value){
  const wrap=el('label',label),select=el('select');select.setAttribute('aria-label',label);for(const [key,text] of options)select.add(new Option(text,key));
  select.value=value;wrap.append(select);host.append(wrap);return select;
}

function pngField(host,label,original,onChange){
  const wrap=el('label',label),file=el('input');file.type='file';file.accept='image/png';wrap.append(file);host.append(wrap);
  const img=el('img');img.width=64;img.height=64;img.alt=label+'預覽';host.append(img);
  function preview(src){img.hidden=!src;if(src)img.src=src;else img.removeAttribute('src')}
  preview(original);
  let pending=Promise.resolve();
  file.onchange=()=>{
    const f=file.files[0];if(!f)return;
    file.setCustomValidity('');
    pending=(async()=>{
      if(f.size>73728)throw Error('圖片上限為 72 KiB');
      const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('無法讀取圖片'));r.readAsDataURL(f)});
      if(!data.startsWith('data:image/png;base64,iVBORw0KGgo'))throw Error('請選擇 PNG 檔');
      const check=new Image();check.src=data;await check.decode();
      if(check.width>512||check.height>512)throw Error('尺寸上限為 512 × 512');
      preview(data);onChange(data);
    })().catch(e=>{file.setCustomValidity(e.message);file.reportValidity()});
  };
  return {preview,clear:()=>{file.value='';file.setCustomValidity('')},check:async()=>{await pending;if(!file.validity.valid)throw Error(file.validationMessage)}};
}
