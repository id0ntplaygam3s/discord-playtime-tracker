"""uq_active_session_per_user must be a PARTIAL unique index on every dialect.

Migration 0001 passed postgresql_where only; alembic ignores that kwarg on
SQLite, so sqlite installs got a plain unique index on (guild_id, user_id)
and every second session for a user failed - even long-ended ones (the demo
data seeder hit this). Migration 0009 recreates it with the predicate on both
dialects and the model now carries the same definition, so create_all schemas
match. These tests run against the create_all schema (tests/conftest.py)."""

from datetime import UTC, datetime

import pytest
from sqlalchemy.exc import IntegrityError


def _mk_user_and_game(db_session):
    from app.models import Game, User

    user = User(guild_id=1, discord_user_id=7101, username='idx-user', display_name='Index User')
    game = Game(normalized_name='idx-game', display_name='Index Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)
    return user, game


def _session(user, game, *, started_day, ended):
    from app.models import ActivitySession

    start = datetime(2026, 9, started_day, 10, 0, tzinfo=UTC)
    return ActivitySession(
        guild_id=1,
        user_id=user.id,
        game_id=game.id,
        started_at=start,
        ended_at=start.replace(minute=30) if ended else None,
    )


def test_multiple_ended_sessions_per_user_are_allowed(db_session):
    from app.models import ActivitySession

    user, game = _mk_user_and_game(db_session)
    db_session.add_all([_session(user, game, started_day=1, ended=True), _session(user, game, started_day=2, ended=True)])
    db_session.commit()  # would raise under the old plain unique index

    rows = db_session.query(ActivitySession).filter(ActivitySession.user_id == user.id).count()
    assert rows == 2


def test_second_open_session_per_user_is_rejected(db_session):
    user, game = _mk_user_and_game(db_session)
    db_session.add(_session(user, game, started_day=1, ended=False))
    db_session.commit()

    db_session.add(_session(user, game, started_day=2, ended=False))
    with pytest.raises(IntegrityError):
        db_session.flush()
    db_session.rollback()

    # A different user may still have an open session in the same guild.
    from app.models import User

    other = User(guild_id=1, discord_user_id=7102, username='idx-user-2', display_name='Index User 2')
    db_session.add(other)
    db_session.commit()
    db_session.refresh(other)
    db_session.add(_session(other, game, started_day=2, ended=False))
    db_session.commit()
