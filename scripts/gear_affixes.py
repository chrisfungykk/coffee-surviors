"""Inventory audit, additive migration and operator-only per-instance editing."""
from collections import Counter
import json
import math
import re
import subprocess
from psycopg.types.json import Jsonb
from scripts import environment as env

VERSION = 'inventory-affixes-v1'
COUNTS = env.ITEMS['affixCounts']
STATS = set(env.ITEMS['affixes']) | set(env.ITEMS['legacyAffixes']) | {'basic','skill'}
ONLINE = """EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id
             AND s.expires>now() AND s.last_seen>now()-interval '90 seconds')"""


def valid(a):
    if not isinstance(a,dict) or not isinstance(a.get('stat'),str) or a['stat'] not in STATS:return False
    v=a.get('value')
    if type(v) not in (int,float) or not -1e30<v<1e30 or not math.isfinite(v):return False
    return a['stat']!='skill' or isinstance(a.get('skill'),str) and bool(re.fullmatch(r'[A-Za-z0-9_]+',a['skill']))


def inspect(item, settings):
    key=str(item.get('itemId'))
    rule=settings['gearLibrary'].get(key,{})
    meta=env.ITEMS['gear'].get(str(rule.get('template',key)))
    rolls=item.get('affixes')
    kept=[a for a in rolls if valid(a)] if isinstance(rolls,list) else []
    q=item.get('quality',0)
    row=dict(uid=item.get('uid'),itemId=key,quality=q,refine=item.get('refine',0),name=rule.get('name') or (meta or {}).get('name',key),
             count=len(kept),expected=None,problem='',repairable=False,affixes=kept)
    if not meta or not isinstance(row['uid'],str) or not row['uid'] or type(q) is not int or not 0<=q<len(COUNTS):
        row['problem']='裝備、識別碼或品級無法辨識'
        return row
    preset=rule.get('affixes',{}).get(str(q))
    # Old default rolls remain valid after a later custom pool change.
    expected=item.get('coffeeAffixCount',preset['count'] if preset else settings.get('gradeAffixCounts',{}).get(str(q),COUNTS[q]))
    if 'coffeeAffixCount' not in item and len(kept)==COUNTS[q] and not item.get('unid'):
        expected=min(expected,COUNTS[q])
    if type(expected) is not int or not 0<=expected<=32:
        row['problem']='原抽取條數無法辨識'
        return row
    row['expected']=expected
    if isinstance(rolls,list) and any(isinstance(a,dict) and isinstance(a.get('stat'),str) and a['stat'] not in STATS for a in rolls):
        row['problem']='含未知舊詞條，保留原件'
        return row
    reasons=[]
    if len(kept)<expected:reasons.append('缺少 '+str(expected-len(kept))+' 條')
    if rolls is not None and (not isinstance(rolls,list) or len(rolls)!=len(kept)):reasons.append('無效詞條')
    if item.get('unid'):reasons.append('入庫後未鑑定')
    row.update(problem='、'.join(reasons),repairable=bool(reasons))
    return row


def entries(doc, settings):
    chars=json.loads(doc.get('characters.v1','[]'))
    bag=json.loads(doc.get('account.v1','{}'))
    gear=bag.get('inventory',[])
    counts=Counter(str(it.get('uid')) for it in gear)
    worn={uid:c for c in chars for uid in c.get('equipped',{}).values() if uid}
    for i,it in enumerate(gear):
        row=inspect(it,settings)
        uid=str(row['uid'])
        if counts[uid]>1:row.update(problem='重複識別碼，保留原件',repairable=False,expected=None)
        holder=worn.get(uid) or next((c for c in chars if c['id']==it.get('owner')),None)
        row['holder']=holder.get('name','') if holder else ''
        job=(holder or (chars[0] if chars else {})).get('job')
        yield i,it,row,job


def complete(tasks,settings):
    if not tasks:return []
    request=dict(doc={},talents=env.talent_snapshot(settings),body=dict(op='repairGear',entries=tasks))
    result=subprocess.run(['node',str(env.PATCHES.parent/'scripts/native-ledger.mjs')],input=json.dumps(request),
                          text=True,capture_output=True,encoding='utf8',timeout=30)
    if result.returncode:raise env.Invalid('無法補足詞條，原裝備已保留')
    items=json.loads(result.stdout)['gear']
    if len(items)!=len(tasks):raise env.Invalid('裝備數量不一致')
    for task,it in zip(tasks,items):
        if it['uid']!=task['item']['uid'] or inspect(it,settings)['problem']:raise env.Invalid('修復驗證失敗')
    return items


def record(con,aid,before,after,reason,actor):
    con.execute("""INSERT INTO localro.affix_changes(account,uid,actor,reason,before_item,after_item)
                   VALUES(%s,%s,%s,%s,%s,%s)""",(aid,before['uid'],actor,reason,Jsonb(before),Jsonb(after)))


def store(con,account,changes,actor):
    bag=json.loads(account['doc']['account.v1'])
    for index,new,reason in changes:
        before=bag['inventory'][index]
        record(con,account['id'],before,new,reason,actor)
        bag['inventory'][index]=new
    doc={**account['doc'],'account.v1':json.dumps(bag,ensure_ascii=False,separators=(',',':'))}
    return con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',
                       (Jsonb(doc),account['id'])).fetchone()


def repair(con,account,settings,actor,once=False):
    if once and con.execute('SELECT 1 FROM localro.services WHERE account=%s AND key=%s',(account['id'],VERSION)).fetchone():
        return account,0
    targets=[(i,it,row,j) for i,it,row,j in entries(account['doc'],settings) if row['repairable']]
    if targets:
        tasks=[dict(item={**it,'affixes':r['affixes'],'coffeeAffixCount':r['expected']},job=j) for _,it,r,j in targets]
        fixed=complete(tasks,settings)
        changes=[]
        for (index,old,row,_),new in zip(targets,fixed):
            if new['affixes'][:row['count']]!=row['affixes']:raise env.Invalid('既有詞條不符')
            # Preserve all unrelated fields byte-for-byte in the JSON object.
            fresh={**old,'tier':new['tier'],'affixes':new['affixes'],'coffeeAffixCount':row['expected']}
            fresh.pop('unid',None)
            changes.append((index,fresh,row['problem']))
        account=store(con,account,changes,actor)
    if once:
        con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',
                    (account['id'],VERSION,Jsonb(True)))
    return account,len(targets)


def finish_mail(con,account,attach):
    gear=attach.get('gear',[])
    if not gear:return
    settings=env.read(con)['settings']
    candidates=[i for i,it in enumerate(gear) if inspect(it,settings)['repairable']]
    chars=json.loads(account['doc'].get('characters.v1','[]'))
    ready=complete([dict(item=gear[i],job=chars[0]['job'] if chars else None) for i in candidates],settings)
    for i,new in zip(candidates,ready):
        record(con,account['id'],gear[i],new,'信件領取時補齊','系統')
        gear[i]=new


def migrate(connect):
    """One transaction per account. A broken legacy save cannot block startup."""
    with connect() as con:
        todo=con.execute("""SELECT a.id FROM localro.accounts a WHERE NOT EXISTS
            (SELECT 1 FROM localro.services WHERE account=a.id AND key=%s) ORDER BY a.id""",(VERSION,)).fetchall()
    fixed=failed=total=remaining=accounts=0
    grades=Counter()
    for row in todo:
        try:
            with connect() as con:
                # Called before the game and operator listeners start. Presence
                # timestamps from the old process are not active connections.
                acct=con.execute('SELECT * FROM localro.accounts WHERE id=%s FOR UPDATE',(row['id'],)).fetchone()
                if not acct:continue
                settings=env.read(con)['settings']
                updated,count=repair(con,acct,settings,'系統',once=True)
                rows=[r for _,_,r,_ in entries(updated['doc'],settings)]
            accounts+=1
            fixed+=count
            total+=len(rows)
            remaining+=sum(bool(r['problem']) for r in rows)
            grades.update(str(r['quality']) for r in rows)
        except (ValueError,TypeError,KeyError,AttributeError,subprocess.SubprocessError) as exc:
            failed+=1
            print('affix migration deferred',row['id'],type(exc).__name__,flush=True)
    summary=dict(accounts=accounts,items=total,repaired=fixed,remaining=remaining,failed=failed,grades=dict(grades))
    print('COFFEE_AFFIX_AUDIT '+json.dumps(summary),flush=True)
    return summary


def query(con,p):
    page=int(p.get('page',0))
    if not 0<=page<=100000:raise env.Invalid('頁碼無效')
    if p.get('history'):
        rows=con.execute("""SELECT a.name,h.uid,h.actor,h.reason,h.before_item,h.after_item,
            extract(epoch FROM h.changed_at)::float8 AS at FROM localro.affix_changes h
            JOIN localro.accounts a ON a.id=h.account
            WHERE strpos(lower(a.name||' '||h.uid||' '||(h.after_item->>'itemId')),lower(%s))>0
            ORDER BY h.id DESC LIMIT 31 OFFSET %s""",(p.get('q','')[:100],page*30)).fetchall()
        return dict(rows=rows[:30],more=len(rows)>30)
    settings=env.read(con)['settings']
    keyword=p.get('q','')[:100].lower()
    rows=[];totals=dict(accounts=0,items=0,issues=0,unresolved=0,matched=0)
    last=0
    while True:
        batch=con.execute('SELECT a.id,a.name,a.rev,a.doc,'+ONLINE+' AS online FROM localro.accounts a WHERE id>%s ORDER BY id LIMIT 25',(last,)).fetchall()
        if not batch:break
        for a in batch:
            last=a['id'];totals['accounts']+=1
            for _,item,row,_ in entries(a['doc'],settings):
                totals['items']+=1
                if row['problem']:totals['issues' if row['repairable'] else 'unresolved']+=1
                if p.get('mode')!='all' and not row['problem']:continue
                if p.get('grade') and p['grade']!=str(row['quality']):continue
                searchable=[a['name'],row['name'],str(row['uid']),row['holder'],row['itemId']]
                if keyword and not any(keyword in x.lower() for x in searchable):continue
                if page*30<=totals['matched']<(page+1)*30:
                    rows.append(dict(player=a['name'],account=last,rev=a['rev'],online=a['online'],**row))
                totals['matched']+=1
    return dict(totals=totals,rows=rows,more=totals['matched']>(page+1)*30)


def update(con,b,actor):
    if type(b.get('account')) is not int or type(b.get('rev')) is not int:raise env.Invalid('缺少玩家或存檔版本')
    a=con.execute('SELECT a.*,'+ONLINE+' AS online FROM localro.accounts a WHERE id=%s FOR UPDATE OF a',(b['account'],)).fetchone()
    if not a or a['rev']!=b['rev']:raise env.Invalid('存檔已變更，請重新查詢')
    if a['online']:raise env.Invalid('玩家在線，請等玩家離線後再修改')
    settings=env.read(con)['settings']
    if b.get('op')=='repair':
        _,count=repair(con,a,settings,actor)
        return dict(changed=count)
    if b.get('op')!='edit':raise env.Invalid('操作無效')
    matches=[entry for entry in entries(a['doc'],settings) if entry[1].get('uid')==b.get('uid')]
    if len(matches)!=1:raise env.Invalid('找不到單一裝備')
    i,item,row,_=matches[0]
    if row['expected'] is None or (row['problem'] and not row['repairable']):raise env.Invalid(row['problem'])
    changes=b.get('affixes')
    if not isinstance(changes,list) or len(changes)>32:raise env.Invalid('最多 32 條')
    for x in changes:
        if not valid(x) or set(x)!=({'stat','value','skill'} if x['stat']=='skill' else {'stat','value'}):
            raise env.Invalid('詞條格式錯誤')
        if x in row['affixes']:continue
        env.number(x['value'],0,100000)
        if x['stat']=='skill' and not env.affix_key_valid('skill:'+x['skill']):raise env.Invalid('請選擇可用技能')
    if not row['problem'] and changes==row['affixes']:return dict(changed=0)
    updated={**item,'affixes':changes,'coffeeAffixCount':len(changes)}
    updated.pop('unid',None)
    store(con,a,[(i,updated,'手動調整')],actor)
    return dict(changed=1)
