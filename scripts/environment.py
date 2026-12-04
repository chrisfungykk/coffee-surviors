"""Game environment, pending equipment mail and immutable deployment patches."""
import ast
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

PATCHES = Path(__file__).resolve().parents[1] / 'patches'
REFINE = [100,100,100,100,90,80,60,40,30,20]
TALENT_NODES = json.loads((PATCHES.parent/'admin/talents.json').read_bytes())['nodes']
JOBS = {job['id']: job for job in json.loads((PATCHES.parent/'admin/talents.json').read_bytes())['jobs']}
REWARDS = json.loads((PATCHES.parent/'admin/rewards.json').read_bytes())
DEFAULT = {'rewardRules': {}, 'equipmentRates': {}, 'jobs': {}, 'talents': {}, 'stageMonsters': {}, 'difficulty': None, 'stages': {}, 'drops': {}, 'cardRates': {}, 'refine': {}, 'marquee': ''}

class Invalid(ValueError):
    pass

def number(value, low, high):
    if type(value) not in (int,float) or not math.isfinite(value) or not low <= value <= high:
        raise Invalid(f'數值須介於 {low} 至 {high}')
    return value

def talent_rule(key, edit):
    node=TALENT_NODES.get(key)
    if node is None or not isinstance(edit,dict) or edit.keys()-{'maxRank','points','requires','values'}:
        raise Invalid('技能或設定欄位不存在')
    for field,low,high in [('maxRank',1,50),('points',0,50)]:
        if field in edit and (type(edit[field]) is not int or not low<=edit[field]<=high):
            raise Invalid(f'{field} 須為 {low} 至 {high} 的整數')
    values=edit.get('values',{})
    if not isinstance(values,dict) or values.keys()-node['values'].keys():raise Invalid('技能效果欄位不存在')
    for field,value in values.items():
        number(value,-10000,10000)
        if field=='start.level' and (type(value) is not int or not 1<=value<=8):raise Invalid('起始技能等級須為 1 至 8')
    needs=edit.get('requires',[])
    if not isinstance(needs,list) or len(needs)>2:raise Invalid('最多兩個前置技能')
    seen=set()
    for item in needs:
        if not isinstance(item,dict) or item.keys()!={'id','rank'} or not isinstance(item['id'],str):
            raise Invalid('前置技能格式錯誤')
        parent=TALENT_NODES.get(item['id'])
        if not parent or item['id']==key or item['id'] in seen or (parent['job'],parent['branch'])!=(node['job'],node['branch']) or parent['row']>node['row']:
            raise Invalid('前置技能須來自同分支的同一層或較早層')
        if type(item['rank']) is not int or not 1<=item['rank']<=50:raise Invalid('前置等級須為 1 至 50')
        seen.add(item['id'])


def validate_tree(edits):
    done=set()
    def visit(key,path):
        if key in path:raise Invalid('前置技能不可循環相依')
        if key in done:return
        node=TALENT_NODES[key]; edit=edits.get(key,{})
        for link in edit.get('requires',node['requires']):
            parent=link['id']
            maximum=edits.get(parent,{}).get('maxRank',TALENT_NODES[parent]['maxRank'])
            if 'requires' in edit and link['rank']>maximum:raise Invalid('前置點數超過前置技能的等級上限')
            visit(parent,path|{key})
        done.add(key)
    for key in edits:visit(key,set())


def validate(changes, rules):
    if not isinstance(changes,dict) or changes.keys()-DEFAULT.keys():
        raise Invalid('未知的環境設定')
    for key,value in changes.items():
        if key=='rewardRules':
            if not isinstance(value,dict):raise Invalid('副本獎勵格式無效')
            for stage,entries in value.items():
                if stage!='*' and stage not in rules['stages']:raise Invalid('副本不存在')
                if entries is None:continue
                if not isinstance(entries,dict):raise Invalid('獎勵設定無效')
                for reward,fields in entries.items():
                    if reward not in REWARDS or not isinstance(fields,dict) or not fields:raise Invalid('獎勵不存在或數值無效')
                    if stage!='*' and 'stages' in REWARDS[reward] and stage not in REWARDS[reward]['stages']:raise Invalid('此副本不提供該獎勵')
                    definitions=REWARDS[reward]['fields']
                    if fields.keys()-definitions.keys():raise Invalid('獎勵欄位不存在')
                    for key_,n in fields.items():
                        f=definitions[key_];number(n,f['min'],f['max'])
                        if f['integer'] and type(n) is not int:raise Invalid('請輸入整數')
        elif key=='equipmentRates':
            if not isinstance(value,dict):raise Invalid('裝備掉落表格式無效')
            for item,sources in value.items():
                if item not in rules['items']:raise Invalid('裝備不存在')
                if sources is None:continue
                if not isinstance(sources,dict):raise Invalid('掉落來源格式無效')
                for source,grades in sources.items():
                    if source!='@run' and source not in rules['monsters']:raise Invalid('掉落怪物不存在')
                    if not isinstance(grades,dict) or not grades:raise Invalid('請選擇掉落品級')
                    for rank,rate in grades.items():
                        if rank not in {str(q) for q in range(len(rules['qualities']))}:raise Invalid('裝備品質無效')
                        number(rate,0,100)
        elif key=='jobs':
            if not isinstance(value,dict) or any(job not in JOBS or (setting is not None and type(setting) is not bool) for job,setting in value.items()):
                raise Invalid('職業或開放設定無效')
        elif key in ('talents','stageMonsters'):
            if not isinstance(value,dict):raise Invalid('設定格式錯誤')
            for identifier,rule in value.items():
                if key=='talents':
                    if identifier not in TALENT_NODES:raise Invalid('技能不存在')
                    if rule is not None:talent_rule(identifier,rule)
                else:
                    if identifier not in rules['stages'] or identifier in ('endless','mvp_arena'):raise Invalid('此副本使用獨立出怪規則')
                    if rule is not None and (not isinstance(rule,list) or any(not isinstance(m,str) or m not in rules['monsters'] for m in rule) or len(rule)!=len(set(rule))):raise Invalid('怪物不存在或重複')
        elif key=='difficulty':
            if value is not None: number(value,1,20)
        elif key=='marquee':
            if not isinstance(value,str) or len(value)>240: raise Invalid('跑馬燈上限為 240 字')
        else:
            allowed={'stages':rules['stages'],'drops':rules['items'],'cardRates':rules['cardIds'],'refine':{str(i) for i in range(1,11)}}[key]
            if not isinstance(value,dict) or set(value).difference(allowed):
                raise Invalid('副本、裝備或精煉階段不存在')
            if key=='stages' and 'endless' in value:raise Invalid('無盡之塔使用樓層規則')
            for v in value.values():
                if key in ('drops','cardRates') and isinstance(v,dict):
                    if key=='drops' and 'quality' in v: validate_quality(v['quality'], rules)
                    if not {'scope','rate'} <= v.keys() or v.keys()-({'scope','rate','quality'} if key=='drops' else {'scope','rate'}) or v['scope'] not in ('run','kill'):
                        raise Invalid('請選擇每場結算或每隻來源怪物')
                    number(v['rate'],0,100)
                    continue
                if v is not None: number(v,1 if key=='stages' else 0,20 if key=='stages' else 100)

def stage_rewards(settings,stage):
    rules=settings['rewardRules']
    return {scope:rules[scope] for scope in ('*',stage) if scope in rules}

def read(con, lock=False):
    row=con.execute('SELECT revision,settings FROM localro.environment WHERE id=1'+(' FOR UPDATE' if lock else '')).fetchone()
    return {'revision':row['revision'],'settings':{**DEFAULT,**row['settings']}}

def update(con,changes,rules,revision=None):
    validate(changes,rules)
    current=read(con,True)
    if revision is not None and current['revision']!=revision: raise Invalid('設定已被更新，請重新載入')
    settings=current['settings'].copy()
    for key,value in changes.items():
        if isinstance(value,dict):
            merged={**settings[key],**value}
            settings[key]={k:v for k,v in merged.items() if v is not None}
        else: settings[key]=value
    if 'rewardRules' in changes:
        scopes=settings['rewardRules'];common=scopes.get('*',{})
        for scope in {'*'}|set(scopes):
            entries=scopes.get(scope,{})
            for key in common.keys()|entries.keys():
                fields=REWARDS[key]['fields']
                if 'low' not in fields:continue
                selected={**common.get(key,{}),**entries.get(key,{})}
                if selected.get('low',fields['low']['value'])>selected.get('high',fields['high']['value']):raise Invalid('獎勵下限不能高於上限')
    if 'talents' in changes:validate_tree(settings['talents'])
    if settings!=current['settings']:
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
    rows=con.execute("SELECT a.id,a.name,a.doc->>'characters.v1' AS characters,EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id AND "+recent+") AS online FROM localro.accounts a WHERE strpos(lower(a.name),lower(%s))>0 ORDER BY online DESC,a.id LIMIT 51 OFFSET %s",(query,page*50)).fetchall()
    for player in rows[:50]:
        saved=player.pop('characters',None)
        try: characters=json.loads(saved) if saved else []
        except (ValueError,TypeError): characters=[]
        player['jobs']=list(dict.fromkeys(c['job'] for c in characters if isinstance(c,dict) and isinstance(c.get('job'),str))) if isinstance(characters,list) else []
    return {**counts,'rows':rows[:50],'more':len(rows)>50}

def validate_quality(quality,rules):
    if type(quality) is not int or not 0<=quality<len(rules['qualities']):raise Invalid('裝備品質無效')


def gift(con,body,rules):
    pet=body.get('pet')
    quality=body.get('quality',0)
    validate_quality(quality,rules)
    try:
        key=str(uuid.UUID(body['requestId']))
        aid=body['account']
        if type(aid) is not int:raise ValueError()
        if 'pet' in body:
            if pet!='dark_snake_lord' or 'item' in body or 'quantity' in body or 'quality' in body:raise ValueError()
            item=rules['petDrops'][pet]['egg']
            quantity=1
        else:
            item=body['item'];quantity=body['quantity']
            if any(type(v) is not int for v in (item,quantity)) or not 1<=quantity<=100 or str(item) not in rules['items']:raise ValueError()
    except (ValueError,TypeError,KeyError,AttributeError):raise Invalid('玩家、贈禮或派送編號無效') from None
    if not con.execute('SELECT id FROM localro.accounts WHERE id=%s FOR UPDATE',(aid,)).fetchone():raise Invalid('找不到這位玩家')
    prev=con.execute('SELECT id,account,item_id,quantity,letter FROM localro.gifts WHERE request_id=%s',(key,)).fetchone()
    if prev:
        old_gear=prev['letter']['attach'].get('gear')
        if (aid,item,quantity,quality,not bool(pet))!=(prev['account'],prev['item_id'],prev['quantity'],old_gear[0].get('quality',0) if old_gear else 0,bool(old_gear)):raise Invalid('派送編號已使用')
        return {'id':prev['id']}
    if pet:
        title={'zh':'寵物贈禮 · 墨蛇君','en':'Pet gift · Evil Snake Lord','es':'Mascota · Señor de las Serpientes'}
        message={'zh':'領取後，墨蛇君就會出現在你的寵物列表。','en':'Claim to unlock Evil Snake Lord in your pet list.','es':'Recoge el regalo para desbloquear la mascota.'}
        attach={'pets':[{'id':pet,'item':item}]}
    else:
        request={'doc':{},'body':{'op':'adminGiftGear','item':item,'quality':quality,'quantity':quantity}}
        output=subprocess.run(['node',str(PATCHES.parent/'scripts/native-ledger.mjs')],input=json.dumps(request),capture_output=True,text=True,encoding='utf8',check=True,timeout=20)
        gear=json.loads(output.stdout)['gear']
        title={'zh':'管理員贈禮','en':'Equipment gift','es':'Regalo'}
        message={'zh':'請領取附件中的裝備。','en':'Collect your equipment.','es':'Recoge tu equipo.'}
        attach={'gear':gear}
    letter={'kind':'gift','at':int(time.time()*1000),'read':False,'claimed':False,'title':title,'body':message,'attach':attach}
    inserted=con.execute('INSERT INTO localro.gifts(request_id,account,item_id,quantity,letter) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(request_id) DO NOTHING RETURNING id',(key,aid,item,quantity,Jsonb(letter))).fetchone()
    if not inserted:raise Invalid('派送編號已使用')
    return inserted

def mailbox(con,account,action,b,reject,original):
    aid=account['id'];mid=b.get('id')
    if type(mid) is int and mid>=1000000 and action!='mail':
        row=con.execute('SELECT letter FROM localro.gifts WHERE account=%s AND id=%s FOR UPDATE',(aid,mid)).fetchone()
        if not row or row['letter'].get('deleted'):raise reject('missing',404)
        letter=row['letter']
        if action=='claim':
            if letter['claimed']:raise reject('missing',409)
            doc=dict(account['doc'])
            attach=letter['attach']
            if 'pets' in attach:
                saved=json.loads(doc.get('pets.v1','{}'))
                owned=saved.setdefault('pets',{})
                for pet in attach['pets']:
                    owned.setdefault(pet['id'],{'intimacy':250,'at':int(time.time()*1000)})
                doc['pets.v1']=json.dumps(saved,ensure_ascii=False,separators=(',',':'))
            else:
                bag=json.loads(doc.get('account.v1','{}'))
                if 'gear' in attach:bag.setdefault('inventory',[]).extend(attach['gear'])
                if 'jewels' in attach:
                    gems=bag.setdefault('jewels',{})
                    for key,count in attach['jewels'].items():gems[key]=gems.get(key,0)+count
                doc['account.v1']=json.dumps(bag,ensure_ascii=False,separators=(',',':'))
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
