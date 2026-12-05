'use strict';
const extraAffixNames={basic:'普通攻擊增傷',dmg:'傷害加成',cast:'詠唱加速',regen:'生命回復',pickup:'拾取範圍',exp:'經驗加成',zeny:'金幣加成',dodge:'閃避'};
const rollKey=a=>a.stat==='skill'?'skill:'+a.skill:a.stat;
function rollName(key){
  if(key?.startsWith('skill:')){
    const id=key.slice(6);
    return (env.settings.skillLibrary?.[id]?.name??skillBook.skills[id]?.name??id)+' 增傷';
  }
  return attrNames[key]??extraAffixNames[key]??key??'無效';
}
function skillRollOptions(){
  return Object.entries(skillBook.skills).filter(([,s])=>s.active)
    .map(([key])=>['skill:'+key,rollName('skill:'+key)+' · '+key]);
}
function affixSummary(item){
  if(!Array.isArray(item?.affixes)||!item.affixes.length)return '無詞條';
  return item.affixes.map(a=>a&&typeof a.stat==='string'?rollName(rollKey(a))+' '+a.value:'無效').join('、');
}
function editAffixItem(row,refresh){
  const art=env.settings.gearLibrary?.[row.itemId];
  edit({name:row.name+' · '+row.player,img:art?.icon??artBook.items[art?.template??row.itemId]},body=>{
    body.append(el('p',collectionBook.qualities[row.quality]+' · +'+row.refine+' · '+row.uid),
      el('p','只修改這一件。比例值 0.01 代表 1%，數值為精煉前。刪除全部會保留為 0 條，重新登入後生效。','help'));
    const list=el('div'),add=el('button','新增詞條');add.type='button';body.append(list,add);
    const fields=new Map();
    const options=[...collectionBook.affixes,'basic',...collectionBook.legacyAffixes].map(k=>[k,rollName(k)]).concat(skillRollOptions());
    function insert(roll){
      const line=el('div',null,'affix-line'),original=rollKey(roll);
      list.append(line);
      const choices=options.some(([k])=>k===original)?options:[...options,[original,rollName(original)]];
      const key=librarySelect(line,'詞條',choices,original);
      const value=inputField(line,'數值',roll.value,{type:'number',step:'any',min:Math.min(0,roll.value),max:Math.max(100000,roll.value),required:true});
      const remove=el('button','移除');remove.type='button';
      remove.onclick=()=>{line.remove();fields.delete(line);add.disabled=false};line.append(remove);
      fields.set(line,()=>{
        const v=Number(value.value),k=key.value;
        if(!value.value||!Number.isFinite(v))throw Error('請輸入有效數值');
        return k.startsWith('skill:')?{stat:'skill',skill:k.slice(6),value:v}:{stat:k,value:v};
      });
      add.disabled=fields.size>=32;
    }
    row.affixes.forEach(insert);
    add.onclick=()=>insert({stat:'str',value:1});
    return async()=>{
      const affixes=[...fields.values()].map(fn=>fn());
      await api('inventory',{op:'edit',account:row.account,rev:row.rev,uid:row.uid,affixes});
      status('已儲存單件裝備詞條');await refresh();
    };
  });
}
// Grade pools apply to the entire server. The simulator never reads a player save.
async function inventoryPage(root){
  const form=el('form',null,'inventory-filters'),data=el('div');
  root.replaceChildren(form,el('p','統計包含背包與已穿戴裝備。入庫前尚未鑑定的戰利品會在結算時確認。單件修改需玩家離線，所有變更均保留原件紀錄。','help'),data);
  const mode=librarySelect(form,'查看',[['issues','缺漏與待確認'],['all','全部裝備 · 調整單件'],['history','修復與修改紀錄']],'issues');
  const search=textControl(form,'關鍵字','');
  const grade=librarySelect(form,'品級',[['','全部'],...collectionBook.qualities.map((g,i)=>[String(i),g])],'');
  form.append(el('button','查詢'));
  let sequence=0;
  const refresh=async(page=0)=>{
    const serial=++sequence,history=mode.value==='history';
    grade.disabled=history;
    search.placeholder=history?'帳號、裝備編號或識別碼':'帳號、角色、裝備名稱或識別碼';
    data.replaceChildren(el('p','盤點中…'));
    const params={page,q:search.value.trim(),mode:mode.value,grade:grade.value};
    if(history)params.history=1;
    try{
      const r=await api('inventory?'+new URLSearchParams(params));
      if(serial!==sequence)return;
      data.replaceChildren();
      if(r.totals){
        const t=r.totals;
        data.append(el('p','全服 '+t.accounts+' 個帳號 · '+t.items+' 件裝備 · 可修復 '+t.issues+' 件 · 待人工確認 '+t.unresolved+' 件 · 符合篩選 '+t.matched+' 件'));
      }
      if(!r.rows.length)data.append(el('p','沒有符合的紀錄。'));
      else if(history){
        inventoryTable(data,['時間 / 操作者','玩家 / 裝備','原因','變更前','變更後'],r.rows.map(h=>[
          new Date(h.at*1000).toLocaleString()+' · '+h.actor,h.name+' · #'+h.after_item.itemId+' · '+h.uid,h.reason,
          affixSummary(h.before_item),affixSummary(h.after_item)]));
      }else{
        inventoryTable(data,['玩家 / 角色','裝備 / 識別碼','品級','有效 / 預期','詞條','狀態','操作'],r.rows.map(x=>{
          const actions=el('div'),id=el('div',x.name+' +'+x.refine+' · #'+x.itemId);
          id.append(el('div',x.uid,'help'));
          if(x.online)actions.append('玩家在線');
          else if(x.repairable){
            const fix=el('button','補齊此帳號');
            fix.onclick=async()=>{
              fix.disabled=true;
              try{
                const done=await api('inventory',{op:'repair',account:x.account,rev:x.rev});
                status('已補齊 '+done.changed+' 件裝備');await refresh();
              }catch(e){status(e.message,true);fix.disabled=false}
            };actions.append(fix);
          }else if(!x.problem){
            const button=el('button','調整詞條');
            button.onclick=()=>editAffixItem(x,()=>refresh(page));actions.append(button);
          }
          return [x.player+' · '+(x.holder||'共用背包'),id,collectionBook.qualities[x.quality]??'未知',
            x.count+' / '+(x.expected??'—'),affixSummary(x),x.problem||'完整',actions];
        }));
      }
      if(page||r.more)for(const [label,step,available] of [['上一頁',-1,page],['下一頁',1,r.more]]){
        const nav=el('button',label);nav.disabled=!available;nav.onclick=()=>refresh(page+step);data.append(nav);
      }
    }catch(e){if(serial===sequence)data.replaceChildren(el('p',e.message))}
  };
  form.onsubmit=e=>{e.preventDefault();refresh()};
  grade.onchange=mode.onchange=()=>refresh();
  await refresh();
}

let skillBook;
function inventoryTable(host,headers,rows){
  const wrap=el('div',null,'inventory-scroll'),table=el('table'),head=table.createTHead().insertRow();
  for(const label of headers)head.append(el('th',label));
  const body=table.createTBody();
  for(const values of rows){
    const row=body.insertRow();
    for(const value of values)row.insertCell().append(value);
  }
  wrap.append(table);host.append(wrap);
}
