import './native-host.mjs';
import * as game from '../client/build/soul_linker-JI7_ZzFw.js';
import {rewardCatalog} from '../client/build/coffee-rewards.mjs';
import {writeFileSync} from 'node:fs';
game.s({lang:'zh-TW'});
writeFileSync(new URL('../admin/rewards.json',import.meta.url),JSON.stringify(rewardCatalog(game.g,game.dj,game.dk,game.d6,game.f3)));
