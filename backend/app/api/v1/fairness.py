from fastapi import APIRouter

from app.api.deps import Db, Lender, load_worker
from app.core.responses import ApiResponse, ok
from app.schemas.fairness import FairnessOut, FairnessRequest, ProfileFairness
from app.services.fairness import check_worker

router = APIRouter(prefix="/fairness", tags=["fairness"])


@router.post("/check")
def check(data: FairnessRequest, db: Db, user: Lender) -> ApiResponse[FairnessOut]:
    """Assess each profile under all four category labels and report anything that differs."""
    profiles = []
    for worker_id in dict.fromkeys(data.worker_ids):
        result = check_worker(db, load_worker(db, user, worker_id))
        profiles.append(
            ProfileFairness.model_validate(
                {
                    "worker_id": worker_id,
                    "consistent": result.consistent,
                    "outcomes": result.outcomes,
                    "differences": result.differences,
                }
            )
        )
    different = sum(not p.consistent for p in profiles)
    return ok(FairnessOut(profiles_checked=len(profiles), profiles_with_differences=different, profiles=profiles))
