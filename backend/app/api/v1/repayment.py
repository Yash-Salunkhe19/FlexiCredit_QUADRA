from fastapi import APIRouter

from app.api.deps import Db, User, load_worker
from app.core.errors import UnprocessableError
from app.core.responses import ApiResponse, ok
from app.engine.affordability import calculate_affordability
from app.engine.repayment import due_date_options, plan_repayment, principal_for
from app.schemas.repayment import RepaymentOut, RepaymentPlanOut, RepaymentRequest
from app.services.affordability import financials_for
from app.services.stress import stress_for

router = APIRouter(prefix="/repayment", tags=["repayment"])


@router.post("/options")
def compare_options(data: RepaymentRequest, db: Db, user: User) -> ApiResponse[RepaymentOut]:
    """Compare hypothetical durations, instalments and due dates. No real schedule is changed."""
    w = load_worker(db, user, data.worker_id)
    rate = w.proposed_annual_rate_pct if data.annual_rate_pct is None else data.annual_rate_pct
    if rate is None:
        raise UnprocessableError("Provide annual_rate_pct: this worker has no stored rate.")
    if data.principal is not None:
        principal, basis = data.principal, "given"
    elif w.proposed_emi and w.proposed_tenure_months and w.proposed_annual_rate_pct is not None:
        principal = principal_for(w.proposed_emi, w.proposed_annual_rate_pct, w.proposed_tenure_months)
        basis = "derived_from_proposed_emi"
    else:
        raise UnprocessableError("Provide principal: this worker has no stored proposed loan terms.")
    f = financials_for(db, w)
    plan = plan_repayment(
        principal, rate, data.tenures_months, data.instalments, calculate_affordability(f.inputs),
        stress_for(w, f).scenarios, due_date_options(f.records.cleaned, data.due_days), data.constraint,
    )  # fmt: skip
    return ok(
        RepaymentOut(
            worker_id=w.id,
            principal=principal,
            annual_rate_pct=rate,
            principal_basis=basis,
            plan=RepaymentPlanOut.model_validate(plan),
        )
    )
