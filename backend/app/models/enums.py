from enum import StrEnum


class Category(StrEnum):
    DELIVERY = "delivery_partner"
    CAB = "cab_driver"
    FREELANCER = "freelancer"
    DAILY_WAGE = "daily_wage_earner"


CATEGORY_LABELS = {
    Category.DELIVERY: "Delivery partner",
    Category.CAB: "Cab driver",
    Category.FREELANCER: "Freelancer",
    Category.DAILY_WAGE: "Daily-wage earner",
}


class Language(StrEnum):
    EN = "en"
    HI = "hi"
    MR = "mr"


class SourceKind(StrEnum):
    GIG_PLATFORM = "gig_platform"
    CASH = "cash"
    CLIENT = "client"
    EMPLOYER = "employer"
    OTHER = "other"


class Channel(StrEnum):
    """Which synthetic feed a record came from."""

    PLATFORM = "platform_payout"
    CASH = "cash_log"
    BANK = "mock_bank"
    ACCOUNT_AGGREGATOR = "mock_account_aggregator"
    HOUSEHOLD = "household_expense"
    EMI = "emi_record"
    SAVINGS = "savings_record"


class Direction(StrEnum):
    CREDIT = "credit"
    DEBIT = "debit"


class TxnStatus(StrEnum):
    COMPLETED = "completed"
    PENDING = "pending"
    FAILED = "failed"
    REVERSED = "reversed"


class TxnCategory(StrEnum):
    EARNINGS = "earnings"
    WORK_COST = "work_cost"
    RENT = "rent"
    GROCERIES = "groceries"
    UTILITIES = "utilities"
    HEALTHCARE = "healthcare"
    EDUCATION = "education"
    HOUSEHOLD = "household"
    DISCRETIONARY = "discretionary"
    EMI = "emi_payment"
    SELF_TRANSFER = "self_transfer"
    SAVINGS = "savings_movement"
    LOAN_DISBURSEMENT = "loan_disbursement"
    REFUND = "refund"
    REVERSAL = "reversal"


class ScenarioName(StrEnum):
    NORMAL = "normal"
    LEAN = "lean"
    SEVERE = "severe"
