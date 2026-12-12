"""Build only the two supported locales from the pinned reference client."""
import ast
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess

from phase3_progression import _once

_ROOT = Path(__file__).resolve().parents[1]


def _parser(source: str, action: str) -> str:
    script = _ROOT / 'scripts/phase3-language-calls.cjs'
    return subprocess.run(
        ['node', '--expose-internals', str(script), action],
        input=source.encode('utf8'), stdout=subprocess.PIPE, check=True,
    ).stdout.decode('utf8')


def _span(source, start, stop, replacement):
    if source.count(start) != 1 or source.count(stop) != 1:
        raise ValueError(f'Language anchor changed: {start!r} ... {stop!r}')
    i = source.index(start)
    return source[:i] + replacement + source[source.index(stop, i):]


def patch_shared(source: str) -> str:
    # cl and oN use the original strings as lookup keys. Keep both for
    # interpolation, generated descriptions, old saves and dynamic UI labels.
    # zE, YL, XL, aN, tN, qE and RE were locale-specific output dictionaries.
    source = _span(source, 'const YL={', 'JL={"of Strength"', 'const ')
    source = _span(source, ',zE={Bash:', ',oN={"Mucha vida', '')
    source = _span(source, 'const gx={es:"Premio"', ';function qg(t){',
                   'const gx={en:"Prize","zh-TW":"獎品"},'
                   'vx={en:t=>t===1?"1 day":`${t} days`,"zh-TW":t=>`${t} 天`},'
                   'bx={en:"Expired","zh-TW":"已過期"}')
    source = _span(source, 'DE={es:null,en:cl,', 'function Pf(t){', r"""
DE={en:cl,"zh-TW":oN},sN={en:null,"zh-TW":cl};
function ZY(){return sa.lang==="en"?"en-GB":"zh-TW"}
function eX(zh,en){return sa.lang==="en"?en:zh||en}
function _a(t,e){
  if(typeof e==="string")return eX(t,e);
  const o=DE[sa.lang][t]??Cp(t);
  return e?o.replace(/\{(\w+)\}/g,(s,n)=>n in e?String(e[n]):s):o;
}
""")
    source = _span(source, 'const nN=Object.fromEntries(Object.entries(zE)', 'const mN=["title"', """
const rN=Object.fromEntries(Object.entries(LE).map(([t,e])=>[e,t])),dN=Pf(LE);
function Cp(t){return sa.lang==="zh-TW"?dN(cl[t]??t):t}
function aX(t){return sa.lang==="zh-TW"?rN[t]??"":""}
""")
    source = _span(source, 'function aD(t){return t.startsWith("en")', 'const kA="ro-survivors:settings"', '')
    source = _span(source, 'lang:aD(((u2=navigator.language)', ',uiScale:0,damageNumbers:', 'lang:"zh-TW"')
    source = _span(source, 'Op=t=>sa.lang==="pt-BR"', ';function Rg(t){', 'Op=t=>sa.lang==="zh-TW"?JL[t]??t:t')
    source = _once(source, '${sa.lang==="ja"?"":" "}', ' ')
    source = _once(source, 'function TA(t){Object.assign(sa,t)',
                   'function TA(t){if("lang" in t&&t.lang!=="en")t={...t,lang:"zh-TW"};Object.assign(sa,t)')
    source = _once(source, 'function jE(){return sa.lang==="es"||sa.lang==="pt-BR"}', 'function jE(){return false}')
    source = _once(source, 'function ga(t){const e=DE[sa.lang];if(!e)return FE(t);',
                   'function ga(t){const e=DE[sa.lang];')
    # HTML is localized before the script starts. Keep an English counterpart
    # for these initial labels so switching preferences in a live session works.
    source = _once(source, 'function pN(){Yp||hN();',
                   '''function pN(){Yp||hN();
const english=JSON.parse(document.getElementById("page-en")?.textContent||"{}");
const local=t=>sa.lang==="en"&&Object.hasOwn(english,t)?english[t]:_a(t);''')
    source = _once(source, 't.nodeValue=e.replace(a,_a(a))', 't.nodeValue=e.replace(a,local(a))')
    source = _once(source, 'of BE)t.setAttribute(e,_a(a))', 'of BE)t.setAttribute(e,local(a))')
    localized = (_ROOT / 'scripts/phase3-job-locales.js').read_text('utf8')
    return _once(source, 'completePromotionTrees(Js,sc,rt,dK', localized+'\ncompletePromotionTrees(Js,sc,rt,dK')


def patch_game(source: str) -> str:
    source = _parser(source, 'game')
    source = _span(source, ',S=(a,e,t,s,n)=>Be.lang==="es"', ',it=(a,e=0)=>`${(a*100).toFixed(e)',
                   ',qs=()=>Be.lang==="en"?"en-US":"zh-TW"')
    source = _span(source, 'const g3=`# Changelog', 'hV=`# Changelog', 'const ')
    source = _once(source, 'b3(Be.lang==="es"?g3:Be.lang==="zh-TW"?pV:hV)',
                   'b3(Be.lang==="en"?hV:pV)')
    source = _once(source, '<button role="tab" class="${g===o?"active":""}" data-i="${g}">${Vf(f.tab)}</button>',
                   r'''<button role="tab" aria-selected="${g===o}" class="${g===o?"active":""}" data-i="${g}">${Vf(f.tab.replace(/^myRagnarok\s+(?=\d)/i,"v"))}</button>''')
    source = _once(source, '(Be.lang!=="es"&&t?t:e??"").trim()', '(t||e||"").trim()')
    # Japanese chat is an opt-in channel independent of the UI language.
    source = _once(source, '||a.ch==="jp"&&Be.lang==="ja"', '')
    release = json.loads((_ROOT/'admin/third-jobs.json').read_bytes())['release']
    return release_notes(source,release)


def release_notes(source: str, release: str) -> str:
    if release not in ('3.1','3.2'):
        raise ValueError('Add localized release notes for ' + release)
    zh = """## myRagnarok 3.1 — 三轉與新世界

- [新增] **三轉導師** 在普隆德拉廣場等候。達到 Base 99、Job 70 後，找導師查看職業路線與轉職條件。
- [新增] **三轉成長** 保留來源職業的專精與天賦。Base 上限提升至 150，新增 50 點三轉天賦與第七格自動技能。
- [新增] **斯普倫迪德** 通過尼芙菲姆後，以三轉角色挑戰第五階。出發前請確認裝備評分達 640。
- [改善] **手機天賦** 點選圖示先看效果，再按 ＋ 或 − 逐點調整。遊戲入口限手機使用。

"""
    en = """## myRagnarok 3.1 — Third jobs and the New World

- [New] **Third-job mentor** Visit the mentor in Prontera Plaza at Base 99 and Job 70 to review your promotion path and requirements.
- [New] **Third jobs** Keep your previous specialization and talents. Reach Base 150, spend 50 new talent points and equip a seventh automatic skill.
- [New] **Splendide** Clear Niflheim, then enter Tier 5 with a third-job character and a gear score of at least 640.
- [Improved] **Mobile talents** Tap to inspect first, then use + or − to adjust one point at a time. The game now opens on mobile only.

"""
    if release == '3.2':
        zh = """## myRagnarok 3.2 — 第二波三轉

- [新增] **六條職業路線** 修羅、妖術師、魅影追蹤者、基因學者、宮廷樂師與浪姬舞者。找普隆德拉廣場的三轉導師查看目前開放的職業。
- [新增] **四拍合奏** 戰歌或舞曲可搭配守護曲。演奏期間施放巨大共鳴，能暈眩身邊的敵人。
- [改善] **技能規劃** 可在天賦模擬器預覽新技能，在訓練室比較第七格的配搭。

""" + zh
        en = """## myRagnarok 3.2 — Six more third jobs

- [New] **Promotion paths** Sura, Sorcerer, Shadow Chaser, Geneticist, Maestro and Wanderer. The mentor in Prontera Plaza lists the paths available on your server.
- [New] **Four beats** Pair your battle song or dance with a protective harmony. Cast Great Echo while playing to stun nearby enemies.
- [Improved] **Skill planning** Preview new abilities in the talent planner and compare seventh-slot choices in training.

""" + en
    # The 2.0 deployment patch is immutable. Replace only that exact default
    # at presentation time, leaving custom and explicitly empty notices alone.
    old = (_ROOT/'patches/0002_release_2_0_features.py').read_text('utf8')
    previous = ast.literal_eval(old.split('=',1)[1].strip())['marquee']
    announcement = f'✦ myRagnarok v{release} · Base 150 · Job 50 · T5 · GS 640+'
    source = _once(source, "const text=coffeeRules?.marquee||'';",
                   f"const message=coffeeRules?.marquee||'';const text=message==={json.dumps(previous)}?"
                   f"{json.dumps(announcement,ensure_ascii=False)}:message;")
    source = _once(source, 'myRagnarok v3.0 · ${Z$.commit}', 'myRagnarok v'+release+' · ${Z$.commit}')
    source = _once(source, '{v:`${a} · ${RM.commit}', '{v:`'+release+' · ${a} · ${RM.commit}')
    source = _once(source, 'pV=`# 更新紀錄\n', 'pV=`# 更新紀錄\n\n'+zh)
    return _once(source, 'hV=`# Changelog\n', 'hV=`# Changelog\n\n'+en)


class _InitialScreen(HTMLParser):
    """Translate static text without reserializing forms, scripts or markup."""

    def __init__(self, html, strings):
        super().__init__(convert_charrefs=True)
        self.lines = [0] + [m.end() for m in re.finditer('\n', html)]
        self.html = html
        self.strings = strings
        self.en = {}
        self.edits = []
        self.active = self.skip = False

    def position(self):
        line, column = self.getpos()
        return self.lines[line-1] + column

    def translate(self, key):
        extra = {
            'Espadachín': ('劍士', 'Swordsman'),
            'Almacén': ('倉庫', 'Storage'),
            '關閉公告走馬燈': ('關閉公告走馬燈', 'Close announcement banner'),
            '關閉公告': ('關閉公告', 'Close announcement'),
        }
        en = self.strings['cl'].get(key, key)
        zh = self.strings['oN'].get(key, self.strings['LE'].get(en, key))
        zh, en = extra.get(key, (zh,en))
        if zh != en:
            self.en[zh] = en
        return zh

    def handle_starttag(self, tag, attrs):
        if tag == 'body':
            self.active = True
        if tag in ('script', 'style'):
            self.skip = True
        if not self.active or self.skip:
            return
        raw = self.get_starttag_text()
        for match in re.finditer(r'\s(?:title|aria-label|placeholder)="([^"]+)"', raw):
            key = unescape(match[1])
            translated = self.translate(key)
            if key != translated:
                base = self.position()
                self.edits.append((base+match.start(1),base+match.end(1),escape(translated, quote=True)))

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = False
        if tag == 'body':
            self.active = False

    def handle_data(self, data):
        if not self.active or self.skip or not data.strip():
            return
        key = data.strip()
        translated = self.translate(key)
        if key != translated:
            start = self.position()
            end = self.html.index('<',start)
            self.edits.append((start,end,escape(data.replace(key,translated), quote=False)))

    def result(self):
        self.feed(self.html)
        self.close()
        html = self.html
        for start,end,value in reversed(self.edits):
            html = html[:start]+value+html[end:]
        # Inert JSON, consumed only after the login gate admits the player.
        lookup = json.dumps(self.en, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
        return _once(html, '</head>', '<script id="page-en" type="application/json">'+lookup+'</script></head>')


def patch_html(html: str) -> str:
    shared = (_ROOT/'client/build/soul_linker-JI7_ZzFw.js').read_text('utf8')
    html = _once(html, '<html lang="en" translate="no"', '<html lang="zh-TW" translate="no"')
    return _InitialScreen(html, json.loads(_parser(shared,'strings'))).result()
