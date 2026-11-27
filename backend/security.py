"""
security.py
===========
Password hashing and signed access tokens.

Passwords are never stored in plain text. Each password is hashed with
PBKDF2-HMAC-SHA256 and a unique random salt (260,000 iterations).
Tokens are signed with HMAC-SHA256 using a secret key that is generated
once and stored in backend/.secret_key (or supplied via the SPP_SECRET_KEY
environment variable).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
SECRET_FILE = BASE_DIR / ".secret_key"

PBKDF2_ITERATIONS = 260_000
TOKEN_TTL_SECONDS = 12 * 60 * 60  # 12 hours


# ---------------------------------------------------------------------------
# Password hashing
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    """Return a salted PBKDF2 hash in the form algorithm$iterations$salt$hash."""
    if not password or len(password) < 6:
        raise ValueError("Password must be at least 6 characters long.")

    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return "pbkdf2_sha256${}${}${}".format(
        PBKDF2_ITERATIONS,
        base64.urlsafe_b64encode(salt).decode("ascii"),
        base64.urlsafe_b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, stored_hash: str) -> bool:
    """Check a plain password against a stored PBKDF2 hash (constant time)."""
    try:
        algorithm, iterations, salt_b64, hash_b64 = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.urlsafe_b64decode(salt_b64.encode("ascii"))
        expected = base64.urlsafe_b64decode(hash_b64.encode("ascii"))
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, int(iterations)
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


# ---------------------------------------------------------------------------
# Signed tokens
# ---------------------------------------------------------------------------
def _load_secret_key() -> bytes:
    env_secret = os.environ.get("SPP_SECRET_KEY")
    if env_secret:
        return env_secret.encode("utf-8")

    if SECRET_FILE.exists():
        value = SECRET_FILE.read_text(encoding="utf-8").strip()
        if value:
            return value.encode("utf-8")

    value = secrets.token_hex(48)
    SECRET_FILE.write_text(value, encoding="utf-8")
    return value.encode("utf-8")


SECRET_KEY = _load_secret_key()


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _b64decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user_id: int, username: str, role: str) -> tuple[str, int]:
    """Create a signed token. Returns (token, expires_in_seconds)."""
    issued_at = int(time.time())
    payload = {
        "sub": user_id,
        "username": username,
        "role": role,
        "iat": issued_at,
        "exp": issued_at + TOKEN_TTL_SECONDS,
    }
    body = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = hmac.new(SECRET_KEY, body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64encode(signature)}", TOKEN_TTL_SECONDS


def decode_access_token(token: str) -> dict | None:
    """Validate a token signature and expiry. Returns the payload or None."""
    try:
        body, signature = token.split(".", 1)
        expected = hmac.new(
            SECRET_KEY, body.encode("ascii"), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(_b64decode(signature), expected):
            return None

        payload = json.loads(_b64decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except (ValueError, TypeError, json.JSONDecodeError):
        return None
