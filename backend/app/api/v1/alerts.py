from fastapi import APIRouter

from app.api.deps import Db, PathWorker
from app.core.responses import ApiResponse, ok
from app.engine.shocks import detect_shocks
from app.models.enums import Language
from app.schemas.alerts import AlertOut, AlertsOut
from app.services.affordability import financials_for
from app.services.assessments import to_out

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("/{worker_id}")
def get_alerts(
    worker: PathWorker, db: Db, include_past: bool = False, language: Language | None = None
) -> ApiResponse[AlertsOut]:
    """Early warnings. By default only those that still apply at the end of the recorded data."""
    f = financials_for(db, worker)
    lang = language or worker.preferred_language
    return ok(
        AlertsOut(
            worker_id=worker.id,
            alerts=[
                AlertOut(
                    rule=a.rule,
                    severity=a.severity,
                    on=a.on,
                    is_current=a.is_current,
                    message=to_out(a.message.code, a.message.params, lang),
                )
                for a in detect_shocks(f.records.flows, f.income, f.inputs)
                if include_past or a.is_current
            ],
        )
    )
