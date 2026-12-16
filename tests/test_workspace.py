import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.main import app
from app.database import get_db
from app.models.base import Base
from app.models.workspace import Workspace
from app.models.user import User
from app.models.membership import Membership


@pytest.fixture
def test_context():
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

    with TestClient(app) as client:
        yield client, TestingSessionLocal

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def signup(client, email, workspace_name):
    response = client.post(
        "/auth/signup",
        json={
            "email": email,
            "password": "TestPass123",
            "workspace_name": workspace_name,
        },
    )
    assert response.status_code == 201
    return response.json()


def login(client, email):
    response = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": "TestPass123",
        },
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def auth_headers(token, workspace_id):
    return {
        "Authorization": f"Bearer {token}",
        "X-Workspace-ID": str(workspace_id),
    }


def test_admin_can_upgrade_workspace_to_pro(test_context):
    client, TestingSessionLocal = test_context
    admin = signup(client, "planadmin@example.com", "Plan Workspace")
    token = login(client, admin["email"])
    headers = auth_headers(token, admin["workspace_id"])

    response = client.post(
        "/workspace/plan",
        json={"plan": "pro"},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json() == {
        "workspace_id": admin["workspace_id"],
        "plan": "pro",
        "monitor_count": 0,
        "max_monitors": 20,
        "min_interval_seconds": 30,
    }

    with TestingSessionLocal() as db:
        workspace = db.get(Workspace, admin["workspace_id"])
        assert workspace.plan == "pro"


def test_admin_can_downgrade_workspace_to_free(test_context):
    client, TestingSessionLocal = test_context
    admin = signup(client, "downgrade@example.com", "Downgrade Workspace")
    token = login(client, admin["email"])
    headers = auth_headers(token, admin["workspace_id"])

    with TestingSessionLocal() as db:
        workspace = db.get(Workspace, admin["workspace_id"])
        workspace.plan = "pro"
        db.commit()

    response = client.post(
        "/workspace/plan",
        json={"plan": "free"},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["plan"] == "free"

    with TestingSessionLocal() as db:
        workspace = db.get(Workspace, admin["workspace_id"])
        assert workspace.plan == "free"


def test_member_cannot_change_workspace_plan(test_context):
    client, _ = test_context
    admin = signup(client, "owner@example.com", "Owner Workspace")
    member = signup(client, "member@example.com", "Member Workspace")

    admin_token = login(client, admin["email"])
    member_token = login(client, member["email"])

    admin_headers = auth_headers(admin_token, admin["workspace_id"])
    member_headers = auth_headers(member_token, admin["workspace_id"])

    invite_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=admin_headers,
    )
    assert invite_response.status_code == 201

    response = client.post(
        "/workspace/plan",
        json={"plan": "pro"},
        headers=member_headers,
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin access required"


def test_invalid_workspace_plan_is_rejected(test_context):
    client, _ = test_context
    admin = signup(client, "invalidplan@example.com", "Invalid Plan Workspace")
    token = login(client, admin["email"])
    headers = auth_headers(token, admin["workspace_id"])

    response = client.post(
        "/workspace/plan",
        json={"plan": "enterprise"},
        headers=headers,
    )

    assert response.status_code == 422


def test_workspace_plan_update_does_not_affect_other_workspace(test_context):
    client, TestingSessionLocal = test_context
    admin_one = signup(client, "first@example.com", "First Workspace")
    admin_two = signup(client, "second@example.com", "Second Workspace")

    token_one = login(client, admin_one["email"])
    headers_one = auth_headers(token_one, admin_one["workspace_id"])

    response = client.post(
        "/workspace/plan",
        json={"plan": "pro"},
        headers=headers_one,
    )

    assert response.status_code == 200

    with TestingSessionLocal() as db:
        first_workspace = db.get(Workspace, admin_one["workspace_id"])
        second_workspace = db.get(Workspace, admin_two["workspace_id"])

        assert first_workspace.plan == "pro"
        assert second_workspace.plan == "free"


def test_admin_can_list_only_own_workspace_members(test_context):
    client, _ = test_context
    admin_one = signup(client, "teamadmin1@example.com", "Team Workspace One")
    admin_two = signup(client, "teamadmin2@example.com", "Team Workspace Two")
    member = signup(client, "teammember@example.com", "Member Workspace")

    token_one = login(client, admin_one["email"])
    headers_one = auth_headers(token_one, admin_one["workspace_id"])

    add_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=headers_one,
    )
    assert add_response.status_code == 201

    response = client.get("/workspace/members", headers=headers_one)

    assert response.status_code == 200
    emails = {item["email"] for item in response.json()}
    assert admin_one["email"] in emails
    assert member["email"] in emails
    assert admin_two["email"] not in emails
    assert len(response.json()) == 2


def test_user_from_another_workspace_cannot_list_members(test_context):
    client, _ = test_context
    admin_one = signup(client, "isolatedadmin1@example.com", "Isolated Workspace One")
    admin_two = signup(client, "isolatedadmin2@example.com", "Isolated Workspace Two")

    token_two = login(client, admin_two["email"])
    headers_two = auth_headers(token_two, admin_one["workspace_id"])

    response = client.get("/workspace/members", headers=headers_two)

    assert response.status_code == 403
    assert response.json()["detail"] == "User does not belong to the selected workspace"


def test_member_cannot_add_workspace_member(test_context):
    client, _ = test_context
    admin = signup(client, "teamowner@example.com", "Team Owner Workspace")
    member = signup(client, "teamregular@example.com", "Team Regular Workspace")
    another_user = signup(client, "teamnewuser@example.com", "Another Workspace")

    admin_token = login(client, admin["email"])
    member_token = login(client, member["email"])

    admin_headers = auth_headers(admin_token, admin["workspace_id"])
    member_headers = auth_headers(member_token, admin["workspace_id"])

    add_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=admin_headers,
    )
    assert add_response.status_code == 201

    response = client.post(
        "/workspace/members",
        json={"email": another_user["email"]},
        headers=member_headers,
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin access required"


def test_adding_duplicate_workspace_member_returns_conflict(test_context):
    client, _ = test_context
    admin = signup(client, "teamduplicateadmin@example.com", "Duplicate Team Workspace")
    member = signup(client, "teamduplicate@example.com", "Duplicate Member Workspace")
    token = login(client, admin["email"])
    headers = auth_headers(token, admin["workspace_id"])

    first_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=headers,
    )
    second_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=headers,
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 409


def test_adding_unknown_email_returns_not_found(test_context):
    client, _ = test_context
    admin = signup(client, "teamunknownadmin@example.com", "Unknown Team Workspace")
    token = login(client, admin["email"])
    headers = auth_headers(token, admin["workspace_id"])

    response = client.post(
        "/workspace/members",
        json={"email": "notregistered@example.com"},
        headers=headers,
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "User not found"


def test_user_can_list_all_own_workspaces_and_roles(test_context):
    client, _ = test_context
    admin = signup(client, "switchadmin@example.com", "Switch Admin Workspace")
    member = signup(client, "switchmember@example.com", "Switch Member Workspace")

    admin_token = login(client, admin["email"])
    member_token = login(client, member["email"])
    admin_headers = auth_headers(admin_token, admin["workspace_id"])

    add_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=admin_headers,
    )
    assert add_response.status_code == 201

    response = client.get(
        "/workspace/mine",
        headers={"Authorization": f"Bearer {member_token}"},
    )

    assert response.status_code == 200
    assert response.json() == [
        {
            "workspace_id": member["workspace_id"],
            "workspace_name": "Switch Member Workspace",
            "role": "admin",
        },
        {
            "workspace_id": admin["workspace_id"],
            "workspace_name": "Switch Admin Workspace",
            "role": "member",
        },
    ]


def test_admin_can_remove_member_without_deleting_user_or_other_memberships(test_context):
    client, TestingSessionLocal = test_context
    admin = signup(client, "removeadmin@example.com", "Remove Member Workspace")
    member = signup(client, "removemember@example.com", "Member Own Workspace")

    admin_token = login(client, admin["email"])
    member_token = login(client, member["email"])
    admin_headers = auth_headers(admin_token, admin["workspace_id"])

    add_response = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=admin_headers,
    )
    assert add_response.status_code == 201

    remove_response = client.delete(
        f"/workspace/members/{member['user_id']}",
        headers=admin_headers,
    )

    assert remove_response.status_code == 204

    members_response = client.get("/workspace/members", headers=admin_headers)
    assert members_response.status_code == 200
    assert all(
        item["user_id"] != member["user_id"]
        for item in members_response.json()
    )

    own_workspace_response = client.get(
        "/auth/me",
        headers=auth_headers(member_token, member["workspace_id"]),
    )
    assert own_workspace_response.status_code == 200
    assert own_workspace_response.json()["role"] == "admin"

    with TestingSessionLocal() as db:
        assert db.get(User, member["user_id"]) is not None
        own_membership = db.scalar(
            select(Membership).where(
                Membership.user_id == member["user_id"],
                Membership.workspace_id == member["workspace_id"],
            )
        )
        removed_membership = db.scalar(
            select(Membership).where(
                Membership.user_id == member["user_id"],
                Membership.workspace_id == admin["workspace_id"],
            )
        )
        assert own_membership is not None
        assert removed_membership is None


def test_member_cannot_remove_workspace_member(test_context):
    client, _ = test_context
    admin = signup(client, "removetestadmin@example.com", "Remove Test Workspace")
    member = signup(client, "removetestmember@example.com", "Remove Test Member Workspace")
    another_member = signup(client, "removetestother@example.com", "Another Test Workspace")

    admin_token = login(client, admin["email"])
    member_token = login(client, member["email"])
    admin_headers = auth_headers(admin_token, admin["workspace_id"])

    first_add = client.post(
        "/workspace/members",
        json={"email": member["email"]},
        headers=admin_headers,
    )
    second_add = client.post(
        "/workspace/members",
        json={"email": another_member["email"]},
        headers=admin_headers,
    )
    assert first_add.status_code == 201
    assert second_add.status_code == 201

    response = client.delete(
        f"/workspace/members/{another_member['user_id']}",
        headers=auth_headers(member_token, admin["workspace_id"]),
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin access required"


def test_admin_cannot_remove_self_or_another_admin(test_context):
    client, TestingSessionLocal = test_context
    admin_one = signup(client, "protectadmin1@example.com", "Protected Workspace One")
    admin_two = signup(client, "protectadmin2@example.com", "Protected Workspace Two")

    admin_one_token = login(client, admin_one["email"])
    admin_two_token = login(client, admin_two["email"])
    admin_one_headers = auth_headers(admin_one_token, admin_one["workspace_id"])

    self_remove = client.delete(
        f"/workspace/members/{admin_one['user_id']}",
        headers=admin_one_headers,
    )
    assert self_remove.status_code == 403
    assert self_remove.json()["detail"] == "You cannot remove yourself"

    with TestingSessionLocal() as db:
        second_admin = db.scalar(
            select(User).where(User.email == admin_two["email"])
        )
        db.add(
            Membership(
                user_id=second_admin.id,
                workspace_id=admin_one["workspace_id"],
                role="admin",
            )
        )
        db.commit()

    other_admin_remove = client.delete(
        f"/workspace/members/{admin_two['user_id']}",
        headers=admin_one_headers,
    )
    assert other_admin_remove.status_code == 403
    assert other_admin_remove.json()["detail"] == "Only regular members can be removed"
