from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1)


class FirebaseLoginRequest(BaseModel):
    id_token: str = Field(min_length=10)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    has_pin: bool
    username: str
    email: str | None = None
    display_name: str | None = None
    photo_url: str | None = None


class UserMeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str | None = None
    display_name: str | None = None
    photo_url: str | None = None
    has_pin: bool
    is_google_user: bool = False


class PinUpdateRequest(BaseModel):
    pin: str | None = Field(default=None, pattern=r"^\d{4,6}$")
    current_password: str | None = None
    current_pin: str | None = Field(default=None, pattern=r"^\d{4,6}$")


class PinVerifyRequest(BaseModel):
    pin: str = Field(min_length=4, max_length=6, pattern=r"^\d{4,6}$")


class PinVerifyResponse(BaseModel):
    valid: bool
