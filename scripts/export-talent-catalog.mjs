import './native-host.mjs';
import { writeFileSync } from 'node:fs';
import * as game from '../client/build/soul_linker-JI7_ZzFw.js';
import {requiredTalentRank,talentFields} from '../client/build/coffee-talents.mjs';
game.s({lang:'zh-TW'});
const jobs=[...game.J,...game.c].map(j=>({id:j.id,base:j.base??null,name:j.name,rank:j.rank??1,icon:j.base?'job_'+j.id:game.g[j.start].icon}));
const nodes=Object.fromEntries(Object.values(game.d).map(n=>[n.id,{
  job:n.job,name:n.name,icon:n.icon,branch:n.branch,row:n.row,col:n.col,maxRank:n.maxRank,
  points:n.coffeePoints??n.row*game.P,requires:game.r(n).map(id=>({id,rank:requiredTalentRank(n,game.d[id])})),
  ...(n.coffeeNeeds ? {fixedPrerequisiteRanks:n.coffeeNeeds} : {}),
  values:talentFields(n),description:n.desc(1),path:n.path??null
}]));
writeFileSync(new URL('../admin/talents.json',import.meta.url),JSON.stringify({jobs,nodes}));
