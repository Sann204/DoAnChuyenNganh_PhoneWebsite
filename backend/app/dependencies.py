import os
import secrets
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db

JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(48)
security = HTTPBearer(auto_error=False)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> dict | None:
    if credentials is None:
        return None
    try:
        payload = jwt.decode(
            credentials.credentials, JWT_SECRET, algorithms=["HS256"],
            options={"require": ["sub", "exp"]},
        )
        user_id = str(UUID(payload["sub"]))
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token đã hết hạn")
    except (jwt.InvalidTokenError, ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ")

    role = db.execute(text("""
        SELECT r.role_name
        FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.id = :uid AND u.is_active
    """), {"uid": user_id}).scalar_one_or_none()
    if role is None:
        raise HTTPException(status_code=401, detail="Tài khoản không khả dụng")
    return {"user_id": user_id, "role": role}


def get_current_user(current_user: dict | None = Depends(get_optional_user)) -> dict:
    if current_user is None:
        raise HTTPException(status_code=401, detail="Vui lòng đăng nhập")
    return current_user


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Quyền truy cập bị từ chối: Yêu cầu quyền Quản trị viên (ADMIN)"
        )
    return current_user
