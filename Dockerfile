# Stage 1: Build Next.js frontend as static export
FROM node:lts-slim AS frontend-builder

WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install

COPY frontend/ ./
RUN npm run build


# Stage 2: Python backend serving static files + API
FROM python:3.12-slim

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Mirror the project layout so path resolution in main.py works correctly.
# main.py computes _PROJECT_ROOT as Path(__file__).parent.parent.parent
# With app/main.py at /app/backend/app/main.py, _PROJECT_ROOT resolves to /app
WORKDIR /app

# Install Python dependencies into /app/backend/.venv
COPY backend/pyproject.toml backend/uv.lock backend/
RUN cd backend && uv sync --no-dev --frozen

# Copy backend source
COPY backend/app backend/app
COPY backend/db backend/db

# Copy frontend static export to /app/frontend/out (where main.py looks for it)
COPY --from=frontend-builder /build/frontend/out frontend/out

# Runtime data directory for SQLite volume mount
RUN mkdir -p /app/db

EXPOSE 8000

# Use the venv's uvicorn directly; run from /app/backend so 'app' package is importable
CMD ["/app/backend/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--app-dir", "/app/backend"]
