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
async function testGallery(page, api) {
  const nav = async id => {await page.locator('nav a[href="/console/'+id+'"]').click();await page.locator('#console').waitFor()};
  await nav('difficulty');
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
  await nav('refine');await openEditor(page,'refine-gallery','1');
  await page.locator('#edit-body input[type=number]').fill('88');await confirm(page);
  assert.equal((await api('environment')).settings.refine['1'],88);
  await openEditor(page,'refine-gallery','1');await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  assert.equal(await page.getByLabel('成功率（%）').inputValue(),'100');await confirm(page);
  assert.equal((await api('environment')).settings.refine['1'],undefined);
  await nav('difficulty');await openEditor(page,'stage-gallery','prontera');
  await page.getByRole('button',{name:'恢復預設值',exact:true}).click();
  const defaults=await api('environment');
  assert.equal(Number(await page.locator('[name=cap]').inputValue()),defaults.settings.difficulty??defaults.stageDefaults.prontera);
  await confirm(page);assert.equal((await api('environment')).settings.stages.prontera,undefined);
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
