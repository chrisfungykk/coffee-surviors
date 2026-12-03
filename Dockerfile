FROM node:22-bookworm-slim AS node
FROM python:3.12-slim
WORKDIR /app
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY standalone.py tower.py standalone-schema.sql transfer_archive.py ./
COPY scripts/import-save.py scripts/native-ledger.mjs scripts/native-host.mjs scripts/native-tower.mjs ./scripts/
COPY scripts/arena.py scripts/party.py scripts/party_loot.py ./scripts/
COPY scripts/environment.py scripts/admin.py scripts/deployment.py ./scripts/
COPY admin/ ./admin/
COPY patches/ ./patches/
COPY native-engine.mjs ./
COPY client/ ./client/
RUN DATABASE_URL='' python -c "import standalone"
ENV COFFEE_HOST=0.0.0.0 COFFEE_PORT=8786 PYTHONUNBUFFERED=1
CMD ["python","standalone.py"]
