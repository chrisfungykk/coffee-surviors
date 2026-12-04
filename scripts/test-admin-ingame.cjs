// Run against the actual browser bundle and a disposable operator/game database.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {openEditor,confirm}=require('./test-admin-gallery.cjs');
const root=path.resolve(__dirname,'..');
const main='main-B5fPZH1M.js';
const probe=`export const operatorTest={
  start:(stage,easy)=>Zi(js().find(c=>c.job==='wizard'||c.job==='mage')??js()[0],undefined,{...An,easy:Number(easy)},stage),
  game:()=>W,finish:()=>Pc(false,true),refresh:coffeeRefresh,seed:sw,
  refinable:item=>D_(item),limit:coffeeLimit,job:id=>coffeeJobGate(_e(id)),talent:id=>It[id].maxRank,
  trainingMenu:async()=>{const id=(js().find(c=>c.job==='wizard'||c.job==='mage')??js()[0]).id;await os(id);OV(id)},
  training:()=>coffeeTraining,perks:()=>_I(),
  saved:async()=>JSON.parse((await et('GET','save')).doc['account.v1'])
};`;
async function attach(game){
  const source=fs.readFileSync(path.join(root,'client/build',main),'utf8');
  await game.route('**/build/'+main,r=>r.fulfill({contentType:'text/javascript',body:source+'\n'+probe}));
}

async function check(admin,game){
  const stages=['geffen','goblin_camp','goblin_throne','goblin_camp'];
  const bosses={geffen:['gef_argiope','kobold_mace','kobold_hammer','kobold_axe','kobold_leader'],goblin_camp:['goblin_leader','goblin_king'],goblin_throne:['goblin_king_t']};
  const rewardBook=JSON.parse(fs.readFileSync(path.join(root,'admin/rewards.json'),'utf8'));
  const itemIds=Object.keys(rewardBook).filter(k=>k.startsWith('item.')).map(k=>k.slice(5));
  const nav=id=>admin.locator('nav a[href="/console/'+id+'"]').click();
  async function reward(stage,id,values){
    await nav('rewards');
    await admin.getByLabel('副本',{exact:true}).selectOption(stage);
    await openEditor(admin,'reward-gallery',id);
    for(const [key,value] of Object.entries(values))await admin.locator('#edit-body [name="'+key+'"]').fill(String(value));
    await confirm(admin);
  }
  async function misc(rate){
    await nav('equipment');await openEditor(admin,'equipment-gallery','2254');
    await admin.getByLabel('選擇或新增掉落來源').selectOption('zombie');
    for(let grade=0;grade<6;grade++)await admin.locator('[data-grade="'+grade+'"]').fill(String(rate));
    await confirm(admin);
    await nav('cards');await openEditor(admin,'card-gallery','4001');
    await admin.locator('#edit-body select').selectOption('run');await admin.locator('#edit-body [name=rate]').fill(String(rate));await confirm(admin);
    await nav('refine');await openEditor(admin,'refine-gallery','1');
    await admin.getByLabel('成功率（%）').fill(String(rate));await confirm(admin);
  }
  await nav('skills');await admin.locator('#skill-jobs [data-id=mage]').click();
  await admin.locator('#skill-tiers [data-id=mage]').click();
  const board=admin.frameLocator('#skill-board iframe');
  await board.locator('[data-t="mage.1.energy_coat"]').waitFor({state:'attached'});
  const tab=board.locator('.tree-tab[data-b="1"]');if(await tab.isVisible())await tab.click();
  await board.locator('[data-t="mage.1.energy_coat"]').click();
  await admin.getByLabel('技能等級上限').fill('7');await confirm(admin);
  await admin.locator('#skill-jobs [data-id=thief]').click();
  await admin.locator('#skill-tiers [data-id=thief]').click();
  async function job(state){
    if(await admin.getByLabel('職業開放狀態').inputValue()===state)return;
    const saving=admin.waitForResponse(r=>r.url().endsWith('/api/environment')&&r.request().method()==='POST');
    await admin.getByLabel('職業開放狀態').selectOption(state);assert.equal((await saving).status(),200);
  }
  // Exercise both transitions when repeating the test on the same disposable DB.
  await job('open');await job('locked');
  for(const stage of stages.slice(0,2)){
    await nav('difficulty');await openEditor(admin,'stage-gallery',stage);
    if(stage==='geffen')await admin.locator('#edit-body [name=cap]').fill('3.5');
    const monsters=admin.locator('#edit-body .monster-gallery');await monsters.locator('input[type=search]').fill('zombie');
    const zombie=monsters.locator('[data-id=zombie]');if(await zombie.getAttribute('aria-pressed')!=='true')await zombie.click();
    await confirm(admin);
  }
  await reward('geffen','chest.price',{base:11});
  await reward('geffen','skill.firebolt',{damage:2.75,cooldown:2});
  await reward('geffen','deity.firebolt',{ranks:2});
  await reward('geffen','item.g_bulwark',{low:30,high:30});
  await reward('geffen','item.p_armor',{low:10,high:10});
  await misc(100);
  for(const [i,stage] of stages.entries()){
    const easy=i===1,rate=i===1?0:100;
    if(i===3){
      await nav('rewards');await admin.getByLabel('副本',{exact:true}).selectOption(stage);
      await openEditor(admin,'reward-gallery','boss.emerald');
      await admin.getByRole('button',{name:'恢復預設值',exact:true}).click();await confirm(admin);
    }else await reward(stage,'boss.emerald',{normalRate:easy?100:rate,easyRate:easy?rate:0});
    if(i===1)await misc(0);
    if(i>0)await game.reload();
    await game.evaluate(async name=>{window.operatorTest=(await import('/build/'+name)).operatorTest},main);
    await game.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},null,{timeout:60000});
    const opened=game.waitForResponse(r=>r.url().endsWith('/api/run')&&r.request().method()==='POST');
    await game.evaluate(([stage,easy])=>{void operatorTest.start(stage,easy)},[stage,easy]);
    const entry=await opened;assert.equal(entry.status(),200);
    await game.waitForFunction(stage=>operatorTest.game()?.stageId===stage,stage,{timeout:60000});
    await game.locator('#hud').waitFor();
    const before=await game.evaluate(()=>operatorTest.saved());
    const field=await game.evaluate(({stage,bosses,itemIds})=>{
      const q=operatorTest,g=q.game();
      g.state='paused';q.seed(42311);
      let extra=null,rewards=null;
      const starter={itemId:1202,refine:0};
      if(stage!=='goblin_throne'){
        // Use the normal wave spawner to select the additional monster.
        for(let n=0;n<800&&!extra;n++){
          g.spawn(5);extra=g.enemies.find(e=>!e.dead&&e.def.id==='zombie');
          if(!extra)for(const e of g.enemies)e.dead=true;
        }
        if(!extra)throw Error('The normal wave spawner never produced the configured monster');
        g.killEnemy(extra);
      }
      if(stage==='geffen'){
        const cost=g.chestCost();
        g.addWeapon('firebolt');const weapon=g.weapons.find(w=>w.id==='firebolt');
        g.setSkillDeity('firebolt');g.runItems.slots.get('skill').vals=[1];
        const rank=g.runItems.deityLevel(weapon.id),rolls=[];
        for(const [slot,id] of [['deity','g_bulwark'],['potion','p_armor']]){
          const banished=new Set(itemIds.filter(k=>k!==id));
          const draw=g.runItems.rollSlot(slot,[],{banished});g.chooseChest(draw);
          rolls.push([draw.item,g.runItems.slots.get(slot).vals.at(-1)]);
        }
        rewards={cost,damage:weapon.dmgScale,cooldown:weapon.cdBase,rank,rolls};
      }
      for(const id of bosses){
        const e=g.spawnEnemy(id,1,false,{x:g.player.x+150,y:g.player.y});
        if(!e)throw Error('Could not spawn '+id);g.killEnemy(e);
      }
      const ground={};
      for(const p of g.pickups)if(p.jewel)ground[p.jewel]=(ground[p.jewel]??0)+1;
      return {stage:g.stageId,easy:g.difficulty.easy,extra:extra?.def.id,rewards,ground,refined:q.refinable(starter),locked:q.job('thief')===false,rank:q.talent('mage.1.energy_coat'),limit:q.limit(stage),kills:Object.fromEntries(g.killsBy)};
    },{stage,bosses:bosses[stage],itemIds});
    assert.equal(Number(field.easy)||0,Number(easy));
    assert.equal(field.refined,i===0);assert.ok(field.locked);assert.equal(field.rank,7);
    if(i===0){
      assert.equal(field.extra,'zombie');assert.equal(field.limit,3.5);
      assert.deepEqual(field.rewards,{cost:11,damage:2.75,cooldown:2,rank:2,rolls:[['g_bulwark',30],['p_armor',10]]});
    }
    const count=Object.values(field.ground).reduce((a,b)=>a+b,0);
    assert.equal(count,[3,0,3,2][i],stage+' ground jewels');
    if(i===0)await reward(stage,'boss.emerald',{normalRate:0,easyRate:0});
    const settlement=game.waitForResponse(r=>r.url().endsWith('/api/op')&&r.request().postDataJSON()?.op==='loot',{timeout:45000});
    await game.evaluate(()=>operatorTest.finish());
    const response=await settlement,receipt=await response.json();
    assert.equal(response.status(),200,JSON.stringify({stage,error:receipt.error,field:receipt.field}));
    const granted=receipt.granted;
    assert.deepEqual(granted.jewels??{},field.ground);
    await game.waitForFunction(()=>document.querySelector('#btn-restart')?.disabled===false);
    if(count)await game.locator('#go-server-loot .coffee-jewel img').first().waitFor({state:'visible'});
    const after=await game.evaluate(()=>operatorTest.saved());
    for(const [key,n] of Object.entries(field.ground))assert.equal(after.jewels[key]-(before.jewels?.[key]??0),n);
    const equipment=granted.gear.filter(v=>v.itemId===2254);
    if(i===0){
      for(let grade=0;grade<6;grade++)assert.ok(equipment.some(v=>v.quality===grade),'missing grade '+grade);
      for(const item of equipment)assert.ok(after.inventory.some(v=>v.uid===item.uid&&v.quality===item.quality));
    }
    if(i===1){assert.equal(field.extra,'zombie');assert.equal(equipment.length,0)}
    assert.equal(granted.cards.filter(id=>id===4001).length,i===0?1:0);
    assert.equal((after.cards[4001]??0)-(before.cards[4001]??0),i===0?1:0);
    const panel=game.locator('#go-server-loot');
    assert.equal(await panel.locator('.go-items img:not(.coffee-jewel img)').count(),granted.gear.length+granted.eggs.length+(granted.balls?.length??0));
    assert.equal(await panel.locator('.go-cards img').count(),granted.cards.length);
    assert.equal(await panel.locator('.coffee-jewel img').count(),Object.keys(field.ground).length);
    console.log('PASS browser stage '+stage+', emeralds '+count+', card '+(i===0?1:0)+(i===0?', wave zombie, six equipment grades, chest/skill/deity/artifact/potion':''));
  }
  await game.reload();
  await game.evaluate(async name=>{window.operatorTest=(await import('/build/'+name)).operatorTest},main);
  await game.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&!b.disabled&&!b.textContent.includes('載入')},null,{timeout:60000});
  await game.evaluate(()=>operatorTest.trainingMenu());
  await game.locator('#coffee-training-entry').click();
  await game.getByRole('button',{name:'副本等級與選擇'}).click();
  const editor=game.locator('.coffee-training-dialog');
  const action=name=>editor.getByRole('button',{name,exact:true});
  const level=async value=>{
    await editor.getByLabel('副本等級',{exact:true}).fill(String(value));
    await action('套用等級').click();
    await game.waitForFunction(v=>!operatorTest.training().busy&&operatorTest.training().game?.level===v,value);
  };
  const choose=()=>editor.locator('.coffee-run-picks button').first().click();
  assert.ok(await action('選擇升級技能').isDisabled());
  await level(2);await action('選擇升級技能').click();
  assert.ok(await action('套用等級').isDisabled());
  const rerolls=await game.evaluate(()=>operatorTest.perks().reroll);
  const reroll=n=>action('重抽候選（剩餘 '+n+'）');
  assert.equal(await (reroll(rerolls)).isDisabled(),rerolls===0);
  if(rerolls){
    await reroll(rerolls).click();
    assert.equal(await game.evaluate(()=>operatorTest.training().game.perksLeft.reroll),rerolls-1);
    assert.equal(await game.evaluate(()=>operatorTest.training().skillPicks),0);
  }
  await choose();
  assert.ok(await action('選擇升級技能').isDisabled());
  await level(19);assert.ok(await action('選擇技能神祇').isDisabled());
  await level(20);await action('選擇技能神祇').click();await choose();
  await level(30);assert.ok(await action('神祇 Lv.2').isVisible());
  const chest=editor.getByRole('button',{name:/^開寶箱/});
  const credit=await game.evaluate(()=>operatorTest.training().credit);
  await chest.click();await choose();
  assert.equal(await game.evaluate(()=>operatorTest.training().game.chestsOpened),1);
  await action('重置副本選擇').click();
  await game.waitForFunction(()=>!operatorTest.training().busy&&operatorTest.training().game?.chestsOpened===0);
  assert.deepEqual(await game.evaluate(()=>operatorTest.training().credit),credit);
  assert.equal(await game.evaluate(()=>operatorTest.training().game.perksLeft.reroll),rerolls);
  await level(1);assert.ok(await chest.isDisabled());assert.ok(await action('選擇技能神祇').isDisabled());
  await action('返回測試').click();await game.getByRole('button',{name:'離開副本',exact:true}).click();
  await action('不儲存離開').click();
  console.log('PASS rendered training skill budget, deity thresholds, chest, lowering level and reset');
}
module.exports={attach,check};
