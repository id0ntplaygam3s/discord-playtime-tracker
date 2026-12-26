"""Calendar alignment and edge cases for server-side range resolution."""

from datetime import UTC, datetime

from app.services.date_ranges import resolve_range


def test_nd_range_starts_at_local_midnight_including_today():
    # 15:30 UTC on the 26th; a 7-day window must cover the 20th..26th.
    now = datetime(2026, 12, 26, 15, 30, tzinfo=UTC)
    resolved = resolve_range("7d", timezone_name="UTC", now_utc=now)
    assert resolved.from_dt == datetime(2026, 12, 20, 0, 0, tzinfo=UTC)
    assert resolved.to_dt == now
    assert resolved.key == "7d"


def test_nd_range_midnight_follows_the_configured_timezone():
    # 03:00 UTC on the 26th is 12:00 local in Tokyo (UTC+9): the window must
    # start at 2026-12-20 00:00 +09:00 == 2026-12-19 15:00 UTC.
    now = datetime(2026, 12, 26, 3, 0, tzinfo=UTC)
    resolved = resolve_range("7d", timezone_name="Asia/Tokyo", now_utc=now)
    assert resolved.from_dt == datetime(2026, 12, 19, 15, 0, tzinfo=UTC)


def test_longer_nd_ranges_stay_calendar_aligned():
    now = datetime(2026, 12, 26, 1, 0, tzinfo=UTC)
    resolved = resolve_range("14d", timezone_name="UTC", now_utc=now)
    assert resolved.from_dt == datetime(2026, 12, 13, 0, 0, tzinfo=UTC)
    assert resolved.to_dt == now


def test_ytd_starts_at_local_new_year_midnight():
    now = datetime(2026, 12, 26, 15, 30, tzinfo=UTC)
    resolved = resolve_range("ytd", timezone_name="UTC", now_utc=now)
    assert resolved.from_dt == datetime(2026, 1, 1, 0, 0, tzinfo=UTC)


def test_all_has_no_bounds():
    resolved = resolve_range("all", timezone_name="UTC", now_utc=datetime(2026, 1, 1, tzinfo=UTC))
    assert resolved.from_dt is None
    assert resolved.to_dt is None


def test_custom_requires_both_bounds_and_order():
    now = datetime(2026, 12, 26, tzinfo=UTC)
    try:
        resolve_range("custom", timezone_name="UTC", custom_from=now, now_utc=now)
    except ValueError as exc:
        assert "both from and to" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("expected ValueError")

    try:
        resolve_range(
            "custom",
            timezone_name="UTC",
            custom_from=now,
            custom_to=now,
            now_utc=now,
        )
    except ValueError as exc:
        assert "from < to" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("expected ValueError")


def test_unknown_range_key_rejected():
    try:
        resolve_range("9d", timezone_name="UTC", now_utc=datetime(2026, 1, 1, tzinfo=UTC))
    except ValueError as exc:
        assert "Unsupported range key" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("expected ValueError")