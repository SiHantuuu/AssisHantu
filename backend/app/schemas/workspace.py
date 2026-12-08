from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# --- Notes ---
class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = ""
    tags: list[str] = Field(default_factory=list)
    is_pinned: bool = False
    is_archived: bool = False


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = None
    tags: list[str] | None = None
    is_pinned: bool | None = None
    is_archived: bool | None = None


class NoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    content: str
    tags: list[str]
    is_pinned: bool
    is_archived: bool
    created_at: datetime
    updated_at: datetime


# --- Ideas ---
IdeaStatus = Literal["backlog", "exploring", "in_progress", "executed", "archived"]
IdeaPriority = Literal["low", "medium", "high"]


class IdeaCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    status: IdeaStatus = "backlog"
    priority: IdeaPriority = "medium"
    tags: list[str] = Field(default_factory=list)
    reference_url: str | None = None


class IdeaUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    status: IdeaStatus | None = None
    priority: IdeaPriority | None = None
    tags: list[str] | None = None
    reference_url: str | None = None


class IdeaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    status: str
    priority: str
    tags: list[str]
    reference_url: str | None
    created_at: datetime
    updated_at: datetime
