"""Passwords, hashed tokens, session cookies, token encryption, rate limiting."""
import base64
import hashlib
import hmac
import secrets
import time
import uuid
from collections import defaultdict

from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, Header, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import config
from .db import get_db
from .models import Agent, User, now

_fernet = Fernet(base64.urlsafe_b64encode(hashlib.sha256(config.SECRET_KEY.encode()).digest()))
COOKIE = "session"
SESSION_SEC = 7 * 24 * 3600


def encrypt(s: str) -> str:
    return _fernet.encrypt(s.encode()).decode()


def decrypt(s: str) -> str:
    return _fernet.decrypt(s.encode()).decode()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(t: str) -> str:
    # keyed, so short values like pairing codes can't be brute-forced from a DB dump
    return hmac.new(config.SECRET_KEY.encode(), t.encode(), hashlib.sha256).hexdigest()


def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}${h.hex()}"


def check_password(pw: str, stored: str) -> bool:
    salt, h = stored.split("$")
    got = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return hmac.compare_digest(got, bytes.fromhex(h))


def start_session(resp: Response, user: User):
    value = encrypt(f"{user.id}:{hash_token(user.password_hash)[:16]}")
    kwargs: dict = {
        "max_age": SESSION_SEC,
        "httponly": True,
        "samesite": config.COOKIE_SAMESITE,
        "secure": config.COOKIE_SECURE,
        "path": "/",
    }
    if config.COOKIE_DOMAIN:
        kwargs["domain"] = config.COOKIE_DOMAIN
    resp.set_cookie(COOKIE, value, **kwargs)


def clear_session(resp: Response):
    kwargs: dict = {
        "path": "/",
        "samesite": config.COOKIE_SAMESITE,
        "secure": config.COOKIE_SECURE,
    }
    if config.COOKIE_DOMAIN:
        kwargs["domain"] = config.COOKIE_DOMAIN
    resp.delete_cookie(COOKIE, **kwargs)


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    try:
        raw = _fernet.decrypt(request.cookies.get(COOKIE, "").encode(), ttl=SESSION_SEC).decode()
        uid, stamp = raw.split(":")
        user = db.get(User, uuid.UUID(uid))
    except (InvalidToken, ValueError):
        raise HTTPException(401, "Please log in")
    if not user or stamp != hash_token(user.password_hash)[:16]:
        raise HTTPException(401, "Please log in")
    return user


def shop_user(user: User = Depends(current_user)) -> User:
    if user.role not in ("owner", "staff") or not user.shop_id:
        raise HTTPException(403, "Shop account required")
    return user


def owner(user: User = Depends(current_user)) -> User:
    if user.role != "owner" or not user.shop_id:
        raise HTTPException(403, "Owner account required")
    return user


def superadmin(user: User = Depends(current_user)) -> User:
    if user.role != "superadmin":
        raise HTTPException(403, "Platform admin only")
    return user


def current_agent(authorization: str = Header(""), db: Session = Depends(get_db)) -> Agent:
    token = authorization.removeprefix("Bearer ").strip()
    agent = token and db.scalar(select(Agent).where(
        Agent.token_hash == hash_token(token), Agent.revoked_at.is_(None)))
    if not agent:
        raise HTTPException(401, "Invalid or revoked agent token")
    agent.last_seen_at = now()
    db.commit()
    return agent


# In-memory limiter: fine for one server process (which is how v1 is deployed).
_hits: dict[str, list[float]] = defaultdict(list)


def rate_limit(name: str, limit: int, window: int):
    def dep(request: Request):
        key = f"{name}:{request.client.host if request.client else '?'}"
        t = time.monotonic()
        recent = [x for x in _hits[key] if t - x < window]
        if len(recent) >= limit:
            raise HTTPException(429, "Too many attempts. Try again later")
        recent.append(t)
        _hits[key] = recent
    return Depends(dep)
