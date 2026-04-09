"""Health check endpoint."""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(tags=["system"])


@router.get("/api/health")
async def health_check():
    """Health check for Docker/deployment."""
    return {"status": "ok"}
