#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f "$ROOT/aws/deploy.env" ]]; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line#"${line%%[![:space:]]*}"}"
    line="${line%"${line##*[![:space:]]}"}"
    [[ -z "$line" || "$line" == \#* || "$line" != *=* ]] && continue
    k="${line%%=*}"
    v="${line#*=}"
    k="${k%"${k##*[![:space:]]}"}"
    v="${v#"${v%%[![:space:]]*}"}"
    if [[ -z "${!k:-}" ]]; then
      export "$k=$v"
    fi
  done < "$ROOT/aws/deploy.env"
fi

REGION="${AWS_REGION:-ap-southeast-2}"
APP_NAME="${APP_NAME:-qr-print}"
ENV_NAME="${ENV_NAME:-prod}"
STACK_NAME="${APP_NAME}-${ENV_NAME}"
REPO_NAME="${APP_NAME}"
NETWORK_MODE="${NETWORK_MODE:-private-db}"
TASK_CPU="${TASK_CPU:-512}"
TASK_MEMORY="${TASK_MEMORY:-1024}"
DB_CLASS="${DB_INSTANCE_CLASS:-db.t4g.micro}"
DB_STORAGE="${DB_ALLOCATED_STORAGE:-20}"
DB_USER="${DB_USERNAME:-printsaas}"
DB_PASS="${DB_PASSWORD:-}"
SECRET_KEY_VAL="${SECRET_KEY:-}"
APP_ENV_VAL="${APP_ENV:-dev}"
BASE_URL_VAL="${BASE_URL:-}"
FRONTEND_URL_VAL="${FRONTEND_URL:-}"
CORS_ORIGINS_VAL="${CORS_ORIGINS:-}"
COOKIE_DOMAIN_VAL="${COOKIE_DOMAIN:-}"
SERVE_FRONTEND_VAL="${SERVE_FRONTEND:-false}"
ADMIN_PHONE_VAL="${ADMIN_PHONE:-}"
ADMIN_PASS_VAL="${ADMIN_PASSWORD:-}"
PAY_PROVIDER="${PAYMENT_PROVIDER:-cashfree}"
PAY_MODE="${PAYMENTS_MODE:-fake}"
CF_ENV_VAL="${CF_ENV:-sandbox}"
CF_MODE_VAL="${CF_MODE:-easy_split}"
CF_CLIENT_ID_VAL="${CF_CLIENT_ID:-}"
CF_CLIENT_SEC_VAL="${CF_CLIENT_SECRET:-}"
CF_WH_SEC_VAL="${CF_WEBHOOK_SECRET:-}"
RZP_KEY_ID_VAL="${RZP_KEY_ID:-}"
RZP_KEY_SEC_VAL="${RZP_KEY_SECRET:-}"
RZP_WH_SEC_VAL="${RZP_WEBHOOK_SECRET:-}"
RZP_CLIENT_ID_VAL="${RZP_CLIENT_ID:-}"
RZP_CLIENT_SEC_VAL="${RZP_CLIENT_SECRET:-}"
RZP_OAUTH_MODE_VAL="${RZP_OAUTH_MODE:-live}"
FILE_TTL_VAL="${FILE_TTL_MIN:-30}"
CLEANUP_SEC_VAL="${CLEANUP_EVERY_SEC:-300}"

rand_alnum() {
  python3 -c "import secrets, string; a=string.ascii_letters+string.digits; print(''.join(secrets.choice(a) for _ in range($1)))"
}

echo "==> Checking AWS credentials and Docker..."
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
docker info >/dev/null

REGISTRY="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"
GIT_SHA="$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)"
IMAGE_LATEST="${REGISTRY}/${REPO_NAME}:latest"
IMAGE_TAGGED="${REGISTRY}/${REPO_NAME}:${GIT_SHA}"

echo "==> Ensuring ECR repository '${REPO_NAME}' in ${REGION}..."
if ! aws ecr describe-repositories --repository-names "$REPO_NAME" --region "$REGION" >/dev/null 2>&1; then
  aws ecr create-repository --repository-name "$REPO_NAME" --region "$REGION" --image-scanning-configuration scanOnPush=true >/dev/null
  aws ecr put-lifecycle-policy --repository-name "$REPO_NAME" --region "$REGION" \
    --lifecycle-policy-text '{"rules":[{"rulePriority":1,"description":"Keep last 10 images","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}' >/dev/null
fi

echo "==> Building and pushing linux/amd64 container..."
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker build --target backend --platform linux/amd64 -t "$IMAGE_LATEST" -t "$IMAGE_TAGGED" .
docker push "$IMAGE_LATEST"
docker push "$IMAGE_TAGGED"

param_or_prev() {
  if [[ -n "$2" ]]; then
    echo "ParameterKey=$1,ParameterValue=$2"
  else
    echo "ParameterKey=$1,UsePreviousValue=true"
  fi
}

if ! aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$REGION" >/dev/null 2>&1; then
  [[ -z "$DB_PASS" ]] && DB_PASS="$(rand_alnum 24)"
  [[ -z "$SECRET_KEY_VAL" ]] && SECRET_KEY_VAL="$(rand_alnum 48)"
  if [[ -z "$ADMIN_PASS_VAL" && -n "$ADMIN_PHONE_VAL" ]]; then
    ADMIN_PASS_VAL="$(rand_alnum 16)"
    echo "Generated initial ADMIN_PASSWORD for ${ADMIN_PHONE_VAL}: ${ADMIN_PASS_VAL}"
  fi

  echo "==> Creating CloudFormation stack '${STACK_NAME}'..."
  aws cloudformation create-stack \
    --stack-name "$STACK_NAME" \
    --region "$REGION" \
    --template-body "file://$ROOT/aws/cloudformation.yaml" \
    --capabilities CAPABILITY_NAMED_IAM \
    --parameters \
      "ParameterKey=AppName,ParameterValue=$APP_NAME" \
      "ParameterKey=EnvironmentName,ParameterValue=$ENV_NAME" \
      "ParameterKey=ImageUri,ParameterValue=$IMAGE_LATEST" \
      "ParameterKey=TaskCpu,ParameterValue=$TASK_CPU" \
      "ParameterKey=TaskMemory,ParameterValue=$TASK_MEMORY" \
      "ParameterKey=AppEnv,ParameterValue=$APP_ENV_VAL" \
      "ParameterKey=BaseUrl,ParameterValue=$BASE_URL_VAL" \
      "ParameterKey=FrontendUrl,ParameterValue=$FRONTEND_URL_VAL" \
      "ParameterKey=CorsOrigins,ParameterValue=$CORS_ORIGINS_VAL" \
      "ParameterKey=CookieDomain,ParameterValue=$COOKIE_DOMAIN_VAL" \
      "ParameterKey=ServeFrontend,ParameterValue=$SERVE_FRONTEND_VAL" \
      "ParameterKey=NetworkMode,ParameterValue=$NETWORK_MODE" \
      "ParameterKey=DBInstanceClass,ParameterValue=$DB_CLASS" \
      "ParameterKey=DBAllocatedStorage,ParameterValue=$DB_STORAGE" \
      "ParameterKey=DBUsername,ParameterValue=$DB_USER" \
      "ParameterKey=DBPassword,ParameterValue=$DB_PASS" \
      "ParameterKey=SecretKey,ParameterValue=$SECRET_KEY_VAL" \
      "ParameterKey=AdminPhone,ParameterValue=$ADMIN_PHONE_VAL" \
      "ParameterKey=AdminPassword,ParameterValue=$ADMIN_PASS_VAL" \
      "ParameterKey=PaymentProvider,ParameterValue=$PAY_PROVIDER" \
      "ParameterKey=PaymentsMode,ParameterValue=$PAY_MODE" \
      "ParameterKey=CfEnv,ParameterValue=$CF_ENV_VAL" \
      "ParameterKey=CfMode,ParameterValue=$CF_MODE_VAL" \
      "ParameterKey=CfClientId,ParameterValue=$CF_CLIENT_ID_VAL" \
      "ParameterKey=CfClientSecret,ParameterValue=$CF_CLIENT_SEC_VAL" \
      "ParameterKey=CfWebhookSecret,ParameterValue=$CF_WH_SEC_VAL" \
      "ParameterKey=RzpKeyId,ParameterValue=$RZP_KEY_ID_VAL" \
      "ParameterKey=RzpKeySecret,ParameterValue=$RZP_KEY_SEC_VAL" \
      "ParameterKey=RzpWebhookSecret,ParameterValue=$RZP_WH_SEC_VAL" \
      "ParameterKey=RzpClientId,ParameterValue=$RZP_CLIENT_ID_VAL" \
      "ParameterKey=RzpClientSecret,ParameterValue=$RZP_CLIENT_SEC_VAL" \
      "ParameterKey=RzpOauthMode,ParameterValue=$RZP_OAUTH_MODE_VAL" \
      "ParameterKey=FileTtlMin,ParameterValue=$FILE_TTL_VAL" \
      "ParameterKey=CleanupEverySec,ParameterValue=$CLEANUP_SEC_VAL" >/dev/null

  aws cloudformation wait stack-create-complete --stack-name "$STACK_NAME" --region "$REGION"
else
  echo "==> Updating CloudFormation stack '${STACK_NAME}'..."
  set +e
  UPDATE_OUT="$(aws cloudformation update-stack \
    --stack-name "$STACK_NAME" \
    --region "$REGION" \
    --template-body "file://$ROOT/aws/cloudformation.yaml" \
    --capabilities CAPABILITY_NAMED_IAM \
    --parameters \
      "ParameterKey=AppName,ParameterValue=$APP_NAME" \
      "ParameterKey=EnvironmentName,ParameterValue=$ENV_NAME" \
      "ParameterKey=ImageUri,ParameterValue=$IMAGE_LATEST" \
      "ParameterKey=TaskCpu,ParameterValue=$TASK_CPU" \
      "ParameterKey=TaskMemory,ParameterValue=$TASK_MEMORY" \
      "ParameterKey=AppEnv,ParameterValue=$APP_ENV_VAL" \
      "$(param_or_prev BaseUrl "$BASE_URL_VAL")" \
      "$(param_or_prev FrontendUrl "$FRONTEND_URL_VAL")" \
      "$(param_or_prev CorsOrigins "$CORS_ORIGINS_VAL")" \
      "$(param_or_prev CookieDomain "$COOKIE_DOMAIN_VAL")" \
      "ParameterKey=ServeFrontend,ParameterValue=$SERVE_FRONTEND_VAL" \
      "ParameterKey=NetworkMode,ParameterValue=$NETWORK_MODE" \
      "ParameterKey=DBInstanceClass,ParameterValue=$DB_CLASS" \
      "ParameterKey=DBAllocatedStorage,ParameterValue=$DB_STORAGE" \
      "ParameterKey=DBUsername,ParameterValue=$DB_USER" \
      "$(param_or_prev DBPassword "$DB_PASS")" \
      "$(param_or_prev SecretKey "$SECRET_KEY_VAL")" \
      "$(param_or_prev AdminPhone "$ADMIN_PHONE_VAL")" \
      "$(param_or_prev AdminPassword "$ADMIN_PASS_VAL")" \
      "ParameterKey=PaymentProvider,ParameterValue=$PAY_PROVIDER" \
      "ParameterKey=PaymentsMode,ParameterValue=$PAY_MODE" \
      "ParameterKey=CfEnv,ParameterValue=$CF_ENV_VAL" \
      "ParameterKey=CfMode,ParameterValue=$CF_MODE_VAL" \
      "$(param_or_prev CfClientId "$CF_CLIENT_ID_VAL")" \
      "$(param_or_prev CfClientSecret "$CF_CLIENT_SEC_VAL")" \
      "$(param_or_prev CfWebhookSecret "$CF_WH_SEC_VAL")" \
      "$(param_or_prev RzpKeyId "$RZP_KEY_ID_VAL")" \
      "$(param_or_prev RzpKeySecret "$RZP_KEY_SEC_VAL")" \
      "$(param_or_prev RzpWebhookSecret "$RZP_WH_SEC_VAL")" \
      "$(param_or_prev RzpClientId "$RZP_CLIENT_ID_VAL")" \
      "$(param_or_prev RzpClientSecret "$RZP_CLIENT_SEC_VAL")" \
      "ParameterKey=RzpOauthMode,ParameterValue=$RZP_OAUTH_MODE_VAL" \
      "ParameterKey=FileTtlMin,ParameterValue=$FILE_TTL_VAL" \
      "ParameterKey=CleanupEverySec,ParameterValue=$CLEANUP_SEC_VAL" 2>&1)"
  RC=$?
  set -e
  if [[ $RC -ne 0 ]]; then
    if [[ "$UPDATE_OUT" == *"No updates are to be performed"* ]]; then
      CLUSTER_NAME="$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='EcsClusterName'].OutputValue" --output text)"
      aws ecs update-service --cluster "$CLUSTER_NAME" --service "$STACK_NAME" --force-new-deployment --region "$REGION" >/dev/null
      aws ecs wait services-stable --cluster "$CLUSTER_NAME" --services "$STACK_NAME" --region "$REGION"
    else
      echo "$UPDATE_OUT" >&2
      exit 1
    fi
  else
    aws cloudformation wait stack-update-complete --stack-name "$STACK_NAME" --region "$REGION"
  fi
fi

SERVICE_ENDPOINT="$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='ServiceEndpoint'].OutputValue" --output text)"
SERVICE_URL="${SERVICE_ENDPOINT%/}"
if [[ -n "$SERVICE_URL" && "$SERVICE_URL" != http* ]]; then
  SERVICE_URL="https://${SERVICE_URL}"
fi

if [[ -z "$BASE_URL_VAL" && -n "$SERVICE_URL" ]]; then
  echo "==> Setting BASE_URL to ${SERVICE_URL}..."
  aws cloudformation update-stack \
    --stack-name "$STACK_NAME" \
    --region "$REGION" \
    --use-previous-template \
    --capabilities CAPABILITY_NAMED_IAM \
    --parameters \
      "ParameterKey=AppName,UsePreviousValue=true" \
      "ParameterKey=EnvironmentName,UsePreviousValue=true" \
      "ParameterKey=ImageUri,UsePreviousValue=true" \
      "ParameterKey=TaskCpu,UsePreviousValue=true" \
      "ParameterKey=TaskMemory,UsePreviousValue=true" \
      "ParameterKey=AppEnv,UsePreviousValue=true" \
      "ParameterKey=BaseUrl,ParameterValue=$SERVICE_URL" \
      "ParameterKey=FrontendUrl,UsePreviousValue=true" \
      "ParameterKey=CorsOrigins,UsePreviousValue=true" \
      "ParameterKey=CookieDomain,UsePreviousValue=true" \
      "ParameterKey=ServeFrontend,UsePreviousValue=true" \
      "ParameterKey=NetworkMode,UsePreviousValue=true" \
      "ParameterKey=DBInstanceClass,UsePreviousValue=true" \
      "ParameterKey=DBAllocatedStorage,UsePreviousValue=true" \
      "ParameterKey=DBBackupRetentionPeriod,UsePreviousValue=true" \
      "ParameterKey=DBUsername,UsePreviousValue=true" \
      "ParameterKey=DBPassword,UsePreviousValue=true" \
      "ParameterKey=SecretKey,UsePreviousValue=true" \
      "ParameterKey=AdminPhone,UsePreviousValue=true" \
      "ParameterKey=AdminPassword,UsePreviousValue=true" \
      "ParameterKey=PaymentProvider,UsePreviousValue=true" \
      "ParameterKey=PaymentsMode,UsePreviousValue=true" \
      "ParameterKey=CfEnv,UsePreviousValue=true" \
      "ParameterKey=CfMode,UsePreviousValue=true" \
      "ParameterKey=CfClientId,UsePreviousValue=true" \
      "ParameterKey=CfClientSecret,UsePreviousValue=true" \
      "ParameterKey=CfWebhookSecret,UsePreviousValue=true" \
      "ParameterKey=RzpKeyId,UsePreviousValue=true" \
      "ParameterKey=RzpKeySecret,UsePreviousValue=true" \
      "ParameterKey=RzpWebhookSecret,UsePreviousValue=true" \
      "ParameterKey=RzpClientId,UsePreviousValue=true" \
      "ParameterKey=RzpClientSecret,UsePreviousValue=true" \
      "ParameterKey=RzpOauthMode,UsePreviousValue=true" \
      "ParameterKey=FileTtlMin,UsePreviousValue=true" \
      "ParameterKey=CleanupEverySec,UsePreviousValue=true" >/dev/null
  aws cloudformation wait stack-update-complete --stack-name "$STACK_NAME" --region "$REGION"
fi

echo "Deployed successfully: ${BASE_URL_VAL:-$SERVICE_URL}"
