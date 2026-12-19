from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# --- Calendar ---
class CalendarEventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    start_time: datetime
    end_time: datetime | None = None
    is_all_day: bool = False
    reminder_days_before: list[int] = Field(default_factory=lambda: [1])


class CalendarEventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    is_all_day: bool | None = None
    reminder_days_before: list[int] | None = None


class CalendarEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    external_uid: str | None
    source: str
    title: str
    description: str | None
    start_time: datetime
    end_time: datetime | None
    is_all_day: bool
    reminder_days_before: list[int]
    created_at: datetime


class YahooSyncResponse(BaseModel):
    synced_count: int
    status: Literal["ok", "skipped", "error"]
    message: str | None = None


# --- Period Tracker ---
class PeriodCycleCreate(BaseModel):
    start_date: date
    end_date: date | None = None
    flow_intensity: Literal["light", "medium", "heavy"] | None = None
    symptoms: list[str] = Field(default_factory=list)
    mood: str | None = Field(default=None, max_length=50)
    notes: str | None = None


class PeriodCycleUpdate(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    flow_intensity: Literal["light", "medium", "heavy"] | None = None
    symptoms: list[str] | None = None
    mood: str | None = Field(default=None, max_length=50)
    notes: str | None = None


class PeriodCycleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    start_date: date
    end_date: date | None
    flow_intensity: str | None
    symptoms: list[str]
    mood: str | None
    notes: str | None
    created_at: datetime


class PeriodPrediction(BaseModel):
    has_data: bool
    avg_cycle_length: int
    avg_period_length: int
    next_period_start: date | None = None
    next_period_end: date | None = None
    ovulation_date: date | None = None
    fertile_window_start: date | None = None
    fertile_window_end: date | None = None
    pms_window_start: date | None = None
    pms_window_end: date | None = None
    current_cycle_day: int | None = None
    days_until_next_period: int | None = None
    current_phase: str
    status_label: str


class PeriodTrackerResponse(BaseModel):
    cycles: list[PeriodCycleResponse]
    prediction: PeriodPrediction
