from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.database import get_db
from app.models.base import Base
from app.models.monitor import Monitor
from app.models.monitor_result import MonitorResult


@pytest.fixture
def dashboard_context():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    testing_session = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
    )

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, testing_session

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def create_user(client, email, workspace_name):
    response = client.post(
        "/auth/signup",
        json={
            "email": email,
            "password": "TestPass123",
            "workspace_name": workspace_name,
        },
    )
    assert response.status_code == 201
    user = response.json()

    login_response = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": "TestPass123",
        },
    )
    assert login_response.status_code == 200

    return {
        "Authorization": f"Bearer {login_response.json()['access_token']}",
        "X-Workspace-ID": str(user["workspace_id"]),
    }, user["workspace_id"]


def add_results(testing_session, workspace_id, count=3):
    with testing_session() as db:
        monitor = Monitor(
            workspace_id=workspace_id,
            name="Dashboard Test Monitor",
            url="https://example.com/",
            method="GET",
            interval_seconds=60,
            timeout_seconds=10,
            expected_status=200,
            is_active=True,
        )
        db.add(monitor)
        db.commit()
        db.refresh(monitor)

        now = datetime.now(timezone.utc)
        db.add_all(
            [
                MonitorResult(
                    workspace_id=workspace_id,
                    monitor_id=monitor.id,
                    checked_at=now - timedelta(minutes=index + 1),
                    status_code=200 if index != 1 else None,
                    response_time_ms=100 + index * 50 if index != 1 else None,
                    is_success=index != 1,
                    error_message=None if index != 1 else "Connection failed",
                )
                for index in range(count)
            ]
        )
        db.commit()


def test_dashboard_activity_returns_real_workspace_metrics(dashboard_context):
    client, testing_session = dashboard_context
    headers, workspace_id = create_user(
        client,
        "dashboard_admin@example.com",
        "Dashboard Workspace",
    )
    add_results(testing_session, workspace_id)

    response = client.get(
        "/dashboard/activity?period=24h",
        headers=headers,
    )

    assert response.status_code == 200
    data = response.json()
    assert data["period"] == "24h"
    assert data["total_checks"] == 3
    assert data["successful_checks"] == 2
    assert data["failed_checks"] == 1
    assert data["response_time_samples"] == 2
    assert data["average_response_time_ms"] == 150
    assert len(data["buckets"]) == 24
    assert sum(bucket["total_checks"] for bucket in data["buckets"]) == 3


@pytest.mark.parametrize(
    ("period", "expected_buckets"),
    [("24h", 24), ("7d", 7), ("30d", 30)],
)
def test_dashboard_activity_supports_all_periods(
    dashboard_context,
    period,
    expected_buckets,
):
    client, _ = dashboard_context
    headers, _ = create_user(
        client,
        f"period_{period}@example.com",
        f"Period {period} Workspace",
    )

    response = client.get(
        f"/dashboard/activity?period={period}",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["period"] == period
    assert len(response.json()["buckets"]) == expected_buckets
    assert response.json()["total_checks"] == 0


def test_dashboard_activity_rejects_invalid_period(dashboard_context):
    client, _ = dashboard_context
    headers, _ = create_user(
        client,
        "invalid_period@example.com",
        "Invalid Period Workspace",
    )

    response = client.get(
        "/dashboard/activity?period=90d",
        headers=headers,
    )

    assert response.status_code == 422


def test_dashboard_activity_is_workspace_isolated(dashboard_context):
    client, testing_session = dashboard_context

    first_headers, first_workspace_id = create_user(
        client,
        "dashboard_first@example.com",
        "First Dashboard Workspace",
    )
    second_headers, second_workspace_id = create_user(
        client,
        "dashboard_second@example.com",
        "Second Dashboard Workspace",
    )

    add_results(testing_session, first_workspace_id, count=3)
    add_results(testing_session, second_workspace_id, count=2)

    first_response = client.get(
        "/dashboard/activity?period=24h",
        headers=first_headers,
    )
    second_response = client.get(
        "/dashboard/activity?period=24h",
        headers=second_headers,
    )

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    assert first_response.json()["total_checks"] == 3
    assert second_response.json()["total_checks"] == 2
