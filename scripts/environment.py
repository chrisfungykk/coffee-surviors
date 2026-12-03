"""Game environment, pending equipment mail and immutable deployment patches."""
import ast
import hashlib
import json
import math
import os
from pathlib import Path
import re
import secrets
import tempfile
import time
import uuid

from psycopg.types.json import Jsonb

PATCHES = Path(__file__).resolve().parents[1] / 'patches'
REFINE = [100,100,100,100,90,80,60,40,30,20]
DEFAULT = {'difficulty': None, 'stages': {}, 'drops': {}, 'cardRates': {}, 'refine': {}, 'marquee': ''}

class Invalid(ValueError):
    pass

def number(value, low, high):
    if type(value) not in (int,float) or not math.isfinite(value) or not low <= value <= high:
        raise Invalid(f'數值須介於 {low} 至 {high}')
    return value

def validate(changes, rules):
    if not isinstance(changes,dict) or changes.keys()-DEFAULT.keys():
        raise Invalid('未知的環境設定')
    for key,value in changes.items():
        if key=='difficulty':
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
                    if set(v)!={'scope','rate'} or v['scope'] not in ('run','kill'):
                        raise Invalid('請選擇每場結算或每隻來源怪物')
                    number(v['rate'],0,100)
                    continue
                if v is not None: number(v,1 if key=='stages' else 0,20 if key=='stages' else 100)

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
    rows=con.execute('SELECT a.id,a.name,EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id AND '+recent+') AS online FROM localro.accounts a WHERE strpos(lower(a.name),lower(%s))>0 ORDER BY online DESC,a.id LIMIT 51 OFFSET %s',(query,page*50)).fetchall()
    return {**counts,'rows':rows[:50],'more':len(rows)>50}

def gift(con,body,rules):
    pet=body.get('pet')
    try:
        key=str(uuid.UUID(body['requestId']))
        aid=body['account']
        if type(aid) is not int:raise ValueError()
        if 'pet' in body:
            if pet!='dark_snake_lord' or 'item' in body or 'quantity' in body:raise ValueError()
            item=rules['petDrops'][pet]['egg']
            quantity=1
        else:
            item=body['item'];quantity=body['quantity']
            if any(type(v) is not int for v in (item,quantity)) or not 1<=quantity<=100 or str(item) not in rules['items']:raise ValueError()
    except (ValueError,TypeError,KeyError,AttributeError):raise Invalid('玩家、贈禮或派送編號無效') from None
    if not con.execute('SELECT id FROM localro.accounts WHERE id=%s FOR UPDATE',(aid,)).fetchone():raise Invalid('找不到這位玩家')
    prev=con.execute('SELECT id,account,item_id,quantity FROM localro.gifts WHERE request_id=%s',(key,)).fetchone()
    if prev:
        if (aid,item,quantity)!=(prev['account'],prev['item_id'],prev['quantity']):raise Invalid('派送編號已使用')
        return {'id':prev['id']}
    if pet:
        title={'zh':'寵物贈禮 · 墨蛇君','en':'Pet gift · Evil Snake Lord','es':'Mascota · Señor de las Serpientes'}
        message={'zh':'領取後，墨蛇君就會出現在你的寵物列表。','en':'Claim to unlock Evil Snake Lord in your pet list.','es':'Recoge el regalo para desbloquear la mascota.'}
        attach={'pets':[{'id':pet,'item':item}]}
    else:
        slots=rules['items'][str(item)].get('cardSlots',0)
        gear=[{'uid':secrets.token_hex(12),'itemId':item,'cards':[None]*slots,'isNew':True} for _ in range(quantity)]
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
                bag.setdefault('inventory',[]).extend(attach['gear'])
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
