"""Create or reset the platform admin login:
  python -m api.manage create-admin 9999999999
  python -m api.manage ensure-admin   # uses ADMIN_PHONE and ADMIN_PASSWORD env vars if set
"""
import getpass
import os
import sys

from sqlalchemy import select

from .db import SessionLocal
from .models import User
from .security import hash_password


def upsert_admin(phone: str, pw: str):
    """Create a superadmin user or update its password."""
    if len(pw) < 8:
        sys.exit("Password must be at least 8 characters")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        if user and user.role != "superadmin":
            sys.exit("That phone number belongs to a shop user")
        if not user:
            user = User(phone=phone, role="superadmin", password_hash="")
            db.add(user)
        user.password_hash = hash_password(pw)
        db.commit()
    print("Admin ready:", phone)


def ensure_admin():
    """Bootstrap the first superadmin from ADMIN_PHONE/ADMIN_PASSWORD when no superadmin exists."""
    phone = os.environ.get("ADMIN_PHONE", "").strip()
    pw = os.environ.get("ADMIN_PASSWORD", "")
    if not phone or not pw:
        return
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.role == "superadmin").limit(1)):
            return
    upsert_admin(phone, pw)


def main():
    if len(sys.argv) == 2 and sys.argv[1] == "ensure-admin":
        ensure_admin()
        return
    if len(sys.argv) != 3 or sys.argv[1] != "create-admin":
        sys.exit(__doc__)
    phone = sys.argv[2]
    pw = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password (8+ characters): ")
    upsert_admin(phone, pw)


if __name__ == "__main__":
    main()
