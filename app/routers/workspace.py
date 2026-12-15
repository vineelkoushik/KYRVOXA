
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.deps import require_admin, get_current_workspace
from app.models.membership import Membership
from app.models.user import User
from app.models.workspace import Workspace
from app.models.monitor import Monitor
from app.schemas.workspace import (
    MemberCreate,
    MemberResponse,
    WorkspacePlanUpdate,
    WorkspacePlanResponse,
)

router = APIRouter(prefix="/workspace", tags=["Workspace"])


@router.post(
    "/members",
    response_model=MemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_workspace_member(
    data: MemberCreate,
    membership: Membership = Depends(require_admin),
    workspace: Workspace = Depends(get_current_workspace),
    db: Session = Depends(get_db),
):
    user = db.scalar(
        select(User).where(User.email == data.email)
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    existing_membership = db.scalar(
        select(Membership).where(
            Membership.user_id == user.id,
            Membership.workspace_id == workspace.id,
        )
    )

    if existing_membership:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a workspace member",
        )
    new_membership = Membership(
        user_id=user.id,
        workspace_id=workspace.id,
        role="member",
    )
    try:
        db.add(new_membership)
        db.commit()
        db.refresh(new_membership)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a workspace member",
        )
    return MemberResponse(
        user_id=user.id,
        email=user.email,
        workspace_id=workspace.id,
        role=new_membership.role,
    )


@router.get(
    "/plan",
    response_model=WorkspacePlanResponse,
)
def get_workspace_plan(
    workspace: Workspace = Depends(get_current_workspace),
    db: Session = Depends(get_db),
):
    plan = workspace.plan or "free"
    limits = {
        "free": {"max_monitors": 3, "min_interval_seconds": 60},
        "pro": {"max_monitors": 20, "min_interval_seconds": 30},
    }

    if plan not in limits:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Workspace has an unsupported subscription plan",
        )

    monitor_count = db.scalar(
        select(func.count(Monitor.id)).where(
            Monitor.workspace_id == workspace.id
        )
    ) or 0

    return WorkspacePlanResponse(
        workspace_id=workspace.id,
        plan=plan,
        monitor_count=monitor_count,
        max_monitors=limits[plan]["max_monitors"],
        min_interval_seconds=limits[plan]["min_interval_seconds"],
    )


@router.post(
    "/plan",
    response_model=WorkspacePlanResponse,
)
def update_workspace_plan(
    data: WorkspacePlanUpdate,
    membership: Membership = Depends(require_admin),
    workspace: Workspace = Depends(get_current_workspace),
    db: Session = Depends(get_db),
):
    if settings.ENV == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Manual plan changes are disabled in production",
        )

    workspace.plan = data.plan
    db.commit()
    db.refresh(workspace)

    limits = {
        "free": {"max_monitors": 3, "min_interval_seconds": 60},
        "pro": {"max_monitors": 20, "min_interval_seconds": 30},
    }

    monitor_count = db.scalar(
        select(func.count(Monitor.id)).where(
            Monitor.workspace_id == workspace.id
        )
    ) or 0

    return WorkspacePlanResponse(
        workspace_id=workspace.id,
        plan=workspace.plan,
        monitor_count=monitor_count,
        max_monitors=limits[workspace.plan]["max_monitors"],
        min_interval_seconds=limits[workspace.plan]["min_interval_seconds"],
    )
