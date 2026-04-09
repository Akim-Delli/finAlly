#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="finally"

# Stop running container
if docker ps --filter "name=^${CONTAINER_NAME}$" --format "{{.Names}}" | grep -q "^${CONTAINER_NAME}$"; then
  echo "Stopping container '${CONTAINER_NAME}'..."
  docker stop "${CONTAINER_NAME}"
else
  echo "Container '${CONTAINER_NAME}' is not running."
fi

# Remove stopped container
if docker ps -a --filter "name=^${CONTAINER_NAME}$" --format "{{.Names}}" | grep -q "^${CONTAINER_NAME}$"; then
  echo "Removing container '${CONTAINER_NAME}'..."
  docker rm "${CONTAINER_NAME}"
fi

echo "FinAlly stopped. Data volume 'finally-data' retained."
