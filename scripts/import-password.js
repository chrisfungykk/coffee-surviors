function coffeeChangeImportedPassword(credentials){
  const dialog=document.createElement('dialog');
  dialog.id='coffee-import-password';
  dialog.setAttribute('aria-labelledby','coffee-change-title');
  dialog.innerHTML='<form><h2 id="coffee-change-title">設定玩家密碼</h2><p>這是匯入後的首次登入。請替帳號設定自己的密碼。</p><label>新密碼<input name="replacement" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>再次輸入新密碼<input name="confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><p role="alert"></p><footer><button type="button">取消</button><button type="submit">更換並登入</button></footer></form>';
  const form=dialog.querySelector('form'),error=form.querySelector('[role=alert]');
  const cancel=form.querySelector('[type=button]'),submit=form.querySelector('[type=submit]');
  document.body.append(dialog);dialog.showModal();form.elements.replacement.focus();
  return new Promise((resolve,reject)=>{
    const close=()=>{if(submit.disabled)return;dialog.remove();reject(new Error('已取消登入。'))};
    cancel.onclick=close;dialog.oncancel=event=>{event.preventDefault();close()};
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      const newPassword=form.elements.replacement.value;
      if(newPassword!==form.elements.confirmation.value){error.textContent='兩次輸入的密碼不同。';return}
      if(newPassword===credentials.password){error.textContent='新密碼須與臨時密碼不同。';return}
      submit.disabled=true;cancel.disabled=true;error.textContent='';
      try{
        const result=await et('POST','login',{...credentials,newPassword});
        if(!result.token)throw new Error('密碼變更未完成。');
        dialog.remove();resolve(result);
      }catch(e){error.textContent='未確認登入結果。若連線曾中斷，可取消後用新密碼登入。';submit.disabled=false;cancel.disabled=false}
    };
  });
}
