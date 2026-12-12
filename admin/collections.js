'use strict';
let collectionBook;
const collections={gear:['gearLibrary','裝備'],cards:['cardLibrary','卡片'],pets:['petLibrary','寵物'],monsters:['monsterLibrary','怪物']};
const resourcePages={gearbook:'gear',cardbook:'cards',petbook:'pets',mobbook:'monsters'};
const attrNames={atk:'物理攻擊',matk:'魔法攻擊',def:'防禦',wlv:'武器等級',elv:'裝備等級',level:'等級',hp:'生命',speed:'速度',damage:'傷害',exp:'經驗',radius:'半徑',scale:'大小',str:'力量',agi:'敏捷',vit:'體力',int:'智力',dex:'靈巧',luk:'幸運',crit:'暴擊率',pierce:'穿透',cd:'冷卻縮減',area:'範圍',armor:'護甲',spd:'移速',flee:'迴避',discovery:'尋寶率'};
function resourceEntries(kind){
  const [group,label]=collections[kind],catalog=collectionBook[kind],rules=env.settings[group]??{};
  return [...new Set([...Object.keys(catalog),...Object.keys(rules)])].map(id=>{
    const rule=rules[id]??{},base=rule.template??id,meta=catalog[base]??{},mob=env.settings.monsterLibrary?.[id]?.template??id;
    const ms008=kind==='pets'&&meta.sprite==='pet_ms008',displayId=ms008?'NPC 008':id;
    return {id,displayId,rule,meta,name:rule.name??meta.name??id,img:rule.icon??(kind==='gear'?artBook.items[base]:kind==='cards'?artBook.cards[base]:ms008?'/assets/ms008.png':artBook.monsters[mob]),custom:!!rules[id],detail:(rule.disabled?'已停用 · ':'')+label+' · '+(meta.slot??'')+' #'+displayId};
  });
}
function resourceSection(host,title){
  const section=el('details');section.append(el('summary',title));host.append(section);return section;
}
function textControl(host,title,value,multi=false){
  const label=el('label',title),input=el(multi?'textarea':'input');input.value=value??'';label.append(input);host.append(label);return input;
}
function checkControl(host,title,checked){
  const label=el('label'),input=el('input');input.type='checkbox';input.checked=checked;label.append(input,document.createTextNode(title));host.append(label);return input;
}
function chooseResource(kind){
  const [group,label]=collections[kind],pet=kind==='pets',options=resourceEntries(pet?'monsters':kind).filter(e=>pet?!e.rule.disabled&&!collectionBook.pets[e.id]&&!env.settings[group]?.[e.id]:collectionBook[kind][e.id]);
  edit({name:pet?'選擇寵物的怪物外觀':'選擇'+label+'範本'},host=>{
    const grid=el('div');host.append(grid);$('edit-confirm').hidden=true;
    $('editor').addEventListener('close',()=>$('edit-confirm').hidden=false,{once:true});
    gallery(grid,options,e=>{const random=crypto.getRandomValues(new Uint32Array(2));let id=pet?e.id:kind==='monsters'?'mob_'+Array.from(random,x=>x.toString(16).padStart(8,'0')).join(''):String(10000000+random[0]%90000000);
      if(!pet&&(env.settings[group]?.[id]||collectionBook[kind][id]))return chooseResource(kind);
      $('editor').close();queueMicrotask(()=>{openResource(kind,{id,meta:pet?{bonuses:[]}:collectionBook[kind][e.id],name:e.name,img:e.img,rule:pet?{monster:e.id,egg:100000000+random[1]%900000000}:{template:e.id}},true);$('edit-confirm').hidden=false});
    },{label:'搜尋名稱或代號'});return ()=>{};
  });
}
function renderResources(kind){
  const host=$('resource-'+kind);
  let grid=host.querySelector('.resource-list');
  if(!grid){
    if(kind!=='monsters'){
      const add=el('button','新增'+collections[kind][1]);
      add.onclick=()=>chooseResource(kind);
      host.append(add);
    }
    grid=el('div',null,'resource-list');
    host.append(grid);
  }
  gallery(grid,resourceEntries(kind),e=>openResource(kind,e),{filter:true});
}
function numberGroup(host,title,entries,overrides){
  const box=resourceSection(host,title),fields=[];
  for(const [key,original,label,integer] of entries){
    const input=inputField(box,label??attrNames[key]??key,overrides?.[key]??original,integer?{min:0,max:100,step:1}:{step:'any'},original);
    fields.push([key,input,original]);
  }
  return ()=>Object.fromEntries(fields.filter(([,v,n])=>v.value!==''&&Number(v.value)!==n).map(([key,v])=>[key,Number(v.value)]));
}
const gradeCount=q=>env.settings.gradeAffixCounts?.[q]??collectionBook.affixCounts[q];
const gradeBadge=q=>el('span',collectionBook.qualities[q],'roll-grade grade-'+q);
function rollButton(parent,text,fn,cls='roll-button'){
  const btn=el('button',text,cls);btn.type='button';btn.onclick=fn;parent.append(btn);return btn;
}
function rollCountField(value,label,max=15){
  const input=el('input');
  Object.assign(input,{type:'number',min:0,max,step:1,value,required:true,inputMode:'numeric'});
  input.setAttribute('aria-label',label);return input;
}
function affixEditor(host,rule){
  const section=el('section',null,'roll-editor'),rows=structuredClone(rule.affixes??{});
  const names=collectionBook.qualities,percent=k=>['crit','pierce','area','spd','flee','discovery','basic'].includes(k)||k.startsWith('skill:');
  const options=[...collectionBook.affixes,'basic'].map(k=>[k,rollName(k)]).concat(skillRollOptions());
  const hint=el('p','直接修改每件條數即可。想限定效果與數值時，再點「選詞條」。修改只影響這種裝備之後的掉落與抽取。','help');
  section.append(el('h3','各品級的詞條'),hint);
  const header=el('div',null,'roll-row roll-head');
  for(const title of ['品級','每件條數','目前規則','候選詞條',''])header.append(el('span',title));
  section.append(header);host.append(section);
  let closePanel;
  names.forEach((name,i)=>{
    const grade=String(i),base=gradeCount(i),row=el('div',null,'roll-row'),info=el('span',null,'roll-info');
    const count=rollCountField(rows[grade]?.count??base,name+'每件條數');
    const line=el('div',null,'roll-unit');line.append(count,'條');
    const area=el('section',null,'roll-pool'),warning=el('p',null,'roll-warning');
    warning.setAttribute('role','status');area.hidden=true;
    row.append(gradeBadge(i),line,info);section.append(row,warning,area);
    const choose=rollButton(row,'選詞條',()=>{
      if(!area.hidden){closePanel();return}
      closePanel?.();area.hidden=false;
      closePanel=()=>{area.hidden=true;update()};
      renderPool();update();
    });
    area.id='roll-pool-'+i;choose.setAttribute('aria-controls',area.id);
    const reset=rollButton(row,'跟隨全服',()=>{
      delete rows[grade];count.value=base;area.hidden=true;area.replaceChildren();update();
    },'roll-link');
    reset.title='移除此品級的自訂條數與候選，恢復全服 '+base+' 條';
    const current=()=>rows[grade]??={count:Number(count.value)};
    let summary;
    function update(){
      const custom=rows[grade],pool=custom?.pool,total=Object.keys(pool??{}).length,n=count.valueAsNumber;
      count.max=pool?32:15;
      const error=!Number.isInteger(n)||n<0||n>Number(count.max)?'條數請填 0 到 '+count.max+' 的整數。':
        pool&&n>total?'還需加入 '+(n-total)+' 個候選，或減少每件條數。':'';
      count.setCustomValidity(error);
      warning.hidden=!error;warning.textContent=error?name+' · '+error:'';
      info.textContent=(!custom?'跟隨全服':pool?'指定 '+total+' 個候選':'系統隨機')+(n===0?' · 不抽':'');
      choose.textContent=area.hidden?(pool?'編輯候選':'選詞條'):'收起';
      choose.setAttribute('aria-expanded',String(!area.hidden));
      choose.setAttribute('aria-label',name+choose.textContent);
      reset.hidden=!custom;
      if(summary)summary.textContent=pool?
        (n===0?'每件 0 條，目前不抽取。':'每件從 '+total+' 個候選抽 '+n+' 條，不重複。'+(total===n?'目前每個候選都會出現。':'')):
        '目前由系統依裝備與職業抽取。加入第一個候選後，改為只從你的清單抽取。';
    }
    count.oninput=()=>{
      if(count.value!=='')current().count=Number(count.value);
      update();
    };
    function renderPool(){
      const pool=rows[grade]?.pool;
      area.replaceChildren(el('strong',name+' · 可抽到的效果'));
      summary=el('p');area.append(summary);
      const select=el('select');select.setAttribute('aria-label',name+'新增候選');
      select.add(new Option('＋ 選擇要加入的詞條',''));
      for(const [k,label] of options)if(!pool?.[k])select.add(new Option(label,k));
      select.onchange=()=>{
        const k=select.value;if(!k)return;
        const custom=current();custom.pool??={};
        const v=percent(k)||k==='cd' ? .01 : 1;
        custom.pool[k]={min:v,max:3*v,weight:1};
        renderPool();area.querySelector('select').focus();
      };
      area.append(select);
      if(pool){
        area.append(el('p','下限和上限填一樣就是固定值。% 欄填 5 代表 5%。權重相同時機率相同，權重越大越容易抽中。','help'));
        for(const [k,p] of Object.entries(pool)){
          const card=el('div',null,'roll-option'),top=el('div'),fields=el('div',null,'roll-values');
          top.append(el('strong',rollName(k)));
          rollButton(top,'移除',()=>{
            delete pool[k];if(!Object.keys(pool).length)delete rows[grade].pool;
            renderPool();
          },'roll-link');
          card.append(top,fields);area.append(card);
          const suffix=percent(k)?' %':k==='cd'?' 點':'';
          const factor=suffix?100:1;
          for(const [key,title] of [['min','下限'+suffix],['max','上限'+suffix],['weight','權重']]){
            const scale=key==='weight'?1:factor;
            const input=inputField(fields,title,+Number(p[key]*scale).toPrecision(13),{min:key==='weight'?0.001:0,max:100000*scale,step:'any',required:true});
            input.oninput=()=>{
              p[key]=input.valueAsNumber/scale;
              const max=fields.querySelectorAll('input')[1];
              max.setCustomValidity(p.min>p.max?'上限不得小於下限':'');
            };
          }
        }
        rollButton(area,'清除候選，改用系統隨機',()=>{delete rows[grade].pool;renderPool()});
      }
      update();
    }
    // Bring hidden invalid inputs into view for native form validation.
    area.addEventListener('invalid',()=>{area.hidden=false;update()},true);
    update();
  });
  return rows;
}
function openResource(kind,entry,isNew=false){
  const [group,label]=collections[kind],{rule,meta,id}=entry;
  edit(entry,host=>{
    const name=textControl(host,'名稱',isNew?'':entry.name);name.required=true;name.maxLength=80;
    const disabled=checkControl(host,'停用'+label,!!rule.disabled),gear=kind==='gear',card=kind==='cards';
    const description=gear||card?textControl(host,'說明',rule.description,true):null;
    if(description)description.placeholder='自訂補充說明，留空顯示遊戲效果';
    let icon=rule.icon,upload;
    if(description){upload=pngField(host,'圖示 PNG（512 × 512 以內）',entry.img,v=>icon=v);resetButton(host,()=>{icon=undefined;upload.clear();upload.preview(kind==='gear'?artBook.items[rule.template??id]:artBook.cards[rule.template??id])},'還原圖示')}
    const tier=gear||card?inputField(host,gear?'物品 Tier（留空沿用副本）':'卡片階級',rule.tier??meta.tier,{min:1,max:5,step:1}):null;
    const groups={};
    if(gear){
      const base=resourceSection(host,'基礎屬性');
      base.append(el('p','留空依裝備類型、Tier 與品級計算。填入固定值後，該屬性只再套用精煉倍率。'));
      const fields=['atk','matk','def'].map(key=>{
        const input=inputField(base,attrNames[key],rule.base?.[key],{min:0,step:'any',placeholder:'依遊戲公式計算'},'');
        return [key,input];
      });
      groups.base=()=>Object.fromEntries(fields.filter(([,v])=>v.value!=='').map(([key,v])=>[key,Number(v.value)]));
    }
    if(kind==='monsters')groups.stats=numberGroup(host,'怪物數值',Object.entries(meta.stats??{}),rule.stats);
    else{
      groups.stats=numberGroup(host,'附加屬性（比例值 0.01 代表 1%）',collectionBook.affixes.map(k=>[k,0]),rule.stats);
      const originals=meta.bonuses??[];
      if(originals.length){
        groups.bonuses=numberGroup(host,'原有效果',originals.flatMap((b,i)=>b.value?[[String(i),b.value,b.name,b.integer]]:[]),rule.bonuses);
        for(const b of originals.filter(b=>!b.value))host.append(el('p',b.name));
      }
    }
    if(description){
      const preview=el('p',null,'bonus-preview');
      description.parentElement.after(preview);
      import('/build/soul_linker-JI7_ZzFw.js').then(({s,coffeeBonusText})=>{
        if(!preview.isConnected)return;
        s({lang:'zh-TW'});
        const update=()=>preview.textContent=coffeeBonusText(card,id,{template:rule.template,stats:groups.stats(),bonuses:groups.bonuses?.()});
        update();host.addEventListener('input',update);
        $('editor').addEventListener('close',()=>host.removeEventListener('input',update),{once:true});
      }).catch(()=>preview.textContent='無法載入遊戲效果，請重新開啟。');
    }
    let weights,override,affixes,variants;
    if(gear){
      const box=resourceSection(host,'掉落品級權重');override=checkControl(box,'使用自訂權重',!!rule.weights);
      weights=collectionBook.qualities.map((q,i)=>inputField(box,q,rule.weights?.[i]??env.qualityWeights[i],{min:0,step:'any'}));
      box.append(el('p','權重 0 表示此品級不掉落。指定來源的固定品級仍須在允許範圍內。'));affixes=affixEditor(host,rule);
    }
    if(card){
      const box=resourceSection(host,'掉落版本與權重');box.append(el('p','留空會掉落本卡。加入不同版本後，每張掉落獨立抽取一次；每個版本以各自的卡片編號堆疊。'));
      variants={...rule.variants};const list=el('div'),which=librarySelect(box,'候選卡片',resourceEntries('cards').map(e=>[e.id,e.name+' #'+e.id]),id);
      box.append(list);const render=()=>{list.replaceChildren();for(const [k,w] of Object.entries(variants)){const f=inputField(list,(resourceEntries('cards').find(e=>e.id===k)?.name??k)+' 權重',w,{min:.001,step:'any'});f.oninput=()=>variants[k]=+f.value;resetButton(list,()=>{delete variants[k];render()},'移除此版本')}};
      resetButton(box,()=>{if(which.value){variants[which.value]??=1;render()}},'加入候選');render();
    }
    return async()=>{
      await upload?.check();const next={};
      for(const k of ['template','egg','monster'])if(rule[k]!=null)next[k]=rule[k];
      if(name.value.trim()!==meta.name||rule.template||rule.monster)next.name=name.value.trim();
      if(disabled.checked)next.disabled=true;if(icon)next.icon=icon;
      if(description?.value.trim())next.description=description.value.trim();
      if(tier?.value&&Number(tier.value)!==meta.tier)next.tier=Number(tier.value);
      for(const [key,read] of Object.entries(groups)){const values=read();if(Object.keys(values).length)next[key]=values}
      if(override?.checked)next.weights=weights.map(f=>Number(f.value));if(affixes&&Object.keys(affixes).length)next.affixes=affixes;
      if(variants&&Object.keys(variants).length)next.variants=variants;
      await save({[group]:{[id]:Object.keys(next).length?next:null}});
    };
  });
}
