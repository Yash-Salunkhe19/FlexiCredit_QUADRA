"""The single response envelope used by every endpoint."""

from typing import Any

from pydantic import BaseModel


class ErrorInfo(BaseModel):
    code: str
    message: str
    details: list[dict[str, Any]] = []


class ApiResponse[T](BaseModel):
    success: bool = True
    data: T | None = None
    error: ErrorInfo | None = None


def ok[T](data: T) -> ApiResponse[T]:
    return ApiResponse(data=data)
