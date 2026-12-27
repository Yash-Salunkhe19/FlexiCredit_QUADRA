from typing import Annotated

from pydantic import Field

from app.engine.fairness import LIMITATION
from app.models.enums import Category
from app.schemas.common import ApiModel, Identifier, StrictInput


class FairnessRequest(StrictInput):
    worker_ids: Annotated[list[Identifier], Field(min_length=1, max_length=20)]


class DifferenceOut(ApiModel):
    field: str
    values: dict[Category, str]


class ProfileFairness(ApiModel):
    worker_id: str
    consistent: bool
    outcomes: dict[Category, dict[str, str]]
    differences: list[DifferenceOut]


class FairnessOut(ApiModel):
    profiles_checked: int
    profiles_with_differences: int
    profiles: list[ProfileFairness]
    limitation: str = LIMITATION
