from sqlalchemy.orm import Session

from app.engine.income import IncomeAnalysis, SourceInfo, analyse_income
from app.models import Worker
from app.services.records import WorkerRecords, load_records


def source_infos(worker: Worker) -> list[SourceInfo]:
    return [SourceInfo(s.id, s.name, s.kind.value, s.expected_payout_days) for s in worker.income_sources]


def income_for(db: Session, worker: Worker) -> tuple[WorkerRecords, IncomeAnalysis]:
    records = load_records(db, worker)
    return records, analyse_income(records.cleaned, records.flows, source_infos(worker))
