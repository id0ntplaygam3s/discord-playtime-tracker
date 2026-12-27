from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.api.guilds import resolve_guild_id
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.models import ActivitySession, Game, User
from app.schemas.activity import ActiveSessionItem, RecentActivityItem

router = APIRouter(prefix="/activity", tags=["activity"])


def _session_seconds(started_at: datetime, ended_at: datetime | None, now: datetime) -> int:
    # SQLite hands back naive datetimes while Postgres returns aware ones;
    # treat naive values as UTC so both dialects measure the same span.
    start = started_at.astimezone(UTC) if started_at.tzinfo else started_at.replace(tzinfo=UTC)
    if ended_at is None:
        end = now
    else:
        end = ended_at.astimezone(UTC) if ended_at.tzinfo else ended_at.replace(tzinfo=UTC)
    return max(0, int((end - start).total_seconds()))


@router.get("/active", response_model=list[ActiveSessionItem])
def active_sessions(
    guild_id: int = Query(default=0),
    _: object = Depends(require_permission(PermissionCode.PLAYTIME_VIEW)),
    db: Session = Depends(get_db),
):
    guild_id = resolve_guild_id(db, guild_id)
    now = datetime.now(UTC)
    rows = (
        db.query(ActivitySession, User, Game)
        .join(User, User.id == ActivitySession.user_id)
        .join(Game, Game.id == ActivitySession.game_id)
        .filter(ActivitySession.guild_id == guild_id, ActivitySession.ended_at.is_(None))
        .order_by(ActivitySession.started_at.asc())
        .all()
    )
    return [
        ActiveSessionItem(
            session_id=s.id,
            user_id=u.id,
            user_name=u.display_name,
            avatar_url=u.avatar_url,
            game_id=g.id,
            game_name=g.display_name,
            started_at=s.started_at,
            elapsed_seconds=_session_seconds(s.started_at, None, now),
        )
        for s, u, g in rows
    ]


@router.get("/recent", response_model=list[RecentActivityItem])
def recent_activity(
    guild_id: int = Query(default=0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: object = Depends(require_permission(PermissionCode.PLAYTIME_VIEW)),
    db: Session = Depends(get_db),
):
    guild_id = resolve_guild_id(db, guild_id)
    offset = (page - 1) * page_size
    rows = (
        db.query(ActivitySession, User, Game)
        .join(User, User.id == ActivitySession.user_id)
        .join(Game, Game.id == ActivitySession.game_id)
        .filter(ActivitySession.guild_id == guild_id)
        .order_by(desc(ActivitySession.updated_at))
        .offset(offset)
        .limit(page_size)
        .all()
    )

    now = datetime.now(UTC)
    result: list[RecentActivityItem] = []
    for session, user, game in rows:
        if session.ended_at is None:
            result.append(
                RecentActivityItem(
                    event="started",
                    user_name=user.display_name,
                    game_name=game.display_name,
                    happened_at=session.started_at,
                    duration_seconds=_session_seconds(session.started_at, None, now),
                )
            )
        else:
            result.append(
                RecentActivityItem(
                    event="stopped",
                    user_name=user.display_name,
                    game_name=game.display_name,
                    happened_at=session.ended_at,
                    duration_seconds=_session_seconds(session.started_at, session.ended_at, now),
                )
            )
    return result
