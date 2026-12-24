"""L4 regressions: /admin/settings now whitelists known keys with per-key
type validation and rejects secret keys explicitly (instead of silently
skipping them)."""


def _admin_header(client):
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def test_settings_rejects_secret_keys(client):
    headers = _admin_header(client)
    resp = client.post(
        '/api/admin/settings',
        json={'secret_key': 'rotated', 'application_name': 'Tracker'},
        headers=headers,
    )
    assert resp.status_code == 400
    assert 'secret_key' in resp.json()['detail']
    assert 'env-only' in resp.json()['detail']


def test_settings_rejects_unknown_keys(client):
    headers = _admin_header(client)
    resp = client.post('/api/admin/settings', json={'bogus_setting': 'x'}, headers=headers)
    assert resp.status_code == 400
    assert 'Unknown setting key' in resp.json()['detail']


def test_settings_rejects_wrong_type(client):
    headers = _admin_header(client)
    # Typed settings are read with int() elsewhere; a string here would 500
    # every account login, so the save must fail instead.
    resp = client.post(
        '/api/admin/settings',
        json={'auth_max_failed_login_attempts': 'not-a-number'},
        headers=headers,
    )
    assert resp.status_code == 400
    assert 'must be an integer' in resp.json()['detail']

    resp = client.post(
        '/api/admin/settings',
        json={'guest_access_enabled': 'yes'},
        headers=headers,
    )
    assert resp.status_code == 400
    assert 'must be a boolean' in resp.json()['detail']


def test_settings_accepts_valid_known_keys(client):
    headers = _admin_header(client)
    resp = client.post(
        '/api/admin/settings',
        json={
            'application_name': 'My Tracker',
            'auth_max_failed_login_attempts': 3,
            'guest_access_enabled': False,
        },
        headers=headers,
    )
    assert resp.status_code == 200

    got = client.get('/api/admin/settings', headers=headers)
    assert got.status_code == 200
    values = got.json()
    assert values['application_name'] == 'My Tracker'
    assert values['auth_max_failed_login_attempts'] == 3
    assert values['guest_access_enabled'] is False