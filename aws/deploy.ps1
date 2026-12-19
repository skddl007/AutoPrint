#Requires -Version 5.1
<#
.SYNOPSIS
  End-to-end AWS deployment for QR Print SaaS (ECR + App Runner + RDS PostgreSQL + S3 + Secrets Manager).
.DESCRIPTION
  Reads optional configuration from aws/deploy.env (see aws/deploy.env.example),
  builds & pushes the Docker image to Amazon ECR, deploys or updates the CloudFormation stack,
  and automatically sets BASE_URL to the App Runner HTTPS URL if no custom domain is provided.
#>
$ErrorActionPreference = "Stop"

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $Root

# Load aws/deploy.env if present (without overwriting already-set env vars)
$DeployEnvFile = Join-Path $PSScriptRoot "deploy.env"
if (Test-Path $DeployEnvFile) {
    Get-Content $DeployEnvFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
            $parts = $line.Split("=", 2)
            $k = $parts[0].Trim()
            $v = $parts[1].Trim()
            if (-not [Environment]::GetEnvironmentVariable($k)) {
                [Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }
}

function Get-Cfg([string]$name, [string]$default = "") {
    $val = [Environment]::GetEnvironmentVariable($name)
    if ([string]::IsNullOrWhiteSpace($val)) { return $default }
    return $val.Trim()
}

function New-RandomAlnum([int]$length) {
    $chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789".ToCharArray()
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] $length
    $rng.GetBytes($bytes)
    -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

$Region       = Get-Cfg "AWS_REGION" "ap-south-1"
$AppName      = Get-Cfg "APP_NAME" "qr-print"
$EnvName      = Get-Cfg "ENV_NAME" "prod"
$StackName    = "$AppName-$EnvName"
$RepoName     = $AppName
$NetworkMode  = Get-Cfg "NETWORK_MODE" "private-nat"
$DbClass      = Get-Cfg "DB_INSTANCE_CLASS" "db.t4g.micro"
$DbStorage    = Get-Cfg "DB_ALLOCATED_STORAGE" "20"
$DbUser       = Get-Cfg "DB_USERNAME" "printsaas"
$DbPassword   = Get-Cfg "DB_PASSWORD" ""
$SecretKey    = Get-Cfg "SECRET_KEY" ""
$AppEnv       = Get-Cfg "APP_ENV" "dev"
$BaseUrl      = Get-Cfg "BASE_URL" ""
$AdminPhone   = Get-Cfg "ADMIN_PHONE" ""
$AdminPass    = Get-Cfg "ADMIN_PASSWORD" ""
$PayMode      = Get-Cfg "PAYMENTS_MODE" "fake"
$RzpKeyId     = Get-Cfg "RZP_KEY_ID" ""
$RzpKeySec    = Get-Cfg "RZP_KEY_SECRET" ""
$RzpWhSec     = Get-Cfg "RZP_WEBHOOK_SECRET" ""
$RzpClientId  = Get-Cfg "RZP_CLIENT_ID" ""
$RzpClientSec = Get-Cfg "RZP_CLIENT_SECRET" ""
$RzpOauthMode = Get-Cfg "RZP_OAUTH_MODE" "live"
$FileTtlMin   = Get-Cfg "FILE_TTL_MIN" "30"
$CleanupSec   = Get-Cfg "CLEANUP_EVERY_SEC" "300"

function Test-ExternalOk([scriptblock]$Command) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $Command 2>$null | Out-Null
        return ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $prev
    }
}

Write-Host "==> Checking AWS credentials and Docker..." -ForegroundColor Cyan
$AccountId = aws sts get-caller-identity --query Account --output text
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($AccountId)) {
    throw "AWS CLI is not authenticated. Run 'aws configure' or 'aws sso login' first."
}
if (-not (Test-ExternalOk { docker info })) {
    throw "Docker daemon is not running. Start Docker Desktop first."
}

$Registry = "$AccountId.dkr.ecr.$Region.amazonaws.com"
$prevPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$GitSha = (git rev-parse --short HEAD 2>$null)
$ErrorActionPreference = $prevPref
if (-not $GitSha) { $GitSha = (Get-Date -Format "yyyyMMddHHmmss") }
$ImageLatest = "${Registry}/${RepoName}:latest"
$ImageTagged = "${Registry}/${RepoName}:${GitSha}"

Write-Host "==> Ensuring ECR repository '$RepoName' in $Region..." -ForegroundColor Cyan
if (-not (Test-ExternalOk { aws ecr describe-repositories --repository-names $RepoName --region $Region })) {
    aws ecr create-repository --repository-name $RepoName --region $Region --image-scanning-configuration scanOnPush=true | Out-Null
    $LifecyclePolicy = '{"rules":[{"rulePriority":1,"description":"Keep last 10 images","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}'
    aws ecr put-lifecycle-policy --repository-name $RepoName --region $Region --lifecycle-policy-text $LifecyclePolicy | Out-Null
}

Write-Host "==> Logging into ECR and building linux/amd64 container..." -ForegroundColor Cyan
$EcrPass = aws ecr get-login-password --region $Region
$EcrPass | docker login --username AWS --password-stdin $Registry
if ($LASTEXITCODE -ne 0) { throw "ECR docker login failed." }

docker build --platform linux/amd64 -t $ImageLatest -t $ImageTagged .
if ($LASTEXITCODE -ne 0) { throw "Docker build failed." }

docker push $ImageLatest
if ($LASTEXITCODE -ne 0) { throw "Docker push (:latest) failed." }
docker push $ImageTagged
if ($LASTEXITCODE -ne 0) { throw "Docker push (:$GitSha) failed." }

# Check if CloudFormation stack already exists
$StackExists = Test-ExternalOk { aws cloudformation describe-stacks --stack-name $StackName --region $Region }

$TemplatePath = Join-Path $PSScriptRoot "cloudformation.yaml"

if (-not $StackExists) {
    if (-not $DbPassword) { $DbPassword = New-RandomAlnum 24 }
    if (-not $SecretKey)  { $SecretKey  = New-RandomAlnum 48 }
    if (-not $AdminPass -and $AdminPhone) {
        $AdminPass = New-RandomAlnum 16
        Write-Host "Generated initial ADMIN_PASSWORD for ${AdminPhone}: $AdminPass" -ForegroundColor Yellow
        Write-Host "Save this password now (it is only printed once on initial create)." -ForegroundColor Yellow
    }

    $Params = @(
        "ParameterKey=AppName,ParameterValue=$AppName"
        "ParameterKey=EnvironmentName,ParameterValue=$EnvName"
        "ParameterKey=ImageUri,ParameterValue=$ImageLatest"
        "ParameterKey=AppEnv,ParameterValue=$AppEnv"
        "ParameterKey=BaseUrl,ParameterValue=$BaseUrl"
        "ParameterKey=NetworkMode,ParameterValue=$NetworkMode"
        "ParameterKey=DBInstanceClass,ParameterValue=$DbClass"
        "ParameterKey=DBAllocatedStorage,ParameterValue=$DbStorage"
        "ParameterKey=DBUsername,ParameterValue=$DbUser"
        "ParameterKey=DBPassword,ParameterValue=$DbPassword"
        "ParameterKey=SecretKey,ParameterValue=$SecretKey"
        "ParameterKey=AdminPhone,ParameterValue=$AdminPhone"
        "ParameterKey=AdminPassword,ParameterValue=$AdminPass"
        "ParameterKey=PaymentsMode,ParameterValue=$PayMode"
        "ParameterKey=RzpKeyId,ParameterValue=$RzpKeyId"
        "ParameterKey=RzpKeySecret,ParameterValue=$RzpKeySec"
        "ParameterKey=RzpWebhookSecret,ParameterValue=$RzpWhSec"
        "ParameterKey=RzpClientId,ParameterValue=$RzpClientId"
        "ParameterKey=RzpClientSecret,ParameterValue=$RzpClientSec"
        "ParameterKey=RzpOauthMode,ParameterValue=$RzpOauthMode"
        "ParameterKey=FileTtlMin,ParameterValue=$FileTtlMin"
        "ParameterKey=CleanupEverySec,ParameterValue=$CleanupSec"
    )

    Write-Host "==> Creating CloudFormation stack '$StackName' (RDS + App Runner takes ~8-12 min)..." -ForegroundColor Cyan
    aws cloudformation create-stack `
        --stack-name $StackName `
        --region $Region `
        --template-body "file://$TemplatePath" `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $Params | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "CloudFormation create-stack failed." }

    aws cloudformation wait stack-create-complete --stack-name $StackName --region $Region
    if ($LASTEXITCODE -ne 0) { throw "CloudFormation stack creation failed. Check AWS CloudFormation console events." }
}
else {
    Write-Host "==> Updating CloudFormation stack '$StackName' (preserving existing DBPassword/SecretKey unless specified)..." -ForegroundColor Cyan
    function ParamOrPrev([string]$key, [string]$val) {
        if ($val) { return "ParameterKey=$key,ParameterValue=$val" }
        return "ParameterKey=$key,UsePreviousValue=true"
    }

    $Params = @(
        "ParameterKey=AppName,ParameterValue=$AppName"
        "ParameterKey=EnvironmentName,ParameterValue=$EnvName"
        "ParameterKey=ImageUri,ParameterValue=$ImageLatest"
        "ParameterKey=AppEnv,ParameterValue=$AppEnv"
        (ParamOrPrev "BaseUrl" $BaseUrl)
        "ParameterKey=NetworkMode,ParameterValue=$NetworkMode"
        "ParameterKey=DBInstanceClass,ParameterValue=$DbClass"
        "ParameterKey=DBAllocatedStorage,ParameterValue=$DbStorage"
        "ParameterKey=DBUsername,ParameterValue=$DbUser"
        (ParamOrPrev "DBPassword" $DbPassword)
        (ParamOrPrev "SecretKey" $SecretKey)
        (ParamOrPrev "AdminPhone" $AdminPhone)
        (ParamOrPrev "AdminPassword" $AdminPass)
        "ParameterKey=PaymentsMode,ParameterValue=$PayMode"
        (ParamOrPrev "RzpKeyId" $RzpKeyId)
        (ParamOrPrev "RzpKeySecret" $RzpKeySec)
        (ParamOrPrev "RzpWebhookSecret" $RzpWhSec)
        (ParamOrPrev "RzpClientId" $RzpClientId)
        (ParamOrPrev "RzpClientSecret" $RzpClientSec)
        "ParameterKey=RzpOauthMode,ParameterValue=$RzpOauthMode"
        "ParameterKey=FileTtlMin,ParameterValue=$FileTtlMin"
        "ParameterKey=CleanupEverySec,ParameterValue=$CleanupSec"
    )

    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $UpdateOut = aws cloudformation update-stack `
        --stack-name $StackName `
        --region $Region `
        --template-body "file://$TemplatePath" `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $Params 2>&1
    $UpdateExit = $LASTEXITCODE
    $ErrorActionPreference = $prevPref
    if ($UpdateExit -ne 0) {
        if (($UpdateOut | Out-String) -match "No updates are to be performed") {
            Write-Host "Stack template/params unchanged; triggering App Runner deployment for new image..." -ForegroundColor Yellow
            $ServiceArn = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='AppRunnerServiceArn'].OutputValue" --output text
            aws apprunner start-deployment --service-arn $ServiceArn --region $Region | Out-Null
        } else {
            throw "CloudFormation update-stack failed: $UpdateOut"
        }
    } else {
        aws cloudformation wait stack-update-complete --stack-name $StackName --region $Region
        if ($LASTEXITCODE -ne 0) { throw "CloudFormation stack update failed." }
    }
}

# Read outputs
$ServiceUrl = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='ServiceUrl'].OutputValue" --output text
$BucketName = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='PrintFilesBucketName'].OutputValue" --output text
$DbEndpoint = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='DatabaseEndpoint'].OutputValue" --output text

# If BaseUrl wasn't specified, update stack BaseUrl to the generated App Runner HTTPS URL
if (-not $BaseUrl -and $ServiceUrl) {
    Write-Host "==> Setting BASE_URL to $ServiceUrl..." -ForegroundColor Cyan
    $PrevParams = @(
        "ParameterKey=AppName,UsePreviousValue=true"
        "ParameterKey=EnvironmentName,UsePreviousValue=true"
        "ParameterKey=ImageUri,UsePreviousValue=true"
        "ParameterKey=AppEnv,UsePreviousValue=true"
        "ParameterKey=BaseUrl,ParameterValue=$ServiceUrl"
        "ParameterKey=NetworkMode,UsePreviousValue=true"
        "ParameterKey=DBInstanceClass,UsePreviousValue=true"
        "ParameterKey=DBAllocatedStorage,UsePreviousValue=true"
        "ParameterKey=DBUsername,UsePreviousValue=true"
        "ParameterKey=DBPassword,UsePreviousValue=true"
        "ParameterKey=SecretKey,UsePreviousValue=true"
        "ParameterKey=AdminPhone,UsePreviousValue=true"
        "ParameterKey=AdminPassword,UsePreviousValue=true"
        "ParameterKey=PaymentsMode,UsePreviousValue=true"
        "ParameterKey=RzpKeyId,UsePreviousValue=true"
        "ParameterKey=RzpKeySecret,UsePreviousValue=true"
        "ParameterKey=RzpWebhookSecret,UsePreviousValue=true"
        "ParameterKey=RzpClientId,UsePreviousValue=true"
        "ParameterKey=RzpClientSecret,UsePreviousValue=true"
        "ParameterKey=RzpOauthMode,UsePreviousValue=true"
        "ParameterKey=FileTtlMin,UsePreviousValue=true"
        "ParameterKey=CleanupEverySec,UsePreviousValue=true"
    )
    aws cloudformation update-stack `
        --stack-name $StackName `
        --region $Region `
        --use-previous-template `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $PrevParams | Out-Null
    if ($LASTEXITCODE -eq 0) {
        aws cloudformation wait stack-update-complete --stack-name $StackName --region $Region
    }
}

$FinalUrl = if ($BaseUrl) { $BaseUrl.TrimEnd("/") } else { $ServiceUrl }

Write-Host ""
Write-Host "Deployment complete!" -ForegroundColor Green
Write-Host "  App URL      : $FinalUrl"
Write-Host "  Health check : $FinalUrl/health"
Write-Host "  Admin login  : $FinalUrl/platform/login.html"
Write-Host "  S3 Bucket    : $BucketName"
Write-Host "  RDS Endpoint : $DbEndpoint"
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Open $FinalUrl/platform/login.html and verify login."
Write-Host "  2. Update DEFAULT_SERVER in agent/config.py to '$FinalUrl/' and rebuild agent.zip if distributing the Windows agent."
Write-Host "  3. When ready for live payments, set Razorpay OAuth credentials (RZP_CLIENT_ID, RZP_CLIENT_SECRET, RZP_WEBHOOK_SECRET, RZP_KEY_ID, RZP_KEY_SECRET), PAYMENTS_MODE=oauth, APP_ENV=production in aws/deploy.env and re-run aws/deploy.ps1."
