"""Temporary file storage. Local folder for development, S3/R2 for production."""
import secrets
import time

from .. import config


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
        self.c = boto3.client("s3", endpoint_url=config.S3_ENDPOINT, region_name=config.S3_REGION,
                              aws_access_key_id=config.S3_ACCESS_KEY, aws_secret_access_key=config.S3_SECRET_KEY)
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


store = S3() if config.STORAGE == "s3" else Local()
