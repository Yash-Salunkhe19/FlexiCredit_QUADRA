"""Scoped demo access.

This is NOT authentication: the caller states a role through headers so that the two interfaces can be
shown role-appropriate data. It must be replaced by real sign-in before any non-synthetic use.
"""

from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends, Header, Path
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError, UnauthorizedError
from app.db.session import get_db
from app.models import Worker

Db = Annotated[Session, Depends(get_db)]


@dataclass(frozen=True)
class DemoUser:
    role: Literal["worker", "lender"]
    worker_id: str | None = None

    def check_worker(self, worker_id: str) -> None:
        if self.role == "worker" and self.worker_id != worker_id:
            raise ForbiddenError("A worker can only access their own profile.")


def demo_user(
    x_demo_role: Annotated[str | None, Header(description="Demo role: worker or lender")] = None,
    x_demo_worker_id: Annotated[str | None, Header(description="Required for the worker role")] = None,
) -> DemoUser:
    if x_demo_role == "lender":
        return DemoUser("lender")
    if x_demo_role == "worker" and x_demo_worker_id:
        return DemoUser("worker", x_demo_worker_id)
    raise UnauthorizedError("Send X-Demo-Role: lender, or X-Demo-Role: worker with X-Demo-Worker-Id.")


User = Annotated[DemoUser, Depends(demo_user)]


def lender_only(user: User) -> DemoUser:
    if user.role != "lender":
        raise ForbiddenError("This view is only available to the lender dashboard.")
    return user


Lender = Annotated[DemoUser, Depends(lender_only)]


def load_worker(db: Session, user: DemoUser, worker_id: str) -> Worker:
    user.check_worker(worker_id)
    worker = db.get(Worker, worker_id)
    if worker is None:
        raise NotFoundError(f"Worker '{worker_id}' was not found.")
    return worker


def path_worker(db: Db, user: User, worker_id: Annotated[str, Path(max_length=64)]) -> Worker:
    return load_worker(db, user, worker_id)


PathWorker = Annotated[Worker, Depends(path_worker)]
