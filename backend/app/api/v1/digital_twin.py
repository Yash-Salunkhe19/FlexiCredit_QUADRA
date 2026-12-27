from fastapi import APIRouter

from app.api.deps import Db, User, load_worker
from app.core.errors import UnprocessableError
from app.core.responses import ApiResponse, ok
from app.engine.twin import WhatIf, simulate
from app.schemas.twin import TwinOut, TwinRequest
from app.services.affordability import financials_for
from app.services.stress import scenario_incomes

router = APIRouter(prefix="/digital-twin", tags=["digital twin"])


@router.post("/simulate")
def run_simulation(data: TwinRequest, db: Db, user: User) -> ApiResponse[TwinOut]:
    """Compare the current position with a hypothetical one. Read-only: the profile is never changed."""
    worker = load_worker(db, user, data.worker_id)
    f = financials_for(db, worker, data.proposed_emi)
    shares = {s.source_id: s.share_pct for s in f.income.sources if s.source_id}
    unknown = set(data.payout_reductions_pct) - set(shares)
    if unknown:
        raise UnprocessableError("No earnings are recorded for some sources.", [{"source_id": s} for s in sorted(unknown)])
    what_if = WhatIf(**data.model_dump(exclude={"worker_id", "proposed_emi"}))
    return ok(TwinOut.model_validate(simulate(f.inputs, scenario_incomes(worker, f), what_if, shares)))
