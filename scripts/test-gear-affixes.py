"""Run in a disposable PostgreSQL database only."""
from pathlib import Path
import os,sys,json
from psycopg.types.json import Jsonb
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts import gear_affixes as g,environment as env
import standalone as app

def verify(connect):
    with connect() as con:
        assert not con.execute('SELECT 1 FROM localro.accounts LIMIT 1').fetchone()
        base={'itemId':1101,'tier':2,'cards':[4001],'refine':8,'safe':True,'jewels':['g.dmg.0']}
        items=[dict(base,uid=str(i),quality=i,affixes=[]) for i in range(6)]
        items[2].pop('affixes')
        items[4]['affixes']=[dict(stat='dex',value=1.2345),None]
        items[5]['unid']=True
        items += [dict(base,uid='zero',quality=2,coffeeAffixCount=0,affixes=[])]
        doc={'account.v1':json.dumps({'inventory':items,'kafra':12}),
             'characters.v1':json.dumps([dict(id='qa',job='mage',name='測試',equipped={'weapon':'4'})])}
        a=con.execute("INSERT INTO localro.accounts(name,password_hash,doc) VALUES('affix-test','disabled',%s) RETURNING *",(Jsonb(doc),)).fetchone()
        totals=g.query(con,{})['totals']
        assert totals==dict(accounts=1,items=7,issues=5,unresolved=0,matched=5),totals
    assert g.migrate(connect)['repaired']==5
    assert not g.migrate(connect)['repaired']
    with connect() as con:
        acct=con.execute("SELECT * FROM localro.accounts WHERE id=%s",(a['id'],)).fetchone()
        assert acct['rev']==1
        bag=json.loads(acct['doc']['account.v1'])
        assert bag['kafra']==12 and len(bag['inventory'])==7
        for i,item in enumerate(bag['inventory']):
            assert all(item[k]==base[k] for k in base)
            assert len(item['affixes'])==[0,1,2,4,5,5,0][i]
        assert bag['inventory'][4]['affixes'][0]==items[4]['affixes'][0]
        assert not bag['inventory'][5].get('unid')
        assert g.query(con,{'mode':'all','q':'測試'})['rows'][0]['uid']=='4'
        records=g.query(con,{'history':1})['rows']
        assert len(records)==5 and all(r['before_item']==items[int(r['uid'])] for r in records)
        cmd=dict(op='edit',account=acct['id'],rev=1,uid='4',affixes=[dict(stat='skill',skill='firebolt',value=.12345)])
        def blocked(b):
            try:g.update(con,b,'QA')
            except env.Invalid:return
            raise AssertionError('invalid request accepted')
        for val in [float('inf'),float('nan'),-1,True,'abc']:
            blocked(dict(cmd,affixes=[dict(stat='dex',value=val)]))
        blocked(dict(cmd,affixes=[dict(stat='skill',skill='not_real',value=.5)]))
        assert g.update(con,cmd,'QA')['changed']==1
        blocked(cmd)
        changed=con.execute('SELECT doc FROM localro.accounts WHERE id=%s',(acct['id'],)).fetchone()['doc']
        try:app.validate_projection(acct['doc'],changed)
        except app.Reject:pass
        else:raise AssertionError('client rewrote affixes')
        assert not g.query(con,{})['rows']
        assert g.update(con,dict(cmd,op='repair',rev=2),'QA')['changed']==0
        assert g.query(con,{'mode':'all','grade':'4'})['rows'][0]['affixes']==cmd['affixes']
        con.execute("INSERT INTO localro.sessions(token,account,last_seen) VALUES('test',%s,now())",(acct['id'],))
        blocked(dict(cmd,rev=2,affixes=[]))
        con.execute("DELETE FROM localro.sessions WHERE token='test'")
        attach={'gear':[dict(base,uid='mail',quality=4,affixes=[])]}
        g.finish_mail(con,acct,attach)
        assert len(attach['gear'][0]['affixes'])==5
        env.resource_rule('gearLibrary','1101',dict(affixes={'5':{'count':1,'pool':{'skill:firebolt':dict(min=.1,max=.2,weight=1)}}}))
    print('PASS PG migration, history, count preservation, filter, mail, online, stale and client write guards')

if __name__=='__main__':
    assert os.environ.get('COFFEE_ISOLATED_TEST')=='1'
    verify(app.connect)
