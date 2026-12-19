"""Temporary file storage. Local folder for dev, PostgreSQL BYTEA (db) or S3/R2 for cloud."""
import secrets
import time
from datetime import timedelta

from sqlalchemy import delete as sa_delete, select

from .. import config
from ..db import SessionLocal
from ..models import Order, StoredFile, now


class Local:
    def __init__(self):
        self.dir = config.LOCAL_STORAGE_DIR / "tmp"
        self.dir.mkdir(parents=True, exist_ok=True)

    def _path(self, key):
        return self.dir / key.removeprefix("tmp/")

    def put(self, data: bytes) -> str:
        key = f"tmp/{secrets.token_hex(16)}.pdf"
        self._path(key).write_bytes(data)
        return key

    def get(self, key) -> bytes:
        return self._path(key).read_bytes()

    def delete(self, key):
        self._path(key).unlink(missing_ok=True)

    def sweep(self):
        for f in self.dir.glob("*.pdf"):
            if time.time() - f.stat().st_mtime > 86400:
                f.unlink(missing_ok=True)


class S3:
    def __init__(self):
        import boto3
        kwargs = {"region_name": config.S3_REGION}
        if config.S3_ENDPOINT:
            kwargs["endpoint_url"] = config.S3_ENDPOINT
        if config.S3_ACCESS_KEY and config.S3_SECRET_KEY:
            kwargs["aws_access_key_id"] = config.S3_ACCESS_KEY
            kwargs["aws_secret_access_key"] = config.S3_SECRET_KEY
        self.c = boto3.client("s3", **kwargs)
        self.b = config.S3_BUCKET

    def put(self, data: bytes) -> str:
        key = f"tmp/{secrets.token_hex(16)}.pdf"
        self.c.put_object(Bucket=self.b, Key=key, Body=data, ContentType="application/pdf")
        return key

    def get(self, key) -> bytes:
        return self.c.get_object(Bucket=self.b, Key=key)["Body"].read()

    def delete(self, key):
        self.c.delete_object(Bucket=self.b, Key=key)

    def sweep(self):
        pass  # the bucket lifecycle rule (expire tmp/ after 1 day) is the backup


class Postgres:
    """Stores temporary PDF bytes in PostgreSQL BYTEA (no external bucket required)."""

    def put(self, data: bytes) -> str:
        key = f"tmp/{secrets.token_hex(16)}.pdf"
        with SessionLocal() as db:
            db.add(StoredFile(key=key, data=data))
            db.commit()
        return key

    def get(self, key: str) -> bytes:
        with SessionLocal() as db:
            row = db.get(StoredFile, key)
            if not row:
                raise FileNotFoundError(key)
            return bytes(row.data)

    def delete(self, key: str):
        with SessionLocal() as db:
            db.execute(sa_delete(StoredFile).where(StoredFile.key == key))
            db.commit()

    def sweep(self):
        cutoff = now() - timedelta(days=1)
        active_keys = select(Order.file_key).where(Order.file_key.is_not(None))
        with SessionLocal() as db:
            db.execute(sa_delete(StoredFile).where(StoredFile.created_at < cutoff, ~StoredFile.key.in_(active_keys)))
            db.commit()


_STORES = {"local": Local, "s3": S3, "db": Postgres, "postgres": Postgres}
if config.STORAGE not in _STORES:
    raise RuntimeError(f"Unknown STORAGE backend: {config.STORAGE}")
store = _STORES[config.STORAGE]()
