"""M1 regressions: /auth/account-login must not enumerate account status.

Wrong passwords always produce the same generic 401 regardless of account
status (or existence); status-specific 403 messages only appear after the
caller proves knowledge of the password. /auth/account-options no longer
exposes status at all (it is unauthenticated).
"""

from datetime import UTC, datetime, timedelta


def _register(client, db_session, discord_user_id, password='verysecure1'):
    from app.models import User

    user = User(
        guild_id=1,
        discord_user_id=discord_user_id,
        username=f'm1-{discord_user_id}',
        display_name=f'M1 User {discord_user_id}',
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    reg = client.post(
        '/api/auth/register',
        json={'user_id': user.id, 'password': password, 'confirm_password': password},
    )
    assert reg.status_code == 200
    return user


def _account(db_session, user):
    from app.models import UserAccount

    return db_session.query(UserAccount).filter(UserAccount.user_id == user.id).first()


def test_wrong_password_generic_401_for_pending(client, db_session):
    from app.models import AccountStatus

    user = _register(client, db_session, 8101)
    account = _account(db_session, user)
    account.status = AccountStatus.pending
    db_session.commit()

    resp = client.post('/api/auth/account-login', json={'user_id': user.id, 'password': 'wrongpass1'})
    assert resp.status_code == 401
    assert resp.json()['detail'] == 'Invalid credentials'


def test_wrong_password_generic_401_for_disabled_and_locked(client, db_session):
    from app.models import AccountStatus

    disabled_user = _register(client, db_session, 8102)
    disabled = _account(db_session, disabled_user)
    disabled.status = AccountStatus.disabled
    db_session.commit()

    locked_user = _register(client, db_session, 8103)
    locked = _account(db_session, locked_user)
    locked.status = AccountStatus.locked
    locked.locked_until = datetime.now(UTC) + timedelta(minutes=10)
    db_session.commit()

    for user in (disabled_user, locked_user):
        resp = client.post('/api/auth/account-login', json={'user_id': user.id, 'password': 'wrongpass1'})
        assert resp.status_code == 401
        assert resp.json()['detail'] == 'Invalid credentials'

    # Unknown user gets the identical generic 401.
    unknown = client.post('/api/auth/account-login', json={'user_id': 999999, 'password': 'wrongpass1'})
    assert unknown.status_code == 401
    assert unknown.json()['detail'] == 'Invalid credentials'


def test_status_messages_only_after_correct_password(client, db_session):
    from app.models import AccountStatus

    pending_user = _register(client, db_session, 8104)
    _account(db_session, pending_user).status = AccountStatus.pending

    disabled_user = _register(client, db_session, 8105)
    _account(db_session, disabled_user).status = AccountStatus.disabled

    locked_user = _register(client, db_session, 8106)
    locked = _account(db_session, locked_user)
    locked.status = AccountStatus.locked
    locked.locked_until = datetime.now(UTC) + timedelta(minutes=10)
    db_session.commit()

    pending_resp = client.post('/api/auth/account-login', json={'user_id': pending_user.id, 'password': 'verysecure1'})
    assert pending_resp.status_code == 403
    assert pending_resp.json()['detail'] == 'Account is pending approval'

    disabled_resp = client.post('/api/auth/account-login', json={'user_id': disabled_user.id, 'password': 'verysecure1'})
    assert disabled_resp.status_code == 403
    assert disabled_resp.json()['detail'] == 'Account is disabled'

    locked_resp = client.post('/api/auth/account-login', json={'user_id': locked_user.id, 'password': 'verysecure1'})
    assert locked_resp.status_code == 403
    assert locked_resp.json()['detail'] == 'Account is locked'


def test_expired_lock_auto_unlocks_with_correct_password(client, db_session):
    from app.models import AccountStatus

    user = _register(client, db_session, 8107)
    account = _account(db_session, user)
    account.status = AccountStatus.locked
    account.locked_until = datetime.now(UTC) - timedelta(minutes=5)
    account.failed_login_attempts = 5
    db_session.commit()

    resp = client.post('/api/auth/account-login', json={'user_id': user.id, 'password': 'verysecure1'})
    assert resp.status_code == 200
    assert 'access_token' in resp.json()

    db_session.refresh(account)
    assert account.status == AccountStatus.active
    assert account.locked_until is None


def test_account_options_hides_status(client, db_session):
    _register(client, db_session, 8108)

    resp = client.get('/api/auth/account-options')
    assert resp.status_code == 200
    rows = resp.json()
    assert rows, 'expected at least the registered account'
    for row in rows:
        assert 'status' not in row
        assert {'user_id', 'username', 'display_name'} <= set(row)