"""Application errors and the handlers that turn every failure into the standard envelope."""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException

from app.core.responses import ApiResponse, ErrorInfo

logger = logging.getLogger("flexicredit.errors")


class AppError(Exception):
    status_code = 400
    code = "bad_request"

    def __init__(self, message: str, details: list[dict[str, Any]] | None = None):
        super().__init__(message)
        self.message = message
        self.details = details or []


class NotFoundError(AppError):
    status_code, code = 404, "not_found"


class ConflictError(AppError):
    status_code, code = 409, "conflict"


class ForbiddenError(AppError):
    status_code, code = 403, "forbidden"


class UnauthorizedError(AppError):
    status_code, code = 401, "unauthorized"


class UnprocessableError(AppError):
    status_code, code = 422, "unprocessable"


class ServiceUnavailableError(AppError):
    status_code, code = 503, "service_unavailable"


def _respond(status: int, code: str, message: str, details: list[dict[str, Any]] | None = None) -> JSONResponse:
    error = ErrorInfo(code=code, message=message, details=details or [])
    body = ApiResponse[None](success=False, error=error)
    return JSONResponse(status_code=status, content=body.model_dump(mode="json"))


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError) -> JSONResponse:
        return _respond(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = [{"field": ".".join(str(p) for p in e["loc"]), "message": e["msg"], "type": e["type"]} for e in exc.errors()]
        return _respond(422, "validation_error", "The request is not valid.", details)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return _respond(exc.status_code, code, str(exc.detail))

    @app.exception_handler(OperationalError)
    async def database_error(_: Request, exc: OperationalError) -> JSONResponse:
        logger.error("Database operation failed", exc_info=exc, extra={"error_code": "database_unavailable"})
        return _respond(503, "database_unavailable", "The database is currently unavailable.")

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled error", exc_info=exc, extra={"error_code": "internal_error"})
        return _respond(500, "internal_error", "An unexpected error occurred.")
