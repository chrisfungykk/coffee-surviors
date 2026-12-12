"""Read-only archive validation shared by the local transfer UI and DB importer."""
import hashlib,hmac,json,math,re
from pathlib import Path
from scripts import phase3

MAX_BYTES=8*1024*1024
class ArchiveError(ValueError):pass
def digest(doc):return hashlib.sha256(json.dumps(doc,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def bounded(value,depth=0):
    if depth>32:raise ArchiveError('存檔層數過深。')
    if isinstance(value,dict):
        if len(value)>10000:raise ArchiveError('存檔欄位過多。')
        for k,v in value.items():
            if not isinstance(k,str) or len(k)>200:raise ArchiveError('存檔欄位不合法。')
            bounded(v,depth+1)
    elif isinstance(value,list):
        if len(value)>20000:raise ArchiveError('存檔清單過長。')
        for v in value:bounded(v,depth+1)
    elif isinstance(value,str):
        if len(value)>4000000:raise ArchiveError('存檔文字過長。')
    elif isinstance(value,(int,float)):
        if not math.isfinite(value) or abs(value)>1e15:raise ArchiveError('存檔數值不合法。')
    elif value is not None:raise ArchiveError('存檔資料不合法。')

def character_job(c):
    """Validate the saved route without rewriting a pending second-job migration."""
    job, promotion = c.get('job'), c.get('promotion')
    for jid in (job,) if promotion is None else (job, promotion):
        if not isinstance(jid, str) or jid not in phase3.JOBS:
            raise ArchiveError('存檔含有本機版本不支援的職業，請保留檔案並先更新本機版本。')
    if promotion is not None:
        target = phase3.JOBS[promotion]
        if target['rank'] != 2 or target.get('base') != job:
            raise ArchiveError('角色的原職業與二轉職業不符。')
        job = promotion

    route = phase3.THIRD_JOBS.get(job)
    base_cap, job_cap = phase3.level_caps(job)
    base_min = 99 if route else 1
    if type(c.get('level')) is not int or not base_min <= c['level'] <= base_cap:
        raise ArchiveError(f'{job} 的 Base 等級必須為 {base_min} 至 {base_cap} 的整數。')
    if type(c.get('jobLevel')) is not int or not 1 <= c['jobLevel'] <= job_cap:
        raise ArchiveError(f'{job} 的 Job 等級必須為 1 至 {job_cap} 的整數。')
    if route:
        # Keep in sync with validThirdJob in scripts/native-api.js. Disabled
        # waves still have to load characters that advanced in an earlier save.
        marker = c.get('localThirdJob')
        if not (isinstance(marker, dict)
                and type(marker.get('version')) is int and marker['version'] == 1
                and marker.get('source') == route['source'] and marker.get('job') == job
                and type(marker.get('baseLevel')) is int and marker['baseLevel'] == 99
                and type(marker.get('baseJobLevel')) is int and marker['baseJobLevel'] == 70
                and type(marker.get('at')) is int and marker['at'] > 0
                and ('gender' not in route or c['look'].get('gender', 'm') == route['gender'])):
            raise ArchiveError(f'{job} 的三轉紀錄遺失或與角色不符。')
        if any(type(c.get(k)) not in (int, float) or c[k] < 0 for k in ('exp', 'jobExp')):
            raise ArchiveError(f'{job} 的 Base 或 Job 經驗值不合法。')
    elif 'localThirdJob' in c:
        raise ArchiveError('未三轉角色含有三轉紀錄。')
    return job


def parse_archive(value):
    if not isinstance(value,dict):raise ArchiveError('請選擇來源遊戲匯出的 JSON 存檔。')
    if value.get('format') not in (None,'coffee-ro-save') or value.get('version',1)!=1:raise ArchiveError('不支援此存檔格式版本。')
    doc=value.get('doc')
    if not isinstance(doc,dict) or not 2<=len(doc)<=300:raise ArchiveError('存檔缺少角色或帳號資料。')
    if len(json.dumps(doc,ensure_ascii=False).encode())>MAX_BYTES:raise ArchiveError('存檔超過 8 MB。')
    parsed={}
    for key,raw in doc.items():
        if not isinstance(key,str) or not re.fullmatch(r'[\w.-]{1,160}',key) or not isinstance(raw,str):raise ArchiveError('存檔欄位格式不正確。')
        try:parsed[key]=json.loads(raw)
        except (ValueError,RecursionError):raise ArchiveError('存檔包含無法讀取的資料。') from None
        bounded(parsed[key])
    chars=parsed.get('characters.v1');account=parsed.get('account.v1')
    if not isinstance(chars,list) or len(chars)>15 or not isinstance(account,dict):raise ArchiveError('角色或帳號格式不正確。')
    seen=set();summary=[]
    for c in chars:
        if not isinstance(c,dict) or not isinstance(c.get('id'),str) or not 1<=len(c['id'])<=160 or c['id'] in seen:raise ArchiveError('角色識別資料重複或遺失。')
        seen.add(c['id'])
        if not isinstance(c.get('look'),dict) or not isinstance(c.get('equipped'),dict) or not isinstance(c.get('talents',{}),dict):raise ArchiveError('角色外觀、技能或裝備資料不完整。')
        job=character_job(c)
        if not isinstance(c.get('name'),str) or not 1<=len(c['name'])<=80:raise ArchiveError('角色名稱不合法。')
        summary.append({'name':c['name'],'job':job,'jobName':phase3.JOBS[job]['name'],'level':c['level'],'jobLevel':c['jobLevel']})
    inventory=account.get('inventory');cards=account.get('cards')
    if not isinstance(inventory,list) or not isinstance(cards,dict):raise ArchiveError('共用物品欄或卡片資料不完整。')
    known=json.loads((Path(__file__).parent/'client/rules.json').read_text('utf8'))['items'];uids=set()
    tier_five=set()
    for item in inventory:
        if not isinstance(item,dict) or not isinstance(item.get('uid'),str) or item['uid'] in uids:raise ArchiveError('物品識別資料重複或遺失。')
        uids.add(item['uid'])
        if type(item.get('itemId')) is not int or str(item['itemId']) not in known:raise ArchiveError('存檔含有本機版本不支援的物品；請保留原檔並先更新本機版本。')
        if item.get('tier') == 5:tier_five.add(item['uid'])
    for c in chars:
        for uid in c['equipped'].values():
            if uid is None:continue
            if not isinstance(uid, str):raise ArchiveError('角色裝備識別資料格式不正確。')
            if uid in tier_five and c['job'] not in phase3.THIRD_JOBS:
                raise ArchiveError('只有三轉角色可以穿戴 T5 裝備。')
    if value.get('sha256'):
        raw=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
        if not isinstance(value['sha256'],str) or hashlib.sha256(raw).hexdigest()!=value['sha256']:raise ArchiveError('存檔校驗失敗，請重新從來源遊戲匯出，勿手動編輯檔案。')
    source=value.get('source',{})
    if not isinstance(source,dict):source={}
    archive={'format':'coffee-ro-save','version':1,'name':value.get('name') if isinstance(value.get('name'),str) else '', 'source':{k:source[k] for k in ('origin','build') if isinstance(source.get(k),str)},'exportedAt':value.get('exportedAt') if isinstance(value.get('exportedAt'),str) else None,'doc':doc}
    return archive,{'name':archive['name'],'characters':summary,'count':len(chars),'documents':len(doc),'items':len(inventory),'digest':digest(doc)}

def import_account(con, value, archive, summary, password_hash, *, allow_legacy=False):
    from psycopg.types.json import Jsonb
    name=value.get('name');password=value.get('password');wid=value.get('wid')
    if not isinstance(name,str) or not re.fullmatch(r'\w{3,16}',name):raise ArchiveError('帳號須為 3–16 個字母、數字或底線。')
    doc=archive['doc']
    legacy=allow_legacy and wid is None and 'password_hash' in value
    if legacy:
        hashed=value['password_hash']
        if not isinstance(hashed,str) or not re.fullmatch('[0-9a-f]{32}:[0-9a-f]{128}',hashed):raise ArchiveError('密碼雜湊格式不合法。')
    else:
        if not isinstance(password,str) or not 8<=len(password)<=128:raise ArchiveError('密碼須為 8–128 個字元。')
        if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid):raise ArchiveError('匯入操作識別資料不合法。')
        hashed=password_hash(password)
    intent=digest(doc)
    inserted=con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING RETURNING *',(name,hashed,Jsonb(doc))).fetchone()
    if not inserted:
        existing=con.execute('SELECT * FROM localro.accounts WHERE lower(name)=lower(%s) FOR UPDATE',(name,)).fetchone()
        if legacy and existing['doc']==doc:return {'ok':True,'again':True,'name':existing['name'],'characters':summary['count'],'documents':summary['documents']}
        receipt=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(existing['id'],'transfer:'+str(wid))).fetchone()
        if receipt:
            correct=hmac.compare_digest(existing['password_hash'],password_hash(password,existing['password_hash'].split(':')[0]))
            if receipt['value']['digest']!=intent or not correct:raise ArchiveError('同一匯入操作的內容已變更；未修改帳號。')
            return receipt['value']['reply']|{'again':True}
        raise ArchiveError('本機已有同名帳號，未覆蓋任何資料。請改用另一個本機帳號，或先登入既有帳號確認。')
    con.execute("INSERT INTO localro.services(account,key,value) VALUES(%s,'transfer-password-pending','true'::jsonb)",(inserted['id'],))
    reply={'ok':True,'again':False,'name':name,'characters':summary['count'],'documents':summary['documents']}
    if not legacy:con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s)',(inserted['id'],'transfer:'+wid,Jsonb({'digest':intent,'reply':reply})))
    return reply
