#Requires -Version 5.0

$ContainerName = "finally"

# Stop running container
$Running = docker ps --filter "name=^${ContainerName}$" --format "{{.Names}}" 2>$null
if ($Running -eq $ContainerName) {
    Write-Host "Stopping container '$ContainerName'..."
    docker stop $ContainerName
} else {
    Write-Host "Container '$ContainerName' is not running."
}

# Remove stopped container
$Stopped = docker ps -a --filter "name=^${ContainerName}$" --format "{{.Names}}" 2>$null
if ($Stopped -eq $ContainerName) {
    Write-Host "Removing container '$ContainerName'..."
    docker rm $ContainerName
}

Write-Host "FinAlly stopped. Data volume 'finally-data' retained."
