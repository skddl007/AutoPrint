#Requires -Version 5.1
<#
.SYNOPSIS
  End-to-end AWS deployment for QR Print SaaS (ECR + ECS Express Mode + RDS PostgreSQL + S3 + Secrets Manager).
.DESCRIPTION
  Reads optional configuration from aws/deploy.env (see aws/deploy.env.example),
  builds & pushes the Docker image to Amazon ECR, deploys or updates the CloudFormation stack,
  and automatically sets BASE_URL to the ECS Express Mode HTTPS URL if no custom domain is provided.
#>
param(
    [switch]$SkipBuild
)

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

# Resolve AWS CLI executable (supports per-user AWSCLIV2 installs)
$AwsCmd = Get-Command aws -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $AwsCmd) {
    $Candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Amazon\AWSCLIV2\aws.exe"),
        "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
    )
    foreach ($c in $Candidates) {
        if ($c -and (Test-Path $c)) { $AwsCmd = $c; break }
    }
}
if (-not $AwsCmd) {
    throw "AWS CLI v2 not found. Install it from https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html"
}

$AwsProfile = Get-Cfg "AWS_PROFILE" ""
if ($AwsProfile) {
    [Environment]::SetEnvironmentVariable("AWS_PROFILE", $AwsProfile, "Process")
}

$Region       = Get-Cfg "AWS_REGION" "ap-southeast-2"
$AppName      = Get-Cfg "APP_NAME" "qr-print"
$EnvName      = Get-Cfg "ENV_NAME" "prod"
$StackName    = "$AppName-$EnvName"
$RepoName     = $AppName
$NetworkMode  = Get-Cfg "NETWORK_MODE" "private-db"
$TaskCpu      = Get-Cfg "TASK_CPU" "512"
$TaskMemory   = Get-Cfg "TASK_MEMORY" "1024"
$DbClass      = Get-Cfg "DB_INSTANCE_CLASS" "db.t4g.micro"
$DbStorage    = Get-Cfg "DB_ALLOCATED_STORAGE" "20"
$DbUser       = Get-Cfg "DB_USERNAME" "printsaas"
$DbPassword   = Get-Cfg "DB_PASSWORD" ""
$SecretKey    = Get-Cfg "SECRET_KEY" ""
$AppEnv       = Get-Cfg "APP_ENV" "dev"
$BaseUrl      = Get-Cfg "BASE_URL" ""
$FrontendUrl  = Get-Cfg "FRONTEND_URL" ""
$CorsOrigins  = Get-Cfg "CORS_ORIGINS" ""
$CookieDomain = Get-Cfg "COOKIE_DOMAIN" ""
$ServeFront   = Get-Cfg "SERVE_FRONTEND" "false"
$AdminPhone   = Get-Cfg "ADMIN_PHONE" ""
$AdminPass    = Get-Cfg "ADMIN_PASSWORD" ""
$PayProvider  = Get-Cfg "PAYMENT_PROVIDER" "cashfree"
$PayMode      = Get-Cfg "PAYMENTS_MODE" "fake"
$CfEnv        = Get-Cfg "CF_ENV" "sandbox"
$CfMode       = Get-Cfg "CF_MODE" "easy_split"
$CfClientId   = Get-Cfg "CF_CLIENT_ID" ""
$CfClientSec  = Get-Cfg "CF_CLIENT_SECRET" ""
$CfWhSec      = Get-Cfg "CF_WEBHOOK_SECRET" ""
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
$AccountId = & $AwsCmd sts get-caller-identity --query Account --output text
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($AccountId)) {
    throw "AWS CLI is not authenticated. Run 'aws login' first."
}
if (-not $SkipBuild -and -not (Test-ExternalOk { docker info })) {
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
if (-not (Test-ExternalOk { & $AwsCmd ecr describe-repositories --repository-names $RepoName --region $Region })) {
    & $AwsCmd ecr create-repository --repository-name $RepoName --region $Region --image-scanning-configuration scanOnPush=true | Out-Null
    $LifecyclePolicy = '{"rules":[{"rulePriority":1,"description":"Keep last 10 images","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}'
    $LifecycleFile = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($LifecycleFile, $LifecyclePolicy)
        & $AwsCmd ecr put-lifecycle-policy --repository-name $RepoName --region $Region --lifecycle-policy-text "file://$LifecycleFile" | Out-Null
    } finally {
        Remove-Item $LifecycleFile -ErrorAction SilentlyContinue
    }
}

if ($SkipBuild) {
    Write-Host "==> Skipping Docker build/push (-SkipBuild); deploying $ImageLatest..." -ForegroundColor Yellow
} else {
    Write-Host "==> Logging into ECR and building linux/amd64 container..." -ForegroundColor Cyan
    $PrevDockerConfig = $env:DOCKER_CONFIG
    $TempDockerConfig = Join-Path ([System.IO.Path]::GetTempPath()) ("qrprint-docker-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $TempDockerConfig -Force | Out-Null
    try {
        $env:DOCKER_CONFIG = $TempDockerConfig
        $EcrPass = (& $AwsCmd ecr get-login-password --region $Region | Out-String).Trim()
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($EcrPass)) { throw "Failed to get ECR login password." }

        $AuthBytes = [System.Text.Encoding]::UTF8.GetBytes("AWS:$EcrPass")
        $AuthB64 = [Convert]::ToBase64String($AuthBytes)
        $DockerCfgJson = @{
            auths = @{
                $Registry = @{ auth = $AuthB64 }
                "https://$Registry" = @{ auth = $AuthB64 }
            }
        } | ConvertTo-Json -Depth 4
        [System.IO.File]::WriteAllText((Join-Path $TempDockerConfig "config.json"), $DockerCfgJson)

        docker --config $TempDockerConfig build --target backend --platform linux/amd64 --load -t $ImageLatest -t $ImageTagged .
        if ($LASTEXITCODE -ne 0) { throw "Docker build failed." }

        docker --config $TempDockerConfig push $ImageLatest
        if ($LASTEXITCODE -ne 0) { throw "Docker push (:latest) failed." }
        docker --config $TempDockerConfig push $ImageTagged
        if ($LASTEXITCODE -ne 0) { throw "Docker push (:$GitSha) failed." }
    } finally {
        if ($null -eq $PrevDockerConfig) {
            Remove-Item Env:DOCKER_CONFIG -ErrorAction SilentlyContinue
        } else {
            $env:DOCKER_CONFIG = $PrevDockerConfig
        }
        Remove-Item -Path $TempDockerConfig -Recurse -Force -ErrorAction SilentlyContinue
    }
}

# Check if CloudFormation stack already exists
$StackExists = Test-ExternalOk { & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region }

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
        "ParameterKey=TaskCpu,ParameterValue=$TaskCpu"
        "ParameterKey=TaskMemory,ParameterValue=$TaskMemory"
        "ParameterKey=AppEnv,ParameterValue=$AppEnv"
        "ParameterKey=BaseUrl,ParameterValue=$BaseUrl"
        "ParameterKey=FrontendUrl,ParameterValue=$FrontendUrl"
        "ParameterKey=CorsOrigins,ParameterValue=$CorsOrigins"
        "ParameterKey=CookieDomain,ParameterValue=$CookieDomain"
        "ParameterKey=ServeFrontend,ParameterValue=$ServeFront"
        "ParameterKey=NetworkMode,ParameterValue=$NetworkMode"
        "ParameterKey=DBInstanceClass,ParameterValue=$DbClass"
        "ParameterKey=DBAllocatedStorage,ParameterValue=$DbStorage"
        "ParameterKey=DBUsername,ParameterValue=$DbUser"
        "ParameterKey=DBPassword,ParameterValue=$DbPassword"
        "ParameterKey=SecretKey,ParameterValue=$SecretKey"
        "ParameterKey=AdminPhone,ParameterValue=$AdminPhone"
        "ParameterKey=AdminPassword,ParameterValue=$AdminPass"
        "ParameterKey=PaymentProvider,ParameterValue=$PayProvider"
        "ParameterKey=PaymentsMode,ParameterValue=$PayMode"
        "ParameterKey=CfEnv,ParameterValue=$CfEnv"
        "ParameterKey=CfMode,ParameterValue=$CfMode"
        "ParameterKey=CfClientId,ParameterValue=$CfClientId"
        "ParameterKey=CfClientSecret,ParameterValue=$CfClientSec"
        "ParameterKey=CfWebhookSecret,ParameterValue=$CfWhSec"
        "ParameterKey=RzpKeyId,ParameterValue=$RzpKeyId"
        "ParameterKey=RzpKeySecret,ParameterValue=$RzpKeySec"
        "ParameterKey=RzpWebhookSecret,ParameterValue=$RzpWhSec"
        "ParameterKey=RzpClientId,ParameterValue=$RzpClientId"
        "ParameterKey=RzpClientSecret,ParameterValue=$RzpClientSec"
        "ParameterKey=RzpOauthMode,ParameterValue=$RzpOauthMode"
        "ParameterKey=FileTtlMin,ParameterValue=$FileTtlMin"
        "ParameterKey=CleanupEverySec,ParameterValue=$CleanupSec"
    )

    Write-Host "==> Creating CloudFormation stack '$StackName' (RDS + ECS Express Mode takes ~8-12 min)..." -ForegroundColor Cyan
    & $AwsCmd cloudformation create-stack `
        --stack-name $StackName `
        --region $Region `
        --template-body "file://$TemplatePath" `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $Params | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "CloudFormation create-stack failed." }

    & $AwsCmd cloudformation wait stack-create-complete --stack-name $StackName --region $Region
    if ($LASTEXITCODE -ne 0) { throw "CloudFormation stack creation failed. Check AWS CloudFormation console events." }
}
else {
    $CurrentStatus = (& $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].StackStatus" --output text)
    if ($CurrentStatus -match "IN_PROGRESS$") {
        Write-Host "==> Stack '$StackName' is currently $CurrentStatus; waiting for it to finish..." -ForegroundColor Yellow
        & $AwsCmd cloudformation wait stack-update-complete --stack-name $StackName --region $Region
        if ($LASTEXITCODE -ne 0) { throw "Previous CloudFormation stack update failed." }
    }
    Write-Host "==> Updating CloudFormation stack '$StackName' (preserving existing DBPassword/SecretKey unless specified)..." -ForegroundColor Cyan
    $ExistingKeysRaw = & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Parameters[].ParameterKey" --output text
    $ExistingKeys = @()
    if ($LASTEXITCODE -eq 0 -and $ExistingKeysRaw) {
        $ExistingKeys = $ExistingKeysRaw -split "\s+"
    }
    function ParamOrPrev([string]$key, [string]$val) {
        if ($val) { return "ParameterKey=$key,ParameterValue=$val" }
        if ($ExistingKeys -contains $key) { return "ParameterKey=$key,UsePreviousValue=true" }
        return "ParameterKey=$key,ParameterValue="
    }

    $Params = @(
        "ParameterKey=AppName,ParameterValue=$AppName"
        "ParameterKey=EnvironmentName,ParameterValue=$EnvName"
        "ParameterKey=ImageUri,ParameterValue=$ImageLatest"
        "ParameterKey=TaskCpu,ParameterValue=$TaskCpu"
        "ParameterKey=TaskMemory,ParameterValue=$TaskMemory"
        "ParameterKey=AppEnv,ParameterValue=$AppEnv"
        (ParamOrPrev "BaseUrl" $BaseUrl)
        (ParamOrPrev "FrontendUrl" $FrontendUrl)
        (ParamOrPrev "CorsOrigins" $CorsOrigins)
        (ParamOrPrev "CookieDomain" $CookieDomain)
        "ParameterKey=ServeFrontend,ParameterValue=$ServeFront"
        "ParameterKey=NetworkMode,ParameterValue=$NetworkMode"
        "ParameterKey=DBInstanceClass,ParameterValue=$DbClass"
        "ParameterKey=DBAllocatedStorage,ParameterValue=$DbStorage"
        "ParameterKey=DBUsername,ParameterValue=$DbUser"
        (ParamOrPrev "DBPassword" $DbPassword)
        (ParamOrPrev "SecretKey" $SecretKey)
        (ParamOrPrev "AdminPhone" $AdminPhone)
        (ParamOrPrev "AdminPassword" $AdminPass)
        "ParameterKey=PaymentProvider,ParameterValue=$PayProvider"
        "ParameterKey=PaymentsMode,ParameterValue=$PayMode"
        "ParameterKey=CfEnv,ParameterValue=$CfEnv"
        "ParameterKey=CfMode,ParameterValue=$CfMode"
        (ParamOrPrev "CfClientId" $CfClientId)
        (ParamOrPrev "CfClientSecret" $CfClientSec)
        (ParamOrPrev "CfWebhookSecret" $CfWhSec)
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
    $UpdateOut = & $AwsCmd cloudformation update-stack `
        --stack-name $StackName `
        --region $Region `
        --template-body "file://$TemplatePath" `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $Params 2>&1
    $UpdateExit = $LASTEXITCODE
    $ErrorActionPreference = $prevPref
    if ($UpdateExit -ne 0) {
        if (($UpdateOut | Out-String) -match "No updates are to be performed") {
            Write-Host "Stack template/params unchanged; forcing new ECS deployment..." -ForegroundColor Yellow
            $ClusterName = & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='EcsClusterName'].OutputValue" --output text
            & $AwsCmd ecs update-service --cluster $ClusterName --service $StackName --force-new-deployment --region $Region | Out-Null
            & $AwsCmd ecs wait services-stable --cluster $ClusterName --services $StackName --region $Region
        } else {
            throw "CloudFormation update-stack failed: $UpdateOut"
        }
    } else {
        & $AwsCmd cloudformation wait stack-update-complete --stack-name $StackName --region $Region
        if ($LASTEXITCODE -ne 0) { throw "CloudFormation stack update failed." }
    }
}

# Read outputs
$ServiceEndpoint = & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='ServiceEndpoint'].OutputValue" --output text
$BucketName = & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='PrintFilesBucketName'].OutputValue" --output text
$DbEndpoint = & $AwsCmd cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='DatabaseEndpoint'].OutputValue" --output text

if ($ServiceEndpoint) {
    $ServiceEndpoint = $ServiceEndpoint.TrimEnd("/")
    if (-not $ServiceEndpoint.StartsWith("http")) {
        $ServiceUrl = "https://$ServiceEndpoint"
    } else {
        $ServiceUrl = $ServiceEndpoint
    }
} else {
    $ServiceUrl = ""
}

# If BaseUrl wasn't specified, update stack BaseUrl to the generated ECS Express Mode HTTPS URL
if (-not $BaseUrl -and $ServiceUrl) {
    Write-Host "==> Setting BASE_URL to $ServiceUrl..." -ForegroundColor Cyan
    $PrevParams = @(
        "ParameterKey=AppName,UsePreviousValue=true"
        "ParameterKey=EnvironmentName,UsePreviousValue=true"
        "ParameterKey=ImageUri,UsePreviousValue=true"
        "ParameterKey=TaskCpu,UsePreviousValue=true"
        "ParameterKey=TaskMemory,UsePreviousValue=true"
        "ParameterKey=AppEnv,UsePreviousValue=true"
        "ParameterKey=BaseUrl,ParameterValue=$ServiceUrl"
        "ParameterKey=FrontendUrl,UsePreviousValue=true"
        "ParameterKey=CorsOrigins,UsePreviousValue=true"
        "ParameterKey=CookieDomain,UsePreviousValue=true"
        "ParameterKey=ServeFrontend,UsePreviousValue=true"
        "ParameterKey=NetworkMode,UsePreviousValue=true"
        "ParameterKey=DBInstanceClass,UsePreviousValue=true"
        "ParameterKey=DBAllocatedStorage,UsePreviousValue=true"
        "ParameterKey=DBBackupRetentionPeriod,UsePreviousValue=true"
        "ParameterKey=DBUsername,UsePreviousValue=true"
        "ParameterKey=DBPassword,UsePreviousValue=true"
        "ParameterKey=SecretKey,UsePreviousValue=true"
        "ParameterKey=AdminPhone,UsePreviousValue=true"
        "ParameterKey=AdminPassword,UsePreviousValue=true"
        "ParameterKey=PaymentProvider,UsePreviousValue=true"
        "ParameterKey=PaymentsMode,UsePreviousValue=true"
        "ParameterKey=CfEnv,UsePreviousValue=true"
        "ParameterKey=CfMode,UsePreviousValue=true"
        "ParameterKey=CfClientId,UsePreviousValue=true"
        "ParameterKey=CfClientSecret,UsePreviousValue=true"
        "ParameterKey=CfWebhookSecret,UsePreviousValue=true"
        "ParameterKey=RzpKeyId,UsePreviousValue=true"
        "ParameterKey=RzpKeySecret,UsePreviousValue=true"
        "ParameterKey=RzpWebhookSecret,UsePreviousValue=true"
        "ParameterKey=RzpClientId,UsePreviousValue=true"
        "ParameterKey=RzpClientSecret,UsePreviousValue=true"
        "ParameterKey=RzpOauthMode,UsePreviousValue=true"
        "ParameterKey=FileTtlMin,UsePreviousValue=true"
        "ParameterKey=CleanupEverySec,UsePreviousValue=true"
    )
    & $AwsCmd cloudformation update-stack `
        --stack-name $StackName `
        --region $Region `
        --use-previous-template `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameters $PrevParams | Out-Null
    if ($LASTEXITCODE -eq 0) {
        & $AwsCmd cloudformation wait stack-update-complete --stack-name $StackName --region $Region
    }
}

$FinalUrl = if ($BaseUrl) { $BaseUrl.TrimEnd("/") } else { $ServiceUrl }
$FinalFeUrl = if ($FrontendUrl) { $FrontendUrl.TrimEnd("/") } else { $FinalUrl }

Write-Host ""
Write-Host "Backend deployment complete!" -ForegroundColor Green
Write-Host "  Backend API  : $FinalUrl"
Write-Host "  Frontend URL : $FinalFeUrl"
Write-Host "  Health check : $FinalUrl/health"
Write-Host "  Admin login  : $FinalFeUrl/platform/login.html"
Write-Host "  S3 Bucket    : $BucketName"
Write-Host "  RDS Endpoint : $DbEndpoint"
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. In Vercel (Root Directory: frontend), set VITE_API_BASE_URL=$FinalUrl and deploy."
Write-Host "  2. Open $FinalFeUrl/platform/login.html and verify login."
Write-Host "  3. Point agent/config.py DEFAULT_SERVER to '$FinalUrl/' and rebuild agent.zip if distributing the Windows agent."
