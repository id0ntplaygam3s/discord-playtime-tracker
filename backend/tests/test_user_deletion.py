"""M2 regressions: deleting a user records the cascade blast radius and the
target identity in the audit metadata BEFORE the hard delete (the user row
and its FK-linked children are gone afterwards, and the audit row's
target_user_id is SET NULL by the FK)."""

from datetime import UTC, datetime, timedelta


def _admin_header(client):
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def test_delete_user_audit_records_cascade_counts(client, db_session):
    from app.models import (
        AccountStatus,
        ActivitySession,
        AppRole,
        AppRoleName,
        AuditAction,
        AuditLog,
        Game,
        ManualPlaytime,
        ManualSource,
        PlaytimeAdjustment,
        User,
        UserAccount,
    )
    from app.services.authz_service import ensure_roles_and_permissions

    headers = _admin_header(client)

    ensure_roles_and_permissions(db_session)
    db_session.commit()
    role = db_session.query(AppRole).filter(AppRole.name == AppRoleName.user).first()

    user = User(guild_id=1, discord_user_id=9101, username='doomed', display_name='Doomed User')
    game = Game(normalized_name='doomed-game', display_name='Doomed Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    db_session.add_all(
        [
            UserAccount(user_id=user.id, role_id=role.id, password_hash='x', status=AccountStatus.active),
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=datetime(2026, 9, 1, 10, 0, tzinfo=UTC),
                ended_at=datetime(2026, 9, 1, 11, 0, tzinfo=UTC),
            ),
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=datetime(2026, 9, 2, 10, 0, tzinfo=UTC),
                ended_at=datetime(2026, 9, 2, 10, 30, tzinfo=UTC),
            ),
            ManualPlaytime(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                duration_seconds=3600,
                source=ManualSource.historical,
            ),
            PlaytimeAdjustment(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                adjustment_seconds=-600,
                reason='correction',
            ),
        ]
    )
    db_session.commit()

    resp = client.delete(f'/api/users/{user.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    assert resp.json()['ok'] is True

    audit = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == AuditAction.user_account_changed)
        .order_by(AuditLog.id.desc())
        .first()
    )
    assert audit is not None
    metadata = audit.metadata_json or {}

    assert metadata['target'] == {
        'discord_user_id': 9101,
        'username': 'doomed',
        'display_name': 'Doomed User',
    }
    assert metadata['cascade_counts'] == {
        'activity_sessions': 2,
        'manual_playtime': 1,
        'playtime_adjustments': 1,
        'user_accounts': 1,
    }

    # The user row is really gone.
    assert db_session.query(User).filter(User.id == user.id).first() is None


def test_delete_user_zero_cascade_counts(client, db_session):
    from app.models import AuditAction, AuditLog, User

    headers = _admin_header(client)

    user = User(guild_id=1, discord_user_id=9102, username='empty', display_name='Empty User')
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    resp = client.delete(f'/api/users/{user.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200

    audit = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == AuditAction.user_account_changed)
        .order_by(AuditLog.id.desc())
        .first()
    )
    assert audit is not None
    assert audit.metadata_json['cascade_counts'] == {
        'activity_sessions': 0,
        'manual_playtime': 0,
        'playtime_adjustments': 0,
        'user_accounts': 0,
    }