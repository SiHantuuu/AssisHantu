from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.url_safety import validate_safe_external_href, validate_safe_upload_url

ApplicationStage = Literal[
    "wishlist",
    "applied",
    "screening",
    "test",
    "interview",
    "offering",
    "accepted",
    "rejected",
    "ghosted",
]
WorkMode = Literal["onsite", "hybrid", "remote"]


class JobApplicationCreate(BaseModel):
    company_name: str = Field(min_length=1, max_length=150)
    role_title: str = Field(min_length=1, max_length=150)
    application_stage: ApplicationStage = "wishlist"
    has_reached_out: bool = False
    reach_out_date: date | None = None
    reach_out_channel: str | None = Field(default=None, max_length=50)
    hr_contact: str | None = Field(default=None, max_length=150)
    work_mode: WorkMode | None = None
    location: str | None = Field(default=None, max_length=150)
    salary_min: Decimal | None = Field(default=None, ge=0)
    salary_max: Decimal | None = Field(default=None, ge=0)
    source: str | None = Field(default=None, max_length=80)
    job_url: str | None = None
    applied_date: date | None = None
    deadline_date: date | None = None
    next_interview_at: datetime | None = None
    notes: str = ""
    screenshot_url: str | None = None

    @field_validator("job_url", mode="before")
    @classmethod
    def check_job_url(cls, v: str | None) -> str | None:
        return validate_safe_external_href(v)

    @field_validator("screenshot_url", mode="before")
    @classmethod
    def check_screenshot_url(cls, v: str | None) -> str | None:
        return validate_safe_upload_url(v)


class JobApplicationUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=150)
    role_title: str | None = Field(default=None, min_length=1, max_length=150)
    application_stage: ApplicationStage | None = None
    has_reached_out: bool | None = None
    reach_out_date: date | None = None
    reach_out_channel: str | None = Field(default=None, max_length=50)
    hr_contact: str | None = Field(default=None, max_length=150)
    work_mode: WorkMode | None = None
    location: str | None = Field(default=None, max_length=150)
    salary_min: Decimal | None = Field(default=None, ge=0)
    salary_max: Decimal | None = Field(default=None, ge=0)
    source: str | None = Field(default=None, max_length=80)
    job_url: str | None = None
    applied_date: date | None = None
    deadline_date: date | None = None
    next_interview_at: datetime | None = None
    notes: str | None = None
    screenshot_url: str | None = None

    @field_validator("job_url", mode="before")
    @classmethod
    def check_job_url(cls, v: str | None) -> str | None:
        return validate_safe_external_href(v)

    @field_validator("screenshot_url", mode="before")
    @classmethod
    def check_screenshot_url(cls, v: str | None) -> str | None:
        return validate_safe_upload_url(v)


class JobApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_name: str
    role_title: str
    application_stage: str
    has_reached_out: bool
    reach_out_date: date | None
    reach_out_channel: str | None
    hr_contact: str | None
    work_mode: str | None
    location: str | None
    salary_min: Decimal | None
    salary_max: Decimal | None
    source: str | None
    job_url: str | None
    applied_date: date | None
    deadline_date: date | None
    next_interview_at: datetime | None
    notes: str
    screenshot_url: str | None
    last_activity_at: datetime
    last_followup_milestone: int
    created_at: datetime
    updated_at: datetime
    days_since_created: int = 0
    days_since_updated: int = 0


class CareerSummary(BaseModel):
    total: int
    reached_out: int
    not_reached_out: int
    needs_followup_7d: int
    interview: int


class CareerListResponse(BaseModel):
    items: list[JobApplicationResponse]
    summary: CareerSummary


class CareerScreenshotScanResponse(BaseModel):
    company_name: str = ""
    role_title: str = ""
    work_mode: WorkMode | None = None
    location: str = ""
    salary_min: Decimal | None = None
    salary_max: Decimal | None = None
    source: str = ""
    hr_contact: str = ""
    deadline_date: str = ""
    notes: str = ""
    screenshot_url: str
    ocr_status: Literal["success", "failed"]
    message: str | None = None


class CareerExcelImportResponse(BaseModel):
    imported_count: int
    updated_count: int
    skipped_count: int
    sheets_processed: list[str]


JobListingStatus = Literal["new", "saved", "applied", "dismissed"]


class JobListingCreate(BaseModel):
    company_name: str = Field(min_length=1, max_length=150)
    role_title: str = Field(min_length=1, max_length=150)
    status: JobListingStatus = "new"
    work_mode: WorkMode | None = None
    location: str | None = Field(default=None, max_length=150)
    source: str | None = Field(default=None, max_length=80)
    job_url: str | None = None
    salary_min: Decimal | None = Field(default=None, ge=0)
    salary_max: Decimal | None = Field(default=None, ge=0)
    deadline_date: date | None = None
    notes: str = ""

    @field_validator("job_url", mode="before")
    @classmethod
    def normalize_job_url(cls, v: str | None) -> str | None:
        return validate_safe_external_href(v)


class JobListingUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=150)
    role_title: str | None = Field(default=None, min_length=1, max_length=150)
    status: JobListingStatus | None = None
    work_mode: WorkMode | None = None
    location: str | None = Field(default=None, max_length=150)
    source: str | None = Field(default=None, max_length=80)
    job_url: str | None = None
    salary_min: Decimal | None = Field(default=None, ge=0)
    salary_max: Decimal | None = Field(default=None, ge=0)
    deadline_date: date | None = None
    notes: str | None = None

    @field_validator("job_url", mode="before")
    @classmethod
    def normalize_job_url(cls, v: str | None) -> str | None:
        return validate_safe_external_href(v)


class JobListingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company_name: str
    role_title: str
    status: str
    work_mode: str | None
    location: str | None
    source: str | None
    job_url: str | None
    salary_min: Decimal | None
    salary_max: Decimal | None
    deadline_date: date | None
    notes: str
    application_id: int | None
    created_at: datetime
    updated_at: datetime


class JobListingSummary(BaseModel):
    total: int
    new: int
    saved: int
    applied: int
    dismissed: int


class JobListingListResponse(BaseModel):
    items: list[JobListingResponse]
    summary: JobListingSummary
