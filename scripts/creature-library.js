const coffeeBaseMonsters={...Xe},coffeeBasePets={...$n},coffeeBasePetList=Fo.slice();
let coffeeMonsterEdits={},coffeePetEdits={};
function coffeeCreatureCatalog(){
  const numeric=obj=>Object.fromEntries(Object.entries(obj).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)));
  return {monsters:Object.fromEntries(Object.entries(coffeeBaseMonsters).map(([k,m])=>[k,{name:d(m.name),stats:numeric(m),sprite:m.sprite??k,boss:m.boss??null}])),
    pets:Object.fromEntries(coffeeBasePetList.map(p=>[p.id,{name:d(p.label??coffeeBaseMonsters[p.id]?.name??p.id),sprite:p.sprite,egg:p.egg,bonuses:p.bonuses.map(b=>({name:b.text(1),value:b.group?.value}))}]))};
}
function coffeeSetCreatures(monsters={},pets={}){
  for(const id of Object.keys(coffeeMonsterEdits)){if(coffeeBaseMonsters[id])Xe[id]=coffeeBaseMonsters[id];else delete Xe[id]}
  for(const id of Object.keys(coffeePetEdits)){
    const egg=$n[id]?.egg;if(B5[egg]===id&&!coffeeBasePets[id])delete B5[egg];
    if(coffeeBasePets[id])$n[id]=coffeeBasePets[id];else delete $n[id];
  }
  coffeeMonsterEdits=monsters;coffeePetEdits=pets;
  for(const [id,rule] of Object.entries(monsters)){
    const base=coffeeBaseMonsters[rule.template??id];if(!base)continue;
    Xe[id]={...base,...rule.stats,id,name:rule.name??base.name,sprite:base.sprite??base.id};
  }
  for(const [id,rule] of Object.entries(pets)){
    const base=coffeeBasePets[id]??{id,egg:rule.egg,bonuses:[]};
    $n[id]={...base,bonuses:coffeeCreatureBonuses(base,rule)};if(!coffeeBasePets[id])B5[base.egg]=id;
  }
  Fo.splice(0,Fo.length,...Object.values($n));bi.splice(0,bi.length,...Fo.filter(p=>!p.secret&&!pets[p.id]?.disabled));
}
export {coffeeCreatureCatalog};
