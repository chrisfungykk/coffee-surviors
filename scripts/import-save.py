"""Local operator import, stdin only; account and replay receipt commit atomically."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from standalone import connect,password_hash
from transfer_archive import parse_archive,import_account as create_account,ArchiveError

def import_account(value):
    archive,summary=parse_archive({'doc':value.get('doc')})
    with connect() as con:
        return create_account(con,value,archive,summary,password_hash,allow_legacy=True)

if __name__=='__main__':
    try:print(json.dumps(import_account(json.load(sys.stdin)),ensure_ascii=False))
    except ArchiveError as e:print(json.dumps({'ok':False,'error':str(e)},ensure_ascii=False));sys.exit(2)
    except Exception:print(json.dumps({'ok':False,'error':'匯入未完成。請確認本機遊戲與資料庫已啟動，再以相同操作重試。'},ensure_ascii=False));sys.exit(1)
