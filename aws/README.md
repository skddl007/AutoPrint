# Deploying QR Print SaaS on AWS

This stack deploys **QR Print SaaS** in **`ap-southeast-2` (Sydney)** (or your project's selected Region) using:

- **Frontend (Vercel)**: `frontend/` React SPA (`npm run build` -> `dist/`) deployed independently on Vercel with `VITE_API_BASE_URL` pointing to the AWS backend.
- **Backend (Amazon ECS Express Mode)**: (`AWS::ECS::ExpressGatewayService` on Fargate, single-task `--workers 1`, managed HTTPS ALB, `/health` check)
- **Amazon ECR** (private container registry for the FastAPI backend-only `--target backend` image)
- **Amazon RDS PostgreSQL 16** (`db.t4g.micro`, encrypted gp3 storage, 1-day automated backups by default for Free Tier up to 35 days, private subnets)
- **Amazon S3** (private bucket, SSE-S3 encryption, lifecycle expiry after 1 day under `tmp/`)
- **AWS Secrets Manager** (stores `DATABASE_URL`, `SECRET_KEY`, `ADMIN_PASSWORD`, and Razorpay secrets)
- **VPC** (`private-db` mode: RDS in private subnets, ECS Express Mode tasks in public subnets for internet-facing ALB + direct ECR/S3/Razorpay egress with zero NAT Gateway cost)

For the repository's AWS Amplify Gen 3 frontend previews, `amplify.yml` sets `frontend/` as the monorepo app root. Because the Amplify app already exists, set `AMPLIFY_MONOREPO_APP_ROOT=frontend` in its Amplify **Hosting → Environment variables** settings as well.

> **Why single-task ECS (`MinTaskCount=1`, `MaxTaskCount=1`)?**
> Rate limiting (`api/security.py`) and the 5-minute file cleanup loop (`api/services/cleanup.py`) run in-process inside FastAPI, and shop Windows print agents poll every 3 seconds.

---

## Prerequisites

1. **AWS CLI v2 (2.32.0+)** authenticated to your AWS project:
   ```powershell
   aws login --profile project
   aws sts get-caller-identity --profile project
   ```
2. **Docker Desktop** running (builds `linux/amd64` images).

---

## 1. Configure & Deploy (One Command)

1. Copy the AWS deployment config template:
   ```powershell
   Copy-Item aws\deploy.env.example aws\deploy.env
   ```
2. Edit `aws\deploy.env`:
   - Confirm `AWS_PROFILE` and `AWS_REGION` match your project's selected Region.
   - Set `ADMIN_PHONE` (and optionally `ADMIN_PASSWORD`) for your initial platform superadmin.
   - Choose `NETWORK_MODE`:
     - `private-db` *(recommended)*: RDS in private subnets (not publicly accessible), ECS Express Mode in public subnets with internet-facing ALB and no NAT Gateway cost.
     - `private-nat`: Adds a NAT Gateway on private subnets.
     - `public-db-dev` *(testing only)*: RDS publicly accessible over TLS (`sslmode=require`).
   - Leave `DB_PASSWORD` and `SECRET_KEY` blank on first deploy to auto-generate strong random values.
3. Run the deploy script:
   ```powershell
   .\aws\deploy.ps1
   ```
   *(On Linux/macOS: `./aws/deploy.sh`)*

First-time stack creation takes **~8–12 minutes** (mostly RDS PostgreSQL provisioning + ALB/ACM setup). The script automatically:
- Creates the ECR repository (`qr-print`)
- Builds and pushes the Docker image (`linux/amd64`)
- Creates the VPC, S3 bucket, Secrets Manager secrets, RDS PostgreSQL 16, IAM roles, ECS cluster, and ECS Express Mode service
- Runs `alembic upgrade head` and `python -m api.manage ensure-admin` on container startup
- Updates `BASE_URL` to the generated `https://<service>.ecs.<region>.on.aws` URL (unless you provided a custom `BASE_URL`)

---

## 2. Custom Domain & Going Live (Production Razorpay)

1. **Custom Domain (Optional)**:
   Add a Route 53 alias / CNAME record pointing your domain (e.g. `print.yourdomain.com`) to the ECS Express Mode ALB, and attach an ACM certificate for your domain to the ALB HTTPS listener.
2. **Razorpay Partner OAuth + Platform Keys**:
   - Redirect URL: `https://YOUR_DOMAIN/admin/payments/callback`
   - Shop Order Webhook: `https://YOUR_DOMAIN/webhooks/razorpay` (events: `order.paid`, `account.app.authorization_revoked`)
   - Platform Subscription Webhook: `https://YOUR_DOMAIN/webhooks/platform-razorpay` (event: `order.paid`)
3. **Switch to `APP_ENV=production`**:
   Update `aws\deploy.env`:
   ```env
   APP_ENV=production
   BASE_URL=https://YOUR_DOMAIN
   PAYMENTS_MODE=oauth
   RZP_KEY_ID=rzp_live_...
   RZP_KEY_SECRET=...
   RZP_WEBHOOK_SECRET=...
   RZP_CLIENT_ID=...
   RZP_CLIENT_SECRET=...
   RZP_OAUTH_MODE=live
   ```
   Then re-run `.\aws\deploy.ps1`.
4. **Update the Windows Print Agent**:
   Update `DEFAULT_SERVER` in `agent/config.py` to `https://YOUR_DOMAIN/`, rebuild `agent.zip` via `agent/build.bat` + `agent/installer.iss`, and redeploy so shop owners download the AWS-connected agent from `/download/agent.zip`.

---

## 3. GitHub Actions Auto-Deploy (`.github/workflows/deploy-aws.yml`)

1. Create an IAM OIDC identity provider for `token.actions.githubusercontent.com` and an IAM deploy role with permissions for ECR push + `cloudformation:DescribeStacks` + `ecs:UpdateService` + `ecs:DescribeServices`.
2. Add repository secret `AWS_DEPLOY_ROLE_ARN` in GitHub Settings → Secrets and variables → Actions.
3. Pushes to `main` automatically build, push to ECR, deploy to ECS Express Mode, and verify `/health`.

---

## 4. Local Container Verification

Test the exact production container locally with PostgreSQL:
```powershell
docker compose up --build
```
Open http://localhost:8000/health and http://localhost:8000/platform/login.html.
