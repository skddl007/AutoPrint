#!/usr/bin/env sh
set -eu

# Wait for PostgreSQL to accept connections before running migrations
python - <<'PY'
import sys
import time
import psycopg
from sqlalchemy.engine import make_url
from api import config

u = make_url(config.DATABASE_URL)
kw = {
    k: v
    for k, v in dict(
        host=u.host,
        port=u.port,
        user=u.username,
        password=u.password,
        **u.query,
    ).items()
    if v not in (None, "")
}

for attempt in range(1, 21):
    try:
        with psycopg.connect(dbname=u.database, connect_timeout=5, **kw):
            break
    except Exception as exc:
        if attempt == 20:
            print(f"Database unreachable after 20 attempts: {exc}", file=sys.stderr)
            sys.exit(1)
        print(f"Waiting for database ({attempt}/20)...", file=sys.stderr)
        time.sleep(2)
PY

python -m alembic upgrade head
python -m api.manage ensure-admin

exec uvicorn api.main:app \
    --host 0.0.0.0 \
    --port "${PORT:-8000}" \
    --workers 1 \
    --proxy-headers \
    --forwarded-allow-ips "*"
