import logging
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import create_access_token, get_current_user, hash_secret, verify_secret
from app.core.seed import seed_user_categories
from app.models.system import User
from app.schemas.auth import (
    FirebaseLoginRequest,
    LoginRequest,
    PinUpdateRequest,
    PinVerifyRequest,
    PinVerifyResponse,
    TokenResponse,
    UserMeResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger(__name__)
_firebase_initialized = False
_google_request: Any = None


def verify_firebase_id_token(id_token: str) -> dict[str, Any]:
    """Verify Firebase ID token via firebase-admin (with service account) or google-auth public certs."""
    global _firebase_initialized
    settings = get_settings()
    cred_path = settings.FIREBASE_CREDENTIALS_PATH

    if cred_path and Path(cred_path).exists():
        import firebase_admin
        from firebase_admin import auth as fb_auth
        from firebase_admin import credentials

        if not _firebase_initialized and not firebase_admin._apps:
            cred = credentials.Certificate(cred_path)
            options = (
                {"projectId": settings.FIREBASE_PROJECT_ID}
                if settings.FIREBASE_PROJECT_ID
                else None
            )
            firebase_admin.initialize_app(cred, options=options)
            _firebase_initialized = True
        return fb_auth.verify_id_token(id_token)

    if settings.FIREBASE_PROJECT_ID:
        global _google_request
        from google.auth.transport import requests as google_requests
        from google.oauth2 import id_token as google_id_token

        if _google_request is None:
            _google_request = google_requests.Request()

        decoded = google_id_token.verify_firebase_token(
            id_token,
            _google_request,
            audience=settings.FIREBASE_PROJECT_ID,
            clock_skew_in_seconds=60,
        )
        if not decoded:
            raise ValueError("Empty decoded Firebase token")
        return dict(decoded)

    raise RuntimeError("FIREBASE_PROJECT_ID atau FIREBASE_CREDENTIALS_PATH belum dikonfigurasi")


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Annotated[Session, Depends(get_db)]) -> TokenResponse:
    user = db.scalar(select(User).where(User.username == payload.username))
    if (
        user is None
        or not user.password_hash
        or not verify_secret(payload.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username atau password salah",
        )
    token = create_access_token(subject=user.username)
    return TokenResponse(
        access_token=token,
        has_pin=user.pin_hash is not None,
        username=user.username,
        email=user.email,
        display_name=user.display_name,
        photo_url=user.photo_url,
    )


@router.post("/firebase", response_model=TokenResponse)
def login_with_firebase(
    payload: FirebaseLoginRequest, db: Annotated[Session, Depends(get_db)]
) -> TokenResponse:
    settings = get_settings()
    try:
        decoded = verify_firebase_id_token(payload.id_token)
    except Exception as exc:
        logger.warning("Firebase ID token verification failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token Google / Firebase tidak valid: {exc}",
        ) from exc

    uid = str(decoded.get("uid") or decoded.get("sub") or "")
    email = str(decoded.get("email") or "").strip().lower()
    display_name = decoded.get("name")
    photo_url = decoded.get("picture")

    if not uid or not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Akun Google harus memiliki email yang terverifikasi",
        )

    allowed = settings.allowed_emails_set
    if allowed and email not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email ini belum diizinkan mengakses server privat",
        )

    user = db.scalar(select(User).where((User.firebase_uid == uid) | (User.email == email)))
    if user is None:
        base_username = email.split("@")[0][:40]
        candidate = base_username
        suffix = 1
        while db.scalar(select(User).where(User.username == candidate)) is not None:
            candidate = f"{base_username}_{suffix}"
            suffix += 1

        user = User(
            username=candidate,
            email=email,
            firebase_uid=uid,
            display_name=str(display_name) if display_name else None,
            photo_url=str(photo_url) if photo_url else None,
            password_hash=None,
        )
        db.add(user)
        db.flush()
        seed_user_categories(db, user.id)
    else:
        user.firebase_uid = uid
        user.email = email
        if display_name:
            user.display_name = str(display_name)
        if photo_url:
            user.photo_url = str(photo_url)

    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.username)
    return TokenResponse(
        access_token=token,
        has_pin=user.pin_hash is not None,
        username=user.username,
        email=user.email,
        display_name=user.display_name,
        photo_url=user.photo_url,
    )


@router.get("/me", response_model=UserMeResponse)
def get_me(current_user: Annotated[User, Depends(get_current_user)]) -> UserMeResponse:
    return UserMeResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        display_name=current_user.display_name,
        photo_url=current_user.photo_url,
        has_pin=current_user.pin_hash is not None,
        is_google_user=current_user.password_hash is None,
    )


@router.post("/pin", response_model=UserMeResponse)
def update_pin(
    payload: PinUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserMeResponse:
    if current_user.password_hash is not None:
        if not payload.current_password or not verify_secret(
            payload.current_password, current_user.password_hash
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Password saat ini salah",
            )
    current_user.pin_hash = hash_secret(payload.pin) if payload.pin else None
    db.commit()
    db.refresh(current_user)
    return UserMeResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        display_name=current_user.display_name,
        photo_url=current_user.photo_url,
        has_pin=current_user.pin_hash is not None,
        is_google_user=current_user.password_hash is None,
    )


@router.post("/verify-pin", response_model=PinVerifyResponse)
def verify_pin(
    payload: PinVerifyRequest,
    current_user: Annotated[User, Depends(get_current_user)],
) -> PinVerifyResponse:
    if not current_user.pin_hash or not verify_secret(payload.pin, current_user.pin_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="PIN salah",
        )
    return PinVerifyResponse(valid=True)
