"""Clone a captured account into a separate, disposable QA account."""
import argparse,getpass,secrets,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from standalone import connect,password_hash
from psycopg.types.json import Jsonb
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source_account',help='Account in the disposable test database to copy')
args=parser.parse_args()
password=getpass.getpass('New QA account password: ')
if not password:parser.error('A password is required')
name='tq'+secrets.token_hex(5)
with connect() as con:
    row=con.execute('SELECT doc FROM localro.accounts WHERE name=%s',(args.source_account,)).fetchone()
    if not row:parser.error('Source account was not found')
    con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s)',(name,password_hash(password),Jsonb(row['doc'])))
print(name)
