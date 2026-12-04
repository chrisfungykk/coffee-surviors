// Shared operator interaction checks for the disposable management server.
const assert = require('node:assert/strict');

async function assertArtworkFits(images) {
  const clipped = await images.evaluateAll(elements => elements.filter(image => {
    const frame = image.parentElement.getBoundingClientRect();
    const bounds = image.getBoundingClientRect();
    return bounds.left < frame.left - 1 || bounds.right > frame.right + 1 ||
      bounds.top < frame.top - 1 || bounds.bottom > frame.bottom + 1;
  }).map(image => image.getAttribute('src')));
  assert.deepEqual(clipped, [], 'Artwork must fit inside its preview');
}

async function openEditor(page, galleryId, id, query = id) {
  const gallery = page.locator('#' + galleryId);
  await gallery.locator('.asset-grid').waitFor();
  const search = gallery.locator('input[type=search]');
  if (await search.count()) await search.fill(query);
  const tile = gallery.locator('[data-id="' + id + '"]');
  await tile.waitFor();
  const img = tile.locator('img');
  if (await img.count()) {
    await img.scrollIntoViewIfNeeded();
    await img.evaluate(element => element.decode());
    assert.ok(await img.evaluate(element => element.naturalWidth > 0));
    await assertArtworkFits(img);
  } else {
    assert.equal(await tile.locator('svg image,.art-fallback').count(), 1);
  }
  await tile.click();
  await page.locator('#editor[open]').waitFor();
  await assertArtworkFits(page.locator('#edit-art img'));
}
async function confirm(page, action = 'environment') {
  const saved = page.waitForResponse(r => r.url().endsWith('/api/'+action) && r.request().method()==='POST');
  await page.locator('#edit-confirm').click();
  const result = await saved;
  assert.equal(result.status(), 200, await result.text());
  await page.locator('#editor').waitFor({state:'hidden'});
  return result.json();
}
async function testDropLayout(page,api){
  const viewport=page.viewportSize();
  const before=(await api('environment')).settings.equipmentRates['1158'];
  await openEditor(page,'equipment-gallery','1158');
  const dialog=page.locator('#editor'),selector=dialog.getByLabel('選擇或新增掉落來源');
  const goblins=dialog.locator('button[data-source^="goblin_"]');
  assert.deepEqual(await goblins.locator('small').allTextContents(),['goblin_1','goblin_2']);
  try{
    for(const [width,height,columns] of [[1366,900,3],[762,1133,3],[390,844,2],[320,670,1]]){
      await page.setViewportSize({width,height});
      const layout=await dialog.evaluate(node=>{
        const body=node.querySelector('#edit-body'),footer=node.querySelector('footer');
        const fields=[...node.querySelectorAll('.drop-field')];
        const row=node.querySelector('.drop-table tbody tr'),rates=[...row.querySelectorAll('.drop-rate')];
        const firstTop=fields[0].getBoundingClientRect().top;
        const name=row.querySelector('strong'),state=row.querySelector('.drop-state');
        const singleLine=el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+6;
        return {
          fits:[body,node,...rates].every(el=>el.scrollWidth<=el.clientWidth+1),
          columns:fields.filter(el=>Math.abs(el.getBoundingClientRect().top-firstTop)<1).length,
          sourceReadable:singleLine(name)&&singleLine(state),
          footerVisible:footer.getBoundingClientRect().bottom<=innerHeight,
          mobileLabels:rates.filter(el=>el.querySelector('.drop-mobile-grade').getClientRects().length).length
        };
      });
      assert.deepEqual(layout,{fits:true,columns,sourceReadable:true,footerVisible:true,mobileLabels:width<=920?6:0},'Layout at '+width+'px');
    }
    await goblins.last().focus();await page.keyboard.press('Enter');
    assert.equal(await selector.inputValue(),'goblin_2');
    const grade=dialog.locator('[data-grade="0"]'),baseline=await grade.inputValue();
    const reset=dialog.getByRole('button',{name:'還原普通預設值',exact:true});
    await grade.fill('12.3456789');
    assert.ok(await dialog.locator('.drop-table .selected').getByText('12.346%',{exact:true}).isVisible());
    await reset.click();assert.equal(await grade.inputValue(),baseline);
    await dialog.getByRole('button',{name:'停用此來源'}).click();
    assert.equal(await dialog.locator('.drop-table .selected .drop-state').textContent(),'不掉落');
    await dialog.getByRole('button',{name:'還原此來源'}).click();
    assert.equal(await grade.inputValue(),baseline);
    await dialog.getByLabel('預覽副本階級').selectOption('relic');
    assert.ok(Number(await dialog.locator('[data-grade="5"]').inputValue())>0);
    await grade.fill('19.875');
    await dialog.locator('#edit-cancel').click();
    assert.deepEqual((await api('environment')).settings.equipmentRates['1158'],before);
  }finally{
    if(await dialog.isVisible())await page.keyboard.press('Escape');
    await page.setViewportSize(viewport);
  }
}
async function testGallery(page, api) {
  const nav = async id => {await page.locator('nav a[href="/console/'+id+'"]').click();await page.locator('#console').waitFor()};
  await openEditor(page,'stage-gallery','prontera');
  await page.locator('#edit-body [name=cap]').fill('3.5');
  const monsters=page.locator('#edit-body .monster-gallery');
  await monsters.locator('input[type=search]').fill('zombie');
  const zombie=monsters.locator('[data-id=zombie]');
  assert.equal(await zombie.locator('svg image').count(),1);
  if(await zombie.getAttribute('aria-pressed')!=='true') await zombie.click();
  await confirm(page);
  let settings=(await api('environment')).settings;
  assert.equal(settings.stages.prontera,3.5);assert.ok(settings.stageMonsters.prontera.includes('zombie'));
  await nav('equipment');
  await testDropLayout(page,api);
  await openEditor(page,'equipment-gallery','2254','天 髮');
  await page.getByText('共用掉落規則（所有品級）').click();
  const quality=page.getByLabel('裝備品質');
  assert.deepEqual(await quality.locator('option').allTextContents(),['依遊戲規則隨機','普通','優良','稀有','史詩','傳說','聖物']);
  await quality.selectOption('1');
  await page.locator('#edit-body [name=rate]').fill('100');
  await confirm(page);assert.deepEqual((await api('environment')).settings.drops['2254'],{rate:100,scope:'run',quality:1});
  await openEditor(page,'equipment-gallery','2254');
  await page.getByLabel('選擇或新增掉落來源').selectOption('fabre');
  await page.locator('[data-grade="3"]').fill('23.5');await confirm(page);
  assert.equal((await api('environment')).settings.equipmentRates['2254'].fabre['3'],23.5);
  await openEditor(page,'equipment-gallery','2254');await page.getByLabel('選擇或新增掉落來源').selectOption('fabre');
  assert.equal(await page.locator('[data-grade="3"]').inputValue(),'23.5');
  await page.getByRole('button',{name:'停用此來源'}).click();await confirm(page);
  assert.deepEqual(Object.values((await api('environment')).settings.equipmentRates['2254'].fabre),[0,0,0,0,0,0]);
  await nav('rewards');await page.getByLabel('副本',{exact:true}).selectOption('goblin_throne');
  await openEditor(page,'reward-gallery','boss.emerald','綠寶石');
  assert.equal(await page.getByLabel('一般模式掉落率（%）').inputValue(),'100');
  assert.equal(await page.getByLabel('簡單模式掉落率（%）').inputValue(),'33');
  await page.getByLabel('一般模式掉落率（%）').fill('0');
  await page.getByLabel('簡單模式掉落率（%）').fill('47.5');
  await confirm(page);
  assert.deepEqual((await api('environment')).settings.rewardRules.goblin_throne['boss.emerald'],{normalRate:0,easyRate:47.5});
  await openEditor(page,'reward-gallery','boss.emerald','綠寶石');
  await page.getByRole('button',{name:'恢復預設值',exact:true}).click();await confirm(page);
  assert.equal((await api('environment')).settings.rewardRules.goblin_throne?.['boss.emerald'],undefined);
  await nav('rewards');await page.getByLabel('副本',{exact:true}).selectOption('prontera');
  await openEditor(page,'reward-gallery','skill.firebolt','火箭術');
  await page.getByLabel('基礎冷卻秒數').fill('2.5');await confirm(page);
  assert.equal((await api('environment')).settings.rewardRules.prontera['skill.firebolt'].cooldown,2.5);
  await nav('cards');await openEditor(page,'card-gallery','4001');
  await page.locator('#edit-body select').selectOption('kill');await page.locator('#edit-body [name=rate]').fill('100');
  await confirm(page);assert.deepEqual((await api('environment')).settings.cardRates['4001'],{rate:100,scope:'kill'});
  await openEditor(page,'card-gallery','4001');await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  assert.equal(await page.locator('#edit-body [name=rate]').inputValue(),'0.1');
  await confirm(page);assert.equal((await api('environment')).settings.cardRates['4001'],undefined);
  await nav('refine');await openEditor(page,'refine-gallery','1');
  await page.locator('#edit-body input[type=number]').fill('88');await confirm(page);
  assert.equal((await api('environment')).settings.refine['1'],88);
  await openEditor(page,'refine-gallery','1');await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  assert.equal(await page.getByLabel('成功率（%）').inputValue(),'100');await confirm(page);
  assert.equal((await api('environment')).settings.refine['1'],undefined);
  await nav('rewards');await page.getByLabel('副本',{exact:true}).selectOption('prontera');
  await openEditor(page,'reward-gallery','skill.firebolt','火箭術');await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  assert.equal(await page.getByLabel('基礎冷卻秒數',{exact:true}).inputValue(),'6');await confirm(page);
  assert.equal((await api('environment')).settings.rewardRules.prontera?.['skill.firebolt'],undefined);
  await nav('difficulty');await openEditor(page,'stage-gallery','prontera');
  await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  const defaults=await api('environment');
  assert.equal(Number(await page.locator('[name=cap]').inputValue()),defaults.settings.difficulty??defaults.stageDefaults.prontera);
  await confirm(page);assert.equal((await api('environment')).settings.stages.prontera,undefined);
  await nav('equipment');await openEditor(page,'equipment-gallery','2254');
  await page.getByRole('button',{name:'恢復此裝備全部預設值'}).click();await confirm(page);
  settings=(await api('environment')).settings;assert.equal(settings.drops['2254'],undefined);assert.equal(settings.equipmentRates['2254'],undefined);
  await nav('skills');
  await page.locator('#skill-jobs [data-id=mage]').click();
  for(const job of ['mage','wizard']){
    await page.locator('#skill-tiers [data-id='+job+']').click();
    const policy=page.getByLabel('職業開放狀態');
    for(const [state,wanted] of [['locked',false],['open',true],['default',undefined]]){
      const response=page.waitForResponse(r=>r.url().endsWith('/api/environment')&&r.request().method()==='POST');
      await policy.selectOption(state);assert.equal((await response).status(),200);
      assert.equal((await api('environment')).settings.jobs[job],wanted);
    }
    const tree=page.frameLocator('#skill-board iframe');
    await tree.locator('.tree-col.active [data-t]').first().waitFor();
    assert.equal(await tree.locator('.tree-tab').count(),3);
    const tab=tree.locator('.tree-tab[data-b="1"]');if(await tab.isVisible())await tab.click();
    const nodeId=job==='mage'?'mage.1.energy_coat':'wizard.1.p1';
    const node=tree.locator('.tree-col.t1 [data-t="'+nodeId+'"]');
    const image=node.locator('img');await image.evaluate(el=>el.decode());
    const id=await node.getAttribute('data-t');await node.click();
    await page.getByLabel('技能等級上限').fill('8');
    await page.getByLabel('所需較早層分支點數').fill('1');
    const effect=page.locator('#edit-body input[name]').first();
    const field=await effect.getAttribute('name');
    await effect.fill(field==='start.level'?'2':'0.27');
    const chooseParent=page.getByRole('button',{name:'選擇前置技能'});
    if(await chooseParent.isDisabled())await page.locator('#edit-body .parent-row button').last().click();
    await chooseParent.click();
    const parents=page.locator('#edit-body .asset-grid button');
    const parent=await parents.first().getAttribute('data-id');await parents.first().click();
    await confirm(page);
    const rule=(await api('environment')).settings.talents[id];
    assert.equal(rule.maxRank,8);assert.equal(rule.points,1);assert.ok(rule.requires.some(link=>link.id===parent));assert.equal(rule.values[field],field==='start.level'?2:0.27);
    await tree.locator('.tree-col.t1 [data-t="'+id+'"] .rank').filter({hasText:'/8'}).waitFor();
  }
}
async function testImportedPlayer(admin,game,archivePath){
  const {randomBytes,createHash}=require('node:crypto');
  const name='move'+randomBytes(4).toString('hex'),temp=randomBytes(12).toString('hex'),replacement=randomBytes(16).toString('hex');
  const char={id:name,name:'搬家測試',job:'mage',slot:0,level:12,jobLevel:9,levelRules:5,exp:0,jobExp:0,talents:{},equipped:{},
    record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},look:{gender:'m',cloth:0,hair:1,hairColor:0}};
  const doc={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},kafra:0,unlocks:[]}),
    ['stages-seen.v1.'+name]:JSON.stringify(['a'.repeat(300000)])};
  const archive=archivePath?JSON.parse(require('node:fs').readFileSync(archivePath,'utf8')):{format:'coffee-ro-save',version:1,source:{origin:'http://my-coffee.lan:8788'},name,doc,
    sha256:createHash('sha256').update(JSON.stringify(doc)).digest('hex')};
  const characters=JSON.parse(archive.doc['characters.v1']),bag=JSON.parse(archive.doc['account.v1']);
  await admin.locator('nav a[href="/console/players"]').click();
  if(!await admin.locator('#player-import').evaluate(el=>el.open))await admin.locator('#player-import summary').click();
  const form=admin.locator('#import-player-form');
  await form.locator('[type=file]').setInputFiles(archivePath||{name:'self-host.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(archive))});
  await form.getByText(characters.length+' 隻角色、'+bag.inventory.length+' 件裝備。',{exact:false}).waitFor();
  assert.equal(await form.locator('[name=player]').inputValue(),archive.name);
  await form.locator('[name=player]').fill(name);
  await form.locator('[name=temporary]').fill(temp);
  await form.getByRole('button',{name:'建立帳號並匯入'}).click();
  await form.getByText('已匯入 '+name,{exact:false}).waitFor();
  await game.getByRole('button',{name:'我已有帳號',exact:true}).click();
  const login=game.locator('#sp-login');
  await login.locator('[name=username]').fill(name);await login.locator('[name=password]').fill(temp);
  const response=()=>game.waitForResponse(r=>r.url().endsWith('/api/login')&&r.request().method()==='POST');
  const challenge=response();await login.locator('button[type=submit]').click();
  assert.deepEqual(await (await challenge).json(),{mustChangePassword:true});
  const dialog=game.locator('#coffee-import-password');
  await dialog.getByLabel('新密碼',{exact:true}).fill(replacement);
  await dialog.getByLabel('再次輸入新密碼').fill(replacement);
  const signed=response();await dialog.getByRole('button',{name:'更換並登入'}).click();
  const account=await (await signed).json();
  assert.ok(account.token);
  const identity=c=>[c.id,c.name,c.localSecondJob?.base??c.job,c.promotion??c.job,c.level,c.localSecondJob?.baseJobLevel??c.jobLevel];
  assert.deepEqual(JSON.parse(account.doc['characters.v1']).map(identity),characters.map(identity));
  const loaded=JSON.parse(account.doc['account.v1']);
  const items=new Map(loaded.inventory.map(i=>[i.uid,i]));
  for(const old of bag.inventory){
    const item=items.get(old.uid);assert.ok(item,'preserve imported equipment');
    assert.deepEqual([item.itemId,item.quality,item.refine],[old.itemId,old.quality,old.refine]);
  }
  for(const key of ['cards','jewels','materials'])if(bag[key])assert.deepEqual(loaded[key],bag[key]);
  await dialog.waitFor({state:'detached'});
  const outcomes=await game.evaluate(async ({name,temp,replacement})=>{
    const sign=async password=>{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,password})});const data=await r.json();return [r.status,!!data.token]};
    return [await sign(temp),await sign(replacement)];
  },{name,temp,replacement});
  assert.deepEqual(outcomes,[[401,false],[200,true]]);
  return {characters:characters.length,items:bag.inventory.length};
}
module.exports={openEditor,confirm,testGallery,testImportedPlayer};
