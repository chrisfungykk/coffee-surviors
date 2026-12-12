// Mobile controls wrap the existing splash forms, including the original
// answer codes and consent confirmation. No credentials are persisted here.
function coffeeEntryText(zh,en){return Be.lang==='en'?en:zh}

function coffeeRecoveryChoice(form,yes){
  const choices=document.createElement('div');
  choices.className='sp-recovery-choice';
  const label=yes.closest('label');
  label.before(choices);
  const skip=document.createElement('label'),no=document.createElement('input');
  no.type=yes.type='radio';
  yes.defaultChecked=yes.checked=false;
  no.name=yes.name;
  yes.value='on';
  no.value='decline';
  yes.required=no.required=true;
  no.onchange=yes.onchange;
  const setText=document.createElement('span'),skipText=document.createElement('span');
  label.replaceChildren(yes,setText);
  skip.append(no,skipText);
  choices.append(label,skip);
  const update=()=>{
    setText.textContent=coffeeEntryText('設定 5 題','Set up 5 answers');
    skipText.textContent=coffeeEntryText('永久略過','Skip forever');
    form.querySelector('#sp-rq-declined').textContent=coffeeEntryText(
      '只有安全問題可以用來重設密碼。略過後無法補設，忘記密碼就無法找回帳號。',
      'These answers are the only way to reset your password. If you skip this step, you cannot add them later or recover your account.');
    form.querySelector('#sp-rq-help').textContent=coffeeEntryText(
      '重設密碼時需要全部 5 個答案。請把答案記在安全的地方。',
      'You need all five answers to reset your password. Keep them somewhere safe.');
  };
  window.addEventListener('ro-lang',update);
  update();
}

function coffeeQuestionSetup(form,list){
  const toggle=document.createElement('button');
  toggle.className='ro-btn coffee-questions-toggle';
  toggle.type='button';
  list.before(toggle);
  const submit=form.querySelector('button[type=submit]');
  const set=open=>{
    list.hidden=!open;
    submit.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?coffeeEntryText('收起問題','Hide questions'):coffeeEntryText('設定 5 條安全問題','Set up 5 security questions');
  };
  toggle.onclick=()=>set(list.hidden);
  window.addEventListener('ro-lang',()=>set(!list.hidden));
  form.addEventListener('reset',()=>set(false));
  set(false);
}

function coffeeQuestionFinder(label,select){
  if(select.options.length<30)return;
  const search=document.createElement('button');
  search.type='button';
  search.className='sp-find-answer';
  search.textContent=coffeeEntryText('搜尋','Search');
  search.setAttribute('aria-label',search.textContent+' · '+label.firstChild.textContent);
  const row=document.createElement('div');
  row.className='sp-find-row';
  label.before(row);
  row.append(label,search);
  const panel=document.createElement('div'),input=document.createElement('input');
  const results=document.createElement('div'),status=document.createElement('small');
  panel.className='sp-answer-panel';
  input.type='search';
  input.placeholder=coffeeEntryText('輸入名稱的一部分','Type part of a name');
  input.autocomplete='off';
  input.setAttribute('aria-label',search.getAttribute('aria-label'));
  status.setAttribute('role','status');
  panel.append(input,status,results);
  row.after(panel);
  const options=Array.from(select.options).slice(1);
  const fold=s=>s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').trim();
  const show=open=>{
    panel.hidden=!open;
    search.setAttribute('aria-expanded',String(open));
    search.textContent=open?coffeeEntryText('關閉','Close'):coffeeEntryText('搜尋','Search');
    if(open)input.focus();
    else {input.value='';status.textContent='';results.replaceChildren()}
  };
  show(false);
  search.onclick=()=>show(panel.hidden);
  select.addEventListener('change',()=>show(false));
  input.oninput=()=>{
    const term=fold(input.value);
    const found=term?options.filter(o=>fold(o.text).includes(term)):[];
    status.textContent=!term?'':!found.length?coffeeEntryText('沒有符合的名稱','No matching names'):
      found.length>8?coffeeEntryText('顯示前 8 個結果，輸入更多字可縮小範圍。','Showing the first 8 matches. Type more to narrow the list.'):'';
    results.replaceChildren();
    for(const item of found.slice(0,8)){
      const answer=document.createElement('button');
      answer.type='button';
      answer.textContent=item.text;
      answer.onclick=()=>{
        select.value=item.value;
        select.dispatchEvent(new Event('change',{bubbles:true}));
        select.focus({preventScroll:true});
      };
      results.append(answer);
    }
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      if(results.childElementCount===1)results.firstChild.click();
    }else if(e.key==='Escape'){
      e.preventDefault();
      show(false);search.focus();
    }
  };
}

function coffeeRegistrationError(reason){
  const error=new Error(Zs(reason));
  error.uncertain=!(reason instanceof Rt)||reason.status>=500;
  error.taken=reason?.code==='nameTaken';
  return error;
}

async function coffeeRegister(form,submit,openLogin){
  const save=form.querySelector('.sp-submit'),old=save.textContent;
  const name=form.elements.username.value.trim();
  const login=document.querySelector('#sp-login');
  form.querySelector('.sp-register-status')?.remove();
  const note=document.createElement('div');
  note.className='sp-register-status';
  note.setAttribute('role','status');
  form.querySelector('fieldset').after(note);
  const tabs=[...document.querySelectorAll('#splash [data-sp-tab]:not(:disabled)')];
  for(const tab of tabs)tab.disabled=true;
  save.textContent=coffeeEntryText('正在建立帳號…','Creating account…');
  form.setAttribute('aria-busy','true');
  const timer=setTimeout(()=>{
    note.textContent=coffeeEntryText('正在等候伺服器確認。請保留此頁，無須再次提交。',
      'Waiting for confirmation. Keep this page open. You only need to submit once.');
    note.scrollIntoView({block:'nearest'});
  },2200);
  try{
    await submit();
    note.remove();
  }catch(error){
    if(!error.taken&&!error.uncertain){note.remove();throw error}
    note.textContent=error.uncertain
      ?coffeeEntryText('未收到確認，帳號可能已建立。請先用剛才的帳號和密碼登入。',
          'No confirmation arrived. Your account may already exist. Try signing in with the same details.')
      :coffeeEntryText('這個帳號已存在。如果剛才建立了帳號，請直接登入。',
          'That username is taken. If you just created this account, sign in.');
    const retry=document.createElement('button');
    retry.type='button';
    retry.className='ro-btn primary';
    retry.textContent=coffeeEntryText('使用 '+name+' 登入','Sign in as '+name);
    retry.onclick=()=>{
      login.elements.username.value=name;
      login.querySelector('.sp-error').textContent='';
      openLogin();
      login.elements.password.focus();
    };
    note.append(retry);
    note.scrollIntoView({block:'nearest'});
    error.coffeeDisplayed=true;
    throw error;
  }finally{
    clearTimeout(timer);
    save.textContent=old;
    form.removeAttribute('aria-busy');
    for(const tab of tabs)tab.disabled=false;
  }
}
