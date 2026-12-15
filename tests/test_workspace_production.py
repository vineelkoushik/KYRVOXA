from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.main import app
from app.database import get_db
from app.models.base import Base
from app.models.workspace import Workspace
from app.routers.workspace import settings


def test_manual_plan_change_is_blocked_in_production(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(settings, "ENV", "production")

    try:
        with TestClient(app) as client:
            signup_response = client.post(
                "/auth/signup",
                json={
                    "email": "productionguard@example.com",
                    "password": "TestPass123",
                    "workspace_name": "Production Guard Workspace",
                },
            )
            assert signup_response.status_code == 201
            account = signup_response.json()

            login_response = client.post(
                "/auth/login",
                json={
                    "email": "productionguard@example.com",
                    "password": "TestPass123",
                },
            )
            assert login_response.status_code == 200
            token = login_response.json()["access_token"]

            response = client.post(
                "/workspace/plan",
                json={"plan": "pro"},
                headers={
                    "Authorization": f"Bearer {token}",
                    "X-Workspace-ID": str(account["workspace_id"]),
                },
            )

            assert response.status_code == 403
            assert response.json()["detail"] == (
                "Manual plan changes are disabled in production"
            )

            with TestingSessionLocal() as db:
                workspace = db.get(Workspace, account["workspace_id"])
                assert workspace.plan == "free"
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
