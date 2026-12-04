import {draw} from './tree-renderer.mjs';
import {s as language,d as nodes} from '/build/soul_linker-JI7_ZzFw.js';
import {applyTalents} from '/build/coffee-talents.mjs';
language({lang:'zh-TW'});
const tree=document.getElementById('cp-trees'),notify=(type,data={})=>parent.postMessage({type,...data},location.origin);
let state;
function display(){
  tree.innerHTML=draw(state.job,state.branch,new Map(Object.entries(state.icons)));
  for(const button of tree.querySelectorAll('.tree-tab'))button.onclick=()=>{state.branch=Number(button.dataset.b);notify('branch',{branch:state.branch});display()};
  for(const node of tree.querySelectorAll('[data-t]')){
    const id=node.dataset.t;node.tabIndex=0;node.setAttribute('role','button');node.setAttribute('aria-label',nodes[id].name);node.title=nodes[id].name;
    node.onclick=()=>notify('pick',{id});node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.click()}};
  }
}
window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='coffee-tree')return;
  state=e.data;applyTalents(nodes,state.settings);display();
});
new ResizeObserver(()=>notify('height',{height:Math.ceil(tree.getBoundingClientRect().height)+12})).observe(tree);notify('ready');
