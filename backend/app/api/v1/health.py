from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.responses import ApiResponse, ok
from app.db.session import get_db

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
def health() -> ApiResponse[dict[str, str]]:
    s = get_settings()
    return ok({"status": "ok", "service": s.app_name, "environment": s.app_env})


@router.get("/database")
def database_health(db: Session = Depends(get_db)) -> ApiResponse[dict[str, str]]:
    # A connection failure raises OperationalError, which the central handler maps to 503.
    db.execute(text("SELECT 1"))
    return ok({"status": "ok", "database": "connected"})
