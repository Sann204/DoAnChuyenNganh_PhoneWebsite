import hashlib
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import JWT_SECRET, get_current_user
from app.schemas import DemoLoginRequest, LoginRequest, ProfileUpdate, RegisterRequest
from app.services.hybrid_engine import rec_engine

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication & RBAC"])
password_hasher = PasswordHasher()
logger = logging.getLogger(__name__)
DEMO_CUSTOMER_ID = "11111111-1111-1111-1111-111111111111"
DEMO_CUSTOMER_EMAIL = "khachhang_iphone@gmail.com"


def _hash_password(raw_password: str) -> str:
    return password_hasher.hash(raw_password)


def _verify_password(raw_password: str, stored_hash: str) -> bool:
    if stored_hash.startswith("$2b$12$DummyHashFor"):
        return os.getenv("ENABLE_DEMO_ACCOUNTS") == "true" and raw_password == "123456"
    if stored_hash.startswith("sha256$"):
        legacy_hash = "sha256$" + hashlib.sha256(raw_password.encode("utf-8")).hexdigest()
        return hmac.compare_digest(legacy_hash, stored_hash)
    try:
        return password_hasher.verify(stored_hash, raw_password)
    except (InvalidHashError, VerificationError):
        return False


def _create_jwt_token(user_id: str, role_name: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {"sub": user_id, "role": role_name, "iat": now, "exp": now + timedelta(hours=8)},
        JWT_SECRET, algorithm="HS256",
    )


def _refresh_recommendations(user_id: str):
    try:
        rec_engine.sync_time_decay_affinity(target_user_id=user_id)
        rec_engine.recommend_for_user(user_id=user_id)
    except Exception:
        logger.exception("Could not refresh recommendations after authentication")


def _merge_guest_events(db: Session, user_id: str, session_id: str | None, background_tasks: BackgroundTasks):
    if not session_id:
        return 0
    try:
        result = db.execute(text("""
            UPDATE user_behavior_logs
            SET user_id = CAST(:uid AS uuid)
            WHERE session_id = :sid AND user_id IS NULL
        """), {"uid": user_id, "sid": session_id})
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Could not merge guest activity after authentication")
        return 0
    if result.rowcount:
        background_tasks.add_task(_refresh_recommendations, user_id)
    return result.rowcount


def _read_login_account(db: Session, email: str):
    return db.execute(
        text("""
            SELECT u.id::text AS id, u.email, u.password_hash, u.full_name, u.phone,
                   u.is_active, u.current_device_id,
                   r.role_name, r.permissions,
                   p.name AS current_device_name
            FROM users u
            JOIN roles r ON u.role_id = r.id
            LEFT JOIN products p ON u.current_device_id = p.id
            WHERE LOWER(u.email) = LOWER(:email)
        """),
        {"email": email},
    ).mappings().first()


@router.get("/options")
def auth_options(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return {"demo_customer_email": DEMO_CUSTOMER_EMAIL if _demo_account(db) else None}


def _demo_account(db: Session):
    if os.getenv("ENABLE_DEMO_ACCOUNTS") != "true":
        return None
    row = _read_login_account(db, DEMO_CUSTOMER_EMAIL)
    if (row and row["id"] == DEMO_CUSTOMER_ID and row["is_active"] and row["role_name"] == "USER"
            and row["password_hash"] == "$2b$12$DummyHashForUser1Account123456789"):
        return row
    return None


@router.post("/demo")
def demo_login(payload: DemoLoginRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    row = _demo_account(db)
    if not row:
        raise HTTPException(status_code=404, detail="Tài khoản mẫu hiện không khả dụng.")
    merged_events = _merge_guest_events(db, row["id"], payload.session_id, background_tasks)
    return _login_response(row, merged_events)


@router.post("/login")
def login(payload: LoginRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    row = _read_login_account(db, payload.email)
    if not row or not _verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác",
        )

    if not row["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị khóa",
        )

    user_id = row["id"]
    if row["password_hash"].startswith("sha256$"):
        db.execute(text("UPDATE users SET password_hash = :hash WHERE id = :uid"), {
            "hash": _hash_password(payload.password), "uid": user_id,
        })
        db.commit()

    merged_events = _merge_guest_events(db, user_id, payload.session_id, background_tasks)
    return _login_response(row, merged_events)


def _login_response(row, merged_events: int):
    user_id = row["id"]
    role_name = row["role_name"]
    return {
        "access_token": _create_jwt_token(user_id, role_name),
        "token_type": "bearer",
        "merged_guest_events": merged_events,
        "user": {
            "id": user_id,
            "email": row["email"],
            "full_name": row["full_name"],
            "phone": row["phone"],
            "role": role_name,
            "permissions": row["permissions"],
            "current_device_id": row["current_device_id"],
            "current_device_name": row["current_device_name"],
        },
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    existing = db.execute(
        text("SELECT id FROM users WHERE LOWER(email) = LOWER(:email)"),
        {"email": payload.email.strip()},
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email này đã được đăng ký")

    if payload.phone:
        existing_phone = db.execute(
            text("SELECT id FROM users WHERE phone = :phone"),
            {"phone": payload.phone.strip()},
        ).first()
        if existing_phone:
            raise HTTPException(status_code=400, detail="Số điện thoại này đã được sử dụng")

    pw_hash = _hash_password(payload.password)
    try:
        res = db.execute(
            text("""
                INSERT INTO users (role_id, email, password_hash, full_name, phone, is_active)
                VALUES (2, :email, :pw, :name, :phone, TRUE)
                RETURNING id::text
            """),
            {
                "email": payload.email.strip().lower(),
                "pw": pw_hash,
                "name": payload.full_name.strip(),
                "phone": payload.phone.strip() if payload.phone else None,
            },
        )
        new_user_id = res.scalar_one()
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Email hoặc số điện thoại đã được sử dụng")

    merged_events = _merge_guest_events(db, new_user_id, payload.session_id, background_tasks)

    token = _create_jwt_token(new_user_id, "USER")
    return {
        "access_token": token,
        "token_type": "bearer",
        "merged_guest_events": merged_events,
        "user": {
            "id": new_user_id,
            "email": payload.email.strip().lower(),
            "full_name": payload.full_name.strip(),
            "phone": payload.phone.strip() if payload.phone else None,
            "role": "USER",
            "permissions": ["product:view", "order:create", "profile:manage"],
            "current_device_id": None,
            "current_device_name": None,
        },
    }


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.execute(
        text("""
            SELECT u.id::text AS id, u.email, u.full_name, u.phone,
                   u.is_active, u.current_device_id,
                   r.role_name, r.permissions,
                   p.name AS current_device_name,
                   ur.shopping_context, ur.anchor_phone_id, (
                       SELECT full_address FROM user_addresses
                       WHERE user_id = u.id AND is_default ORDER BY id DESC LIMIT 1
                   ) AS address
            FROM users u
            JOIN roles r ON u.role_id = r.id
            LEFT JOIN products p ON u.current_device_id = p.id
            LEFT JOIN user_recommendations ur ON u.id = ur.user_id
            WHERE u.id = CAST(:uid AS uuid)
        """),
        {"uid": current_user["user_id"]},
    ).mappings().first()

    if not row:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")

    return {
        "id": row["id"],
        "email": row["email"],
        "full_name": row["full_name"],
        "phone": row["phone"],
        "role": row["role_name"],
        "address": row["address"],
        "permissions": row["permissions"],
        "current_device_id": row["current_device_id"],
        "current_device_name": row["current_device_name"],
        "shopping_context": row["shopping_context"] or "EXPLORING_PHONE",
        "anchor_phone_id": row["anchor_phone_id"],
    }



@router.patch("/me")
def update_me(
    payload: ProfileUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.address and not payload.phone:
        raise HTTPException(status_code=422, detail="Vui lòng nhập số điện thoại để lưu địa chỉ nhận hàng")
    params = {"uid": current_user["user_id"], "name": payload.full_name, "phone": payload.phone,
              "address": payload.address}
    try:
        db.execute(text("UPDATE users SET full_name = :name, phone = :phone WHERE id = :uid"), params)
        address_id = db.execute(text("""
            SELECT id FROM user_addresses WHERE user_id = :uid AND is_default
            ORDER BY id DESC LIMIT 1
        """), params).scalar_one_or_none()
        if payload.address and address_id is None:
            db.execute(text("""
                INSERT INTO user_addresses (user_id, recipient_name, recipient_phone, full_address, is_default)
                VALUES (:uid, :name, :phone, :address, TRUE)
            """), params)
        elif payload.address:
            db.execute(text("""
                UPDATE user_addresses
                SET recipient_name = :name, recipient_phone = :phone, full_address = :address
                WHERE id = :id AND user_id = :uid
            """), {**params, "id": address_id})
        else:
            db.execute(text("UPDATE user_addresses SET is_default = FALSE WHERE user_id = :uid AND is_default"), params)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Số điện thoại này đã được dùng cho tài khoản khác")
    return get_me(current_user, db)
