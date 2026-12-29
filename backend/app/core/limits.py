"""Refuses oversized uploads before they are received."""

from fastapi import FastAPI, Request

from app.core.errors import _respond

UPLOAD_PATH = "/api/v1/repayments"
MAX_BODY_BYTES = 5 * 1024 * 1024 + 64 * 1024  # one receipt and its form fields


def limit_uploads(app: FastAPI) -> None:
    @app.middleware("http")
    async def check_length(request: Request, call_next):
        if request.url.path.startswith(UPLOAD_PATH) and request.method in ("POST", "PUT"):
            length = request.headers.get("Content-Length", "")
            if not length.isdigit():
                return _respond(411, "length_required", "The upload must state its size.")
            if int(length) > MAX_BODY_BYTES:
                return _respond(413, "evidence_too_large", "The image is larger than 5 MB.")
        return await call_next(request)
