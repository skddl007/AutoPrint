# QR Print SaaS

Customer scans a shop's QR, uploads a file, pays, and it prints on the shop's printer.

- `frontend/` React + TypeScript + Vite + Tailwind CSS + Motion (built into `frontend/dist/` and served by FastAPI)
- `api/` FastAPI + PostgreSQL
- `agent/` Windows print agent

## 1. Run it on your computer (no Docker)

**Install these once**
- Python 3.11 or newer: https://python.org (on Windows, tick *Add Python to PATH*)
- PostgreSQL: https://postgresql.org/download (remember the password you set for the `postgres` user)

**Then, in this folder**
```bash
python start.py        # Mac/Linux: python3 start.py
```

The first run installs the packages, asks for your PostgreSQL password, creates the database
and tables, and asks you to create your admin login. After that the same command just starts the app.

Open http://localhost:8000/platform/login.html

The local `.env.example` uses `BASE_URL=http://localhost:8000`. Keep that value for local
development; local QR codes and setup links will point back to your computer.

## 2. Deploy on AWS (Recommended: ECS Express Mode + RDS + S3)

Full Infrastructure-as-Code (CloudFormation), Dockerfile, deploy scripts, and GitHub Actions CI/CD live in `aws/`:

- Read [`aws/README.md`](aws/README.md) for the complete walkthrough.
- Quick start on Windows PowerShell:
  ```powershell
  Copy-Item aws\deploy.env.example aws\deploy.env
  # Fill in ADMIN_PHONE (and optionally custom domain / Razorpay keys)
  .\aws\deploy.ps1
  ```

## 3. Deploy on Render

The `render.yaml` Blueprint config is set up for
https://autoprint-w8q1.onrender.com. Create or update the Render service from this Blueprint,
then provide these environment variables in Render:

- `DATABASE_URL`: a reachable PostgreSQL connection URI
- `ADMIN_PHONE` and `ADMIN_PASSWORD`: the initial platform administrator credentials

Render runs database migrations and ensures the initial admin exists at startup. The deployment
uses fake payments for testing (`APP_ENV=dev`, `PAYMENTS_MODE=fake`); configure Razorpay OAuth
credentials and switch to production only when you're ready for real payments.

## 3. Try the full flow

1. Log in as admin and add a shop.
2. Open the setup link in a private window: set the owner password and prices.
3. Get a pairing code and connect an agent (below).
4. Back in the admin page click **Go live**.
5. As owner, open **Payments** and click **Enable test payments**.
6. Open the shop's QR link, upload a PDF, pay.

### Connect an agent without a printer
Generate a code on the owner's Agent page, then in a second terminal:

Mac/Linux
```bash
cd agent
export PRINT_AGENT_FAKE=1 PRINT_SERVER=http://localhost:8000
../.venv/bin/pip install requests
../.venv/bin/python -c "import main; a=main.Agent(); a.pair('THE8DIGIT'); main.config.save(bw='Fake BW', color='Fake Colour'); a.test_print()"
../.venv/bin/python main.py
```

Windows (PowerShell)
```powershell
cd agent
$env:PRINT_AGENT_FAKE="1"; $env:PRINT_SERVER="http://localhost:8000"
..\.venv\Scripts\pip install requests
..\.venv\Scripts\python -c "import main; a=main.Agent(); a.pair('THE8DIGIT'); main.config.save(bw='Fake BW', color='Fake Colour'); a.test_print()"
..\.venv\Scripts\python main.py
```

It keeps running. "Prints" are written to `printed.log` in the `QRPrintAgent` folder.

## 4. Build the real Windows agent

On a Windows PC, the agent defaults to the Render URL above. To point a development agent at your
local server, set `PRINT_SERVER=http://localhost:8000` before running it. For a different deployed
server, update `DEFAULT_SERVER` in `agent/config.py` before building the executable.

1. Put the 64-bit portable `SumatraPDF.exe` in `agent/vendor/`.
2. Run `build.bat` inside `agent/`.
3. Compile `installer.iss` with Inno Setup to get `PrintAgentSetup.exe`.
4. Give that file to shops.

## 5. Go to production (Ubuntu VPS, no Docker)

1. Install Python 3.11+, PostgreSQL and a reverse proxy with HTTPS (Caddy or nginx).
2. Copy this folder to the server and run `python3 start.py` once, then stop it with Ctrl+C.
3. Create a private R2/S3 bucket, versioning off, with a lifecycle rule: expire prefix `tmp/` after 1 day.
4. In your Razorpay Technology Partner OAuth app set:
   - Redirect URL: `https://YOUR_DOMAIN/admin/payments/callback`
   - Webhook: `https://YOUR_DOMAIN/webhooks/razorpay`, events `order.paid` and `account.app.authorization_revoked`
5. Edit `.env`: `APP_ENV=production`, `BASE_URL=https://YOUR_DOMAIN`, `STORAGE=s3`, `PAYMENTS_MODE=oauth`, plus the S3 and Razorpay values.
6. Keep it running with systemd. Create `/etc/systemd/system/qrprint.service` (change the user and path):
   ```ini
   [Unit]
   Description=QR Print
   After=network.target postgresql.service

   [Service]
   User=ubuntu
   WorkingDirectory=/home/ubuntu/print-saas
   ExecStart=/home/ubuntu/print-saas/.venv/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000 --workers 1 --proxy-headers
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```
   Then `sudo systemctl enable --now qrprint` and point your proxy at `127.0.0.1:8000`.

## 6. Before the first real shop

- [ ] Print B&W, colour and 2 copies on a real printer through the agent
- [ ] Unplug the printer mid-job and check what the owner sees
- [ ] Restart the shop PC and check the agent comes back by itself
- [ ] Connect a real Razorpay account and pay a small amount end to end
- [ ] Refund that payment from the dashboard
- [ ] Confirm files disappear from the bucket after the 30-minute window
- [ ] Code-sign the agent `.exe`

## Notes and v1 limits

- Files are deleted 30 minutes after the order's last state change. The cleanup job runs every 5 minutes, so actual deletion can be up to 5 minutes later.
- "Sent to printer" means Windows accepted the job. It can't prove paper came out, which is why Reprint exists.
- Rate limiting is in memory, so run one server process.
