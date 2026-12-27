"""Shared demo passcode for a hosted demonstration.

This keeps strangers out. It is NOT user authentication: everyone uses the same passcode, and whoever has it can still
claim any role or worker id (see app/api/deps.py). Synthetic data only.
"""

import secrets

from fastapi import FastAPI, Request
from pydantic import SecretStr

from app.core.errors import _respond

# Says only that the service is running. It never touches the database, so checking it cannot keep a sleeping one awake.
PUBLIC_PATHS = {"/api/v1/health"}


def require_passcode(app: FastAPI, passcode: SecretStr) -> None:
    """Refuse every request without the passcode, before its body is read or its address is looked up."""
    expected = passcode.get_secret_value().encode()

    @app.middleware("http")
    async def check_passcode(request: Request, call_next):
        if request.url.path not in PUBLIC_PATHS:
            scheme, _, given = request.headers.get("Authorization", "").partition(" ")
            if scheme.lower() != "bearer" or not secrets.compare_digest(given.strip().encode(), expected):
                response = _respond(401, "access_denied", "The demo passcode is missing or not correct.")
                response.headers["WWW-Authenticate"] = "Bearer"
                return response
        return await call_next(request)
