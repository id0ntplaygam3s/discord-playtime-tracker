from datetime import UTC, datetime, timedelta


def _auth_header(client):
    resp = client.post('/api/auth/login', json={'username': 'admin', 'password': 'password'})
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def _guest_header(client):
    resp = client.post('/api/auth/guest')
    token = resp.json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def test_health(client):
    resp = client.get('/api/health')
    assert resp.status_code == 200
    assert resp.json()['status'] == 'ok'


def test_login_and_overview(client):
    headers = _auth_header(client)
    resp = client.get('/api/stats/overview', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    body = resp.json()
    assert 'total_combined_seconds' in body


def test_overview_allows_guild_id_zero_fallback(client):
    headers = _auth_header(client)
    resp = client.get('/api/stats/overview', params={'guild_id': 0}, headers=headers)
    assert resp.status_code == 200


def test_guest_login_and_overview(client):
    headers = _guest_header(client)
    me = client.get('/api/auth/me', headers=headers)
    assert me.status_code == 200
    assert me.json()['role'] == 'viewer'

    resp = client.get('/api/stats/overview', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200


def test_guest_cannot_access_admin_endpoint(client):
    headers = _guest_header(client)
    resp = client.get('/api/audit', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 403


def test_user_profile_is_guild_scoped(client, db_session):
    from app.models import User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=5555, username='john', display_name='John')
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    ok = client.get(f'/api/users/{user.id}', params={'guild_id': 1}, headers=headers)
    assert ok.status_code == 200

    not_found = client.get(f'/api/users/{user.id}', params={'guild_id': 999}, headers=headers)
    assert not_found.status_code == 404


def test_user_games_aggregation_no_overcount(client, db_session):
    from app.models import (
        ActivitySession,
        Game,
        ManualPlaytime,
        ManualSource,
        PlaytimeAdjustment,
        User,
    )

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=7777, username='sam', display_name='Sam')
    game = Game(normalized_name='minecraft', display_name='Minecraft')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    start = datetime(2026, 9, 10, 10, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            started_at=start,
            ended_at=start + timedelta(hours=2),
        )
    )
    db_session.add(
        ManualPlaytime(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            duration_seconds=3 * 3600,
            source=ManualSource.historical,
            note='initial',
            created_by=1,
        )
    )
    db_session.add(
        PlaytimeAdjustment(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            adjustment_seconds=1800,
            reason='missing session',
            created_by=1,
        )
    )
    db_session.commit()

    resp = client.get(f'/api/users/{user.id}/games', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    rows = resp.json()
    assert len(rows) == 1
    assert rows[0]['total_seconds'] == (2 * 3600) + (3 * 3600) + 1800


def test_game_profile_is_guild_scoped(client, db_session):
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=8888, username='alex', display_name='Alex')
    game = Game(normalized_name='terraria', display_name='Terraria')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    start = datetime(2026, 9, 10, 12, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            started_at=start,
            ended_at=start + timedelta(minutes=30),
        )
    )
    db_session.commit()

    ok = client.get(f'/api/games/{game.id}', params={'guild_id': 1}, headers=headers)
    assert ok.status_code == 200

    not_found = client.get(f'/api/games/{game.id}', params={'guild_id': 999}, headers=headers)
    assert not_found.status_code == 404


def test_game_alias_create_and_list(client, db_session):
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=9898, username='kai', display_name='Kai')
    game = Game(normalized_name='minecraft-core', display_name='Minecraft')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    start = datetime(2026, 9, 10, 12, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            started_at=start,
            ended_at=start + timedelta(minutes=10),
        )
    )
    db_session.commit()

    created = client.post(
        f'/api/games/{game.id}/aliases',
        json={'guild_id': 1, 'alias': 'Minecraft Java Edition'},
        headers=headers,
    )
    assert created.status_code == 200

    listed = client.get(f'/api/games/{game.id}/aliases', params={'guild_id': 1}, headers=headers)
    assert listed.status_code == 200
    assert any(row['alias'] == 'Minecraft Java Edition' for row in listed.json())


def test_game_merge_reassigns_guild_data(client, db_session):
    from app.models import (
        ActivitySession,
        Game,
        ManualPlaytime,
        ManualSource,
        PlaytimeAdjustment,
        User,
    )

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=9090, username='merge', display_name='Merge User')
    source_game = Game(normalized_name='minecraft-old', display_name='Minecraft Old')
    target_game = Game(normalized_name='minecraft', display_name='Minecraft')
    db_session.add_all([user, source_game, target_game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(source_game)
    db_session.refresh(target_game)

    start = datetime(2026, 9, 10, 18, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=source_game.id,
            started_at=start,
            ended_at=start + timedelta(hours=1),
        )
    )
    db_session.add(
        ManualPlaytime(
            guild_id=1,
            user_id=user.id,
            game_id=source_game.id,
            duration_seconds=3600,
            source=ManualSource.historical,
            note='seed',
            created_by=1,
        )
    )
    db_session.add(
        PlaytimeAdjustment(
            guild_id=1,
            user_id=user.id,
            game_id=source_game.id,
            adjustment_seconds=600,
            reason='seed',
            created_by=1,
        )
    )
    db_session.commit()

    merged = client.post(
        '/api/games/merge',
        json={
            'guild_id': 1,
            'source_game_id': source_game.id,
            'target_game_id': target_game.id,
            'reason': 'duplicate normalized title',
        },
        headers=headers,
    )
    assert merged.status_code == 200

    game_users = client.get(f'/api/games/{target_game.id}/users', params={'guild_id': 1}, headers=headers)
    assert game_users.status_code == 200
    assert any(row['id'] == user.id for row in game_users.json())

    db_session.refresh(source_game)
    assert source_game.canonical_game_id == target_game.id

    source_auto = db_session.query(ActivitySession).filter(ActivitySession.game_id == source_game.id).count()
    target_auto = db_session.query(ActivitySession).filter(ActivitySession.game_id == target_game.id).count()
    assert source_auto == 1
    assert target_auto == 0


def test_merge_suggestion_ignore_hides_pair(client, db_session):
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=9111, username='merge2', display_name='Merge User 2')
    source = Game(normalized_name='counter strike 2', display_name='Counter-Strike 2')
    target = Game(normalized_name='counterstrike 2', display_name='Counter Strike 2')
    db_session.add_all([user, source, target])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(source)
    db_session.refresh(target)

    start = datetime(2026, 9, 10, 20, 0, tzinfo=UTC)
    db_session.add(ActivitySession(guild_id=1, user_id=user.id, game_id=source.id, started_at=start, ended_at=start + timedelta(minutes=20)))
    db_session.commit()

    before = client.get('/api/games/meta/merge-suggestions', headers=headers)
    assert before.status_code == 200

    ignored = client.post(f'/api/games/meta/merge-suggestions/{source.id}/{target.id}/ignore', json={'guild_id': 1}, headers=headers)
    assert ignored.status_code == 200

    after = client.get('/api/games/meta/merge-suggestions', headers=headers)
    assert after.status_code == 200
    assert not any(row['source_game_id'] == source.id and row['target_game_id'] == target.id for row in after.json())


def test_stats_custom_range_validation(client):
    headers = _auth_header(client)

    missing_to = client.get(
        '/api/stats/overview',
        params={'guild_id': 1, 'range': 'custom', 'from': '2026-01-01T00:00:00Z'},
        headers=headers,
    )
    assert missing_to.status_code == 400

    inverted = client.get(
        '/api/stats/overview',
        params={
            'guild_id': 1,
            'range': 'custom',
            'from': '2026-01-10T00:00:00Z',
            'to': '2026-01-01T00:00:00Z',
        },
        headers=headers,
    )
    assert inverted.status_code == 400


def test_stats_custom_range_valid(client):
    headers = _auth_header(client)
    resp = client.get(
        '/api/stats/overview',
        params={
            'guild_id': 1,
            'range': 'custom',
            'from': '2026-01-01T00:00:00Z',
            'to': '2026-01-10T00:00:00Z',
        },
        headers=headers,
    )
    assert resp.status_code == 200


def test_active_sessions_allows_guild_id_zero_fallback(client, db_session):
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=121212, username='active', display_name='Active User')
    game = Game(normalized_name='active-game', display_name='Active Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    start = datetime(2026, 9, 10, 19, 0, tzinfo=UTC)
    db_session.add(
        ActivitySession(
            guild_id=1,
            user_id=user.id,
            game_id=game.id,
            started_at=start,
            ended_at=None,
        )
    )
    db_session.commit()

    resp = client.get('/api/activity/active', params={'guild_id': 0}, headers=headers)
    assert resp.status_code == 200
    assert any(row['user_id'] == user.id for row in resp.json())


def test_activity_rows_carry_session_durations(client, db_session):
    from app.models import ActivitySession, Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=919191, username='durations', display_name='Duration User')
    game = Game(normalized_name='duration-game', display_name='Duration Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    now = datetime.now(UTC)
    ended_start = now - timedelta(minutes=150)
    ended_end = ended_start + timedelta(minutes=90)
    live_start = now - timedelta(minutes=45)
    db_session.add_all(
        [
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=ended_start,
                ended_at=ended_end,
            ),
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=live_start,
                ended_at=None,
            ),
        ]
    )
    db_session.commit()

    active = client.get('/api/activity/active', params={'guild_id': 1}, headers=headers)
    assert active.status_code == 200
    live_rows = [row for row in active.json() if row['user_id'] == user.id]
    assert len(live_rows) == 1
    # Started 45 minutes ago; allow a couple of minutes of test-run drift.
    assert 45 * 60 <= live_rows[0]['elapsed_seconds'] <= 45 * 60 + 120

    recent = client.get('/api/activity/recent', params={'guild_id': 1}, headers=headers)
    assert recent.status_code == 200
    rows = [row for row in recent.json() if row['user_name'] == 'Duration User']
    stopped = [row for row in rows if row['event'] == 'stopped']
    started = [row for row in rows if row['event'] == 'started']
    assert len(stopped) == 1
    assert stopped[0]['duration_seconds'] == 90 * 60
    assert len(started) == 1
    assert 45 * 60 <= started[0]['duration_seconds'] <= 45 * 60 + 120


def test_recent_entries_include_adjustments(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4545, username='recent', display_name='Recent User')
    game = Game(normalized_name='recent-game', display_name='Recent Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    add_manual = client.post(
        '/api/management/manual-playtime',
        json={
            'guild_id': 1,
            'user_id': user.id,
            'game_id': game.id,
            'hours': 1,
            'minutes': 0,
            'source': 'historical',
            'note': 'manual row',
        },
        headers=headers,
    )
    assert add_manual.status_code == 200

    add_adjustment = client.post(
        '/api/management/adjustments',
        json={
            'guild_id': 1,
            'user_id': user.id,
            'game_id': game.id,
            'hours': 0,
            'minutes': 30,
            'sign': 1,
            'reason': 'adjust row',
        },
        headers=headers,
    )
    assert add_adjustment.status_code == 200

    recent = client.get(
        '/api/management/manual-playtime',
        params={'guild_id': 1, 'user_id': user.id, 'game_id': game.id, 'limit': 40},
        headers=headers,
    )
    assert recent.status_code == 200
    rows = recent.json()
    assert any(row['source'] == 'historical' for row in rows)
    assert any(row['source'] == 'adjustment' for row in rows)


def test_adjustment_rejects_out_of_range_durations(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4747, username='adjrange', display_name='Adj Range User')
    game = Game(normalized_name='adjrange-game', display_name='Adj Range Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    base = {'guild_id': 1, 'user_id': user.id, 'game_id': game.id, 'sign': 1, 'reason': 'range probe'}
    too_many_minutes = client.post(
        '/api/management/adjustments', json={**base, 'hours': 1, 'minutes': 90}, headers=headers
    )
    assert too_many_minutes.status_code == 422
    negative_hours = client.post(
        '/api/management/adjustments', json={**base, 'hours': -1, 'minutes': 0}, headers=headers
    )
    assert negative_hours.status_code == 422
    valid = client.post('/api/management/adjustments', json={**base, 'hours': 1, 'minutes': 59}, headers=headers)
    assert valid.status_code == 200


def test_set_total_accepts_zero(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4848, username='zerototal', display_name='Zero Total User')
    game = Game(normalized_name='zerototal-game', display_name='Zero Total Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    added = client.post(
        '/api/management/manual-playtime',
        json={'guild_id': 1, 'user_id': user.id, 'game_id': game.id, 'hours': 1, 'minutes': 0, 'source': 'historical'},
        headers=headers,
    )
    assert added.status_code == 200

    # The dashboard form treats a zero total as a meaningful correction
    # (back to nothing), so the schema must not reject it.
    zeroed = client.post(
        '/api/management/set-total',
        json={
            'guild_id': 1,
            'user_id': user.id,
            'game_id': game.id,
            'desired_total_seconds': 0,
            'reason': 'correction back to zero',
        },
        headers=headers,
    )
    assert zeroed.status_code == 200
    assert zeroed.json()['delta_seconds'] == -3600


def test_rename_rejects_blank_and_oversized_titles(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4949, username='rename', display_name='Rename User')
    game = Game(normalized_name='rename-game', display_name='Rename Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    # Renaming requires guild data on the game; a manual entry provides it.
    added = client.post(
        '/api/management/manual-playtime',
        json={'guild_id': 1, 'user_id': user.id, 'game_id': game.id, 'hours': 1, 'minutes': 0, 'source': 'historical'},
        headers=headers,
    )
    assert added.status_code == 200

    blank = client.post(f'/api/games/{game.id}/rename', json={'guild_id': 1, 'display_name': '   '}, headers=headers)
    assert blank.status_code == 400
    oversized = client.post(
        f'/api/games/{game.id}/rename', json={'guild_id': 1, 'display_name': 'x' * 256}, headers=headers
    )
    assert oversized.status_code == 400

    ok = client.post(
        f'/api/games/{game.id}/rename', json={'guild_id': 1, 'display_name': '  Renamed Game  '}, headers=headers
    )
    assert ok.status_code == 200
    db_session.expire_all()
    renamed = db_session.query(Game).filter(Game.id == game.id).first()
    assert renamed.display_name == 'Renamed Game'


def test_custom_title_override_creates_distinct_game(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4646, username='custom', display_name='Custom User')
    base_game = Game(normalized_name='base-game', display_name='Base Game')
    db_session.add_all([user, base_game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(base_game)

    resp = client.post(
        '/api/management/manual-playtime',
        json={
            'guild_id': 1,
            'user_id': user.id,
            'game_id': base_game.id,
            'use_custom_game_title': True,
            'custom_game_title': 'My Custom Title',
            'hours': 2,
            'minutes': 0,
            'source': 'historical',
            'note': 'custom title row',
        },
        headers=headers,
    )
    assert resp.status_code == 200
    new_game_id = int(resp.json()['game_id'])
    assert new_game_id != base_game.id

    created = db_session.query(Game).filter(Game.id == new_game_id).first()
    assert created is not None
    assert created.display_name == 'My Custom Title'


def test_legacy_admin_can_use_self_manual_endpoint(client, db_session):
    from app.models import Game, User

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=4747, username='legacy-self', display_name='Legacy Self')
    game = Game(normalized_name='legacy-self-game', display_name='Legacy Self Game')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    resp = client.post(
        '/api/management/self/manual-playtime',
        json={
            'guild_id': 1,
            'user_id': user.id,
            'game_id': game.id,
            'hours': 1,
            'minutes': 0,
            'source': 'historical',
            'note': 'legacy-admin self path',
        },
        headers=headers,
    )
    assert resp.status_code == 200


def test_delete_game_removes_children_and_writes_audit(client, db_session):
    from app.models import (
        ActivitySession,
        AuditAction,
        AuditLog,
        Game,
        GameAlias,
        ManualPlaytime,
        ManualSource,
        PlaytimeAdjustment,
        User,
    )

    headers = _auth_header(client)
    user = User(guild_id=1, discord_user_id=6262, username='del', display_name='Delete User')
    game = Game(normalized_name='doomed-title', display_name='Doomed Title')
    db_session.add_all([user, game])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(game)

    start = datetime(2026, 9, 21, 10, 0, tzinfo=UTC)
    db_session.add_all(
        [
            ActivitySession(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                started_at=start,
                ended_at=start + timedelta(hours=1),
            ),
            ManualPlaytime(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                duration_seconds=1800,
                source=ManualSource.historical,
            ),
            PlaytimeAdjustment(
                guild_id=1,
                user_id=user.id,
                game_id=game.id,
                adjustment_seconds=600,
                reason='seed',
            ),
            GameAlias(game_id=game.id, alias='Doomed Title Old', normalized_alias='doomed-title-old'),
        ]
    )
    db_session.commit()

    resp = client.delete(f'/api/games/{game.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200
    assert resp.json()['ok'] is True
    assert resp.json()['deleted_display_name'] == 'Doomed Title'

    assert db_session.query(Game).filter(Game.id == game.id).first() is None
    assert db_session.query(ActivitySession).filter(ActivitySession.game_id == game.id).count() == 0
    assert db_session.query(ManualPlaytime).filter(ManualPlaytime.game_id == game.id).count() == 0
    assert db_session.query(PlaytimeAdjustment).filter(PlaytimeAdjustment.game_id == game.id).count() == 0
    assert db_session.query(GameAlias).filter(GameAlias.game_id == game.id).count() == 0

    audit = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == AuditAction.game_deleted)
        .order_by(AuditLog.id.desc())
        .first()
    )
    assert audit is not None
    metadata = audit.metadata_json or {}
    assert metadata['target'] == {'display_name': 'Doomed Title', 'normalized_name': 'doomed-title'}
    assert metadata['cascade_counts'] == {
        'activity_sessions': 1,
        'manual_playtime': 1,
        'playtime_adjustments': 1,
        'game_aliases': 1,
    }

    missing = client.delete('/api/games/999999', params={'guild_id': 1}, headers=headers)
    assert missing.status_code == 404


def test_delete_game_requires_admin(client, db_session):
    from app.models import Game

    headers = _guest_header(client)
    game = Game(normalized_name='guest-guard', display_name='Guest Guard')
    db_session.add(game)
    db_session.commit()
    db_session.refresh(game)

    resp = client.delete(f'/api/games/{game.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 403


def test_delete_game_clears_canonical_reference_and_merge_state(client, db_session):
    from app.models import Game, GameMergeSuggestionState, MergeSuggestionStatus

    headers = _auth_header(client)
    target = Game(normalized_name='keeper', display_name='Keeper')
    source = Game(normalized_name='duplicate', display_name='Duplicate')
    db_session.add_all([target, source])
    db_session.commit()
    db_session.refresh(target)
    db_session.refresh(source)
    source.canonical_game_id = target.id
    db_session.add(
        GameMergeSuggestionState(
            source_game_id=source.id,
            target_game_id=target.id,
            status=MergeSuggestionStatus.accepted,
        )
    )
    db_session.commit()

    resp = client.delete(f'/api/games/{target.id}', params={'guild_id': 1}, headers=headers)
    assert resp.status_code == 200

    db_session.expire_all()
    survivor = db_session.query(Game).filter(Game.id == source.id).first()
    assert survivor is not None
    assert survivor.canonical_game_id is None
    assert (
        db_session.query(GameMergeSuggestionState)
        .filter(
            (GameMergeSuggestionState.source_game_id == source.id)
            | (GameMergeSuggestionState.target_game_id == source.id)
        )
        .count()
        == 0
    )
