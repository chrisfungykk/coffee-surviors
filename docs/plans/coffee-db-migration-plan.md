# coffee-db 搬遷計劃（2026-12-11 準備，未執行）

## 背景
- Render Postgres `coffee-db`：PostgreSQL 18、Singapore、Free、1 GB，free plan 到期 **2027-01-05**。
- 到期後 DB 會變到入唔到（遊戲即刻停），14 日 grace period 後 Render 會刪 DB 連 data（即約 2027-01-19）；grace period 只係畀你 upgrade 返，唔係畀你慢慢搬。
- Free DB 冇 backup。現有提醒：2026-12-22 09:55 HKT（cron `postgres-expiry-reminder`）。

## 建議：Neon Free（Singapore）
- Region `aws-ap-southeast-1`（Singapore），同 Render service 同區，latency 唔變差。
- Free：1 GB storage/project（同而家一樣）、100 CU-hours/月、5 GB egress、唔使信用卡、冇 30 日到期。
- Compute 閒置 5 分鐘 scale to zero，下一個 query 自動醒（幾百 ms），唔使手動 resume。
- 風險要知：Free project 閒置 90 日以上有機會被刪（2026-10-05 起）；100 CU-hours 用完會 suspend 到下個月（單人玩，0.25 CU 起計約等於 400 小時醒住，正常唔會爆）；egress 5 GB/月。
- 唔揀 Supabase Free：得 500 MB，而且閒置一星期會 pause，要手動入 dashboard resume，遊戲會無端端死。
- 唔揀 Render paid：最平 $6/月 + storage，違反 free-tier-only 偏好，要 Chris 明確批准先考慮。

## Code 方面（已 check）
- `~/workspace/coffee-surviors/standalone.py` line 25/64：`DSN=os.environ['DATABASE_URL']`，`psycopg.connect(DSN, row_factory=dict_row)`。即係換 env var 就得，唔使改 code。
- Neon connection string 自帶 `sslmode=require&channel_binding=require`，psycopg 直接食。
- 用 pooled endpoint（hostname 有 `-pooler`）畀 app：standalone.py 係 per-request 開新 connection，pooler 啱晒。
- 注意：psycopg3 預設 prepare_threshold=5，經 PgBouncer transaction pooling 有機會撞 prepared statement 問題。Neon pooler 支援 protocol-level prepared statements（max_prepared_statements=1000），但穩陣做法係加 `prepare_threshold=None` 一行，或者先用 direct endpoint 試。搬遷當日決定，改完要跑 test + rebuild 先 deploy。
- pg_dump / pg_restore 用 direct endpoint（唔好經 pooler）。

## 執行步驟（要 Chris 批准先做）
1. Chris 開 Neon 免費帳號（signup 要佢本人登入，Muse 唔代開），建 project，region 揀 Singapore，Postgres 版本揀 18（同源頭一致）。
2. 喺 Render dashboard 攞 coffee-db 嘅 External Database URL。
3. `pg_dump` 匯出成個 DB，dump 檔存 workspace、chmod 600，唔 commit、唔上傳（入面有帳號 password hash）。
4. `pg_restore` 入 Neon（direct endpoint），對 row counts（accounts / characters / storage 等表）。
5. Render web service `coffee-surviors` 換 `DATABASE_URL` 做 Neon pooled string（其他 env、build/start 全部唔郁），redeploy。
6. 驗證：`/api/health` 200、入 gate、用 musetest 帳號 login 到、角色同倉庫資料齊。
7. 舊 coffee-db 唔好刪，留到 2027-01-05 自然到期做 fallback；dump 檔留一份做離線備份。
8. 搬完之後取消 / 更新 2026-12-22 嘅 postgres-expiry-reminder，唔使再提。

## 未驗證
- Neon 免費額度同 region 係 2026-12-11 查公開資料（Neon 官方 regions 頁 + 第三方 2026-12 對照），未實際開戶驗證；開戶嗰陣再對一次。
- coffee-db 實際用量未查（冇入 dashboard）；如果接近 1 GB，Neon 1 GB 都會逼，嗰陣要再諗。
