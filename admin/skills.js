'use strict';
let selectedClass='',selectedJob='',treeBranch=0,treeFrame=null;
const skillEntry=(id,n)=>({id,name:n.name,img:artBook.icons[n.icon],detail:id});
const jobStatus=id=>env?.settings.jobs?.[id]===true?'開放':env?.settings.jobs?.[id]===false?'鎖定':'遊戲預設';
const jobEntry=j=>({id:j.id,name:j.name,img:artBook.icons[j.icon],detail:(j.rank===1?'一轉':'二轉')+' · '+jobStatus(j.id)});
function currentParents(id){
  const node=talentBook.nodes[id],edit=env.settings.talents[id];
  return (edit?.requires||node.requires.map(x=>({id:x.id,rank:env.settings.talents[x.id]?.maxRank??talentBook.nodes[x.id].maxRank}))).map(x=>({...x}));
}
function sendTree(){
  treeFrame?.contentWindow?.postMessage({type:'coffee-tree',job:selectedJob,branch:treeBranch,settings:env.settings.talents,icons:artBook.icons},location.origin);
}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==treeFrame?.contentWindow)return;
  const msg=e.data;
  if(msg?.type==='ready')sendTree();
  if(msg?.type==='height'&&Number.isFinite(msg.height))treeFrame.style.height=Math.min(3000,Math.max(250,msg.height))+'px';
  if(msg?.type==='branch'&&[0,1,2].includes(msg.branch))treeBranch=msg.branch;
  if(msg?.type==='pick'&&talentBook.nodes[msg.id]?.job===selectedJob){treeBranch=talentBook.nodes[msg.id].branch;editSkill(msg.id)}
});
function renderSkillPage(){
  const jobs=$('skill-jobs'),tiers=$('skill-tiers'),board=$('skill-board');treeFrame=null;
  if(!selectedClass){selectedClass=talentBook.jobs.find(j=>j.rank===1).id;selectedJob=selectedClass}
  jobs.replaceChildren(el('h2','選擇職業'));const baseList=el('div');jobs.append(baseList);
  gallery(baseList,talentBook.jobs.filter(j=>j.rank===1).map(j=>({...jobEntry(j),selected:j.id===selectedClass})),j=>{
    selectedClass=j.id;selectedJob=j.id;treeBranch=0;renderSkillPage();
    $('skill-tiers').scrollIntoView({block:'nearest'});
  },{label:'搜尋職業名稱或代號'});
  tiers.replaceChildren();board.replaceChildren();if(!selectedClass)return;
  tiers.append(el('h2','選擇轉職階段'));const paths=el('div',null,'asset-grid');tiers.append(paths);
  for(const j of talentBook.jobs.filter(j=>j.id===selectedClass||j.base===selectedClass))
    paths.append(tile({...jobEntry(j),selected:j.id===selectedJob},()=>{selectedJob=j.id;treeBranch=0;renderSkillPage();$('skill-board').scrollIntoView({block:'nearest'})}));
  if(!talentBook.jobs.some(j=>j.base===selectedClass))
    tiers.append(el('p','此職業在遊戲 1.0 只有一轉技能樹。','help'));
  if(!selectedJob)return;
  const selected=talentBook.jobs.find(j=>j.id===selectedJob);
  board.append(el('h2',selected.name+'技能樹'));const query=el('input');query.type='search';query.placeholder='搜尋技能名稱或代號';query.setAttribute('aria-label',query.placeholder);
  const policy=el('label','職業開放狀態'),select=el('select');
  for(const [name,value] of [['遊戲預設 · '+env.jobDefaults[selected.id],'default'],['開放','open'],['鎖定','locked']])select.add(new Option(name,value));
  select.value=({true:'open',false:'locked'})[env.settings.jobs?.[selected.id]]??'default';
  select.onchange=async()=>{select.disabled=true;try{await save({jobs:{[selected.id]:({open:true,locked:false})[select.value]??null}})}catch(error){status(error.message,true);renderSkillPage()}};
  const controls=el('div',null,'job-policy');policy.append(select);controls.append(policy);board.append(controls,el('p','套用到新建角色與新轉職。已持有此職業的角色可繼續遊玩。','help'));
  resetButton(controls,()=>{select.value='default';select.onchange()});
  const found=el('div',null,'asset-grid skill-results');board.append(query,found);
  const nodes=Object.entries(talentBook.nodes).filter(([,n])=>n.job===selectedJob);
  query.oninput=()=>{const wanted=query.value.trim();found.replaceChildren();if(!wanted)return;
    for(const [id,n] of nodes.filter(([id,n])=>matches(wanted,n.name+' '+id)))found.append(tile(skillEntry(id,n),()=>{treeBranch=n.branch;sendTree();editSkill(id)}));
    if(!found.children.length)found.append(el('p','找不到符合的技能。'));
  };
  treeFrame=el('iframe');treeFrame.title=selected.name+'遊戲技能樹';treeFrame.className='game-tree';treeFrame.src='/tree';board.append(treeFrame);
}
const effectNames={dmg:'傷害加成',cd:'冷卻縮減',reach:'射程',count:'目標或投射物數',damageMult:'傷害倍率',areaMult:'範圍倍率',critChance:'暴擊率',critMult:'暴擊倍率',maxHpPct:'生命加成',maxHp:'生命值',armor:'護甲',level:'起始技能等級'};
function editSkill(id){
  const n=talentBook.nodes[id],curr=env.settings.talents[id]||{};
  edit(skillEntry(id,n),body=>{
    body.append(el('p','遊戲預設：'+n.description,'help'));
    const cap=inputField(body,'技能等級上限',curr.maxRank??n.maxRank,{min:1,max:50,step:1,required:true},n.maxRank);
    const points=inputField(body,'所需較早層分支點數',curr.points??n.points,{min:0,max:50,step:1,required:true},n.points);
    const selected=currentParents(id);body.append(el('h3','前置技能'));
    const parents=el('div'),chooser=el('div'),pick=el('button','選擇前置技能');pick.type='button';chooser.hidden=true;body.append(parents,pick,chooser);
    function showParents(){
      parents.replaceChildren();
      for(const row of selected){
        const line=el('div',null,'parent-row'),parent=talentBook.nodes[row.id];
        line.append(picture(artBook.icons[parent.icon]),el('strong',parent.name));
        const rank=inputField(line,'所需等級',row.rank,{min:1,max:env.settings.talents[row.id]?.maxRank??parent.maxRank,step:1,required:true});
        rank.oninput=()=>row.rank=readNumber(rank);
        const remove=el('button','移除');remove.type='button';remove.onclick=()=>{selected.splice(selected.indexOf(row),1);showParents()};line.append(remove);parents.append(line);
      }
      pick.disabled=selected.length>=2;
    }
    showParents();pick.onclick=()=>{
      chooser.hidden=!chooser.hidden;if(chooser.hidden)return;
      const rows=Object.entries(talentBook.nodes).filter(([key,p])=>key!==id&&p.job===n.job&&p.branch===n.branch&&p.row<=n.row&&!selected.some(p=>p.id===key));
      gallery(chooser,rows.map(([key,p])=>skillEntry(key,p)),p=>{
        selected.push({id:p.id,rank:env.settings.talents[p.id]?.maxRank??talentBook.nodes[p.id].maxRank});chooser.hidden=true;showParents();
      },{label:'搜尋同分支的前置技能'});
    };
    const controls=[];
    if(Object.keys(n.values).length){
      body.append(el('h3','技能效果數值'),el('p','顯示遊戲使用的原始單位。比例欄位的 0.1 代表 10%。','help'));
      const effects=el('div',null,'effect-fields');body.append(effects);
      for(const [key,base] of Object.entries(n.values)){
        const name=key.split('.').at(-1),group={stat:'角色',gear:'裝備條件',per:'技能',own:'主技能',hit:'命中',start:'開局'}[key.split('.')[0]];
        const input=inputField(effects,(group||'效果')+' · '+(effectNames[name]||name)+' ('+key+')',curr.values?.[key]??base,{name:key,min:key==='start.level'?1:-10000,max:key==='start.level'?8:10000,step:key==='start.level'?1:'any',required:true},base);
        controls.push([key,input,base]);
      }
    }
    resetButton(body,()=>{
      cap.value=n.maxRank;points.value=n.points;for(const [,input,base] of controls)input.value=base;
      selected.splice(0,selected.length,...n.requires.map(p=>({id:p.id,rank:env.settings.talents[p.id]?.maxRank??talentBook.nodes[p.id].maxRank})));showParents();chooser.hidden=true;
    });
    return async()=>{
      const rule={},values={};if(+cap.value!==n.maxRank)rule.maxRank=+cap.value;if(+points.value!==n.points)rule.points=+points.value;
      const standard=n.requires.map(p=>({id:p.id,rank:env.settings.talents[p.id]?.maxRank??talentBook.nodes[p.id].maxRank}));
      if(JSON.stringify(selected)!==JSON.stringify(standard))rule.requires=selected;
      for(const [key,input,base] of controls)if(+input.value!==base)values[key]=+input.value;
      if(Object.keys(values).length)rule.values=values;
      await save({talents:{[id]:Object.keys(rule).length?rule:null}});
    };
  });
}
