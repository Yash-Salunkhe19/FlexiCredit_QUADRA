import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.access import require_passcode
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.limits import limit_uploads
from app.core.logging import configure_logging

logger = logging.getLogger("flexicredit.http")


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)
    hosted = settings.app_env == "production"
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "Shared Financial Intelligence Engine for the FlexiCredit worker app and lender dashboard. "
            "All data is synthetic. Decision support only: it never approves or rejects a loan."
        ),
        docs_url=None if hosted else "/docs",
        redoc_url=None if hosted else "/redoc",
        openapi_url=None if hosted else "/api/v1/openapi.json",
    )
    limit_uploads(app)
    # Added before CORS, which therefore answers preflight requests itself and lets the browser read a refusal.
    if settings.demo_access_token:
        require_passcode(app, settings.demo_access_token)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_methods=["*"], allow_headers=["*"])

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        request_id, start = str(uuid.uuid4()), time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "request",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": round((time.perf_counter() - start) * 1000, 1),
            },
        )
        return response

    register_error_handlers(app)
    app.include_router(api_router)
    return app
