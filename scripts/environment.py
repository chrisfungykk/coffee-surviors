"""Game environment, pending equipment mail and immutable deployment patches."""
import ast
import base64
import binascii
import struct
import zlib
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import uuid

from psycopg.types.json import Jsonb
from scripts import phase3

PATCHES = Path(__file__).resolve().parents[1] / 'patches'
REFINE = [100,100,100,100,90,80,60,40,30,20]
TALENT_NODES = json.loads((PATCHES.parent/'admin/talents.json').read_bytes())['nodes']
JOBS = {job['id']: job for job in json.loads((PATCHES.parent/'admin/talents.json').read_bytes())['jobs']}
REWARDS = json.loads((PATCHES.parent/'admin/rewards.json').read_bytes())
SKILL_BOOK = json.loads((PATCHES.parent/'admin/skill-library.json').read_bytes())
DEFAULT = {'gradeAffixCounts':{},'monsterLibrary':{},'petLibrary':{},'gearLibrary':{}, 'cardLibrary':{}, 'treeLayout':{}, 'skillLibrary': {}, 'skillSlots': {}, 'jobSkills': {}, 'rewardRules': {}, 'equipmentRates': {}, 'jobs': {}, 'talents': {}, 'stageMonsters': {}, 'difficulty': None, 'stages': {}, 'drops': {}, 'cardRates': {}, 'refine': {}, 'marquee': '', 'economyRules': {}, 'stageRules': {}, 'phase2': {}, 'phase3': {}}

# Phase 2 (Transcendent / Rebirth) function selection — 17 functions, 12 ON / 5 OFF
# by default (decided 2026-12-09, Q11: /config tab first). `lines` is keyed by
# the 12 classic 2nd jobs (scripts/rebirth.py TRANS keys); the six line
# groups in the panel map to two jobs each. Absent keys mean the default:
# rebirth/lines/niflheim/transSkills/t4Gear/bossCards/petEggs ON, everything
# else OFF. The client reads this through coffeeRules.phase2.
PHASE2_LINE_JOBS = ('knight', 'crusader', 'wizard', 'sage', 'hunter', 'bard',
                    'priest', 'monk', 'assassin', 'rogue', 'blacksmith', 'alchemist')
PHASE2_KEYS = {'rebirth', 'lines', 'ninjaGunslinger', 'niflheim', 'abyssLake',
               'glastHeimDepths', 'transSkills', 't4Gear', 'bossCards',
               'petEggs', 'towerBeyond100', 'arenaExtensions'}

class Invalid(ValueError):
    pass

def number(value, low, high):
    if type(value) not in (int,float) or not low <= value <= high or not math.isfinite(value):
        raise Invalid(f'數值須介於 {low} 至 {high}')
    return value

def job_environment(settings,job):
    # Third jobs retain the source build. Apply the target overrides last,
    # including explicit removals. Other classes keep their own scopes.
    result=settings.copy()
    route=phase3.THIRD_JOBS.get(job)
    for scope in ([route['source'],job] if route else [job]):
        for group,rows in settings.get('jobSkills',{}).get(scope,{}).items():
            result[group]={k:v for k,v in {**result[group],**rows}.items() if v is not None}
    return result

def talent_snapshot(settings,job=None):
    if job:settings=job_environment(settings,job)
    return {**settings['talents'], '$jobSkills':{} if job else settings.get('jobSkills',{}), '$skills': settings.get('skillLibrary',{}), '$slots': settings.get('skillSlots',{}), '$layout': settings.get('treeLayout',{}), '$gradeCounts':settings.get('gradeAffixCounts',{}), '$gear':settings.get('gearLibrary',{}), '$cards':settings.get('cardLibrary',{}), '$monsters':settings.get('monsterLibrary',{}), '$pets':settings.get('petLibrary',{}), 'economyRules': settings.get('economyRules',{}), 'stageRules':settings.get('stageRules',{}), 'phase3':settings.get('phase3',{})}

def builtin_skill(key):
    return key in SKILL_BOOK['skills'] or key.startswith('coffee_deity_') and 'deity.'+key.removeprefix('coffee_deity_') in REWARDS

def png_image(data):
    if not isinstance(data,str) or not data.startswith('data:image/png;base64,') or len(data)>100000:
        raise Invalid('請上傳 72 KiB 以內的 PNG 圖片')
    try:
        raw=base64.b64decode(data[22:],validate=True)
        if len(raw)>73728 or raw[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError()
        pos=8;has_pixels=False
        while pos+12<=len(raw):
            size=struct.unpack_from('>I',raw,pos)[0]
            kind=raw[pos+4:pos+8];end=pos+8+size
            if end+4>len(raw) or zlib.crc32(raw[pos+4:end])!=struct.unpack_from('>I',raw,end)[0]:raise ValueError()
            if pos==8:
                if kind!=b'IHDR' or size!=13:raise ValueError()
                w,h=struct.unpack_from('>II',raw,pos+8)
                if not 1<=w<=512 or not 1<=h<=512:raise ValueError()
            if kind==b'IDAT' and size:has_pixels=True
            if kind==b'IEND' and end+4==len(raw) and size==0 and has_pixels:return
            pos=end+4
    except (ValueError,struct.error,binascii.Error):pass
    raise Invalid('PNG 格式錯誤或尺寸超過 512 × 512')

def reset_state(con,aid):
    row=con.execute("SELECT value FROM localro.services WHERE account=%s AND key='skill-resets'",(aid,)).fetchone()
    return row['value'] if row else {}

def protect_allocations(doc,current,resets,seen):
    if not resets or doc.get('characters.v1')==current.get('characters.v1'):return
    before={c['id']:c for c in json.loads(current.get('characters.v1','[]'))}
    chars=json.loads(doc.get('characters.v1','[]'));changed=False
    for c in chars:
        old=before.get(c['id']);revision=resets.get(c['id'],{}).get('revision',0)
        if old and revision and (type(seen) is not int or revision>seen):
            c['talents']=old.get('talents',{})
            if 'spec' in old:c['spec']=old['spec']
            else:c.pop('spec',None)
            changed=True
    if changed:doc['characters.v1']=json.dumps(chars,ensure_ascii=False,separators=(',',':'))

ITEMS=json.loads((PATCHES.parent/'admin/item-library.json').read_bytes())
LIBRARIES={'gearLibrary':'gear','cardLibrary':'cards','petLibrary':'pets','monsterLibrary':'monsters'}
def with_catalog(rules,settings):
    return {**rules,'items':{**rules['items'],**settings.get('gearLibrary',{})},
            'cardIds':set(rules['cardIds'])|set(settings.get('cardLibrary',{})),
            'monsters':{**rules['monsters'],**settings.get('monsterLibrary',{})}}

def affix_key_valid(key):
    if key in ITEMS['affixes'] or key=='basic':return True
    return key.startswith('skill:') and SKILL_BOOK['skills'].get(key[6:],{}).get('active',False)

def resource_rule(group,key,rule):
    kind=LIBRARIES[group];original=ITEMS[kind].get(key)
    if kind=='monsters' and original is None:raise Invalid('只可編輯既有怪物')
    if rule is None:
        if original is None:raise Invalid('自訂項目請使用停用，以保留玩家收藏')
        return
    if not isinstance(rule,dict):raise Invalid('設定格式錯誤')
    allowed={'name','disabled'}|{'gear':{'template','description','icon','base','bonuses','stats','tier','weights','affixes'},
        'cards':{'template','description','icon','tier','bonuses','stats','variants'},'pets':{'monster','egg','stats','bonuses'},'monsters':{'template','stats'}}[kind]
    if rule.keys()-allowed:raise Invalid('未知設定欄位')
    meta=original or {}
    if not original:
        if kind in ('gear','cards') and not re.fullmatch(r'[1-9][0-9]{7,8}',key):raise Invalid('自訂物品編號錯誤')
        if kind=='monsters' and not re.fullmatch(r'mob_[a-f0-9]{16}',key):raise Invalid('怪物編號錯誤')
        if kind=='pets':
            if rule.get('monster')!=key or type(rule.get('egg')) is not int or not 100000000<=rule['egg']<=999999999:raise Invalid('寵物須指定怪物及蛋編號')
        else:
            meta=ITEMS[kind].get(str(rule.get('template')))
            if not meta:raise Invalid('找不到原始範本')
        if not rule.get('name'):raise Invalid('請填寫名稱')
    elif 'template' in rule or 'egg' in rule or 'monster' in rule:raise Invalid('原始項目不可更換範本')
    for field,limit in [('name',80),('description',1200)]:
        if field in rule and (not isinstance(rule[field],str) or len(rule[field])>limit or not rule[field].strip() or re.search(r'[<>&"\x00-\x08]',rule[field])):raise Invalid('名稱或說明格式錯誤')
    if 'disabled' in rule and type(rule['disabled']) is not bool:raise Invalid('停用狀態錯誤')
    if 'icon' in rule:png_image(rule['icon'])
    if 'tier' in rule and (type(rule['tier']) is not int or not 1<=rule['tier']<=5):raise Invalid('階級超出範圍')
    numeric={'base':{'atk','matk','def'} if kind=='gear' else {},'stats':meta.get('stats',{}) if kind=='monsters' else ITEMS['affixes'],
             'bonuses':{str(i) for i,b in enumerate(meta.get('bonuses',[])) if b.get('value')}}
    for field,keys in numeric.items():
        if field not in rule:continue
        obj=rule[field]
        if not isinstance(obj,dict) or set(obj)-set(keys):raise Invalid('未知屬性')
        for prop,value in obj.items():
            if field=='bonuses' and meta['bonuses'][int(prop)].get('integer'):
                number(value,0,100)
                if int(value)!=value:raise Invalid('復活及投射物次數須為整數')
            number(value,0 if field=='base' or kind=='monsters' else -10000,10000000)
            if kind=='monsters' and prop in ('level','hp','radius','scale') and value<=0:raise Invalid('等級、生命與尺寸須大於零')
    if 'weights' in rule:
        w=rule['weights']
        if not isinstance(w,list) or len(w)!=len(ITEMS['qualities']) or not sum(number(x,0,100000) for x in w):raise Invalid('至少一個品級的權重須大於零')
    if 'affixes' in rule:
        rows=rule['affixes']
        if not isinstance(rows,dict) or set(rows)-set(map(str,range(len(ITEMS['qualities'])))):raise Invalid('詞綴品級錯誤')
        for row in rows.values():
            if isinstance(row,dict) and set(row)=={'count'}:
                if type(row['count']) is not int or not 0<=row['count']<=15:raise Invalid('系統隨機可抽 0 到 15 條')
                continue
            if not isinstance(row,dict) or set(row)!={'count','pool'} or not isinstance(row['pool'],dict) or any(not affix_key_valid(k) for k in row['pool']):raise Invalid('詞綴表錯誤')
            if type(row['count']) is not int or not 0<=row['count']<=min(32,len(row['pool'])):raise Invalid('詞條數超過候選池')
            for p in row['pool'].values():
                if not isinstance(p,dict) or set(p)!={'min','max','weight'}:raise Invalid('詞綴範圍錯誤')
                number(p['max'],number(p['min'],0,100000),100000);number(p['weight'],0.001,100000)
    if 'variants' in rule:
        v=rule['variants']
        if not isinstance(v,dict) or not 1<=len(v)<=64:raise Invalid('卡片掉落版本錯誤')
        for weight in v.values():number(weight,0.001,100000)

ENGINE_OVERRIDES = {'jobs','talents','jobSkills','skillLibrary','skillSlots','treeLayout','rewardRules','equipmentRates','drops','cardRates','gradeAffixCounts'}
EDITABLE = set(LIBRARIES) | {'stageMonsters','difficulty','stages','marquee','refine','economyRules','stageRules','phase2','phase3'} | ENGINE_OVERRIDES

def _validate_phase2(value):
    if not isinstance(value, dict): raise Invalid('轉生設定格式錯誤')
    if set(value) - PHASE2_KEYS: raise Invalid('未知的轉生設定')
    for k, v in value.items():
        # None means "reset this key" (config-panel reset sends {sub: None}
        # for every stored sub-key); update() drops it after validation.
        if v is None: continue
        if k == 'lines':
            if not isinstance(v, dict) or set(v) - set(PHASE2_LINE_JOBS):
                raise Invalid('轉生職業線設定錯誤')
            for lv in v.values():
                if lv is not None and type(lv) is not bool:
                    raise Invalid('轉生職業線須為布林值')
        elif type(v) is not bool:
            raise Invalid('轉生開關須為布林值')

def _validate_talents(value):
    if not isinstance(value, dict): raise Invalid('天賦設定格式錯誤')
    for nid, rule in value.items():
        if not isinstance(nid, str): raise Invalid('天賦節點 ID 錯誤')
        if rule is None: continue
        if not isinstance(rule, dict): raise Invalid('天賦規則格式錯誤')
        if 'maxRank' in rule and (type(rule['maxRank']) is not int or not 1 <= rule['maxRank'] <= 50):
            raise Invalid('maxRank 須為 1-50 整數')
        if 'points' in rule and (type(rule['points']) is not int or not 0 <= rule['points'] <= 50):
            raise Invalid('points 須為 0-50 整數')
        if 'requires' in rule:
            reqs = rule['requires']
            if not isinstance(reqs, list) or len(reqs) > 2: raise Invalid('requires 最多 2 項')
            for r in reqs:
                if not isinstance(r, dict) or not isinstance(r.get('id'), str) or type(r.get('rank')) is not int or r['rank'] < 1:
                    raise Invalid('requires 格式錯誤')
        if 'values' in rule:
            vals = rule['values']
            if not isinstance(vals, dict): raise Invalid('values 格式錯誤')
            for v in vals.values(): number(v, -10000, 10000)

def _validate_skill_library(value):
    if not isinstance(value, dict): raise Invalid('技能庫格式錯誤')
    for sid, rule in value.items():
        if not isinstance(sid, str): raise Invalid('技能 ID 錯誤')
        if rule is None: continue
        if not isinstance(rule, dict): raise Invalid('技能規則格式錯誤')
        if 'name' in rule and (not isinstance(rule['name'], str) or len(rule['name']) > 80): raise Invalid('技能名稱上限 80 字')
        if 'description' in rule and (not isinstance(rule['description'], str) or len(rule['description']) > 1200): raise Invalid('技能說明上限 1200 字')
        if 'cooldown' in rule: number(rule['cooldown'], 0.05, 600)
        if 'castTime' in rule: number(rule['castTime'], 0, 60)
        if 'damage' in rule: number(rule['damage'], 0, 100)
        if 'passivePower' in rule: number(rule['passivePower'], 0, 100)
        if 'radius' in rule: number(rule['radius'], 10, 2000)
        if 'interval' in rule: number(rule['interval'], 0.05, 30)

def _validate_skill_slots(value):
    if not isinstance(value, dict): raise Invalid('技能槽格式錯誤')
    for nid, target in value.items():
        if not isinstance(nid, str): raise Invalid('技能槽節點錯誤')
        if target is not None and not isinstance(target, str): raise Invalid('技能槽目標須為字串')

def _validate_tree_layout(value):
    if not isinstance(value, dict): raise Invalid('天賦版面格式錯誤')
    for nid, rule in value.items():
        if not isinstance(nid, str): raise Invalid('版面節點錯誤')
        if rule is None: continue
        if not isinstance(rule, dict): raise Invalid('版面規則格式錯誤')
        for k, hi in (('row', 12), ('tier', 12), ('col', 6), ('points', 50)):
            if k in rule and (type(rule[k]) is not int or not 0 <= rule[k] <= hi):
                raise Invalid(f'{k} 超出範圍')

def _validate_reward_rules(value, rules):
    if not isinstance(value, dict): raise Invalid('獎勵規則格式錯誤')
    for scope, entries in value.items():
        if scope != '*' and scope not in rules['stages']: raise Invalid('獎勵套用關卡不存在')
        if entries is None: continue
        if not isinstance(entries, dict): raise Invalid('獎勵條目格式錯誤')
        for rkey, fields in entries.items():
            if fields is None: continue
            if not isinstance(fields, dict): raise Invalid('獎勵欄位格式錯誤')
            spec = REWARDS.get(rkey, {}).get('fields', {})
            for fname, fval in fields.items():
                if fname in spec:
                    fspec = spec[fname]
                    if fspec.get('integer') and type(fval) is not int: raise Invalid(f'{rkey}.{fname} 須為整數')
                    number(fval, fspec['min'], fspec['max'])
                else:
                    number(fval, -100000, 100000)
            if 'low' in fields and 'high' in fields and fields['low'] > fields['high']:
                raise Invalid('low 不可大於 high')

def _validate_drops(value, rules):
    if not isinstance(value, dict): raise Invalid('掉落設定格式錯誤')
    for iid, rule in value.items():
        if str(iid) not in rules['items']: raise Invalid('裝備不存在')
        if rule is None: continue
        if not isinstance(rule, dict) or rule.get('scope') not in ('run', 'kill'): raise Invalid('掉落範圍須為 run 或 kill')
        number(rule.get('rate'), 0, 100)
        if 'quality' in rule and (type(rule['quality']) is not int or not 0 <= rule['quality'] <= 5):
            raise Invalid('品級須為 0-5 整數')

def _validate_card_rates(value, rules):
    if not isinstance(value, dict): raise Invalid('卡片掉落設定格式錯誤')
    card_ids = set(map(str, rules['cardIds']))
    for cid, rule in value.items():
        if str(cid) not in card_ids: raise Invalid('卡片不存在')
        if rule is None: continue
        if not isinstance(rule, dict) or rule.get('scope') not in ('run', 'kill'): raise Invalid('卡片掉落範圍須為 run 或 kill')
        number(rule.get('rate'), 0, 100)

def _validate_equipment_rates(value, rules):
    if not isinstance(value, dict): raise Invalid('裝備細項掉落格式錯誤')
    for iid, sources in value.items():
        if str(iid) not in rules['items']: raise Invalid('裝備不存在')
        if sources is None: continue
        if not isinstance(sources, dict): raise Invalid('掉落來源格式錯誤')
        for src, grades in sources.items():
            if src != '@run' and src not in rules['monsters']: raise Invalid('掉落來源怪物不存在')
            if grades is None: continue
            if not isinstance(grades, dict): raise Invalid('品級機率格式錯誤')
            for g, rate in grades.items():
                if g not in {'0','1','2','3','4','5'}: raise Invalid('品級鍵錯誤')
                if rate is not None: number(rate, 0, 100)

def _validate_economy_rules(value):
    if not isinstance(value, dict): raise Invalid('經濟規則格式錯誤')
    int_keys = {'weaponPrice','specResetCost','towerResetCost','petAccCost','jewelCraftKafra','jewelCraftDust','storageCapacity'}
    rate_keys = {'cardMobRate','cardBossRate','eggMobRate','eggBossRate'}
    allowed = int_keys | rate_keys | {'orePrices','qualityWeights','dropRateMult'}
    if set(value) - allowed: raise Invalid('未知的經濟參數')
    for k, v in value.items():
        if v is None: continue
        if k in int_keys:
            if type(v) is not int or not 0 <= v <= 1000000: raise Invalid(f'{k} 須為 0-1000000 整數')
        elif k in rate_keys:
            number(v, 0, 1)
        elif k == 'dropRateMult':
            number(v, 0, 10)
        elif k == 'orePrices':
            if not isinstance(v, dict) or set(v) - {'984','985','1010','1011'}: raise Invalid('礦石價格鍵錯誤')
            for pv in v.values():
                if pv is not None and (type(pv) is not int or not 0 <= pv <= 1000000): raise Invalid('礦石價格須為整數')
        elif k == 'qualityWeights':
            if not isinstance(v, list) or len(v) != 6 or sum(number(x, 0, 100000) for x in v) <= 0:
                raise Invalid('品級權重須為 6 個正數')

def _validate_stage_rules(value, rules):
    if not isinstance(value, dict): raise Invalid('關卡規則格式錯誤')
    for sid, rule in value.items():
        if sid not in rules['stages']: raise Invalid('關卡不存在')
        if rule is None: continue
        if not isinstance(rule, dict): raise Invalid('關卡參數格式錯誤')
        allowed = {'gsMin','jobLvMin','jobCap','jobExp','charExp','mobHp','mobDmg'}
        if set(rule) - allowed: raise Invalid('未知的關卡參數')
        if 'gsMin' in rule and rule['gsMin'] is not None and (type(rule['gsMin']) is not int or not 0 <= rule['gsMin'] <= 5000):
            raise Invalid('gsMin 須為 0-5000 整數')
        for k in ('jobLvMin','jobCap'):
            if k in rule and rule[k] is not None and (type(rule[k]) is not int or not 1 <= rule[k] <= 99):
                raise Invalid(f'{k} 須為 1-99 整數')
        for k in ('jobExp','charExp','mobHp','mobDmg'):
            if k in rule and rule[k] is not None: number(rule[k], 0, 50)

def validate(changes, rules):
    if not isinstance(changes,dict) or changes.keys()-EDITABLE:
        raise Invalid('未知的環境設定')
    for key,value in changes.items():
        if key in LIBRARIES:
            if not isinstance(value,dict):raise Invalid('目錄格式錯誤')
            for item,rule in value.items():resource_rule(key,item,rule)
        elif key=='jobs':
            if not isinstance(value,dict) or set(value)-set(JOBS):raise Invalid('職業設定錯誤')
            for v in value.values():
                if v is not None and type(v) is not bool:raise Invalid('職業開關須為布林值')
        elif key=='gradeAffixCounts':
            if not isinstance(value,dict) or set(value)-set(map(str,range(len(ITEMS['qualities'])))):raise Invalid('品級詞綴數設定錯誤')
            for v in value.values():
                if v is not None and (type(v) is not int or not 0<=v<=15):raise Invalid('系統隨機可抽 0 到 15 條')
        elif key=='talents': _validate_talents(value)
        elif key=='skillLibrary': _validate_skill_library(value)
        elif key=='skillSlots': _validate_skill_slots(value)
        elif key=='treeLayout': _validate_tree_layout(value)
        elif key=='jobSkills':
            if not isinstance(value,dict) or set(value)-set(JOBS): raise Invalid('職業專屬技能設定錯誤')
            for jid, sub in value.items():
                if sub is None: continue
                if not isinstance(sub, dict) or set(sub) - {'talents','skillLibrary','skillSlots','treeLayout'}:
                    raise Invalid('職業專屬子鍵錯誤')
                if 'talents' in sub: _validate_talents(sub['talents'])
                if 'skillLibrary' in sub: _validate_skill_library(sub['skillLibrary'])
                if 'skillSlots' in sub: _validate_skill_slots(sub['skillSlots'])
                if 'treeLayout' in sub: _validate_tree_layout(sub['treeLayout'])
        elif key=='rewardRules': _validate_reward_rules(value, rules)
        elif key=='drops': _validate_drops(value, rules)
        elif key=='cardRates': _validate_card_rates(value, rules)
        elif key=='equipmentRates': _validate_equipment_rates(value, rules)
        elif key=='economyRules': _validate_economy_rules(value)
        elif key=='phase2': _validate_phase2(value)
        elif key=='phase3':
            if not isinstance(value, dict) or value.keys() - phase3.DEFAULTS.keys():
                raise Invalid('未知的 Phase 3 功能設定')
            if any(v is not None and type(v) is not bool for v in value.values()):
                raise Invalid('Phase 3 開關須為布林值')
        elif key=='stageRules': _validate_stage_rules(value, rules)
        elif key=='stageMonsters':
            if not isinstance(value,dict):raise Invalid('設定格式錯誤')
            for identifier,rule in value.items():
                if identifier not in rules['stages'] or identifier in ('endless','mvp_arena'):raise Invalid('此副本使用獨立出怪規則')
                if rule is not None and (not isinstance(rule,list) or any(not isinstance(m,str) or m not in rules['monsters'] for m in rule) or len(rule)!=len(set(rule))):raise Invalid('怪物不存在或重複')
        elif key=='difficulty':
            if value is not None: number(value,1,20)
        elif key=='marquee':
            if not isinstance(value,str) or len(value)>240: raise Invalid('跑馬燈上限為 240 字')
        else:
            allowed={'stages':rules['stages'],'refine':{str(i) for i in range(1,11)}}[key]
            if not isinstance(value,dict) or set(value).difference(allowed):
                raise Invalid('副本、裝備或精煉階段不存在')
            if key=='stages' and 'endless' in value:raise Invalid('無盡之塔使用樓層規則')
            for v in value.values():
                if v is not None: number(v,1 if key=='stages' else 0,20 if key=='stages' else 100)

def stage_rewards(settings,stage):
    rules=settings['rewardRules']
    return {scope:rules[scope] for scope in ('*',stage) if scope in rules}

def read(con, lock=False):
    row=con.execute('SELECT revision,settings FROM localro.environment WHERE id=1'+(' FOR UPDATE' if lock else '')).fetchone()
    settings={**DEFAULT,**row['settings']}
    return {'revision':row['revision'],'talentVersions':settings.pop('talentVersions',{}),'settings':settings}

def update(con,changes,rules,revision=None):
    current=read(con,True)
    # phase2.lines is a nested dict: a partial update (e.g. one line) must
    # merge per-line instead of replacing the whole lines object, so a
    # single-line reset does not wipe the other lines.
    if isinstance(changes,dict) and isinstance(changes.get('phase2'),dict):
        _p2=dict(changes['phase2'])
        if isinstance(_p2.get('lines'),dict):
            _p2['lines']={**current['settings'].get('phase2',{}).get('lines',{}),**_p2['lines']}
            changes={**changes,'phase2':_p2}
    additions={k:{**current['settings'][k],**v} for k,v in changes.items() if k in LIBRARIES and isinstance(v,dict)} if isinstance(changes,dict) else {}
    rules=with_catalog(rules,{**current['settings'],**additions});validate(changes,rules)
    if revision is not None and current['revision']!=revision: raise Invalid('設定已被更新，請重新載入')
    settings=current['settings'].copy()
    for key,value in changes.items():
        if isinstance(value,dict):
            merged={**settings[key],**value}
            settings[key]={k:v for k,v in merged.items() if v is not None}
            if key=='phase2' and isinstance(settings[key].get('lines'),dict):
                # Partial line resets (lines: {knight: None}) must not leave
                # junk None entries behind; absent lines default to ON.
                settings[key]['lines']={j:v for j,v in settings[key]['lines'].items() if v is not None}
        else: settings[key]=value
    for key,rule in settings['cardLibrary'].items():
        if set(rule.get('variants',{}))-set(rules['cardIds']):raise Invalid('候選卡片不存在')
    eggs=set(p['egg'] for p in ITEMS['pets'].values())
    for key,rule in settings['petLibrary'].items():
        if key not in ITEMS['pets']:
            if key not in rules['monsters'] or rule['egg'] in eggs:raise Invalid('寵物怪物或蛋編號無效')
            eggs.add(rule['egg'])
            old=current['settings']['petLibrary'].get(key)
            if old and rule['egg']!=old['egg']:raise Invalid('寵物蛋編號不可更換')
    if settings!=current['settings']:
        new_rev = current['revision'] + 1
        tvers = dict(current['talentVersions'])
        for tkey in ('talents', 'skillSlots', 'treeLayout'):
            if tkey in changes and isinstance(changes[tkey], dict):
                for nid in changes[tkey]:
                    tvers[nid] = new_rev
        if 'jobSkills' in changes and isinstance(changes['jobSkills'], dict):
            for jid, sub in changes['jobSkills'].items():
                if isinstance(sub, dict):
                    for tkey in ('talents', 'skillSlots', 'treeLayout'):
                        for nid in (sub.get(tkey) or {}):
                            tvers[nid] = new_rev
        settings['talentVersions'] = tvers
        con.execute('UPDATE localro.environment SET settings=%s,revision=revision+1 WHERE id=1',(Jsonb(settings),))
    return read(con)

def patch_data(filename,raw,rules):
    if not isinstance(filename,str) or not re.fullmatch(r'[0-9]{4}_[a-zA-Z0-9_-]{1,60}\.py',filename):
        raise Invalid('檔名格式為 0002_name.py')
    if len(raw)>65536: raise Invalid('補丁上限為 64 KiB')
    try:
        nodes=ast.parse(raw.decode('utf-8-sig')).body
        if len(nodes)!=1 or not isinstance(nodes[0],ast.Assign) or len(nodes[0].targets)!=1 or not isinstance(nodes[0].targets[0],ast.Name) or nodes[0].targets[0].id!='PATCH': raise ValueError()
        changes=ast.literal_eval(nodes[0].value)
    except (UnicodeError,SyntaxError,TypeError,ValueError,RecursionError):
        raise Invalid('補丁必須是一個 PATCH 字典，內容只能使用常值') from None
    validate(changes,rules)
    return changes,hashlib.sha256(raw).hexdigest()

def patches(con):
    applied={r['filename']:r for r in con.execute('SELECT filename,sha256,applied_at::text FROM localro.environment_patches').fetchall()}
    files={p.name:p for p in PATCHES.glob('*.py') if p.is_file() and not p.is_symlink()}
    result=[]
    for name in sorted(files.keys()|applied.keys()):
        digest=hashlib.sha256(files[name].read_bytes()).hexdigest() if name in files else None
        row=applied.get(name)
        state='missing' if not digest else 'pending' if not row else 'installed' if row['sha256']==digest else 'changed'
        result.append({'filename':name,'sha256':digest,'state':state,'installedAt':row['applied_at'] if row else None})
    return result

def install_patches(con,rules,upload=None):
    read(con,True)
    if upload:
        name,raw=upload
        patch_data(name,raw,rules)
        for entry in patches(con):
            if entry['state'] in ('changed','missing') and entry['filename']!=name:
                raise Invalid('請先恢復原補丁：'+entry['filename'])
            if entry['state']=='pending':
                patch_data(entry['filename'],(PATCHES/entry['filename']).read_bytes(),rules)
        applied=con.execute('SELECT sha256 FROM localro.environment_patches WHERE filename=%s',(name,)).fetchone()
        if applied and applied['sha256']!=hashlib.sha256(raw).hexdigest():
            raise Invalid('已安裝的補丁內容不能變更')
        path=PATCHES/name
        if path.is_symlink():raise Invalid('補丁路徑無效')
        if path.exists():
            if path.read_bytes()!=raw:raise Invalid('檔名已有其他內容，請使用下一個版本號')
        else:
            with tempfile.NamedTemporaryFile(dir=PATCHES,delete=False) as tmp:
                tmp.write(raw)
            try: os.replace(tmp.name,path)
            finally: Path(tmp.name).unlink(missing_ok=True)
    for entry in patches(con):
        state=entry['state']
        if state=='installed':continue
        name=entry['filename']
        if state!='pending':raise Invalid('補丁內容與安裝記錄不一致：'+name)
        changes,digest=patch_data(name,(PATCHES/name).read_bytes(),rules)
        update(con,changes,rules)
        con.execute('INSERT INTO localro.environment_patches(filename,sha256) VALUES(%s,%s)',(name,digest))
    return patches(con)

def players(con,query='',page=0):
    recent="s.expires>now() AND s.last_seen>now()-interval '90 seconds'"
    counts=con.execute('SELECT count(*) AS total,count(*) FILTER (WHERE EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id AND '+recent+')) AS online FROM localro.accounts a').fetchone()
    rows=con.execute("SELECT a.id,a.name,a.doc->>'characters.v1' AS characters,a.doc->>'pets.v1' AS pets,EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id AND "+recent+") AS online FROM localro.accounts a WHERE strpos(lower(a.name),lower(%s))>0 ORDER BY online DESC,a.id LIMIT 51 OFFSET %s",(query,page*50)).fetchall()
    for player in rows[:50]:
        try: player['pets']=list(json.loads(player['pets'] or '{}').get('pets',{}))
        except (TypeError,ValueError,AttributeError): player['pets']=[]
        saved=player.pop('characters',None)
        try: characters=json.loads(saved) if saved else []
        except (ValueError,TypeError): characters=[]
        player['jobs']=list(dict.fromkeys(c['job'] for c in characters if isinstance(c,dict) and isinstance(c.get('job'),str))) if isinstance(characters,list) else []
    return {**counts,'rows':rows[:50],'more':len(rows)>50}

def validate_quality(quality,rules):
    if type(quality) is not int or not 0<=quality<len(rules['qualities']):raise Invalid('裝備品質無效')


def gift(con,body,rules):
    settings=read(con)['settings']
    try:
        key=str(uuid.UUID(body['requestId']))
        aid=body['account'];quantity=body.get('quantity',1);quality=body.get('quality',0)
        kinds=[k for k in ('pet','item','card') if k in body]
        if len(kinds)!=1 or type(aid) is not int or type(quantity) is not int or not 1<=quantity<=100:raise ValueError()
        kind=kinds[0];ref=body[kind]
        delivery=body.get('delivery','mail')
        if delivery not in ('mail','collection') or (delivery=='collection' and (kind!='pet' or quantity!=1)):
            raise ValueError()
        if kind!='item' and 'quality' in body:raise ValueError()
        validate_quality(quality,rules)
        if kind=='pet' and not isinstance(ref,str) or kind!='pet' and type(ref) is not int:raise ValueError()
        group={'pet':'petLibrary','item':'gearLibrary','card':'cardLibrary'}[kind]
        rule=settings[group].get(str(ref),{})
        base=ITEMS[LIBRARIES[group]].get(str(ref))
        if base is None and not rule:raise ValueError()
        item=(base or rule)['egg'] if kind=='pet' else ref
    except (ValueError,TypeError,KeyError,AttributeError):raise Invalid('玩家、贈禮或數量無效') from None
    account=con.execute('SELECT id,doc FROM localro.accounts WHERE id=%s FOR UPDATE',(aid,)).fetchone()
    if not account:raise Invalid('找不到這位玩家')
    prev=con.execute('SELECT id,account,item_id,quantity,letter FROM localro.gifts WHERE request_id=%s',(key,)).fetchone()
    if prev:
        if prev['letter'].get('delivery','mail')!=delivery:raise Invalid('派送編號已使用')
        attach=prev['letter']['attach'];gear=attach.get('gear',[])
        old_kind='item' if gear else 'pet' if 'pets' in attach else 'card'
        if (aid,item,quantity,quality,kind)!=(prev['account'],prev['item_id'],prev['quantity'],gear[0]['quality'] if gear else 0,old_kind):raise Invalid('派送編號已使用')
        return {'id':prev['id']}
    if rule.get('disabled'):raise Invalid('項目已停用')
    name=rule.get('name') or (base or {}).get('name',str(ref))
    title={'zh':'管理員贈禮 · '+name,'en':'Gift · '+name}
    message={'zh':f'領取 {name} × {quantity}','en':f'{name} × {quantity}'}
    if kind=='pet':attach={'pets':[{'id':ref,'item':item,'quantity':quantity}]}
    elif kind=='card':attach={'cards':{str(ref):quantity}}
    else:
        request={'doc':{},'talents':talent_snapshot(settings),'body':{'op':'adminGiftGear','item':item,'quality':quality,'quantity':quantity}}
        output=subprocess.run(['node',str(PATCHES.parent/'scripts/native-ledger.mjs')],input=json.dumps(request),capture_output=True,text=True,encoding='utf8',check=True,timeout=20)
        attach={'gear':json.loads(output.stdout)['gear']}
    letter={'kind':'gift','at':int(time.time()*1000),'read':False,'claimed':False,'title':title,'body':message,'attach':attach}
    if delivery=='collection':
        # Atomic, unique ownership. Do not change character selection or intimacy
        # on repeated clicks. Retain a claimed receipt so mail cannot double-grant.
        if ref in json.loads(account['doc'].get('pets.v1','{}')).get('pets',{}):
            return {'owned':True}
        doc=apply_attachment(account,attach)
        con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),aid))
        letter.update(claimed=True,read=True,delivery='collection')
        letter['body']={'zh':f'{name} 已加入寵物收藏。','en':f'{name} added to pet collection.'}
    inserted=con.execute('INSERT INTO localro.gifts(request_id,account,item_id,quantity,letter) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(request_id) DO NOTHING RETURNING id',(key,aid,item,quantity,Jsonb(letter))).fetchone()
    if not inserted:raise Invalid('派送編號已使用')
    return inserted

def apply_attachment(account,attach):
    doc=dict(account['doc'])
    if 'pets' in attach:
        saved=json.loads(doc.get('pets.v1','{}'))
        owned=saved.setdefault('pets',{})
        for pet in attach['pets']:
            entry=owned.get(pet['id'])
            if entry:entry['copies']=entry.get('copies',1)+pet.get('quantity',1)
            else:owned[pet['id']]={'intimacy':250,'at':int(time.time()*1000),'copies':pet.get('quantity',1)}
        doc['pets.v1']=json.dumps(saved,ensure_ascii=False,separators=(',',':'))
    if any(k in attach for k in ('gear','cards','materials','jewels')):
        bag=json.loads(doc.get('account.v1','{}'))
        for group in ('cards','materials'):
            for key,count in attach.get(group,{}).items():
                values=bag.setdefault(group,{})
                values[key]=values.get(key,0)+count
        if 'gear' in attach:bag.setdefault('inventory',[]).extend(attach['gear'])
        if 'jewels' in attach:
            gems=bag.setdefault('jewels',{})
            for key,count in attach['jewels'].items():gems[key]=gems.get(key,0)+count
        doc['account.v1']=json.dumps(bag,ensure_ascii=False,separators=(',',':'))
    return doc

def mailbox(con,account,action,b,reject,original):
    aid=account['id'];mid=b.get('id')
    if type(mid) is int and mid>=1000000 and action!='mail':
        row=con.execute('SELECT letter FROM localro.gifts WHERE account=%s AND id=%s FOR UPDATE',(aid,mid)).fetchone()
        if not row or row['letter'].get('deleted'):raise reject('missing',404)
        letter=row['letter']
        if action=='claim':
            if letter['claimed']:raise reject('missing',409)
            from scripts import gear_affixes
            gear_affixes.finish_mail(con,account,letter['attach'])
            doc=apply_attachment(account,letter['attach'])
            letter.update(read=True,claimed=True)
        elif action=='mail/delete':
            if not letter['claimed']:raise reject('pending',409)
            letter['deleted']=True
        else:letter['read']=True
        con.execute('UPDATE localro.gifts SET letter=%s WHERE account=%s AND id=%s',(Jsonb(letter),aid,mid))
        if action=='claim':return {'doc':doc}
        action='mail'
    result=original(con,account,action,b,reject)
    if 'mail' in result:
        rows=con.execute("SELECT id,letter FROM localro.gifts WHERE account=%s AND NOT (letter ? 'deleted') ORDER BY id DESC",(aid,)).fetchall()
        letters=[{**r['letter'],'id':r['id']} for r in rows]+result['mail']
        return {'mail':letters,'unread':sum(not x['read'] for x in letters),'pending':sum(not x['claimed'] for x in letters)}
    return result
