// Each promoted skill has two mutually exclusive paths. Use the authored path and
// row, since the hunter's named nodes do not follow the other jobs' ID scheme.
export function completePromotionTrees(nodes, jobs) {
  for (const job of jobs.filter(job => job.rank === 2)) {
    const paths = new Map();
    for (const node of Object.values(nodes).filter(node => node.job === job.id && node.path)) {
      const key = node.branch + ':' + node.path;
      if (!paths.has(key)) paths.set(key, []);
      paths.get(key).push(node);
    }
    for (const path of paths.values()) {
      path.sort((a,b) => a.row-b.row);
      for (let i=1; i<path.length; i++) {
        const parent=path[i-1], child=path[i];
        child.req=parent.id;
        if (i<path.length-1) child.coffeeNeeds={[parent.id]:Math.min(2,parent.maxRank)};
      }
    }
  }
  for (const job of ['knight','crusader']) {
    const mount=nodes[job+'.0.p0'], ride=mount.stat, description=mount.desc;
    mount.maxRank=5;
    mount.stat=(stats,rank)=>{ride(stats,rank); stats.vit+=rank};
    mount.desc=rank=>description(rank)+' · VIT +'+rank;
    const dependent=job==='knight'?['p1','p2']:['p1','p2','p3'];
    for (const key of dependent) {
      const talent=nodes[job+'.0.'+key];
      talent.req=mount.id;
      talent.coffeeNeeds={[mount.id]:1};
    }
  }
}

export function requiredTalentRank(node,parent) {
  return Math.min(parent.maxRank,node.coffeeNeeds?.[parent.id] ?? parent.maxRank);
}

// Numeric fields are sampled from the original talent definitions, including conditional equipment effects.
function values(fn, rank) {
  const counter = () => new Proxy({}, {get: (obj, key) => obj[key] ?? 0});
  const stats = new Proxy({}, {get:(obj,key)=>obj[key] ?? (key==='pickupRadius'?1:0)});
  stats.ext = counter();
  fn(stats, rank);
  const result = {};
  for (const [key, value] of Object.entries(stats)) {
    if (typeof value === 'number' && Number.isFinite(value))
      result[key] = key==='pickupRadius' ? Number((value-1).toFixed(10)) : value;
  }
  for (const [key, value] of Object.entries(stats.ext)) {
    if (typeof value === 'number' && Number.isFinite(value)) result['ext.'+key] = value;
  }
  return result;
}

export function talentFields(node) {
  const fields = {};
  function add(group, data) {
    for (const [key, value] of Object.entries(data ?? {}))
      if (typeof value === 'number' && Number.isFinite(value)) fields[group+'.'+key] = value;
  }
  if (node.stat) add('stat', values(node.stat,1));
  if (node.gearStat) add('gear', values(node.gearStat.stat,1));
  if (node.learn) add('per',{dmg:0,cd:0,reach:0});
  add('per',node.mod?.per);
  add('own',node.mod?.own);
  if (node.mod?.hit) add('hit',node.mod.hit(1));
  if (node.start) fields['start.level'] = node.start.level;
  return fields;
}

function adjustedStats(original, edits, defaults) {
  return (stats, rank) => {
    const changes = edits.map(([key, value]) => {
      const target = key.startsWith('ext.') ? stats.ext : stats;
      const prop = key.startsWith('ext.') ? key.slice(4) : key;
      return {target, prop, before:target[prop] ?? 0, value, base:defaults[key]};
    });
    original(stats,rank);
    for (const {target,prop,before,value,base} of changes)
      target[prop] = before + (base ? ((target[prop] ?? before)-before)*value/base : value*rank);
  };
}

const originals = new Map();
export function applyTalents(nodes, overrides = {}) {
  for (const [id, original] of originals) Object.assign(nodes[id],original);
  originals.clear();
  for (const [id, edit] of Object.entries(overrides)) {
    const n = nodes[id];
    if (!n) continue;
    const original = Object.fromEntries(['maxRank','req','req2','coffeeNeeds','coffeePoints','stat','gearStat','start','mod','desc'].map(k=>[k,n[k]]));
    originals.set(id,original);
    if (edit.maxRank != null) n.maxRank = edit.maxRank;
    if (edit.points != null) n.coffeePoints = edit.points;
    if (edit.requires) {
      [n.req,n.req2] = edit.requires.map(p=>p.id);
      n.coffeeNeeds = Object.fromEntries(edit.requires.map(p=>[p.id,p.rank]));
    }
    if (!edit.values || !Object.keys(edit.values).length) continue;
    const defaults = talentFields(n), groups = {};
    for (const [field,v] of Object.entries(edit.values)) {
      if (!Object.hasOwn(defaults,field)) continue;
      const i=field.indexOf('.'), group=field.slice(0,i), key=field.slice(i+1);
      (groups[group] ??= []).push([key,v]);
    }
    if (groups.stat) n.stat=adjustedStats(original.stat,groups.stat,values(original.stat,1));
    if (groups.gear) n.gearStat={...original.gearStat,stat:adjustedStats(original.gearStat.stat,groups.gear,values(original.gearStat.stat,1))};
    if (groups.start) n.start={...original.start,level:edit.values['start.level']};
    if (groups.per || groups.own || groups.hit) {
      n.mod={...(original.mod ?? {skill:n.learn}),per:{...original.mod?.per,...Object.fromEntries(groups.per ?? [])}};
      if(groups.own)n.mod.own={...original.mod.own,...Object.fromEntries(groups.own)};
      if(groups.hit)n.mod.hit=rank=>{
        const hit={...original.mod.hit(rank)};
        for(const [key,v] of groups.hit){const base=defaults['hit.'+key];hit[key]=base?hit[key]*v/base:v*rank}
        return hit;
      };
    }
    n.desc=rank=>'伺服器設定（每級） '+Object.entries({...defaults,...edit.values}).map(([k,v])=>k+' '+v).join('、');
  }
}
