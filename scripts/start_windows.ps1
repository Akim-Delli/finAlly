#Requires -Version 5.0
param(
    [switch]$Build
)

$ImageName = "finally"
$ContainerName = "finally"
$Port = 8000
$Url = "http://localhost:$Port"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$EnvFile = Join-Path $ProjectRoot ".env"

# Check if image exists
$ImageExists = docker images -q $ImageName 2>$null

if (-not $ImageExists -or $Build) {
    Write-Host "Building Docker image: $ImageName"
    docker build -t $ImageName $ProjectRoot
}

# Check if container is already running
$Running = docker ps --filter "name=^${ContainerName}$" --format "{{.Names}}" 2>$null
if ($Running -eq $ContainerName) {
    Write-Host "Container '$ContainerName' is already running at $Url"
    exit 0
}

# Remove stopped container with same name if it exists
$Stopped = docker ps -a --filter "name=^${ContainerName}$" --format "{{.Names}}" 2>$null
if ($Stopped -eq $ContainerName) {
    Write-Host "Removing stopped container '$ContainerName'"
    docker rm $ContainerName
}

# Verify .env file exists
if (-not (Test-Path $EnvFile)) {
    Write-Host "Warning: .env file not found at $EnvFile"
    Write-Host "Copy .env.example to .env and fill in your API keys before starting."
    exit 1
}

Write-Host "Starting FinAlly..."
docker run -d `
    --name $ContainerName `
    -v finally-data:/app/db `
    -p "${Port}:${Port}" `
    --env-file $EnvFile `
    $ImageName

Write-Host "FinAlly is running at $Url"
Start-Process $Url
