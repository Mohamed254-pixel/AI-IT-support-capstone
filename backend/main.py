"""FastAPI entry point. Run with: uvicorn backend.main:app --reload."""

from fastapi import FastAPI

from backend.core.config import get_settings

app = FastAPI(title=get_settings().app_name, debug=get_settings().debug)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    """Report API liveness; this does not check database or agent readiness."""
    return {"status": "ok"}
