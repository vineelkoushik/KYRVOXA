from typing import Literal
from pydantic import BaseModel, EmailStr


class MemberCreate(BaseModel):
    email: EmailStr


class MemberResponse(BaseModel):
    user_id: int
    email: EmailStr
    workspace_id: int
    role: str


class MyWorkspaceResponse(BaseModel):
    workspace_id: int
    workspace_name: str
    role: str


class WorkspacePlanUpdate(BaseModel):
    plan: Literal["free", "pro"]


class WorkspacePlanResponse(BaseModel):
    workspace_id: int
    plan: str
    monitor_count: int
    max_monitors: int
    min_interval_seconds: int
