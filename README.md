# QR Print SaaS

Customer scans a shop's QR, uploads a file, pays, and it prints on the shop's printer.

- `web/` HTML + CSS + vanilla JS (served by FastAPI, no build step)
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

## 2. Try the full flow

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

## 3. Build the real Windows agent

On a Windows PC:
1. Set `DEFAULT_SERVER` in `agent/config.py` to your server URL.
2. Put the 64-bit portable `SumatraPDF.exe` in `agent/vendor/`.
3. Run `build.bat` inside `agent/`.
4. Compile `installer.iss` with Inno Setup to get `PrintAgentSetup.exe`.
5. Give that file to shops.

## 4. Go to production (Ubuntu VPS, no Docker)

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

## 5. Before the first real shop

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
