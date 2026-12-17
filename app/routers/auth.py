import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import get_current_user, get_current_membership, get_current_workspace
from app.models.user import User
from app.models.workspace import Workspace
from app.models.membership import Membership
from app.models.refresh_token import RefreshToken
from app.schemas.auth import (
    SignupRequest,
    SignupResponse,
    LoginRequest,
    LoginResponse,
    MeResponse,
)
from app.security import hash_password, verify_password, create_access_token
from app.services.login_rate_limit import (
    LoginRateLimitUnavailable,
    get_login_retry_after,
    record_failed_login,
    clear_email_failures,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "pulseboard_refresh"
REFRESH_TOKEN_EXPIRE_DAYS = 7
REFRESH_TOKEN_EXPIRE_SECONDS = REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60


def refresh_cookie_path() -> str:
    return "/api/auth" if settings.ENV == "production" else "/auth"


def create_workspace_slug(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "workspace"


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=token,
        max_age=REFRESH_TOKEN_EXPIRE_SECONDS,
        httponly=True,
        secure=settings.ENV == "production",
        samesite="lax",
        path=refresh_cookie_path(),
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=refresh_cookie_path(),
        httponly=True,
        secure=settings.ENV == "production",
        samesite="lax",
    )


def issue_refresh_token(db: Session, user_id: int) -> str:
    raw_token = secrets.token_urlsafe(48)
    refresh_token = RefreshToken(
        user_id=user_id,
        token_hash=hash_refresh_token(raw_token),
        expires_at=datetime.now(timezone.utc)
        + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(refresh_token)
    return raw_token


def revoke_cookie_token(db: Session, raw_token: str | None) -> None:
    if not raw_token:
        return
    stored_token = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(raw_token),
            RefreshToken.revoked_at.is_(None),
        )
    )
    if stored_token is not None:
        stored_token.revoked_at = datetime.now(timezone.utc)


def rate_limit_error(retry_after: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many failed login attempts. Try again later.",
        headers={"Retry-After": str(retry_after)},
    )


def rate_limit_unavailable_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Login protection is temporarily unavailable. Please try again.",
    )


@router.post(
    "/signup",
    response_model=SignupResponse,
    status_code=status.HTTP_201_CREATED,
)
def signup(data: SignupRequest, db: Session = Depends(get_db)):
    existing_user = db.scalar(select(User).where(User.email == data.email))
    if existing_user:
        raise HTTPException(status_code=409, detail="Email already registered")
    try:
        slug = create_workspace_slug(data.workspace_name)
        existing_workspace = db.scalar(
            select(Workspace).where(Workspace.slug == slug)
        )
        if existing_workspace:
            raise HTTPException(
                status_code=409,
                detail="Workspace name already taken",
            )
        user = User(
            email=data.email,
            password_hash=hash_password(data.password),
        )
        workspace = Workspace(
            name=data.workspace_name,
            slug=slug,
            plan="free",
        )
        db.add_all([user, workspace])
        db.flush()
        membership = Membership(
            user_id=user.id,
            workspace_id=workspace.id,
            role="admin",
        )
        db.add(membership)
        db.commit()
        db.refresh(user)
        db.refresh(workspace)
        return SignupResponse(
            user_id=user.id,
            email=user.email,
            workspace_id=workspace.id,
            workspace_name=workspace.name,
            workspace_slug=workspace.slug,
            role=membership.role,
        )
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email or workspace name already registered",
        )
    except Exception:
        db.rollback()
        raise


@router.post("/login", response_model=LoginResponse)
def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    ip_address = request.client.host if request.client else "unknown"
    try:
        retry_after = get_login_retry_after(data.email, ip_address)
        if retry_after is not None:
            raise rate_limit_error(retry_after)
        user = db.scalar(select(User).where(User.email == data.email))
        if not user or not verify_password(data.password, user.password_hash):
            retry_after = record_failed_login(data.email, ip_address)
            if retry_after is not None:
                raise rate_limit_error(retry_after)
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password",
            )
        clear_email_failures(data.email)
    except LoginRateLimitUnavailable:
        raise rate_limit_unavailable_error()

    try:
        revoke_cookie_token(db, request.cookies.get(REFRESH_COOKIE_NAME))
        raw_refresh_token = issue_refresh_token(db, user.id)
        db.commit()
    except Exception:
        db.rollback()
        raise

    set_refresh_cookie(response, raw_refresh_token)
    return LoginResponse(
        access_token=create_access_token({"sub": str(user.id)}),
        token_type="bearer",
    )


@router.post("/refresh", response_model=LoginResponse)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    raw_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_token:
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Refresh session not found")

    stored_token = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        .with_for_update()
    )
    if stored_token is None or stored_token.revoked_at is not None:
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Invalid refresh session")

    expires_at = stored_token.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= datetime.now(timezone.utc):
        stored_token.revoked_at = datetime.now(timezone.utc)
        db.commit()
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Refresh session expired")

    user = db.get(User, stored_token.user_id)
    if user is None:
        stored_token.revoked_at = datetime.now(timezone.utc)
        db.commit()
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="User no longer exists")

    stored_token.revoked_at = datetime.now(timezone.utc)
    new_raw_token = issue_refresh_token(db, user.id)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    set_refresh_cookie(response, new_raw_token)
    return LoginResponse(
        access_token=create_access_token({"sub": str(user.id)}),
        token_type="bearer",
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    try:
        revoke_cookie_token(db, request.cookies.get(REFRESH_COOKIE_NAME))
        db.commit()
    except Exception:
        db.rollback()
        raise
    clear_refresh_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=MeResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    membership: Membership = Depends(get_current_membership),
    workspace: Workspace = Depends(get_current_workspace),
):
    return MeResponse(
        user_id=current_user.id,
        email=current_user.email,
        workspace_id=workspace.id,
        workspace_name=workspace.name,
        role=membership.role,
    )
