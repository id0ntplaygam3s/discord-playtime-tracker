"""M3 regression: duration aggregation must work on sqlite (test DB dialect).

These endpoints used raw EXTRACT(EPOCH ...) SQL which sqlite cannot run, so
they had zero coverage. They now share stats_service.activity_session_duration_expr.
julianday-based math is float seconds, so assertions allow a small tolerance.
"""

from datetime import UTC, datetime, timedelta


def _auth_header(client):
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def _seed_playtime(db_session):
    from app.models import ActivitySession, Game, User

    user_a = User(guild_id=1, discord_user_id=31001, username='m3-a', display_name='M3 Alpha')
    user_b = User(guild_id=1, discord_user_id=31002, username='m3-b', display_name='M3 Beta')
    game = Game(normalized_name='m3-shared-game', display_name='M3 Shared Game')
    db_session.add_all([user_a, user_b, game])
    db_session.commit()
    db_session.refresh(user_a)
    db_session.refresh(user_b)
    db_session.refresh(game)

    start = datetime(2026, 9, 10, 10, 0, tzinfo=UTC)
    end = start + timedelta(minutes=90)
    db_session.add_all(
        [
            ActivitySession(guild_id=1, user_id=user_a.id, game_id=game.id, started_at=start, ended_at=end),
            ActivitySession(guild_id=1, user_id=user_b.id, game_id=game.id, started_at=start, ended_at=end),
        ]
    )
    db_session.commit()
    return user_a, user_b, game


def _assert_close(actual, expected, tolerance=1):
    assert abs(actual - expected) <= tolerance, f'{actual} is not within {tolerance}s of {expected}'


def test_game_profile_duration_sqlite(client, db_session):
    headers = _auth_header(client)
    _user_a, _user_b, game = _seed_playtime(db_session)

    resp = client.get(f'/api/games/{game.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    # Game profile aggregates across ALL players: two seeded 90-minute sessions.
    _assert_close(resp.json()['automatic_seconds'], 10800)


def test_user_profile_duration_sqlite(client, db_session):
    headers = _auth_header(client)
    user_a, _user_b, _game = _seed_playtime(db_session)

    resp = client.get(f'/api/users/{user_a.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    _assert_close(resp.json()['automatic_seconds'], 5400)


def test_compare_users_duration_sqlite(client, db_session):
    headers = _auth_header(client)
    user_a, user_b, _game = _seed_playtime(db_session)

    resp = client.get(
        '/api/compare/users',
        params={'guild_id': 1, 'user_ids': [user_a.id, user_b.id]},
        headers=headers,
    )
    assert resp.status_code == 200
    rows = {row['user_id']: row for row in resp.json()}
    _assert_close(rows[user_a.id]['automatic_seconds'], 5400)
    _assert_close(rows[user_b.id]['automatic_seconds'], 5400)


def test_compare_shared_games_duration_sqlite(client, db_session):
    headers = _auth_header(client)
    user_a, user_b, game = _seed_playtime(db_session)

    resp = client.get(
        '/api/compare/shared-games',
        params={'guild_id': 1, 'user_ids': [user_a.id, user_b.id]},
        headers=headers,
    )
    assert resp.status_code == 200
    games = resp.json()
    assert len(games) == 1
    assert games[0]['game_id'] == game.id
    for player in games[0]['players'].values():
        _assert_close(player['total_seconds'], 5400)

def test_compare_user_ids_capped_at_50(client):
    """L5: more than 50 user_ids is rejected with 422 before any query."""
    headers = _auth_header(client)
    many = list(range(1, 52))  # 51 ids
    ok = list(range(1, 51))  # 50 ids, at the cap

    for endpoint in ('/api/compare/users', '/api/compare/shared-games'):
        resp = client.get(endpoint, params={'guild_id': 1, 'user_ids': many}, headers=headers)
        assert resp.status_code == 422, endpoint

        resp = client.get(endpoint, params={'guild_id': 1, 'user_ids': ok}, headers=headers)
        assert resp.status_code == 200, endpoint


def test_ranked_lists_include_avatar_url(client, db_session):
    """Ranked player lists must carry avatar_url so the UI can show Discord
    avatars instead of initials (dashboard top-players, per-game users)."""
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(
        guild_id=1,
        discord_user_id=6161,
        username='avatar',
        display_name='Avatar User',
        avatar_url='https://cdn.discordapp.com/avatars/6161/abc.png',
    )
    bare_user = User(guild_id=1, discord_user_id=6162, username='noavatar', display_name='No Avatar')
    game = Game(normalized_name='avatar-game', display_name='Avatar Game')
    db_session.add_all([user, bare_user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(bare_user)
    db_session.refresh(game)

    start = datetime(2026, 9, 20, 10, 0, tzinfo=UTC)
    db_session.add_all(
        [
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=start,
                ended_at=start + timedelta(hours=1),
            ),
            ActivitySession(
                guild_id=1,
                user_id=bare_user.id,
                game_id=game.id,
                started_at=start,
                ended_at=start + timedelta(minutes=30),
            ),
        ]
    )
    db_session.commit()

    ranked = client.get('/api/stats/users', params={'guild_id': 1}, headers=headers)
    assert ranked.status_code == 200
    rows = {row['id']: row for row in ranked.json()}
    assert rows[user.id]['avatar_url'] == 'https://cdn.discordapp.com/avatars/6161/abc.png'
    assert rows[bare_user.id]['avatar_url'] is None

    per_game = client.get(f'/api/games/{game.id}/users', params={'guild_id': 1}, headers=headers)
    assert per_game.status_code == 200
    game_rows = {row['id']: row for row in per_game.json()}
    assert game_rows[user.id]['avatar_url'] == 'https://cdn.discordapp.com/avatars/6161/abc.png'
    assert game_rows[bare_user.id]['avatar_url'] is None
