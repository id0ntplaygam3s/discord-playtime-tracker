from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("ADMIN_PASSWORD", "test-password")
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("TESTING", "1")

from app.core.rate_limiter import _auth_limiter, _password_reset_limiter, _registration_limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import AdminUser, Guild, Role


@pytest.fixture(autouse=True)
def _reset_rate_limiters():
    """The auth limiters are module-level singletons and every TestClient
    shares the client IP "testclient"; without resetting them the 5-logins
    per 60s limit makes all but the first few login tests fail with 429."""
    _auth_limiter.reset()
    _registration_limiter.reset()
    _password_reset_limiter.reset()
    yield
    _auth_limiter.reset()
    _registration_limiter.reset()
    _password_reset_limiter.reset()


@pytest.fixture()
def db_session() -> Session:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    db = SessionLocal()
    db.add(Guild(id=1, discord_guild_id=123, name="Test Guild"))
    db.add(AdminUser(username="admin", password_hash=hash_password("password"), role=Role.admin))
    db.commit()
    yield db
    db.close()


@pytest.fixture()
def client(db_session: Session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
