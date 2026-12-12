import './native-host.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { phase3Fixture, q, nativeTower } from './phase3-fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8');
function mapFor(name) {
  const folder = 'client/assets/maps/' + name + '/';
  const m = JSON.parse(read(folder + 'map.json'));
  const { w, h, file } = m.collision;
  const walk = { w, h, mask: new Uint8Array(readFileSync(resolve(root, folder + file))) };
  return { ...m, walk, warps:m.warps ?? [], fires:m.fires ?? [], lights:m.lights ?? [], name, ambient:null };
}
export function initCombat(combat) {
  const opening = phase3Fixture('knight', {jobLevel:50});
  // Install the native renderer and sprite stubs, then use the stage's collision map.

  if (combat) {
    const manifest = JSON.parse(read('client/assets/manifest.json'));
    const sheets = Object.fromEntries(Object.entries(manifest.sprites).map(([id,file]) => [id,JSON.parse(read('client/assets/' + file))]));
    const effects = {strs:Object.fromEntries(Object.entries(manifest.str ?? {}).map(([id,file]) => [id,JSON.parse(read('client/assets/' + file))])),
      fxTextures:Object.keys(manifest.fxTextures ?? {})};
    nativeTower(opening.doc, opening.character.id, opening.seed, mapFor('endless'), 1, sheets, effects).destroy();
  } else nativeTower(opening.doc, opening.character.id, opening.seed, mapFor('endless')).destroy();
  q.re.maps.set('geffen_field', mapFor('geffen_field'));
  if(q.pt.splendide)q.re.maps.set(q.pt.splendide.map,mapFor(q.pt.splendide.map));
}

export function load(doc, id) {
  q.cg(1);
  q.Uu(doc);
  const c = q.js().find(x => x.id === id);
  assert.ok(c);
  return c;
}

export function stageRun(stage, c, seed) {
  q.hm(q.lq());
  q.sw(seed);
  const events = new Proxy({}, {get: (target, key) => target[key] ?? (() => {})});
  const app = {renderer:events, stage:new q.be, canvas:document.createElement('canvas'),
    ticker:{add(){},remove(){}}, screen:{width:390,height:844}};
  const g = new q.Is(app, q.Oc(c), {}, q.yg(c), events, stage);
  // The normal game step initializes the flow map before calling spawn().
  g.walk.updateFlow(g.player.x, g.player.y);
  g.setDifficulty({...q.An});
  g.charExp = new q.Iw(c, {...g.script, count:1});
  return g;
}

export function thirdCharacter(id, {level=99, jobLevel=50, skills={}, stats}={}) {
  const job=q._e(id);
  const {doc, character:c}=phase3Fixture(job.base,{tier:4,jobLevel:70,gearScore:640,cleared:true});
  Object.assign(c,{job:id,level,jobLevel,stats:stats??c.stats,
    localThirdJob:{version:1,source:job.base,job:id,baseLevel:99,baseJobLevel:70,at:1797000000000}});
  c.look.gender=job.third.gender??c.look.gender;
  for(const [skill,rank] of Object.entries(skills))if(rank)c.talents[id+'.3.'+skill]=rank;
  doc['characters.v1']=JSON.stringify([c]);
  return load(doc,c.id);
}
