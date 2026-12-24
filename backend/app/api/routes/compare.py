from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.api.guilds import resolve_guild_id
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.models import ActivitySession, Game, ManualPlaytime, PlaytimeAdjustment, User
from app.services import stats_service

router = APIRouter(prefix="/compare", tags=["compare"])


def _per_user_game_totals(db: Session, guild_id: int, user_ids: list[int]):
    users = {
        row[0]: row[1]
        for row in db.query(User.id, User.display_name)
        .filter(User.guild_id == guild_id, User.id.in_(user_ids), User.is_hidden.is_(False))
        .all()
    }
    games = {row[0]: row[1] for row in db.query(Game.id, Game.display_name).filter(Game.is_hidden.is_(False)).all()}

    totals: dict[tuple[int, int], int] = {}

    auto_rows = (
        db.query(
            ActivitySession.user_id,
            func.coalesce(Game.canonical_game_id, Game.id),
            func.coalesce(func.sum(stats_service.activity_session_duration_expr(db)), 0),
        )
        .join(Game, Game.id == ActivitySession.game_id)
        .filter(
            ActivitySession.guild_id == guild_id,
            ActivitySession.user_id.in_(user_ids),
            ActivitySession.ended_at.is_not(None),
        )
        .group_by(ActivitySession.user_id, func.coalesce(Game.canonical_game_id, Game.id))
        .all()
    )
    for user_id, game_id, seconds in auto_rows:
        totals[(int(user_id), int(game_id))] = totals.get((int(user_id), int(game_id)), 0) + int(seconds or 0)

    hist_rows = (
        db.query(ManualPlaytime.user_id, func.coalesce(Game.canonical_game_id, Game.id), func.coalesce(func.sum(ManualPlaytime.duration_seconds), 0))
        .join(Game, Game.id == ManualPlaytime.game_id)
        .filter(
            ManualPlaytime.guild_id == guild_id,
            ManualPlaytime.user_id.in_(user_ids),
            ManualPlaytime.deleted_at.is_(None),
        )
        .group_by(ManualPlaytime.user_id, func.coalesce(Game.canonical_game_id, Game.id))
        .all()
    )
    for user_id, game_id, seconds in hist_rows:
        totals[(int(user_id), int(game_id))] = totals.get((int(user_id), int(game_id)), 0) + int(seconds or 0)

    adj_rows = (
        db.query(
            PlaytimeAdjustment.user_id,
            func.coalesce(Game.canonical_game_id, Game.id),
            func.coalesce(func.sum(PlaytimeAdjustment.adjustment_seconds), 0),
        )
        .join(Game, Game.id == PlaytimeAdjustment.game_id)
        .filter(PlaytimeAdjustment.guild_id == guild_id, PlaytimeAdjustment.user_id.in_(user_ids))
        .group_by(PlaytimeAdjustment.user_id, func.coalesce(Game.canonical_game_id, Game.id))
        .all()
    )
    for user_id, game_id, seconds in adj_rows:
        totals[(int(user_id), int(game_id))] = totals.get((int(user_id), int(game_id)), 0) + int(seconds or 0)

    rows = []
    for (user_id, game_id), total in totals.items():
        if total <= 0:
            continue
        if user_id not in users or game_id not in games:
            continue
        rows.append((user_id, users[user_id], game_id, games[game_id], total))
    return rows


@router.get("/users")
def compare_users(
    # Cap the list length (FINDINGS L5): unbounded lists produced huge IN
    # clauses. 51 ids -> 422 via Pydantic's max_length on the list.
    user_ids: Annotated[list[int], Query(max_length=50)],
    guild_id: int = Query(default=0),
    _: object = Depends(require_permission(PermissionCode.PLAYTIME_VIEW)),
    db: Session = Depends(get_db),
):
    guild_id = resolve_guild_id(db, guild_id)
    user_rows = (
        db.query(User.id, User.display_name)
        .filter(User.guild_id == guild_id, User.id.in_(user_ids), User.is_hidden.is_(False))
        .all()
    )

    totals = []
    for user_id, display_name in user_rows:
        automatic = (
            db.query(func.coalesce(func.sum(stats_service.activity_session_duration_expr(db)), 0))
            .filter(
                ActivitySession.guild_id == guild_id,
                ActivitySession.user_id == user_id,
                ActivitySession.ended_at.is_not(None),
            )
            .scalar()
            or 0
        )
        historical = (
            db.query(func.coalesce(func.sum(ManualPlaytime.duration_seconds), 0))
            .filter(ManualPlaytime.guild_id == guild_id, ManualPlaytime.user_id == user_id, ManualPlaytime.deleted_at.is_(None))
            .scalar()
            or 0
        )
        adjustments = (
            db.query(func.coalesce(func.sum(PlaytimeAdjustment.adjustment_seconds), 0))
            .filter(PlaytimeAdjustment.guild_id == guild_id, PlaytimeAdjustment.user_id == user_id)
            .scalar()
            or 0
        )
        totals.append(
            {
                "user_id": user_id,
                "display_name": display_name,
                "automatic_seconds": int(automatic),
                "historical_seconds": int(historical),
                "adjustment_seconds": int(adjustments),
                "total_seconds": max(0, int(automatic + historical + adjustments)),
            }
        )

    return totals


@router.get("/shared-games")
def shared_games(
    user_ids: Annotated[list[int], Query(max_length=50)],  # cap per FINDINGS L5
    guild_id: int = Query(default=0),
    _: object = Depends(require_permission(PermissionCode.PLAYTIME_VIEW)),
    db: Session = Depends(get_db),
):
    guild_id = resolve_guild_id(db, guild_id)
    rows = _per_user_game_totals(db, guild_id, user_ids)

    per_game: dict[int, dict] = {}
    for user_id, user_name, game_id, game_name, total_seconds in rows:
        if int(total_seconds or 0) <= 0:
            continue
        item = per_game.setdefault(
            game_id,
            {
                "game_id": game_id,
                "game_name": game_name,
                "players": {},
            },
        )
        item["players"][str(user_id)] = {
            "user_id": user_id,
            "display_name": user_name,
            "total_seconds": max(0, int(total_seconds or 0)),
        }

    required = len(user_ids)
    result = []
    for game in per_game.values():
        if len(game["players"]) == required:
            result.append(game)

    result.sort(key=lambda x: x["game_name"].lower())
    return result
