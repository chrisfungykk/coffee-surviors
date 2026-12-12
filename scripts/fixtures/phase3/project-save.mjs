// Exercise the same read, account write and settlement functions as the game.
// The repeated monster is a controlled EXP boundary, not a simulated clear.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {q} from '../../phase3-fixtures.mjs';

q.cg(1);
q.Uu(JSON.parse(readFileSync(0, 'utf8')));
const character = q.js()[0];
if (process.argv.includes('--glast')) {
  const stage = 'glast_heim', script = q.pt[stage];
  const exp = new q.Iw(character, {...script, count:1});
  const orc = q.Xe.orc_skeleton;
  let kills = 0;
  while (exp.jobLevel === 50 && ++kills <= 2400) {
    exp.kill(script.mobLv, orc.exp * script.mobExp);
  }
  assert.equal(exp.jobLevel, 51);
  const result = q.Rw(character, {stage, kills, time:script.runLength, level:35, win:false,
    baseExp:exp.base, jobExp:exp.job, loot:[], cards:[], eggs:[]});
  assert.equal(result.jobLevelsGained, 1);
  assert.equal(result.newJobLevel, 51);
} else {
  q.io(character);
}
process.stdout.write(JSON.stringify(q.Jc()));
