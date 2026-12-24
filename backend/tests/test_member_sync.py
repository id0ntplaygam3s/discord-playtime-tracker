"""L9 regressions: sync_members_bulk upserts guild members with one SELECT
and one commit instead of per-member query+commit round-trips."""


def test_sync_members_bulk_creates_and_updates(client, db_session):
    from app.models import User
    from app.services.session_service import sync_members_bulk

    # Pre-existing member: name/avatar must be refreshed, id kept.
    existing = User(
        guild_id=1,
        discord_user_id=100,
        username='oldname',
        display_name='Old Name',
        avatar_url='https://old.example/a.png',
    )
    db_session.add(existing)
    db_session.commit()
    db_session.refresh(existing)

    result = sync_members_bulk(
        db_session,
        1,
        [
            (100, 'newname', 'New Name', 'https://new.example/b.png'),
            (200, 'fresh', 'Fresh User', None),
        ],
    )

    assert set(result) == {100, 200}

    db_session.refresh(existing)
    assert existing.id == result[100].id
    assert existing.username == 'newname'
    assert existing.display_name == 'New Name'
    assert existing.avatar_url == 'https://new.example/b.png'
    assert existing.last_seen_at is not None

    fresh = db_session.query(User).filter(User.discord_user_id == 200).first()
    assert fresh is not None
    assert fresh.id == result[200].id
    assert fresh.username == 'fresh'
    assert fresh.first_seen_at is not None

    # Nothing else was touched.
    assert db_session.query(User).count() == 2


def test_sync_members_bulk_empty_and_other_guild(client, db_session):
    from app.models import User
    from app.services.session_service import sync_members_bulk

    # Empty member list is a no-op.
    assert sync_members_bulk(db_session, 1, []) == {}

    # Same discord id in another guild is a separate row (guild-scoped).
    other = User(guild_id=2, discord_user_id=100, username='other', display_name='Other')
    db_session.add(other)
    db_session.commit()

    result = sync_members_bulk(db_session, 1, [(100, 'guild1', 'G1', None)])
    g1 = db_session.query(User).filter(User.guild_id == 1, User.discord_user_id == 100).first()
    assert g1 is not None
    assert g1.id == result[100].id
    assert g1.id != other.id