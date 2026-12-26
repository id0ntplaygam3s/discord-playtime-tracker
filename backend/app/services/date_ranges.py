from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo


@dataclass
class ResolvedRange:
    from_dt: datetime | None
    to_dt: datetime | None
    key: str


def resolve_range(
    range_key: str | None,
    *,
    timezone_name: str,
    custom_from: datetime | None = None,
    custom_to: datetime | None = None,
    now_utc: datetime | None = None,
) -> ResolvedRange:
    key = (range_key or "").strip().lower()
    if key in {"", "all"}:
        return ResolvedRange(from_dt=None, to_dt=None, key="all")

    now_utc = now_utc or datetime.now(UTC)
    tz = ZoneInfo(timezone_name)
    now_local = now_utc.astimezone(tz)

    if key == "custom":
        if (custom_from is None) != (custom_to is None):
            raise ValueError("Custom range requires both from and to timestamps")
        if custom_from is not None and custom_to is not None and custom_from >= custom_to:
            raise ValueError("Custom range requires from < to")
        return ResolvedRange(from_dt=custom_from, to_dt=custom_to, key="custom")

    if key == "ytd":
        start_local = datetime.combine(date(now_local.year, 1, 1), time.min, tzinfo=tz)
        return ResolvedRange(from_dt=start_local.astimezone(UTC), to_dt=now_utc, key=key)

    day_map = {
        "7d": 7,
        "14d": 14,
        "30d": 30,
        "60d": 60,
        "90d": 90,
        "180d": 180,
        "365d": 365,
    }
    if key in day_map:
        # Calendar-aligned: an N-day window starts at local midnight of
        # (today - (N-1) days), so a "7d" range on the 26th covers the 20th
        # through the 26th inclusive, matching the frontend captions.
        start_local = datetime.combine(
            now_local.date() - timedelta(days=day_map[key] - 1), time.min, tzinfo=tz
        )
        return ResolvedRange(from_dt=start_local.astimezone(UTC), to_dt=now_utc, key=key)

    raise ValueError(f"Unsupported range key: {range_key}")
