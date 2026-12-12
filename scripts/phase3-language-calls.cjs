// Node 22 and 24 ship Acorn for their own parser tools. prepare-client.py
// uses the bundled parser so rebuilding the pinned client needs no npm install.
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const walk=require('internal/deps/acorn/acorn-walk/dist/walk');
const source=readFileSync(0,'utf8');
const parse=s=>acorn.parse(s,{sourceType:'module',ecmaVersion:'latest'});
const ast=parse(source);

if(process.argv[2]==='strings'){
  // Only read literal dictionaries. Never execute the generated game bundle.
  const strings={};
  for(const statement of ast.body){
    for(const declaration of statement.declarations??[]){
      const id=declaration.id.name;
      if(!['cl','oN','LE'].includes(id))continue;
      strings[id]=Object.fromEntries(declaration.init.properties.map(p=>{
        assert.equal(p.value.type,'Literal');
        return [p.key.name??p.key.value,p.value.value];
      }));
    }
  }
  assert.equal(Object.keys(strings).length,3);
  process.stdout.write(JSON.stringify(strings));
}else{
  // Identifiers in this minified module are reused by local functions.
  // Collect scopes first so declarations below a call shadow imports too.
  const targets=new Set(['S','d','dq']);
  const bindings=new Map();
  const block=n=>['BlockStatement','ForStatement','ForOfStatement','ForInStatement','SwitchStatement','CatchClause'].includes(n.type);
  const fun=n=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type);
  walk.ancestor(ast,{
    VariablePattern(node,ancestors){
      if(!targets.has(node.name))return;
      const path=ancestors.slice(0,-1).reverse();
      const declaration=path.find(n=>n.type==='VariableDeclaration'||fun(n));
      const isVar=declaration?.kind==='var';
      const scope=path.find(n=>n.type==='Program'||fun(n)&&!(n.type==='FunctionDeclaration'&&n.id===node)||!isVar&&block(n));
      if(!bindings.has(scope))bindings.set(scope,new Set());
      bindings.get(scope).add(node.name);
    },
  });
  const shadows=(name,ancestors)=>ancestors.some(scope=>scope!==ast&&bindings.get(scope)?.has(name));
  const calls=[];
  walk.ancestor(ast,{
    CallExpression(node,ancestors){
      const id=node.callee.name;
      if(!targets.has(id)||shadows(id,ancestors))return;
      if(id==='d'&&node.arguments.length<=2)return; // Dictionary lookup with optional interpolation.
      assert.equal(node.arguments.length,id==='dq'?3:5,source.slice(node.start,node.start+110));
      assert.ok(!shadows('d',ancestors),'A local d shadows the translation import');
      calls.push(node);
    }
  });
  const summary=Object.fromEntries([...targets].map(key=>[key,calls.filter(n=>n.callee.name===key).length]));
  assert.ok(summary.S>=660&&summary.d>=70&&summary.dq===1,JSON.stringify(summary));
  // Some strings contain a template with another translated expression.
  // Render the child expressions first, using offsets into the original source.
  const replacements=[];
  function render(node){
    let start=node.start,result='';
    for(const [from,to,value] of replacements){
      if(from<start||to>node.end)continue;
      result+=source.slice(start,from)+value;
      start=to;
    }
    return result+source.slice(start,node.end);
  }
  for(const node of calls){
    const [,en,zh]=node.arguments;
    const value='d('+render(zh)+','+render(en)+')';
    while(replacements.length&&replacements.at(-1)[0]>node.start)replacements.pop();
    replacements.push([node.start,node.end,value]);
  }
  const result=render(ast);
  parse(result);
  console.error('Phase 3 bilingual calls',summary);
  process.stdout.write(result);
}
