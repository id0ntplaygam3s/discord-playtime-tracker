"""H1 + L2 regressions: password-reset completion.

- /password-resets/complete is rate limited and resolves the token via the
  indexed SHA-256 token_lookup column (O(1)) instead of argon2-verifying every
  approved request.
- /password-resets/request records the real request id in audit metadata.
"""

from datetime import UTC, datetime, timedelta


def _admin_header(client):
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def _registered_user(client, db_session, discord_user_id=7101):
    from app.models import User, UserAccount

    user = User(guild_id=1, discord_user_id=discord_user_id, username='reset-user', display_name='Reset User')
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    reg = client.post(
        '/api/auth/register',
        json={'user_id': user.id, 'password': 'verysecure1', 'confirm_password': 'verysecure1'},
    )
    assert reg.status_code == 200
    account = db_session.query(UserAccount).filter(UserAccount.user_id == user.id).first()
    return user, account


def _approve_reset(client, db_session, user):
    """Request a reset, approve it as admin, return (request_id, token)."""
    from app.models import PasswordResetRequest

    req = client.post('/api/auth/password-resets/request', json={'user_id': user.id})
    assert req.status_code == 200

    pending = db_session.query(PasswordResetRequest).filter_by(status='pending').order_by(PasswordResetRequest.id.desc()).first()
    assert pending is not None

    approved = client.post(f'/api/auth/password-resets/{pending.id}/approve', headers=_admin_header(client))
    assert approved.status_code == 200
    return pending.id, approved.json()['reset_token']


def test_password_reset_full_flow(client, db_session):
    from app.models import AccountStatus, PasswordResetRequest, PasswordResetStatus, UserAccount

    user, account = _registered_user(client, db_session)
    request_id, token = _approve_reset(client, db_session, user)

    row = db_session.query(PasswordResetRequest).filter_by(id=request_id).first()
    assert row.token_lookup is not None and len(row.token_lookup) == 64

    completed = client.post(
        '/api/auth/password-resets/complete',
        json={'token': token, 'new_password': 'brandnew1', 'confirm_password': 'brandnew1'},
    )
    assert completed.status_code == 200

    db_session.refresh(account)
    assert account.status == AccountStatus.active

    latest = db_session.query(PasswordResetRequest).filter_by(id=request_id).first()
    assert latest.status == PasswordResetStatus.completed
    assert latest.token_hash is None
    assert latest.token_lookup is None

    login = client.post('/api/auth/account-login', json={'user_id': user.id, 'password': 'brandnew1'})
    assert login.status_code == 200

    old_login = client.post('/api/auth/account-login', json={'user_id': user.id, 'password': 'verysecure1'})
    assert old_login.status_code == 401


def test_password_reset_wrong_token_rejected(client, db_session):
    user, _account = _registered_user(client, db_session, discord_user_id=7102)
    _approve_reset(client, db_session, user)

    resp = client.post(
        '/api/auth/password-resets/complete',
        json={'token': 'not-the-token', 'new_password': 'brandnew1', 'confirm_password': 'brandnew1'},
    )
    assert resp.status_code == 400


def test_password_reset_expired_token(client, db_session):
    from app.models import PasswordResetRequest, PasswordResetStatus

    user, _account = _registered_user(client, db_session, discord_user_id=7103)
    request_id, token = _approve_reset(client, db_session, user)

    row = db_session.query(PasswordResetRequest).filter_by(id=request_id).first()
    row.expires_at = datetime.now(UTC) - timedelta(minutes=5)
    db_session.commit()

    resp = client.post(
        '/api/auth/password-resets/complete',
        json={'token': token, 'new_password': 'brandnew1', 'confirm_password': 'brandnew1'},
    )
    assert resp.status_code == 400

    db_session.refresh(row)
    assert row.status == PasswordResetStatus.expired


def test_password_reset_request_audit_has_request_id(client, db_session):
    from app.models import AuditAction, AuditLog

    user, _account = _registered_user(client, db_session, discord_user_id=7104)

    resp = client.post('/api/auth/password-resets/request', json={'user_id': user.id})
    assert resp.status_code == 200

    audit = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == AuditAction.password_reset_requested, AuditLog.target_user_id == user.id)
        .order_by(AuditLog.id.desc())
        .first()
    )
    assert audit is not None
    assert audit.metadata_json is not None
    assert audit.metadata_json.get('request_id') is not None


def test_password_reset_complete_rate_limited(client, db_session):
    user, _account = _registered_user(client, db_session, discord_user_id=7105)

    # 10 guesses allowed per 5-minute window; the 11th is rejected before any
    # password validation happens.
    for _ in range(10):
        resp = client.post(
            '/api/auth/password-resets/complete',
            json={'token': 'guess', 'new_password': 'brandnew1', 'confirm_password': 'brandnew1'},
        )
        assert resp.status_code == 400

    blocked = client.post(
        '/api/auth/password-resets/complete',
        json={'token': 'guess', 'new_password': 'brandnew1', 'confirm_password': 'brandnew1'},
    )
    assert blocked.status_code == 429
    assert 'Retry-After' in blocked.headers