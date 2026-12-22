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


def _origin_of(url: str) -> str:
    parts = urlsplit(url.strip())
    return f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else ""


APP_ENV = env("APP_ENV", "dev")  # dev | production
_base_url = env("BASE_URL", "").strip()
_render_url = env("RENDER_EXTERNAL_URL", "").strip()
if _render_url and _base_url and urlsplit(_base_url).hostname in {"localhost", "127.0.0.1", "::1"}:
    _base_url = ""
BASE_URL = (_base_url or _render_url or "http://localhost:8000").rstrip("/")
_frontend_url = env("FRONTEND_URL", "").strip()
FRONTEND_URL = (_frontend_url or BASE_URL).rstrip("/")

_raw_cors = env("CORS_ORIGINS", "").strip()
if _raw_cors:
    ALLOWED_ORIGINS = list(dict.fromkeys(o for item in _raw_cors.split(",") if (o := _origin_of(item))))
else:
    _fe_origin = _origin_of(FRONTEND_URL)
    _be_origin = _origin_of(BASE_URL)
    ALLOWED_ORIGINS = [_fe_origin] if _fe_origin and _fe_origin != _be_origin else []

CROSS_ORIGIN_FRONTEND = bool(ALLOWED_ORIGINS)
COOKIE_DOMAIN = env("COOKIE_DOMAIN", "").strip() or None
_default_samesite = (
    "none"
    if (CROSS_ORIGIN_FRONTEND and _origin_of(FRONTEND_URL).startswith("https://") and _origin_of(BASE_URL).startswith("https://"))
    else "lax"
)
COOKIE_SAMESITE = env("COOKIE_SAMESITE", _default_samesite).strip().lower()
COOKIE_SECURE = (APP_ENV == "production") or (COOKIE_SAMESITE == "none")
SERVE_FRONTEND = env("SERVE_FRONTEND", "auto").strip().lower()  # auto | true | false
DATABASE_URL = _normalize_db_url(env("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/printsaas"))
SECRET_KEY = env("SECRET_KEY", "dev-only-change-me")

STORAGE = env("STORAGE", "local")  # local | s3
LOCAL_STORAGE_DIR = Path(env("LOCAL_STORAGE_DIR", str(ROOT / "storage")))
S3_ENDPOINT = env("S3_ENDPOINT") or None
S3_BUCKET = env("S3_BUCKET", "")
S3_ACCESS_KEY = env("S3_ACCESS_KEY", "")
S3_SECRET_KEY = env("S3_SECRET_KEY", "")
S3_REGION = env("S3_REGION") or env("AWS_REGION") or "auto"

# Payment providers:
# PAYMENT_PROVIDER = cashfree | razorpay | both  (default: cashfree)
# PAYMENTS_MODE    = fake | keys | oauth
#   fake  = simulated payment (local/dev testing)
#   keys  = single platform keys for all shops
#   oauth = per-shop connected account (Cashfree Easy Split / Shop Keys / Partner OAuth, or Razorpay OAuth)
PAYMENT_PROVIDER = env("PAYMENT_PROVIDER", "cashfree").strip().lower()
PAYMENTS_MODE = env("PAYMENTS_MODE", "fake").strip().lower()

# Cashfree settings
CF_ENV = env("CF_ENV", "production" if APP_ENV == "production" else "sandbox").strip().lower()
CF_MODE = env("CF_MODE", "easy_split").strip().lower()  # easy_split | shop_keys | keys | partner_oauth | partner_merchant
CF_API_VERSION = env("CF_API_VERSION", "2025-01-01").strip()
CF_CLIENT_ID = env("CF_CLIENT_ID", "").strip()
CF_CLIENT_SECRET = env("CF_CLIENT_SECRET", "").strip()
CF_WEBHOOK_SECRET = env("CF_WEBHOOK_SECRET", "").strip() or CF_CLIENT_SECRET
CF_PARTNER_API_KEY = env("CF_PARTNER_API_KEY", "").strip()
CF_PARTNER_CLIENT_ID = env("CF_PARTNER_CLIENT_ID", "").strip()
CF_PARTNER_CLIENT_SECRET = env("CF_PARTNER_CLIENT_SECRET", "").strip()
CF_PARTNER_OAUTH_API_VERSION = env("CF_PARTNER_OAUTH_API_VERSION", "2023-01-01").strip()
CF_PLATFORM_FEE_PCT = float(env("CF_PLATFORM_FEE_PCT", "0") or "0")
CF_DEFAULT_CUSTOMER_PHONE = env("CF_DEFAULT_CUSTOMER_PHONE", "9999999999").strip()

# Platform owner's Cashfree account for shop owner subscription payments
PLATFORM_CF_CLIENT_ID = env("PLATFORM_CF_CLIENT_ID", "").strip() or CF_CLIENT_ID
PLATFORM_CF_CLIENT_SECRET = env("PLATFORM_CF_CLIENT_SECRET", "").strip() or CF_CLIENT_SECRET
PLATFORM_CF_WEBHOOK_SECRET = env("PLATFORM_CF_WEBHOOK_SECRET", "").strip() or env("CF_WEBHOOK_SECRET", "").strip() or PLATFORM_CF_CLIENT_SECRET

# Razorpay settings
RZP_KEY_ID = env("RZP_KEY_ID", "").strip()
RZP_KEY_SECRET = env("RZP_KEY_SECRET", "").strip()
RZP_WEBHOOK_SECRET = env("RZP_WEBHOOK_SECRET", "").strip()
RZP_CLIENT_ID = env("RZP_CLIENT_ID", "").strip()
RZP_CLIENT_SECRET = env("RZP_CLIENT_SECRET", "").strip()
RZP_OAUTH_MODE = env("RZP_OAUTH_MODE", "live").strip()
# Platform owner's Razorpay account for shop owner subscription payments
PLATFORM_RZP_KEY_ID = env("PLATFORM_RZP_KEY_ID", "").strip() or RZP_KEY_ID
PLATFORM_RZP_KEY_SECRET = env("PLATFORM_RZP_KEY_SECRET", "").strip() or RZP_KEY_SECRET
PLATFORM_RZP_WEBHOOK_SECRET = env("PLATFORM_RZP_WEBHOOK_SECRET", "").strip() or RZP_WEBHOOK_SECRET
FILE_TTL_MIN = int(env("FILE_TTL_MIN", "30"))
CLEANUP_EVERY_SEC = int(env("CLEANUP_EVERY_SEC", "300"))
STUCK_PRINT_MIN = 5
AGENT_OFFLINE_SEC = 60
MAX_FILE_MB = 20
MAX_PAGES = 500


def absolute_url(path: str) -> str:
    return f"{BASE_URL}/{path.lstrip('/')}"


def frontend_url(path: str) -> str:
    return f"{FRONTEND_URL}/{path.lstrip('/')}"


def _cashfree_orders_configured() -> bool:
    if CF_MODE in ("keys", "easy_split"):
        return bool(CF_CLIENT_ID and CF_CLIENT_SECRET)
    if CF_MODE == "partner_oauth":
        return bool(CF_PARTNER_API_KEY and CF_PARTNER_CLIENT_ID and CF_PARTNER_CLIENT_SECRET)
    if CF_MODE == "partner_merchant":
        return bool(CF_PARTNER_API_KEY)
    if CF_MODE == "shop_keys":
        return True
    return False


def _razorpay_orders_configured() -> bool:
    if PAYMENTS_MODE == "oauth":
        return bool(RZP_WEBHOOK_SECRET and RZP_CLIENT_ID and RZP_CLIENT_SECRET)
    if PAYMENTS_MODE == "keys":
        return bool(RZP_KEY_ID and RZP_KEY_SECRET)
    return True


def check():
    if PAYMENT_PROVIDER not in ("cashfree", "razorpay", "both"):
        raise RuntimeError("PAYMENT_PROVIDER must be cashfree, razorpay, or both")
    if CF_ENV not in ("sandbox", "production"):
        raise RuntimeError("CF_ENV must be sandbox or production")
    if CF_MODE not in ("easy_split", "shop_keys", "keys", "partner_oauth", "partner_merchant"):
        raise RuntimeError("CF_MODE must be easy_split, shop_keys, keys, partner_oauth, or partner_merchant")
    if COOKIE_SAMESITE not in ("lax", "strict", "none"):
        raise RuntimeError("COOKIE_SAMESITE must be lax, strict, or none")
    if APP_ENV != "production":
        return
    problems = []
    if SECRET_KEY == "dev-only-change-me" or len(SECRET_KEY) < 32:
        problems.append("SECRET_KEY must be a random value of 32+ characters")
    if PAYMENTS_MODE == "fake":
        problems.append("PAYMENTS_MODE cannot be fake in production")
    if PAYMENT_PROVIDER == "razorpay" and PAYMENTS_MODE != "oauth":
        problems.append("PAYMENTS_MODE must be oauth in production when PAYMENT_PROVIDER=razorpay")
    if not BASE_URL.startswith("https://"):
        problems.append("BASE_URL must be https://")
    if not FRONTEND_URL.startswith("https://"):
        problems.append("FRONTEND_URL must be https://")

    cf_sub_ok = bool(PLATFORM_CF_CLIENT_ID and PLATFORM_CF_CLIENT_SECRET)
    rzp_sub_ok = bool(PLATFORM_RZP_KEY_ID and PLATFORM_RZP_KEY_SECRET)

    if PAYMENT_PROVIDER == "cashfree":
        if not _cashfree_orders_configured():
            problems.append("Cashfree credentials are required for CF_MODE=" + CF_MODE)
        if not cf_sub_ok:
            problems.append("Cashfree API keys (CF_CLIENT_ID and CF_CLIENT_SECRET) are required for shop subscriptions")
    elif PAYMENT_PROVIDER == "razorpay":
        if not _razorpay_orders_configured():
            problems.append("Razorpay OAuth credentials and webhook secret are required")
        if not rzp_sub_ok:
            problems.append("Razorpay API keys (RZP_KEY_ID and RZP_KEY_SECRET) are required for shop subscriptions")
    else:  # both
        if not (_cashfree_orders_configured() or _razorpay_orders_configured()):
            problems.append("Configure at least one payment provider (Cashfree or Razorpay) for orders")
        if not (cf_sub_ok or rzp_sub_ok):
            problems.append("Configure Cashfree or Razorpay keys for shop subscriptions")

    if STORAGE == "s3" and not S3_BUCKET:
        problems.append("S3_BUCKET is required when STORAGE=s3")
    if problems:
        raise RuntimeError("Refusing to start in production:\n- " + "\n- ".join(problems))


if PAYMENTS_MODE == "keys" and PAYMENT_PROVIDER == "razorpay" and RZP_KEY_ID and not RZP_KEY_ID.startswith("rzp_test_"):
    raise RuntimeError("PAYMENTS_MODE=keys only accepts rzp_test_ keys")
