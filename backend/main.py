"""FastAPI entry point. Run with: uvicorn backend.main:app --reload."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.api.agent_routes import router as agent_router
from backend.api.errors import SupportServiceError
from backend.api.routes import router
from backend.core.config import get_settings

app = FastAPI(title=get_settings().app_name, debug=get_settings().debug)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)
app.include_router(router)
app.include_router(agent_router)


def error_response(status: int, code: str, message: str, fields=None):
    return JSONResponse(
        status_code=status,
        content={
            "error": {
                "code": code,
                "message": message,
                "fields": fields or {},
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, error: StarletteHTTPException):
    codes = {404: "NOT_FOUND", 422: "VALIDATION_ERROR", 503: "SERVICE_UNAVAILABLE"}
    return error_response(
        error.status_code,
        error.code
        if isinstance(error, SupportServiceError)
        else codes.get(error.status_code, "REQUEST_ERROR"),
        str(error.detail),
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    fields = {".".join(str(part) for part in item["loc"]): item["type"] for item in error.errors()}
    return error_response(422, "VALIDATION_ERROR", "Request validation failed", fields)


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, error: SQLAlchemyError):
    if isinstance(error, IntegrityError):
        return error_response(409, "CONFLICT", "The request conflicts with stored data")
    return error_response(503, "DATABASE_UNAVAILABLE", "Database is unavailable; check local setup")


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    """Report API liveness; this does not check database or agent readiness."""
    return {"status": "ok"}
