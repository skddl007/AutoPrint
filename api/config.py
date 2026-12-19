"""All settings come from environment variables (see .env.example)."""
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv():
    f = ROOT / ".env"
    if not f.exists():
        return
    for line in f.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())


def _normalize_db_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


_load_dotenv()
env = os.environ.get

APP_ENV = env("APP_ENV", "dev")  # dev | production
_base_url = env("BASE_URL", "").strip()
_render_url = env("RENDER_EXTERNAL_URL", "").strip()
if _render_url and _base_url and urlsplit(_base_url).hostname in {"localhost", "127.0.0.1", "::1"}:
    _base_url = ""
BASE_URL = (_base_url or _render_url or "http://localhost:8000").rstrip("/")
DATABASE_URL = _normalize_db_url(env("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/printsaas"))
SECRET_KEY = env("SECRET_KEY", "dev-only-change-me")

STORAGE = env("STORAGE", "local")  # local | s3
LOCAL_STORAGE_DIR = Path(env("LOCAL_STORAGE_DIR", str(ROOT / "storage")))
S3_ENDPOINT = env("S3_ENDPOINT") or None
S3_BUCKET = env("S3_BUCKET", "")
S3_ACCESS_KEY = env("S3_ACCESS_KEY", "")
S3_SECRET_KEY = env("S3_SECRET_KEY", "")
S3_REGION = env("S3_REGION") or env("AWS_REGION") or "auto"

# fake  = no Razorpay, a simulated payment (local development only)
# keys  = one Razorpay TEST account for all shops (Phase 6 testing)
# oauth = each shop connects its own Razorpay account (production)
PAYMENTS_MODE = env("PAYMENTS_MODE", "fake")
RZP_KEY_ID = env("RZP_KEY_ID", "")
RZP_KEY_SECRET = env("RZP_KEY_SECRET", "")
RZP_WEBHOOK_SECRET = env("RZP_WEBHOOK_SECRET", "")
RZP_CLIENT_ID = env("RZP_CLIENT_ID", "")
RZP_CLIENT_SECRET = env("RZP_CLIENT_SECRET", "")
RZP_OAUTH_MODE = env("RZP_OAUTH_MODE", "live")
# Platform owner's Razorpay account for shop owner subscription payments
PLATFORM_RZP_KEY_ID = env("PLATFORM_RZP_KEY_ID", "") or RZP_KEY_ID
PLATFORM_RZP_KEY_SECRET = env("PLATFORM_RZP_KEY_SECRET", "") or RZP_KEY_SECRET
PLATFORM_RZP_WEBHOOK_SECRET = env("PLATFORM_RZP_WEBHOOK_SECRET", "") or RZP_WEBHOOK_SECRET
FILE_TTL_MIN = int(env("FILE_TTL_MIN", "30"))
CLEANUP_EVERY_SEC = int(env("CLEANUP_EVERY_SEC", "300"))
STUCK_PRINT_MIN = 5
AGENT_OFFLINE_SEC = 60
MAX_FILE_MB = 20
MAX_PAGES = 500


def absolute_url(path: str) -> str:
    return f"{BASE_URL}/{path.lstrip('/')}"


def check():
    if APP_ENV != "production":
        return
    problems = []
    if SECRET_KEY == "dev-only-change-me" or len(SECRET_KEY) < 32:
        problems.append("SECRET_KEY must be a random value of 32+ characters")
    if PAYMENTS_MODE != "oauth":
        problems.append("PAYMENTS_MODE must be oauth in production")
    if not BASE_URL.startswith("https://"):
        problems.append("BASE_URL must be https://")
    if not (RZP_WEBHOOK_SECRET and RZP_CLIENT_ID and RZP_CLIENT_SECRET):
        problems.append("Razorpay OAuth credentials and webhook secret are required")
    if not (PLATFORM_RZP_KEY_ID and PLATFORM_RZP_KEY_SECRET):
        problems.append("Razorpay API keys (RZP_KEY_ID and RZP_KEY_SECRET) are required for shop subscriptions")
    if STORAGE == "s3" and not S3_BUCKET:
        problems.append("S3_BUCKET is required when STORAGE=s3")
    if problems:
        raise RuntimeError("Refusing to start in production:\n- " + "\n- ".join(problems))


if PAYMENTS_MODE == "keys" and RZP_KEY_ID and not RZP_KEY_ID.startswith("rzp_test_"):
    raise RuntimeError("PAYMENTS_MODE=keys only accepts rzp_test_ keys")
