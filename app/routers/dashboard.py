from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_membership, get_current_workspace
from app.models.membership import Membership
from app.models.monitor_result import MonitorResult
from app.models.workspace import Workspace
from app.schemas.dashboard_activity import (
    DashboardActivityBucket,
    DashboardActivityResponse,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

PERIOD_CONFIG = {
    "24h": (timedelta(hours=24), timedelta(hours=1), 24),
    "7d": (timedelta(days=7), timedelta(days=1), 7),
    "30d": (timedelta(days=30), timedelta(days=1), 30),
}


@router.get("/activity", response_model=DashboardActivityResponse)
def get_dashboard_activity(
    period: Literal["24h", "7d", "30d"] = Query(default="24h"),
    membership: Membership = Depends(get_current_membership),
    workspace: Workspace = Depends(get_current_workspace),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    duration, bucket_size, bucket_count = PERIOD_CONFIG[period]
    start = now - duration

    results = db.scalars(
        select(MonitorResult)
        .where(
            MonitorResult.workspace_id == workspace.id,
            MonitorResult.checked_at >= start,
            MonitorResult.checked_at <= now,
        )
        .order_by(MonitorResult.checked_at.asc())
    ).all()

    bucket_data = [
        {
            "total_checks": 0,
            "successful_checks": 0,
            "failed_checks": 0,
            "response_times": [],
        }
        for _ in range(bucket_count)
    ]

    total_checks = 0
    successful_checks = 0
    failed_checks = 0
    response_times = []

    for result in results:
        checked_at = result.checked_at
        if checked_at.tzinfo is None:
            checked_at = checked_at.replace(tzinfo=timezone.utc)

        bucket_index = int((checked_at - start).total_seconds() // bucket_size.total_seconds())
        if bucket_index < 0 or bucket_index >= bucket_count:
            continue

        bucket = bucket_data[bucket_index]
        bucket["total_checks"] += 1
        total_checks += 1

        if result.is_success:
            bucket["successful_checks"] += 1
            successful_checks += 1
        else:
            bucket["failed_checks"] += 1
            failed_checks += 1

        if result.response_time_ms is not None:
            bucket["response_times"].append(result.response_time_ms)
            response_times.append(result.response_time_ms)

    buckets = []
    for index, data in enumerate(bucket_data):
        bucket_start = start + index * bucket_size
        bucket_end = min(bucket_start + bucket_size, now)
        times = data["response_times"]

        if period == "24h":
            label = bucket_start.strftime("%H:%M")
        else:
            label = bucket_start.strftime("%b %d")

        buckets.append(
            DashboardActivityBucket(
                start_at=bucket_start,
                end_at=bucket_end,
                label=label,
                total_checks=data["total_checks"],
                successful_checks=data["successful_checks"],
                failed_checks=data["failed_checks"],
                response_time_samples=len(times),
                average_response_time_ms=(
                    round(sum(times) / len(times), 2) if times else None
                ),
            )
        )

    return DashboardActivityResponse(
        period=period,
        start_at=start,
        end_at=now,
        total_checks=total_checks,
        successful_checks=successful_checks,
        failed_checks=failed_checks,
        response_time_samples=len(response_times),
        average_response_time_ms=(
            round(sum(response_times) / len(response_times), 2)
            if response_times
            else None
        ),
        buckets=buckets,
    )
