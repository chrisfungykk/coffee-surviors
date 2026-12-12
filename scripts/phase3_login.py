"""Mobile account and recovery dialog refinements."""

from pathlib import Path

from phase3_progression import _once


def patch_game(source):
    # Keep the native select elements and answer IDs. The existing register
    # and recovery endpoints continue to receive exactly the five original IDs.
    for old, new in (
        ('i.append(r),a.append(i)})};t(),window.addEventListener("ro-lang",t)}function Kf(',
         'i.append(r),a.append(i),coffeeQuestionFinder(i,r)})};t(),window.addEventListener("ro-lang",t)}function Kf('),
        ('h.onchange=m,m(),r(c,v=>', 'h.onchange=m,coffeeRecoveryChoice(c,h),m(),r(c,v=>'),
        ('Iv(e),nV(a,async()=>{const t=Kf(e);', 'Iv(e),coffeeQuestionSetup(a,e),nV(a,async()=>{const t=Kf(e);'),
        ('if(E.preventDefault(),!at.enabled)return;M.textContent="";',
         'if(E.preventDefault(),!at.enabled||k.disabled)return;M.textContent="";'),
        ('(await C,t())}catch(C){M.textContent=', '(await C,t())}catch(C){if(!C?.coffeeDisplayed)M.textContent='),
        ('at.register(x,k,v.get("upload")==="on"', 'coffeeRegister(c,()=>at.register(x,k,v.get("upload")==="on"'),
        (',$).then(()=>Rv(u))', ',$),()=>o("login")).then(()=>Rv(u))'),
        ('})}catch(l){throw new Error(Zs(l))}se===i&&(se=null)',
         '})}catch(l){throw coffeeRegistrationError(l)}se===i&&(se=null)'),
        ('})}catch(i){throw new Error(Zs(i))}if(t)for(const i of[...Object.keys(n)',
         '})}catch(i){throw coffeeRegistrationError(i)}if(t)for(const i of[...Object.keys(n)'),
    ):
        source = _once(source, old, new)
    return source + '\n' + Path(__file__).with_name('phase3-login.js').read_text('utf8')
