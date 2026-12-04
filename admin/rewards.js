'use strict';
let rewardBook,rewardScope='*',rewardType='';
const rewardFieldNames={base:'初始金幣',step:'每箱增加金幣',quadratic:'箱數平方係數',heal:'回復 HP',low:'擲出下限',high:'擲出上限',damage:'基礎傷害倍率',cooldown:'基礎冷卻秒數',cooldownFactor:'冷卻時間倍率',passivePower:'被動效果倍率',bonusDamage:'每級額外傷害加成（0.1 為 10%）',weight:'抽選相對權重',ranks:'每級神祇的效果等級'};
const rewardRateNames={normalRate:'一般模式掉落率（%）',easyRate:'簡單模式掉落率（%）'};
function renderRewards(){
  const host=$('reward-gallery'),filters=$('reward-filters');filters.replaceChildren();
  const pick=(label,options,value,onChange)=>{
    const field=el('label',label),select=el('select');
    select.setAttribute('aria-label',label);
    for(const [id,name] of options)select.add(new Option(name,id));
    select.value=value;select.onchange=()=>onChange(select.value);field.append(select);filters.append(field);
  };
  pick('副本',[['*','全部副本'],...Object.entries({...env.stages,endless:'無盡之塔'})],rewardScope,id=>{rewardScope=id;renderRewards()});
  const types=[...new Set(Object.values(rewardBook).map(r=>r.type))];
  pick('類型',[['','全部類型'],...types.map(t=>[t,t])],rewardType,id=>{rewardType=id;renderRewards()});
  const globals=env.settings.rewardRules?.['*']??{},scope=env.settings.rewardRules?.[rewardScope]??{};
  const rows=Object.entries(rewardBook).filter(([,r])=>(!rewardType||r.type===rewardType)&&(!r.stages||rewardScope==='*'||r.stages.includes(rewardScope))).map(([id,r])=>({
    id,name:r.name,img:typeof r.icon==='number'?artBook.items[r.icon]:artBook.icons[r.icon],symbol:r.type,
    detail:r.type,custom:!!scope[id],keywords:r.type,
    facts:Object.entries(r.fields).filter(([key])=>key!=='weight'||Object.keys(r.fields).length===1).slice(0,2)
      .map(([key,field])=>[rewardRateNames[key]??rewardFieldNames[key],String(scope[id]?.[key]??globals[id]?.[key]??field.value)])
  }));
  gallery(host,rows,entry=>edit(entry,body=>{
    const r=rewardBook[entry.id],saved=scope[entry.id]??{},parent=rewardScope==='*'?{}:globals[entry.id]??{};
    body.append(el('p',r.type+' · '+(rewardScope==='*'?'全部副本':env.stages[rewardScope]??'無盡之塔')));
    if(r.info)body.append(el('p','遊戲原始效果：'+r.info,'help'));
    const inputs=[],fields=el('div',null,'effect-fields');body.append(fields);
    for(const [key,f] of Object.entries(r.fields)){
      const fallback=parent[key]??f.value;
      const fieldName=rewardRateNames[key]??rewardFieldNames[key];
      const control=inputField(fields,fieldName,saved[key]??fallback,{name:key,min:f.min,max:f.max,step:f.integer?1:'any',required:true},fallback);
      inputs.push([key,control,fallback]);
    }
    if('low' in r.fields)body.append(el('p',r.fields.low.integer?'請輸入整數。':'使用遊戲原始單位，比例 0.1 代表 10%。','help'));
    resetButton(body,()=>{for(const [,control,fallback] of inputs)control.value=fallback});
    return async()=>{
      const entries={...scope},fields={};
      for(const [key,control,baseline] of inputs)if(+control.value!==baseline)fields[key]=+control.value;
      if(Object.keys(fields).length)entries[entry.id]=fields;else delete entries[entry.id];
      await save({rewardRules:{[rewardScope]:Object.keys(entries).length?entries:null}});
    };
  }),{label:'搜尋獎勵、技能名稱或代號',filter:true});
}
