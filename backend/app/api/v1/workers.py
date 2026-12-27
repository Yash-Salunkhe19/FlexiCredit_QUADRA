from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import Db, Lender, PathWorker, User
from app.core.responses import ApiResponse, ok
from app.models.enums import Category
from app.schemas.workers import FinancialProfile, TransactionList, WorkerCreate, WorkerList, WorkerOut
from app.services import workers as service

router = APIRouter(prefix="/workers", tags=["workers"])


@router.post("", status_code=201)
def create_worker(data: WorkerCreate, db: Db, _: Lender) -> ApiResponse[WorkerOut]:
    """Create a synthetic worker profile."""
    return ok(service.worker_out(service.create_worker(db, data)))


@router.get("")
def list_applicants(
    db: Db,
    _: Lender,
    category: Category | None = None,
    search: Annotated[str | None, Query(max_length=120)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApiResponse[WorkerList]:
    items, total = service.list_workers(db, category, search, limit, offset)
    return ok(WorkerList(items=items, total=total))


@router.get("/{worker_id}")
def get_worker(worker: PathWorker) -> ApiResponse[WorkerOut]:
    return ok(service.worker_out(worker))


@router.get("/{worker_id}/transactions")
def get_transactions(
    worker: PathWorker,
    db: Db,
    user: User,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApiResponse[TransactionList]:
    rows, total = service.list_transactions(db, worker.id, limit, offset)
    return ok(TransactionList(items=[service.transaction_out(t, user.role) for t in rows], total=total))


@router.get("/{worker_id}/financial-profile")
def get_financial_profile(worker: PathWorker, db: Db) -> ApiResponse[FinancialProfile]:
    return ok(service.financial_profile(db, worker))
