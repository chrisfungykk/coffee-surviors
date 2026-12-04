'use strict';
{
  const form=$('import-player-form'),fields=form.elements,section=form.querySelector('fieldset'),summary=$('import-player-summary');
  let archive=null,wid=null,version=0;
  const clear=()=>{version++;archive=null;wid=null;section.disabled=true;summary.textContent=''};
  form.onreset=clear;
  fields.archive.onchange=async()=>{
    clear();const id=version,file=fields.archive.files[0];
    if(!file)return;
    try{
      if(file.size>8*1024*1024)throw Error('存檔超過 8 MB。');
      const value=JSON.parse(await file.text());
      const info=await api('import-preview',{archive:value});
      if(id!==version)return;
      archive=value;section.disabled=false;
      fields.player.value=info.name;fields.temporary.value='';
      summary.textContent=info.count+' 隻角色、'+info.items+' 件裝備。'+info.characters.map(c=>c.name+'（Lv.'+c.level+'）').join('、');
    }catch(e){if(id===version)summary.textContent=e.message}
  };
  fields.player.oninput=fields.temporary.oninput=()=>{wid=null};
  form.onsubmit=async event=>{
    event.preventDefault();if(section.disabled||!archive)return;
    const id=version;section.disabled=true;fields.archive.disabled=true;
    wid??=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    try{
      const result=await api('import-player',{archive,wid,name:fields.player.value,password:fields.temporary.value});
      if(id!==version)return;
      form.reset();summary.textContent='已匯入 '+result.name+' 的 '+result.characters+' 隻角色。';
      await roster();
    }catch(e){if(id===version){summary.textContent=e.message;section.disabled=false}}
    finally{fields.archive.disabled=false}
  };
}
