"""Regression: hard-delete routes must survive FK enforcement.

The main suite runs sqlite WITHOUT ``PRAGMA foreign_keys``, so FK ordering
problems never surface there — but production runs Postgres, which enforces
every FK. ``DELETE /api/games/{game_id}`` and ``DELETE /api/users/{user_id}``
write an audit row whose ``target_game_id``/``target_user_id`` FK points at
the row about to be deleted, then delete it in the same flush. SQLAlchemy's
flush dependency sort does not guarantee the audit INSERT runs before the
parent DELETE; when it does not, the FK check fails and the whole transaction
rolls back (the row survives the delete). The routes now ``db.flush()`` the
audit row first; these tests run with ``PRAGMA foreign_keys=ON`` to prove the
delete commits and the FK's ON DELETE SET NULL clears the audit reference.
"""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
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
from app.models import AdminUser, AuditAction, AuditLog, Guild, Role

UTC = timezone.utc


@pytest.fixture(autouse=True)
def _reset_rate_limiters():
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

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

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


def _auth_header(client) -> dict:
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def _seed_user_with_session(db_session: Session, discord_user_id: int, game_norm: str, game_name: str):
    from app.models import ActivitySession, Game, User

    user = User(guild_id=1, discord_user_id=discord_user_id, username=f'u{discord_user_id}', display_name=f'User {discord_user_id}')
    game = Game(normalized_name=game_norm, display_name=game_name)
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)
    start = datetime(2026, 9, 10, 18, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            started_at=start,
            ended_at=start + timedelta(hours=1),
        )
    )
    db_session.commit()
    return user, game


def _delete_audit_row(db_session: Session, action: AuditAction):
    return db_session.query(AuditLog).filter(AuditLog.action == action).order_by(AuditLog.id.desc()).first()


def test_delete_hidden_game_with_fk_enforcement(client, db_session):
    """A manually hidden game deletes cleanly; the audit row survives with
    target_game_id SET NULL and the identity kept in metadata_json."""
    from app.models import Game

    headers = _auth_header(client)
    _user, game = _seed_user_with_session(db_session, 8001, 'hidden-manual', 'Hidden Manual')

    hidden = client.post(f'/api/games/{game.id}/visibility', json={'guild_id': 1, 'hidden': True}, headers=headers)
    assert hidden.status_code == 200, hidden.text

    resp = client.delete(f'/api/games/{game.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200, resp.text
    assert db_session.query(Game).filter(Game.id == game.id).first() is None

    audit = _delete_audit_row(db_session, AuditAction.game_deleted)
    assert audit is not None
    assert audit.target_game_id is None  # SET NULL fired, not a dangling reference
    assert audit.metadata_json['target']['display_name'] == 'Hidden Manual'


def test_delete_merged_source_game_with_fk_enforcement(client, db_session):
    """Merge source into target (source becomes hidden), then delete the
    source: sessions, moved aliases and suggestion state must not block it."""
    headers = _auth_header(client)
    _u1, source = _seed_user_with_session(db_session, 8002, 'merged-src', 'Merged Source')
    _u2, target = _seed_user_with_session(db_session, 8003, 'merged-tgt', 'Merged Target')

    merged = client.post(
        '/api/games/merge',
        json={'guild_id': 1, 'source_game_id': source.id, 'target_game_id': target.id, 'reason': 'dup'},
        headers=headers,
    )
    assert merged.status_code == 200, merged.text

    resp = client.delete(f'/api/games/{source.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200, resp.text

    from app.models import Game

    assert db_session.query(Game).filter(Game.id == source.id).first() is None


def test_delete_merged_target_game_with_fk_enforcement(client, db_session):
    """Merge source into target, then delete the canonical TARGET: games that
    pointed at it must be cleared (SET NULL), not blocked."""
    headers = _auth_header(client)
    _u1, source = _seed_user_with_session(db_session, 8004, 'canon-src', 'Canon Source')
    _u2, target = _seed_user_with_session(db_session, 8005, 'canon-tgt', 'Canon Target')

    merged = client.post(
        '/api/games/merge',
        json={'guild_id': 1, 'source_game_id': source.id, 'target_game_id': target.id, 'reason': 'dup'},
        headers=headers,
    )
    assert merged.status_code == 200, merged.text

    resp = client.delete(f'/api/games/{target.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200, resp.text

    from app.models import Game

    db_session.refresh(source)
    assert source.canonical_game_id is None  # dangling canonical reference cleared


def test_delete_user_with_fk_enforcement(client, db_session):
    """User deletion has the same audit-then-delete shape; prove it commits
    under FK enforcement and the audit row's target_user_id is SET NULL."""
    headers = _auth_header(client)
    user, _game = _seed_user_with_session(db_session, 8006, 'del-user-game', 'Delete User Game')

    resp = client.delete(f'/api/users/{user.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200, resp.text

    from app.models import User

    assert db_session.query(User).filter(User.id == user.id).first() is None

    audit = _delete_audit_row(db_session, AuditAction.user_account_changed)
    assert audit is not None
    assert audit.target_user_id is None
    assert audit.metadata_json['target']['username'] == f'u8006'