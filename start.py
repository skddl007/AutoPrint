#!/usr/bin/env python3
"""Set up (first time) and run QR Print without Docker:   python start.py

Needs Python 3.11+ and PostgreSQL running on this computer. It will:
  1. create a virtual environment and install the requirements
  2. ask for your PostgreSQL details and write .env
  3. create the database and its tables
  4. ask you to create the platform admin login
  5. start the server on http://localhost:8000
"""
import getpass
import os
import secrets
import subprocess
import sys
import venv
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
VENV = ROOT / ".venv"
PY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
ENV = ROOT / ".env"


def run(*args):
    if subprocess.call([str(PY), *args]) != 0:
        sys.exit(f"\nThis step failed: {' '.join(args)}\nRead the error above, fix it and run  python start.py  again.")


def ask(label, default):
    return input(f"  {label} [{default}]: ").strip() or default


def write_env():
    print("\nPostgreSQL details (press Enter to accept the value in brackets)")
    host = ask("Host", "localhost")
    port = ask("Port", "5432")
    user = ask("User", "postgres")
    pw = getpass.getpass("  Password (typing is hidden): ")
    name = ask("Database name", "printsaas")
    url = f"postgresql+psycopg://{quote(user, safe='')}:{quote(pw, safe='')}@{host}:{port}/{quote(name, safe='')}"
    text = (ROOT / ".env.example").read_text()
    lines = []
    for line in text.splitlines():
        if line.startswith("DATABASE_URL="):
            line = "DATABASE_URL=" + url
        elif line.startswith("SECRET_KEY="):
            line = "SECRET_KEY=" + secrets.token_urlsafe(48)
        lines.append(line)
    ENV.write_text("\n".join(lines) + "\n")
    print("Saved .env")


CREATE_DB = r'''
import sys
import psycopg
from psycopg import sql
from sqlalchemy.engine import make_url
from api import config
u = make_url(config.DATABASE_URL)
kw = {k: v for k, v in dict(host=u.host, port=u.port, user=u.username, password=u.password, **u.query).items() if v not in (None, "")}
def try_connect(db):
    return psycopg.connect(dbname=db, autocommit=True, connect_timeout=8, **kw)
try:
    try_connect(u.database).close()
except psycopg.OperationalError as first:
    try:
        with try_connect("postgres") as c:
            if c.execute("select 1 from pg_database where datname = %s", (u.database,)).fetchone():
                raise first
            c.execute(sql.SQL("create database {}").format(sql.Identifier(u.database)))
            print("Created database", u.database)
    except psycopg.OperationalError as e:
        sys.exit(f"Could not connect to PostgreSQL:\n  {e}\nCheck that it is running and that DATABASE_URL in .env is right (delete .env to be asked again).")
'''

HAS_ADMIN = r'''
import sys
from sqlalchemy import select
from api.db import SessionLocal
from api.models import User
with SessionLocal() as db:
    sys.exit(0 if db.scalar(select(User.id).where(User.role == "superadmin").limit(1)) else 3)
'''


def main():
    if sys.version_info < (3, 11):
        sys.exit("Python 3.11 or newer is required. Get it from https://python.org")
    if not PY.exists():
        print("Creating virtual environment...")
        venv.create(VENV, with_pip=True)
    marker = VENV / ".requirements"
    reqs = (ROOT / "api/requirements.txt").read_text()
    if not marker.exists() or marker.read_text() != reqs:
        print("Installing requirements (first time takes a minute)...")
        run("-m", "pip", "install", "-q", "-r", "api/requirements.txt")
        marker.write_text(reqs)
    if not ENV.exists():
        write_env()
    run("-c", CREATE_DB)
    print("Setting up tables...")
    run("-m", "alembic", "upgrade", "head")
    if subprocess.call([str(PY), "-c", HAS_ADMIN]) == 3:
        print("\nCreate your platform admin login")
        phone = ask("Phone number", "9999999999")
        run("-m", "api.manage", "create-admin", phone)
    port = os.environ.get("PORT", "8000")
    print(f"\nRunning. Open  http://localhost:{port}/platform/login.html\nPress Ctrl+C to stop.\n")
    try:
        run("-m", "uvicorn", "api.main:app", "--port", port)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
