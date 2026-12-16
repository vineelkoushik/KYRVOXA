from datetime import datetime
from pydantic import BaseModel


class DashboardActivityBucket(BaseModel):
    start_at: datetime
    end_at: datetime
    label: str
    total_checks: int
    successful_checks: int
    failed_checks: int
    response_time_samples: int
    average_response_time_ms: float | None


class DashboardActivityResponse(BaseModel):
    period: str
    start_at: datetime
    end_at: datetime
    total_checks: int
    successful_checks: int
    failed_checks: int
    response_time_samples: int
    average_response_time_ms: float | None
    buckets: list[DashboardActivityBucket]
