"""L3 regressions: the legacy /auth/login endpoint now mirrors the
UserAccount brute-force lockout (failed_login_attempts / locked_until on
admin_users, reusing auth_max_failed_login_attempts / auth_lock_minutes).

Each test gets a fresh in-memory DB (function-scoped db_session fixture),
so locking "admin" here cannot leak into other tests.
"""

from datetime import UTC, datetime, timedelta


def _set_max_attempts(db_session, value):
    from app.models import AppSetting

    db_session.add(AppSetting(key='auth_max_failed_login_attempts', value_json=value))
    db_session.commit()


def test_admin_login_locks_after_max_failed_attempts(client, db_session):
    from app.models import AdminUser

    _set_max_attempts(db_session, 2)

    first = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong1'})
    assert first.status_code == 401
    second = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong2'})
    assert second.status_code == 401

    admin = db_session.query(AdminUser).filter(AdminUser.username == 'admin').first()
    db_session.refresh(admin)
    assert admin.failed_login_attempts == 2
    assert admin.locked_until is not None

    # Correct password while locked: 403, not a token.
    locked = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    assert locked.status_code == 403
    assert locked.json()['detail'] == 'Account is locked'


def test_admin_login_expired_lock_auto_unlocks(client, db_session):
    from app.models import AdminUser

    _set_max_attempts(db_session, 2)

    for _ in range(2):
        resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})
        assert resp.status_code == 401

    admin = db_session.query(AdminUser).filter(AdminUser.username == 'admin').first()
    admin.locked_until = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()

    ok = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    assert ok.status_code == 200
    assert 'access_token' in ok.json()

    db_session.refresh(admin)
    assert admin.locked_until is None
    assert admin.failed_login_attempts == 0


def test_admin_login_wrong_password_while_locked_stays_generic_401(client, db_session):
    from app.models import AdminUser

    _set_max_attempts(db_session, 2)

    for _ in range(2):
        client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})

    # Wrong password on a locked account: same generic 401 (no enumeration),
    # and the lockout window is extended rather than bypassed.
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})
    assert resp.status_code == 401
    assert resp.json()['detail'] == 'Invalid credentials'

    admin = db_session.query(AdminUser).filter(AdminUser.username == 'admin').first()
    db_session.refresh(admin)
    assert admin.failed_login_attempts == 3
    assert admin.locked_until is not None


def test_admin_login_success_resets_attempts(client, db_session):
    from app.models import AdminUser

    _set_max_attempts(db_session, 5)

    client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})
    client.post('/api/auth/login', json={'username': 'admin', 'password': 'wrong'})

    ok = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    assert ok.status_code == 200

    admin = db_session.query(AdminUser).filter(AdminUser.username == 'admin').first()
    db_session.refresh(admin)
    assert admin.failed_login_attempts == 0
    assert admin.locked_until is None