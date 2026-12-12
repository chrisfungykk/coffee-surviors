"""Keep checkpoints resumable and make early settlement an explicit choice."""
from pathlib import Path

from phase3_progression import _once

HERE = Path(__file__).resolve().parent


def patch_game(source):
    start = source.index('function j3(a,e){const t=Ah(a.id);')
    end = source.index('function V1(a,e){', start)
    source = _once(source, source[start:end], 'function j3(a,e){coffeeCheckpointPrompt(a,e)}')
    for before, after in (
        # Party changes and promotion must still invalidate stale floor starts.
        # Flush the phone's own pending roster edits before the server locks rev.
        ('else{const q=await $i.open(Ac(1),T,a.id,1,l);',
         'else{if(xd)await xd;await Ys();if(T!==Uc()||localSaveRetry||ih())throw Error("net");'
         'const q=await $i.open(Ac(1),T,a.id,1,l);'),
        # yf resets the account projection. Seed a fresh session from the
        # authenticated reply before a timer can flush an empty save during GET.
        ('yf({token:t.token,id:t.id,name:t.name}),Yi=t.recovery??null;try{await fl()}',
         'yf({token:t.token,id:t.id,name:t.name}),Yi=t.recovery??null;'
         'if(t.doc&&Kt(t.id).sent===""&&!ih())Qo(t.id,t.rev,t.doc);try{await fl()}'),
        ('"btn-endrun").onclick=()=>{ve("pause"),Pc(!1,!0)}',
         '"btn-endrun").onclick=coffeeEndRun'),
        ('"btn-endrun").classList.toggle("hidden",!W.endless||t),gt("pause")',
         '"btn-endrun").classList.toggle("hidden",!W.endless||t),coffeePauseActions(W),gt("pause")'),
        ('if(Ot){document.getElementById("pause")', 'if(Ot){coffeePauseActions(W);document.getElementById("pause")'),
        ('document.getElementById("go-title").textContent=d("Partida abandonada")',
         'document.getElementById("go-title").textContent=coffeeExitText("遠征結束","Expedition ended")'),
        ('(u?h(d("Experiencia"),`<div class="go-exp">',
         '(u?h(coffeeExitText("永久收益","Permanent rewards"),`<div class="go-exp">'),
        ('const e=W;W=null,Ht=null,e&&!Ko', 'const e=W;coffeeClearThirdHud();W=null,Ht=null,e&&!Ko'),
    ):
        source = _once(source, before, after)
    return source + '\n' + (HERE / 'phase3-settlement.js').read_text('utf8')
