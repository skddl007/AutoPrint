# ScantoAutoPrint (QR Print SaaS) — Complete Project Documentation

**ScantoAutoPrint** (codebase/infrastructure name: **QR Print SaaS**) is a multi-tenant self-service QR printing SaaS built for walk-in print counters in India — specifically **eMitra Kendras**, **Jan Seva Kendra / CSC Digital Seva centers**, **Xerox shops**, and **cybercafes**.

Customers scan a shop's QR code on their phone, upload a PDF or image (JPG/PNG), choose Black & White or Colour and number of copies, pay online (Cashfree / Razorpay) or choose cash at the counter, and track the print status live. A lightweight Windows Print Agent running on the shop PC polls the backend and silently prints paid/approved jobs onto the shop's configured Windows printers without WhatsApp transfers or USB pendrives.

---

## 1. High-Level Architecture

The system is composed of three main components:

1. **Frontend (`frontend/`)**: React 18 + TypeScript + Vite 6 + Tailwind CSS SPA.
   - Deployed either independently on **Vercel** (`frontend/vercel.json` + `VITE_API_BASE_URL`) or built into `frontend/dist/` and served directly by FastAPI (`SERVE_FRONTEND=auto|true`).
2. **Backend API (`api/`)**: FastAPI + Uvicorn (single worker `--workers 1`) + SQLAlchemy 2 + Alembic + PostgreSQL.
   - Handles customer uploads, PDF normalization/page counting, dual payment gateway integration (Cashfree & Razorpay), shop owner & platform admin APIs, Windows agent polling/job claiming, webhook verification, and background file cleanup.
3. **Windows Print Agent (`agent/`)**: Python desktop tray app (`pystray` + `tkinter` + `pywin32` + `keyring`) bundled with `SumatraPDF.exe` via PyInstaller and packaged with Inno Setup (`PrintAgentSetup.exe`) / `agent.zip`.
   - Polls the backend every 3 seconds, downloads claimed PDFs, prints silently via SumatraPDF, sends heartbeats every 20 seconds, and auto-deletes local job files after 30 minutes.

```text
+-------------------+       HTTPS / REST        +---------------------------+
| Customer Phone    | ------------------------> | FastAPI Backend (api/)    |
| (Scan Shop QR)    |   Upload PDF/Image + Pay  | - Single worker (--workers 1)
+-------------------+                           | - In-memory rate limiter  |
                                                | - Background cleanup loop |
+-------------------+       HTTPS / Cookie      +-------------+-------------+
| Shop Owner /      | ------------------------>               |
| Platform Admin UI |   Dashboard & Setup                     |
| (frontend/)       |                                         v
+-------------------+                           +-------------+-------------+
                                                | PostgreSQL 16 (RDS/Local) |
+-------------------+   Poll every 3s (Bearer)  | + Storage (Local / S3 /   |
| Windows Print     | <-----------------------> |   PostgreSQL BYTEA)       |
| Agent (agent/)    |   Claim & Download PDF    +-------------+-------------+
| + SumatraPDF.exe  |                                         ^
+--------+----------+                                         | Webhooks
         |                                      +-------------+-------------+
         v                                      | Cashfree PG / Razorpay    |
  Windows Printers (B&W / Colour)               +---------------------------+
```

---

## 2. Repository Structure

```text
printer/
├── api/                        # FastAPI backend & Alembic migrations
│   ├── main.py                 # App entrypoint, CORS, CSRF same_origin middleware, SPA serving
│   ├── config.py               # Environment config loader & production validation (config.check())
│   ├── db.py                   # SQLAlchemy engine & SessionLocal (pool_size=5, max_overflow=5)
│   ├── security.py             # scrypt passwords, Fernet sessions/encryption, HMAC tokens, rate limiter
│   ├── manage.py               # CLI: create-admin / ensure-admin
│   ├── requirements.txt        # Backend Python dependencies
│   ├── models/__init__.py      # 10 SQLAlchemy ORM models
│   ├── migrations/             # Alembic env & revisions 0001 through 0007
│   ├── routers/
│   │   ├── public.py           # Customer shop lookup, order upload, pay, verify, track
│   │   ├── admin.py            # Shop owner auth, orders, actions, pricing, QR, payments, subscriptions
│   │   ├── agent.py            # Agent pairing, heartbeat, job claim, file fetch, status update
│   │   ├── platform.py         # Superadmin shop management + self-serve /setup/register & /setup/accept
│   │   └── webhooks.py         # Cashfree & Razorpay webhooks (shop orders & platform subscriptions)
│   └── services/
│       ├── orders.py           # Order state transitions, agent online check, shop availability
│       ├── payments.py         # Cashfree & Razorpay order creation, OAuth, Easy Split, verify, refunds
│       ├── subscriptions.py    # 10-print free trial, paid plans, promo codes, subscription checkout
│       ├── pdf.py              # Magic-byte validation, PDF page count, image-to-A4-PDF normalization
│       ├── storage.py          # Storage backends: Local, S3/R2, Postgres BYTEA (stored_files)
│       └── cleanup.py          # Background loop: marks stuck PRINTING jobs, deletes expired files
├── frontend/                   # React + TypeScript + Vite SPA
│   ├── index.html              # SEO metadata, JSON-LD schema, dark theme root
│   ├── package.json            # Dependencies & npm scripts
│   ├── vite.config.ts          # Dev proxy to http://127.0.0.1:8000 preserving Origin/Host
│   ├── vercel.json             # Vercel SPA rewrites & security/cache headers
│   ├── .env.example            # VITE_API_BASE_URL template
│   ├── public/                 # robots.txt, sitemap.xml, images/, videos/autoprint-demo.mp4
│   └── src/
│       ├── App.tsx             # React Router routes & lazy-loaded pages
│       ├── lib/api.ts          # Typed fetch client + Cashfree/Razorpay/Fake checkout launcher
│       ├── lib/utils.ts        # INR formatting & helpers
│       ├── components/         # Layouts (Public/Admin/Platform), UI primitives, Aceternity effects, SEO
│       └── pages/              # Marketing pages, CustomerShopPage, TrackOrderPage, ShopSetupPage,
│                               # admin/* (Owner dashboard), platform/* (Superadmin portal)
├── agent/                      # Windows Print Agent
│   ├── main.py                 # Polling loop, pairing, heartbeat, silent print execution
│   ├── config.py               # DEFAULT_SERVER, Windows Credential Manager (keyring), FAKE mode
│   ├── printer.py              # win32print printer enumeration, SumatraPDF CLI printing, test PDF gen
│   ├── tray.py                 # Tkinter setup window & pystray system tray icon (green/red status)
│   ├── cleanup.py              # Deletes local temp PDFs older than 30 minutes
│   ├── requirements.txt        # Agent Python dependencies
│   ├── build.bat               # PyInstaller build script (bundles vendor/SumatraPDF.exe)
│   ├── QRPrintAgent.spec       # PyInstaller spec
│   ├── installer.iss           # Inno Setup installer script (PrintAgentSetup.exe + startup shortcut)
│   └── vendor/                 # SumatraPDF.exe & settings
├── aws/                        # AWS Infrastructure-as-Code & deployment automation
│   ├── cloudformation.yaml     # VPC, RDS PostgreSQL 16, S3, Secrets Manager, IAM, ECS Express Mode
│   ├── deploy.ps1              # Windows PowerShell build, ECR push, & CloudFormation deploy script
│   ├── deploy.sh               # Bash equivalent of deploy.ps1
│   ├── deploy.env.example      # Template for aws/deploy.env
│   └── README.md               # AWS deployment guide
├── docker/
│   └── entrypoint.sh           # Waits for DB, runs alembic upgrade + ensure-admin, starts uvicorn
├── .github/workflows/
│   ├── deploy-aws.yml          # GitHub Actions OIDC deploy to ECR + ECS Express Mode
│   └── keep-awake.yml          # Cron ping for Render free tier (9 AM – 7 PM IST)
├── Dockerfile                  # Multi-stage build: `backend` (API only) & `fullstack` (+ frontend/dist)
├── docker-compose.yml          # Local PostgreSQL 16 + fullstack app container
├── render.yaml                 # Render Blueprint configuration
├── start.py                    # Zero-Docker local bootstrapper (venv, .env, DB create, alembic, uvicorn)
├── alembic.ini                 # Alembic config pointing to api/migrations
├── requirements.txt            # Delegates to api/requirements.txt
└── README.md                   # Quick-start guide
```

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Python 3.11 (`3.11.11`), FastAPI, Uvicorn (`uvicorn[standard]`), Pydantic, SQLAlchemy 2, Alembic, `psycopg[binary]` (v3), `httpx`, `boto3`, `cryptography` (Fernet + `scrypt`), `pypdf`, `img2pdf`, `Pillow`, `qrcode[pil]`, `python-multipart` |
| **Database** | PostgreSQL 16 |
| **Frontend** | React 18.3, TypeScript 5.6, Vite 6, React Router DOM 6.28, Tailwind CSS 3.4, `motion` 11.15, `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `lucide-react`, `clsx`, `tailwind-merge` |
| **Windows Agent** | Python, `requests`, `keyring` (Windows Credential Manager), `pystray`, `Pillow`, `pywin32`, `tkinter`, `SumatraPDF.exe`, PyInstaller, Inno Setup |
| **Cloud & CI/CD** | AWS ECS Express Mode (`AWS::ECS::ExpressGatewayService` on Fargate), Amazon ECR, Amazon RDS PostgreSQL 16, Amazon S3, AWS Secrets Manager, Vercel (Frontend), Render (alt host), Docker, GitHub Actions |

---

## 4. Database Schema & Migrations

Managed via Alembic in `api/migrations/versions/`:
- `0001_initial.py`: Creates initial SQLAlchemy metadata tables.
- `0002_remove_billing.py`: Drops legacy `referrals` and `subscriptions` tables and referral columns.
- `0003_order_file_name.py`: Adds `orders.file_name`.
- `0004_stored_files.py`: Adds `stored_files` table for PostgreSQL BYTEA storage.
- `0005_subscriptions.py`: Adds free-trial & subscription fields on `shops`, `orders.trial_counted`, and `shop_subscriptions` table.
- `0006_subscription_promo.py`: Adds `shop_subscriptions.promo_code`.
- `0007_cashfree_dual_payments.py`: Adds dual Cashfree + Razorpay fields across `orders`, `payments`, `shop_payment_accounts`, and `shop_subscriptions`.

### Tables (`api/models/__init__.py`)

1. **`shops`**
   - `id` (UUID PK), `slug` (unique 10-char hex), `name`, `address`, `status` (`onboarding` | `live` | `suspended`).
   - `bw_rate` (int paise, default `200` = ₹2), `color_rate` (int paise, default `1000` = ₹10), `auto_print_max_pages` (int, default `50`), `rates_set` (bool).
   - `free_prints_limit` (int, default `10`), `free_prints_used` (int, default `0`).
   - `subscription_plan` (`monthly` | `six_month` | `yearly` | null), `subscription_expires_at` (timestamptz), `created_at`.
2. **`users`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`, nullable for superadmin), `phone` (unique), `password_hash` (`salt$scrypt`), `role` (`owner` | `staff` | `superadmin`).
3. **`orders`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`), `status`, `mode` (`bw` | `color`), `copies` (1–100), `pages` (> 0), `rate` (paise), `amount` (paise = `pages * copies * rate`).
   - `file_name`, `file_key`, `file_delete_at`, `tracking_token_hash` (unique HMAC-SHA256).
   - `payment_provider`, `rzp_order_id` (unique), `cf_order_id` (unique), `cf_payment_session_id`, `paid` (bool), `trial_counted` (bool).
   - `claimed_at`, `created_at`.
   - Indexes: `(shop_id, status, created_at)` and partial index on `file_delete_at` where `file_key IS NOT NULL`.
4. **`payments`**
   - `id` (UUID PK), `order_id` (FK `orders.id`), `provider` (default `razorpay`), `rzp_payment_id` (unique), `provider_payment_id` (unique), `amount`, `status` (`captured` | `refunded`), `created_at`.
5. **`agents`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`), `token_hash` (unique), `printers` (JSONB `{bw, color}`), `test_printed` (bool), `last_seen_at`, `revoked_at`.
   - Partial unique index `uq_agents_one_active` on `shop_id` where `revoked_at IS NULL` (enforces 1 active agent per shop).
6. **`pairing_codes`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`), `code_hash` (indexed), `expires_at` (10 min), `used_at`, `revoked_at`, `created_at`.
7. **`shop_invites`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`), `owner_phone`, `token_hash` (unique), `expires_at` (72 hours), `used_at`, `revoked_at`.
8. **`shop_payment_accounts`**
   - `shop_id` (PK & FK `shops.id`), `provider` (`cashfree` | `razorpay`).
   - Razorpay fields: `rzp_account_id` (unique), `access_token_enc`, `refresh_token_enc`, `public_token`, `token_expires_at`, `status` (`not_connected` | `connected` | `revoked`), `connected_at`.
   - Cashfree fields: `cf_status`, `cf_mode`, `cf_vendor_id`, `cf_merchant_id`, `cf_client_id_enc`, `cf_client_secret_enc`, `cf_access_token_enc`, `cf_refresh_token_enc`, `cf_token_expires_at`, `cf_payout_summary`, `cf_connected_at`.
9. **`shop_subscriptions`**
   - `id` (UUID PK), `shop_id` (FK `shops.id`), `plan_id` (`monthly` | `six_month` | `yearly`), `amount`, `promo_code`, `status` (`pending` | `active` | `failed`), `provider`, `rzp_order_id`, `rzp_payment_id`, `cf_order_id`, `cf_payment_id`, `cf_payment_session_id`, `starts_at`, `ends_at`, `created_at`.
10. **`stored_files`**
    - `key` (PK string), `data` (`BYTEA`), `created_at` (used when `STORAGE=db` or `postgres`).

---

## 5. Core Business Logic & Workflows

### A. Document Upload & Normalization (`api/services/pdf.py`)
- Maximum file size: **20 MB** (`MAX_FILE_MB = 20`).
- Magic-byte inspection (does not trust file extension alone):
  - **PDF (`%PDF-`)**: Parsed with `pypdf.PdfReader`. Rejects encrypted/password-protected PDFs; enforces **1 to 500 pages** (`MAX_PAGES = 500`).
  - **PNG / JPEG**: Validated via Pillow, rejects images above 50,000,000 pixels, composites transparency onto white background, saves JPEG (quality 92), and wraps onto an auto-oriented **A4 PDF** (`210mm × 297mm`) using `img2pdf` (counts as 1 page).
- Storage backends (`api/services/storage.py`):
  - `local`: writes to `LOCAL_STORAGE_DIR/tmp/<hex>.pdf`.
  - `s3`: writes to `S3_BUCKET` under `tmp/<hex>.pdf` (compatible with AWS S3 and Cloudflare R2).
  - `db` / `postgres`: writes binary PDF into PostgreSQL `stored_files` table.

### B. Order Lifecycle & Print Routing (`api/services/orders.py`)
1. Customer uploads file via `POST /public/shops/{slug}/orders` -> creates `Order` in `PENDING_PAYMENT` and returns a secret `token` (stored in URL hash `#<token>` and `X-Tracking-Token` header).
2. Customer pays (`POST /public/orders/pay`):
   - **Cash**: Moves order to `NEEDS_APPROVAL` (owner must click Approve after collecting cash).
   - **Online**: Requires minimum **₹1** (`amount >= 100` paise), connected shop payment account, and an **online print agent** (heartbeat within last `60` seconds with configured printer).
3. On online payment verification (`/public/orders/verify` or payment webhook):
   - Marks `order.paid = True`, consumes 1 free-trial print if shop has no active subscription.
   - If `pages * copies > shop.auto_print_max_pages` (default `50`), moves to `NEEDS_APPROVAL` for owner review.
   - Otherwise moves directly to `QUEUED`.
4. **Agent Execution**:
   - Agent polls `POST /agent/jobs/claim` every 3s -> atomically claims oldest `QUEUED` order (`FOR UPDATE SKIP LOCKED`) and sets status to `PRINTING` + `claimed_at`.
   - Agent downloads PDF via `GET /agent/jobs/{id}/file`, prints silently via `SumatraPDF.exe -print-to <printer> -print-settings "<copies>x,<color|monochrome>,paper=A4,fit" -silent`, and reports `SENT_TO_PRINTER` (or `NEEDS_REVIEW` on failure).
5. **Owner Actions** (`POST /admin/orders/{id}/{action}`):
   - `approve`: `NEEDS_APPROVAL` -> `QUEUED`
   - `reprint`: `NEEDS_REVIEW` | `SENT_TO_PRINTER` | `COLLECTED` -> `QUEUED`
   - `ready`: `NEEDS_REVIEW` -> `SENT_TO_PRINTER`
   - `collected`: `SENT_TO_PRINTER` -> `COLLECTED`
   - `cancel`: `NEEDS_APPROVAL` | `NEEDS_REVIEW` (unpaid only) -> `CANCELLED`
   - `refund`: `NEEDS_APPROVAL` | `NEEDS_REVIEW` | `SENT_TO_PRINTER` | `QUEUED` (owner role only, issues gateway refund) -> `REFUNDED`

### C. File Privacy & Background Cleanup (`api/services/cleanup.py`)
- Every order state transition (`svc.move`) sets `file_delete_at = now() + 30 minutes` (`FILE_TTL_MIN = 30`).
- Every `CLEANUP_EVERY_SEC` (default `300`s = 5 min), the background task:
  - Moves `PRINTING` orders older than `STUCK_PRINT_MIN` (`5` min) to `NEEDS_REVIEW`.
  - Deletes files from storage whose `file_delete_at <= now()` (excluding `PRINTING` orders), sets `file_key = None`, and transitions `PENDING_PAYMENT` -> `EXPIRED` or `QUEUED`/`NEEDS_APPROVAL` -> `NEEDS_REVIEW` (if paid) / `EXPIRED` (if unpaid).
  - Runs `store.sweep()` to purge orphaned files older than 24 hours.
- The Windows agent independently sweeps `%LOCALAPPDATA%\QRPrintAgent\jobs\*.pdf` 30 minutes after printing.

### D. Shop Free Trial & Subscription Billing (`api/services/subscriptions.py`)
- Every new shop gets **10 free prints** (`free_prints_limit = 10`).
- Self-registered shops (`/setup/register`) start directly in `live` status; admin-created shops (`/platform/shops`) start in `onboarding` and require checklist completion (owner password + pricing + test print) or subscription activation to go `live`.
- Once the 10 trial prints are exhausted (`free_prints_used >= free_prints_limit`) and no active subscription exists, `can_accept_prints` becomes `false` and new customer uploads/prints are paused until the owner subscribes.
- **Subscription Plans**:
  - `monthly`: **₹99** (`9900` paise) — 30 days
  - `six_month`: **₹549** (`54900` paise) — 180 days (Save ₹45)
  - `yearly`: **₹999** (`99900` paise) — 365 days (Save ₹189)
- **Promo Codes**: `YEAR200` gives **₹200 off** (`20000` paise) on the `yearly` plan.
- Subscriptions stack/extend from `max(now(), current subscription_expires_at)`.

### E. Dual Payment Gateways (`api/services/payments.py`)
Controlled by `PAYMENT_PROVIDER` (`cashfree` | `razorpay` | `both`) and `PAYMENTS_MODE` (`fake` | `keys` | `oauth`):
- **Cashfree** (default `PAYMENT_PROVIDER=cashfree`):
  - `CF_ENV`: `sandbox` or `production`.
  - `CF_MODE` options:
    - `easy_split` *(default)*: Registers shop as a Cashfree Easy Split vendor using UPI VPA or Bank Account + IFSC (optional PAN), routing split settlements (`100 - CF_PLATFORM_FEE_PCT`) to the shop.
    - `shop_keys`: Shop owner enters their own Cashfree App ID & Secret Key (validated against Cashfree PG and stored Fernet-encrypted).
    - `keys`: Uses platform's `CF_CLIENT_ID` / `CF_CLIENT_SECRET` directly.
    - `partner_oauth`: Cashfree Partner OAuth flow with automatic refresh token rotation.
    - `partner_merchant`: Cashfree Partner API Key + shop's Merchant ID.
- **Razorpay**:
  - `oauth`: Technology Partner OAuth (`/admin/payments/connect` -> `/admin/payments/callback`) with row-locked single-use refresh token rotation.
  - `keys`: Platform test keys (`rzp_test_*` enforced in dev).
- **Platform Subscriptions**: Paid directly to the platform owner's account via `PLATFORM_CF_*` or `PLATFORM_RZP_*` (falling back to `CF_*` / `RZP_*`).

---

## 6. Security Design (`api/security.py`, `api/main.py`)

- **Password Hashing**: `hashlib.scrypt` (`n=2^14, r=8, p=1`) with 16-byte random salt, verified with `hmac.compare_digest`.
- **Sessions**: Fernet-encrypted cookie `session` containing `<user_id>:<16-char password stamp>`, 7-day TTL, `HttpOnly`, configurable `COOKIE_SAMESITE` (`lax` default, auto `none` for cross-origin HTTPS), `COOKIE_SECURE`, and `COOKIE_DOMAIN`. Changing password invalidates existing sessions via the stamp.
- **CSRF Protection**: `same_origin` middleware rejects non-GET/HEAD/OPTIONS requests when the `Origin` header does not match `Host` or `ALLOWED_ORIGINS`.
- **Token Security**: Order tracking tokens, agent bearer tokens, 8-digit pairing codes, and shop setup invite tokens are hashed with keyed `HMAC-SHA256(SECRET_KEY, token)` before DB storage.
- **Encryption at Rest**: OAuth tokens and shop Cashfree API keys are encrypted with Fernet derived from `SHA-256(SECRET_KEY)`.
- **Webhook Verification**:
  - Razorpay: HMAC-SHA256 hex signature in `x-razorpay-signature`.
  - Cashfree: Base64 HMAC-SHA256 over `x-webhook-timestamp + raw_body` in `x-webhook-signature`.
- **Rate Limiting** (in-memory per IP; requires `--workers 1`):
  - `/admin/login`: 10 req / 300s
  - `/public/shops/{slug}/orders`: 20 req / 600s
  - `/agent/pair`: 10 req / 600s
  - `/setup/register`: 10 req / 600s
  - `/setup/accept`: 15 req / 600s
- **Windows Agent Token**: Stored in Windows Credential Manager via `keyring` under service `"QRPrintAgent"`.

---

## 7. API Endpoints Reference

| Group | Method & Path | Auth | Description |
|---|---|---|---|
| **Utility** | `GET /health` | None | Health check (`{"ok": true}`) |
| | `GET /s/{slug}` | None | 302 redirect to `<FRONTEND_URL>/shop.html?slug=<slug>` |
| | `GET /download/agent.zip` | None | Downloads bundled Windows Print Agent ZIP |
| **Public** | `GET /public/shops/{slug}` | None | Shop info, rates, availability, payment provider |
| | `POST /public/shops/{slug}/orders` | Rate limit | Upload PDF/image, returns `{token, pages, amount}` |
| | `POST /public/orders/pay` | `X-Tracking-Token` | Start cash or online checkout session |
| | `POST /public/orders/verify` | `X-Tracking-Token` | Verify Cashfree/Razorpay payment & queue job |
| | `POST /public/orders/fake-pay` | `X-Tracking-Token` | Simulate payment in dev `fake` mode |
| | `GET /public/orders/track` | `X-Tracking-Token` | Poll order status & summary |
| **Setup** | `POST /setup/register` | Rate limit | Self-serve shop owner signup (starts `live` with 10 free prints) |
| | `POST /setup/accept` | Rate limit | Accept 72-hr invite token / reset owner password |
| **Admin** | `POST /admin/login`, `/admin/logout` | Cookie | Login (`owner`/`staff`/`superadmin`) & logout |
| | `GET /admin/setup-status` | Shop user | Full shop, payment, agent, and subscription status |
| | `GET /admin/orders` | Shop user | Latest 100 orders for shop |
| | `GET /admin/orders/{id}/file` | Shop user | Inline PDF preview (410 if expired) |
| | `POST /admin/orders/{id}/{action}` | Shop user / Owner | `approve`, `reprint`, `ready`, `collected`, `cancel`, `refund` (owner only) |
| | `PUT /admin/pricing` | Owner | Update `bw_rate`, `color_rate`, `auto_print_max_pages` |
| | `GET /admin/qr` | Shop user | Shop QR PNG image |
| | `POST /admin/agents/pairing-code` | Owner | Generate 8-digit pairing code (10 min TTL, max 5/hr) |
| | `GET /admin/payments/connect` | Owner | Start OAuth / keys connection redirect |
| | `GET /admin/payments/callback` | Owner | Razorpay OAuth callback |
| | `GET /admin/payments/cashfree/callback` | Owner | Cashfree Partner OAuth callback |
| | `POST /admin/payments/cashfree/connect` | Owner | Connect Cashfree (`easy_split`, `shop_keys`, `keys`, `partner_merchant`) |
| | `POST /admin/payments/provider` | Owner | Switch active provider (`cashfree` / `razorpay`) |
| | `DELETE /admin/payments` | Owner | Disconnect payment provider(s) |
| | `GET /admin/subscription` | Shop user | Plans, trial/subscription status, history |
| | `POST /admin/subscription/promo` | Shop user | Validate promo code |
| | `POST /admin/subscription/order` | Owner | Create subscription checkout order |
| | `POST /admin/subscription/verify` | Owner | Verify & activate subscription |
| | `POST /admin/subscription/fake-pay` | Owner | Dev fake subscription payment |
| **Agent** | `POST /agent/pair` | Rate limit | Exchange 8-digit code for bearer token (revokes old agent) |
| | `POST /agent/heartbeat` | Agent Bearer | Report `{bw, color}` printers & `test_printed` |
| | `POST /agent/jobs/claim` | Agent Bearer | Claim oldest `QUEUED` order (204 if empty) |
| | `GET /agent/jobs/{id}/file` | Agent Bearer | Download claimed job PDF |
| | `POST /agent/jobs/{id}/status` | Agent Bearer | Report `SENT_TO_PRINTER` or `NEEDS_REVIEW` |
| **Platform** | `POST /platform/shops`, `GET /platform/shops` | Superadmin | Create shop + invite link, list all shops |
| | `GET /platform/shops/{id}` | Superadmin | Shop checklist & detail |
| | `GET /platform/shops/{id}/qr` | Superadmin | Download shop QR (`png` or `svg`) |
| | `POST /platform/shops/{id}/invite` | Superadmin | Regenerate 72-hr setup/reset link |
| | `POST /platform/shops/{id}/activate`, `/suspend` | Superadmin | Go live (requires checklist) or suspend shop |
| | `POST /platform/shops/{id}/subscription` | Superadmin | Manually grant a subscription plan |
| | `GET /platform/subscriptions` | Superadmin | Platform subscription revenue & history |
| **Webhooks** | `POST /webhooks/razorpay` | HMAC Sig | Shop `order.paid`, `account.app.authorization_revoked`, or sub |
| | `POST /webhooks/platform-razorpay` | HMAC Sig | Platform subscription `order.paid` |
| | `POST /webhooks/cashfree` | HMAC Sig | Shop `PAYMENT_SUCCESS_WEBHOOK`, `REFUND_STATUS_WEBHOOK`, or sub |
| | `POST /webhooks/platform-cashfree` | HMAC Sig | Platform subscription `PAYMENT_SUCCESS_WEBHOOK` |

---

## 8. Frontend Routes (`frontend/src/App.tsx`)

- **Public & SEO Pages**: `/`, `/for-shops`, `/emitra-printing`, `/jan-seva-kendra-printing`, `/xerox-cybercafe-printing`, `/support`, `/contact`, `/terms`, `/refunds`, `/privacy` (also `.html` aliases).
- **Customer & Onboarding Flows**:
  - `/s/:slug`, `/shop.html?slug=...` — `CustomerShopPage` (upload, page count, cost calculation, Cashfree/Razorpay/cash checkout).
  - `/track.html#<token>` — `TrackOrderPage` (polls every 2s for live progress).
  - `/setup.html#<token>` — `ShopSetupPage` (invite acceptance & guided onboarding).
- **Shop Owner Dashboard**:
  - `/admin/login.html`, `/admin/register.html`
  - `/admin/orders.html`, `/admin/pricing.html`, `/admin/qr.html`, `/admin/payments.html`, `/admin/subscription.html`, `/admin/agent.html` (includes `⌘K` Command Palette).
- **Platform Superadmin Portal**:
  - `/platform/login.html`, `/platform/shops.html`, `/platform/shop.html`.

---

## 9. Environment Variables

### Backend (`api/config.py`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `dev` | `dev` or `production` (enforces HTTPS, non-default 32+ char `SECRET_KEY`, and live payment config in production) |
| `BASE_URL` | `http://localhost:8000` | Public backend URL (used for webhook/OAuth redirect URLs) |
| `FRONTEND_URL` | `BASE_URL` | Public frontend URL (used for QR links & redirects) |
| `CORS_ORIGINS` | Derived from `FRONTEND_URL` | Comma-separated allowed browser origins when frontend & backend are split |
| `COOKIE_DOMAIN` | `None` | Optional shared parent domain (e.g. `.scantoautoprint.shop`) |
| `COOKIE_SAMESITE` | `lax` (or `none` if cross-origin HTTPS) | Session cookie `SameSite` policy |
| `SERVE_FRONTEND` | `auto` | `auto`, `true`, or `false` (set `false` when frontend is hosted on Vercel) |
| `DATABASE_URL` | `postgresql+psycopg://postgres:postgres@localhost:5432/printsaas` | PostgreSQL connection URI (`postgres://` auto-normalized to `postgresql+psycopg://`) |
| `SECRET_KEY` | `dev-only-change-me` | Signing/Fernet encryption key (32+ chars required in production) |
| `ADMIN_PHONE` / `ADMIN_PASSWORD` | — | Used by `python -m api.manage ensure-admin` on startup to bootstrap first superadmin |
| `STORAGE` | `local` | `local`, `s3`, or `db` (`postgres`) |
| `LOCAL_STORAGE_DIR` | `./storage` | Directory for `STORAGE=local` |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION` | `""` / `auto` | S3/R2 bucket settings (`S3_ACCESS_KEY`/`SECRET_KEY` optional on ECS with IAM Task Role) |
| `PAYMENT_PROVIDER` | `cashfree` | `cashfree`, `razorpay`, or `both` |
| `PAYMENTS_MODE` | `fake` | `fake`, `keys`, or `oauth` (`fake` blocked in `production`) |
| `CF_ENV`, `CF_MODE`, `CF_API_VERSION` | `sandbox`/`production`, `easy_split`, `2025-01-01` | Cashfree environment and integration mode |
| `CF_CLIENT_ID`, `CF_CLIENT_SECRET`, `CF_WEBHOOK_SECRET` | `""` | Cashfree PG credentials |
| `CF_PARTNER_API_KEY`, `CF_PARTNER_CLIENT_ID`, `CF_PARTNER_CLIENT_SECRET`, `CF_PARTNER_OAUTH_API_VERSION` | `""` / `2023-01-01` | Cashfree Partner OAuth / Merchant credentials |
| `CF_PLATFORM_FEE_PCT`, `CF_DEFAULT_CUSTOMER_PHONE` | `0`, `9999999999` | Easy Split platform fee % and fallback phone |
| `PLATFORM_CF_CLIENT_ID`, `PLATFORM_CF_CLIENT_SECRET`, `PLATFORM_CF_WEBHOOK_SECRET` | Falls back to `CF_*` | Platform Cashfree keys for shop subscriptions |
| `RZP_KEY_ID`, `RZP_KEY_SECRET`, `RZP_WEBHOOK_SECRET` | `""` | Razorpay keys & webhook secret |
| `RZP_CLIENT_ID`, `RZP_CLIENT_SECRET`, `RZP_OAUTH_MODE` | `""` / `live` | Razorpay Partner OAuth credentials |
| `PLATFORM_RZP_KEY_ID`, `PLATFORM_RZP_KEY_SECRET`, `PLATFORM_RZP_WEBHOOK_SECRET` | Falls back to `RZP_*` | Platform Razorpay keys for shop subscriptions |
| `FILE_TTL_MIN` | `30` | Minutes before uploaded files expire |
| `CLEANUP_EVERY_SEC` | `300` | Cleanup loop interval in seconds |

### Frontend (`frontend/.env.example`)
- `VITE_API_BASE_URL`: Public HTTPS backend API URL for production builds (e.g. `https://api.scantoautoprint.shop`). Leave empty in local Vite dev to proxy via `VITE_API_TARGET` (default `http://127.0.0.1:8000`).

### Windows Agent (`agent/config.py`)
- `DEFAULT_SERVER`: Compiled default server URL (`https://api.scantoautoprint.shop/`).
- `PRINT_SERVER`: Runtime override URL.
- `PRINT_AGENT_FAKE=1`: Fake printer mode (logs prints to `printed.log` instead of SumatraPDF).
- `PRINT_AGENT_HOME`: Override data directory (default `%LOCALAPPDATA%\QRPrintAgent`).

---

## 10. Local Development & Deployment Options

### 1. Local Development (No Docker)
- **Backend**: Run `python start.py` (requires Python 3.11+ & PostgreSQL). Creates `.venv`, installs `api/requirements.txt`, generates `.env`, creates DB, runs `alembic upgrade head`, creates superadmin, and starts `uvicorn api.main:app --port 8000`.
- **Frontend**: `cd frontend && npm install && npm run dev` (runs Vite on `:5173` and proxies API routes to `:8000`).
- **Fake Agent**: Set `PRINT_AGENT_FAKE=1` and `PRINT_SERVER=http://localhost:8000` inside `agent/` to test end-to-end without a physical printer.

### 2. Docker Compose (Local Fullstack)
- `docker compose up --build` uses the `fullstack` target of `Dockerfile` (Node 20 builds `frontend/dist`, Python 3.11 runs FastAPI + `docker/entrypoint.sh`) alongside `postgres:16-alpine` with `STORAGE=local` and `PAYMENTS_MODE=fake`.

### 3. AWS Production Architecture (`aws/`) + Vercel Frontend
- **Backend (`aws/cloudformation.yaml` + `aws/deploy.ps1` / `aws/deploy.sh`)**:
  - **Amazon ECS Express Mode** (`AWS::ECS::ExpressGatewayService`, Fargate `512` CPU / `1024` MiB, `MinTaskCount=1, MaxTaskCount=1`, `/health` check, managed HTTPS ALB).
  - **Amazon ECR** (`qr-print` repository with push scanning and 10-image lifecycle retention).
  - **Amazon RDS PostgreSQL 16** (`db.t4g.micro`, encrypted `gp3`, private subnets in `private-db` mode with zero NAT Gateway cost).
  - **Amazon S3** (`PrintFilesBucket`, private, SSE-S3 AES256, 1-day lifecycle expiry on `tmp/`).
  - **AWS Secrets Manager** (stores `DATABASE_URL`, `SECRET_KEY`, `ADMIN_PASSWORD`, and Cashfree/Razorpay secrets).
  - **CI/CD**: `.github/workflows/deploy-aws.yml` deploys backend changes on `main` via GitHub OIDC.
- **Frontend**: Deployed separately on **Vercel** (`frontend/` root directory, `VITE_API_BASE_URL` pointing to AWS API).

### 4. Render Blueprint (`render.yaml`)
- Single-service Python Blueprint (`qr-print`) building both `api` and `frontend/dist`, using `STORAGE=db` (PostgreSQL `BYTEA`) so temporary PDFs survive ephemeral container restarts.
- `.github/workflows/keep-awake.yml` pings `/health` every 10 minutes between 9:00 AM and 7:00 PM IST.

### 5. Building the Windows Print Agent (`agent/`)
1. Place 64-bit portable `SumatraPDF.exe` in `agent/vendor/`.
2. Update `DEFAULT_SERVER` in `agent/config.py` if needed.
3. Run `agent\build.bat` (creates `agent\dist\QRPrintAgent\QRPrintAgent.exe`).
4. Compile `agent\installer.iss` with Inno Setup to produce `PrintAgentSetup.exe`, and package `agent.zip` in the project root for `GET /download/agent.zip`.
