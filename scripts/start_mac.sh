#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="finally"
CONTAINER_NAME="finally"
PORT=8000
URL="http://localhost:${PORT}"

# Resolve project root (parent of scripts/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${PROJECT_ROOT}/.env"

BUILD=false
for arg in "$@"; do
  if [ "$arg" = "--build" ]; then
    BUILD=true
  fi
done

# Check if image exists
IMAGE_EXISTS=$(docker images -q "${IMAGE_NAME}" 2>/dev/null)

if [ -z "${IMAGE_EXISTS}" ] || [ "${BUILD}" = "true" ]; then
  echo "Building Docker image: ${IMAGE_NAME}"
  docker build -t "${IMAGE_NAME}" "${PROJECT_ROOT}"
fi

# Check if container is already running
if docker ps --filter "name=^${CONTAINER_NAME}$" --format "{{.Names}}" | grep -q "^${CONTAINER_NAME}$"; then
  echo "Container '${CONTAINER_NAME}' is already running at ${URL}"
  exit 0
fi

# Remove stopped container with same name if it exists
if docker ps -a --filter "name=^${CONTAINER_NAME}$" --format "{{.Names}}" | grep -q "^${CONTAINER_NAME}$"; then
  echo "Removing stopped container '${CONTAINER_NAME}'"
  docker rm "${CONTAINER_NAME}"
fi

# Verify .env file exists
if [ ! -f "${ENV_FILE}" ]; then
  echo "Warning: .env file not found at ${ENV_FILE}"
  echo "Copy .env.example to .env and fill in your API keys before starting."
  exit 1
fi

echo "Starting FinAlly..."
docker run -d \
  --name "${CONTAINER_NAME}" \
  -v finally-data:/app/db \
  -p "${PORT}:${PORT}" \
  --env-file "${ENV_FILE}" \
  "${IMAGE_NAME}"

echo "FinAlly is running at ${URL}"

# Open browser on macOS
if [[ "$(uname)" == "Darwin" ]]; then
  open "${URL}" 2>/dev/null || true
fi
