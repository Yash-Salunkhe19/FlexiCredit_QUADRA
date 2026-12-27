from datetime import date

from app.engine.shocks import Severity
from app.schemas.assessments import MessageOut
from app.schemas.common import ApiModel


class AlertOut(ApiModel):
    rule: str
    severity: Severity
    on: date | None
    is_current: bool
    message: MessageOut


class AlertsOut(ApiModel):
    worker_id: str
    alerts: list[AlertOut]
    disclaimer: str = "Alerts describe cash-flow changes in past records. They do not predict loan default."
