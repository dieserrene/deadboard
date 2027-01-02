import itertools
import os
import platform
import shutil
import subprocess
import sys
import threading
import time
import tomllib
from collections import deque
from datetime import datetime
from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as package_version
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import duckdb
import requests
from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from accounts import AccountError, add_account, load_accounts, parse_account_id
from db import db_manager

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = dotenv_values(BASE_DIR / ".env")


def _env_file_value(name: str) -> str | None:
    """Value from .env, so a stale shell export cannot override the project config."""
    value = ENV_FILE.get(name)
    return value if value else None


def _app_version() -> str:
    """Version aus pyproject.toml (einzige Quelle), auch ohne Installation."""
    try:
        return package_version("deadlock-dashboard")
    except PackageNotFoundError:
        pass
    try:
        with (BASE_DIR / "pyproject.toml").open("rb") as fh:
            return tomllib.load(fh)["project"]["version"]
    except (OSError, KeyError, tomllib.TOMLDecodeError):
        return "0.0.0+dev"


APP_VERSION = _app_version()
ASSETS_BASE = "https://api.deadlock-api.com/v1/assets"
CACHE_TTL = 300
_cache: dict[str, tuple[float, Any]] = {}

app = FastAPI(title="Deadlock Team Dashboard", version=APP_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def cached_json(url: str) -> Any:
    hit = _cache.get(url)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]
    try:
        response = requests.get(url, timeout=20)
        response.raise_for_status()
    except requests.RequestException as exc:
        if hit:
            return hit[1]
        raise HTTPException(status_code=502, detail=f"Asset request failed: {exc}") from exc
    data = response.json()
    _cache[url] = (time.time(), data)
    return data


def rows(con, sql: str, params: list | None = None) -> list[dict]:
    cursor = con.execute(sql, params or [])
    columns = [d[0] for d in cursor.description]
    return [dict(zip(columns, record)) for record in cursor.fetchall()]


def one(con, sql: str, params: list | None = None) -> dict:
    result = rows(con, sql, params)
    return result[0] if result else {}


def has_table(con, name: str) -> bool:
    return bool(
        con.execute(
            "SELECT count(*) FROM information_schema.tables WHERE table_name = ?", [name]
        ).fetchone()[0]
    )


def has_column(con, table: str, name: str) -> bool:
    return bool(
        con.execute(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE table_name = ? AND column_name = ?",
            [table, name],
        ).fetchone()[0]
    )


def opt(con, name: str, default: str = "NULL") -> str:
    """Return the column when it exists, otherwise a typed NULL with the same name."""
    return name if has_column(con, "matches", name) else f"{default} AS {name}"


def opt_prefixed(con, name: str, prefix: str, default: str = "NULL") -> str:
    """Same as opt(), but qualified with a table alias."""
    if has_column(con, "matches", name):
        return f"{prefix}{name} AS {name}"
    return f"{default} AS {name}"


# Retired hero ids that were renamed into a playable hero. Kali became Vyper,
# hero_testhero was a Calico test entry. Both still ship in the assets list.
HERO_ALIASES = {21: 58, 83: 16}


def hero_id_sql(column: str = "hero_id") -> str:
    """SQL expression folding retired hero ids onto their current hero."""
    cases = " ".join(
        f"WHEN {column} = {old} THEN {new}" for old, new in HERO_ALIASES.items()
    )
    return f"CASE {cases} ELSE {column} END"


def players_cte(con) -> str:
    if has_table(con, "players"):
        return "SELECT account_id, personaname, avatarfull FROM players"
    return (
        "SELECT DISTINCT account_id, NULL::VARCHAR AS personaname, "
        "NULL::VARCHAR AS avatarfull FROM matches"
    )


def ranked_cte(con) -> str:
    if has_column(con, "matches", "player_rank_initial_display_rank"):
        return """
            SELECT account_id, player_rank_initial_display_rank AS badge,
                   row_number() OVER (PARTITION BY account_id ORDER BY start_time DESC) AS rn
            FROM matches
            WHERE player_rank_initial_display_rank > 0
        """
    return "SELECT NULL::INTEGER AS account_id, NULL::INTEGER AS badge, 1 AS rn WHERE false"


def ensure_db() -> None:
    if not db_manager.exists():
        raise HTTPException(
            status_code=503,
            detail="Datenbank fehlt. Starte zuerst `uv run python get_history.py`.",
        )
    with db_manager.session() as con:
        ready = con.execute(
            "SELECT count(*) FROM information_schema.tables WHERE table_name = 'matches'"
        ).fetchone()[0]
    if not ready:
        raise HTTPException(
            status_code=503,
            detail=(
                "Tabelle `matches` fehlt. Der Grabber baut sie gerade neu auf — "
                "starte `uv run python get_history.py` und lade danach neu."
            ),
        )


def session():
    ensure_db()
    return db_manager.session()


@app.get("/api/health")
def health() -> dict:
    if not db_manager.exists():
        return {"ok": False, "detail": "Datenbank fehlt"}
    with db_manager.session() as con:
        if not has_table(con, "matches"):
            return {"ok": False, "detail": "Tabelle `matches` fehlt — Grabber läuft noch"}
        matches = one(con, "SELECT count(*) AS n FROM matches")["n"]
        players = one(con, f"SELECT count(*) AS n FROM ({players_cte(con)})")["n"]
        processed = (
            one(con, "SELECT count(*) AS n FROM processed_files")["n"]
            if has_table(con, "processed_files")
            else 0
        )
        version = (
            one(con, "SELECT value FROM meta WHERE key = 'schema_version'")["value"]
            if has_table(con, "meta")
            else None
        )
        last = one(con, "SELECT epoch(max(start_time)) AS t FROM matches")["t"]
    return {
        "ok": True,
        "matches": matches,
        "players": players,
        "processed_files": processed,
        "schema_version": version,
        "last_match": last,
    }


@app.get("/api/players")
def list_players() -> list[dict]:
    with session() as con:
        sql = f"""
            WITH p AS ({players_cte(con)}),
            agg AS (
                SELECT account_id,
                       count(*) AS matches,
                       sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                       epoch(max(start_time)) AS last_match
                FROM matches GROUP BY 1
            ),
            ranked AS ({ranked_cte(con)})
            SELECT p.account_id,
                   p.personaname,
                   p.avatarfull,
                   coalesce(agg.matches, 0) AS matches,
                   coalesce(agg.wins, 0) AS wins,
                   agg.last_match,
                   r.badge AS rank_badge
            FROM p
            LEFT JOIN agg USING (account_id)
            LEFT JOIN ranked r ON r.account_id = p.account_id AND r.rn = 1
            ORDER BY matches DESC, p.account_id
        """
        return rows(con, sql)


STEAM_PROFILE_URL = "https://api.deadlock-api.com/v1/players/{account_id}/steam"


class AccountPayload(BaseModel):
    account_id: str | int
    name: str | None = None


def _account_view(account: dict, profiles: dict, matches: dict) -> dict:
    profile = profiles.get(account["account_id"], {})
    return {
        **account,
        "personaname": profile.get("personaname") or account.get("name"),
        "avatarfull": profile.get("avatarfull"),
        "matches": matches.get(account["account_id"], 0),
    }


@app.get("/api/accounts")
def list_accounts() -> dict:
    """Configured team accounts, enriched with profile and match count from the DB."""
    accounts = load_accounts()
    profiles: dict[int, dict] = {}
    matches: dict[int, int] = {}
    if db_manager.exists():
        try:
            with db_manager.session() as con:
                if has_table(con, "players"):
                    for row in rows(
                        con, "SELECT account_id, personaname, avatarfull FROM players"
                    ):
                        profiles[row["account_id"]] = row
                if has_table(con, "matches"):
                    for row in rows(
                        con, "SELECT account_id, count(*) AS n FROM matches GROUP BY 1"
                    ):
                        matches[row["account_id"]] = row["n"]
        except duckdb.Error:
            pass
    return {
        "accounts": [
            _account_view(account, profiles, matches) for account in accounts
        ]
    }


@app.post("/api/accounts")
def create_account(payload: AccountPayload) -> dict:
    """Add an account by 32-bit account id (SteamID64 and profile URLs also work)."""
    try:
        account_id = parse_account_id(payload.account_id)
    except AccountError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if any(account["account_id"] == account_id for account in load_accounts()):
        raise HTTPException(
            status_code=409, detail=f"Konto {account_id} ist bereits eingetragen."
        )
    profile = None
    try:
        response = requests.get(
            STEAM_PROFILE_URL.format(account_id=account_id), timeout=10
        )
        if response.status_code == 404:
            raise HTTPException(
                status_code=404,
                detail=f"Konto {account_id} wurde bei deadlock-api nicht gefunden.",
            )
        if response.ok:
            data = response.json()
            if isinstance(data, dict) and data.get("account_id") == account_id:
                profile = data
    except requests.RequestException:
        profile = None
    name = (payload.name or "").strip() or (profile or {}).get("personaname")
    try:
        account = add_account(account_id, name=name)
    except AccountError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    view = _account_view(account, {account_id: profile or {}}, {})
    return {"account": view, "profile_found": profile is not None}


@app.get("/api/overview")
def overview() -> dict:
    with session() as con:
        badge = opt(con, "player_rank_initial_display_rank", "NULL::INTEGER")
        sql = f"""
            WITH p AS ({players_cte(con)}),
            base AS (
                SELECT account_id, match_id, start_time, won,
                       {hero_id_sql()} AS hero_id, kills, deaths, assists,
                       net_worth, duration_s, last_hits, denies, {badge}
                FROM matches
            ),
            agg AS (
                SELECT account_id,
                       count(*) AS matches,
                       sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                       avg(kills) AS avg_kills,
                       avg(deaths) AS avg_deaths,
                       avg(assists) AS avg_assists,
                       avg(net_worth) AS avg_net_worth,
                       avg(net_worth / nullif(duration_s, 0) * 60) AS avg_gpm,
                       avg(last_hits) AS avg_last_hits,
                       avg(denies) AS avg_denies,
                       avg(duration_s) AS avg_duration,
                       epoch(max(start_time)) AS last_match
                FROM base GROUP BY 1
            ),
            ranked AS (
                SELECT account_id, player_rank_initial_display_rank AS badge,
                       row_number() OVER (PARTITION BY account_id ORDER BY start_time DESC) AS rn
                FROM base WHERE player_rank_initial_display_rank > 0
            ),
            form AS (
                SELECT account_id, list(won ORDER BY start_time DESC) AS results
                FROM (
                    SELECT account_id, won, start_time,
                           row_number() OVER (PARTITION BY account_id ORDER BY start_time DESC) AS rn
                    FROM base
                ) WHERE rn <= 10 GROUP BY 1
            ),
            hero_agg AS (
                SELECT account_id, hero_id, count(*) AS c FROM base GROUP BY 1, 2
            ),
            top_hero AS (
                SELECT account_id, arg_max(hero_id, c) AS hero_id FROM hero_agg GROUP BY 1
            )
            SELECT p.account_id, p.personaname, p.avatarfull,
                   agg.matches, agg.wins,
                   round(agg.wins * 100.0 / nullif(agg.matches, 0), 1) AS winrate,
                   round(agg.avg_kills, 1) AS avg_kills,
                   round(agg.avg_deaths, 1) AS avg_deaths,
                   round(agg.avg_assists, 1) AS avg_assists,
                   round((agg.avg_kills + agg.avg_assists) / nullif(agg.avg_deaths, 0), 2) AS kda,
                   round(agg.avg_net_worth) AS avg_net_worth,
                   round(agg.avg_gpm) AS avg_gpm,
                   round(agg.avg_last_hits) AS avg_last_hits,
                   round(agg.avg_denies) AS avg_denies,
                   round(agg.avg_duration) AS avg_duration,
                   agg.last_match,
                   r.badge AS rank_badge,
                   f.results AS form,
                   t.hero_id AS top_hero_id
            FROM p
            LEFT JOIN agg USING (account_id)
            LEFT JOIN ranked r ON r.account_id = p.account_id AND r.rn = 1
            LEFT JOIN form f ON f.account_id = p.account_id
            LEFT JOIN top_hero t ON t.account_id = p.account_id
            ORDER BY winrate DESC NULLS LAST, matches DESC
        """
        players = rows(con, sql)
        team = one(
            con,
            """
            SELECT count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / nullif(count(*), 0), 1)
                       AS winrate,
                   round(avg(net_worth / nullif(duration_s, 0) * 60)) AS avg_gpm,
                   round(avg(duration_s)) AS avg_duration
            FROM matches
            """,
        )
    return {"team": team, "players": players}


@app.get("/api/players/{account_id}")
def player_detail(account_id: int) -> dict:
    with session() as con:
        badge = opt(con, "player_rank_initial_display_rank", "NULL::INTEGER")
        profile = one(
            con,
            f"""
            WITH p AS ({players_cte(con)}),
            agg AS (
                SELECT count(*) AS matches,
                       sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                       avg(kills) AS avg_kills,
                       avg(deaths) AS avg_deaths,
                       avg(assists) AS avg_assists,
                       avg(net_worth) AS avg_net_worth,
                       avg(net_worth / nullif(duration_s, 0) * 60) AS avg_gpm,
                       avg(last_hits) AS avg_last_hits,
                       avg(denies) AS avg_denies,
                       avg(player_level) AS avg_level,
                       avg(duration_s) AS avg_duration,
                       epoch(min(start_time)) AS first_match,
                       epoch(max(start_time)) AS last_match
                FROM matches WHERE account_id = ?
            )
            SELECT p.account_id, p.personaname, p.avatarfull,
                   agg.*,
                   round(agg.wins * 100.0 / nullif(agg.matches, 0), 1) AS winrate,
                   round((agg.avg_kills + agg.avg_assists) / nullif(agg.avg_deaths, 0), 2) AS kda
            FROM p JOIN agg ON true
            WHERE p.account_id = ?
            """,
            [account_id, account_id],
        )
        if not profile:
            raise HTTPException(status_code=404, detail="Unknown account id")

        rank = one(
            con,
            f"""
            SELECT {badge}, epoch(start_time) AS start_time
            FROM matches
            WHERE account_id = ? AND player_rank_initial_display_rank > 0
            ORDER BY start_time DESC LIMIT 1
            """,
            [account_id],
        )
        profile["rank_badge"] = rank.get("player_rank_initial_display_rank")
        profile["rank_updated"] = rank.get("start_time")

        heroes = rows(
            con,
            f"""
            SELECT {hero_id_sql()} AS hero_id, count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / count(*), 1) AS winrate,
                   round(avg(kills), 1) AS avg_kills,
                   round(avg(deaths), 1) AS avg_deaths,
                   round(avg(assists), 1) AS avg_assists,
                   round(avg(net_worth / nullif(duration_s, 0) * 60)) AS avg_gpm
            FROM matches WHERE account_id = ?
            GROUP BY 1 ORDER BY matches DESC
            """,
            [account_id],
        )
        matches = _matches(con, account_id, 10)
        builds = _builds(con, account_id, 3)
    return {
        "player": profile,
        "heroes": heroes,
        "matches": matches,
        "builds": builds,
    }


def _matches(con, account_id: int, limit: int) -> list[dict]:
    badge = opt(con, "player_rank_initial_display_rank", "NULL::INTEGER")
    mvp = opt(con, "mvp_rank", "NULL::INTEGER")
    return rows(
        con,
        f"""
        SELECT match_id, epoch(start_time) AS start_time, duration_s, match_mode,
               hero_id, team, kills, deaths, assists, net_worth, last_hits, denies,
               player_level, won, {badge}, {mvp}
        FROM matches WHERE account_id = ?
        ORDER BY start_time DESC LIMIT ?
        """,
        [account_id, limit],
    )


@app.get("/api/players/{account_id}/matches")
def player_matches(account_id: int, limit: int = Query(50, ge=1, le=500)) -> list[dict]:
    with session() as con:
        return _matches(con, account_id, limit)


@app.get("/api/players/{account_id}/heroes")
def player_heroes(account_id: int) -> list[dict]:
    with session() as con:
        return rows(
            con,
            f"""
            SELECT {hero_id_sql()} AS hero_id, count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / count(*), 1) AS winrate,
                   round(avg(kills), 1) AS avg_kills,
                   round(avg(deaths), 1) AS avg_deaths,
                   round(avg(assists), 1) AS avg_assists,
                   round(avg(net_worth), 0) AS avg_net_worth,
                   round(avg(net_worth / nullif(duration_s, 0) * 60)) AS avg_gpm,
                   round(avg(last_hits)) AS avg_last_hits,
                   round(avg(duration_s)) AS avg_duration
            FROM matches WHERE account_id = ?
            GROUP BY 1 ORDER BY matches DESC
            """,
            [account_id],
        )


def _builds(con, account_id: int, limit: int) -> list[dict]:
    if not has_column(con, "matches", "items.item_id"):
        return []
    build_id = opt(con, "hero_build_id", "NULL::BIGINT")
    raw = rows(
        con,
        f"""
        SELECT match_id, epoch(start_time) AS start_time, hero_id, won,
               "items.item_id" AS item_ids,
               "items.sold_time_s" AS sold,
               {build_id}
        FROM matches WHERE account_id = ?
        ORDER BY start_time DESC LIMIT ?
        """,
        [account_id, limit],
    )
    shop_items = shop_item_ids()
    builds = []
    for entry in raw:
        item_ids = entry.pop("item_ids") or []
        sold = entry.pop("sold") or []
        entry["items"] = [
            item
            for item, sold_at in zip(item_ids, sold)
            if item and not sold_at and (not shop_items or item in shop_items)
        ]
        builds.append(entry)
    return builds


def item_assets() -> dict[int, dict]:
    """Item metadata keyed by id; empty when the asset API is unreachable."""
    try:
        items = cached_json(f"{ASSETS_BASE}/items?language=english")
    except HTTPException:
        return {}
    return {item["id"]: item for item in items}


def shop_item_ids() -> set[int]:
    """IDs of purchasable shop items; ability unlocks share the items array."""
    return {
        item_id
        for item_id, item in item_assets().items()
        if item.get("type") == "upgrade"
    }


@app.get("/api/players/{account_id}/builds")
def player_builds(account_id: int, limit: int = Query(10, ge=1, le=50)) -> list[dict]:
    with session() as con:
        return _builds(con, account_id, limit)


@app.get("/api/heroes")
def hero_overview() -> list[dict]:
    """Team-wide stats per hero, for the hero overview grid."""
    with session() as con:
        return rows(
            con,
            f"""
            SELECT {hero_id_sql()} AS hero_id,
                   count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / count(*), 1)
                       AS winrate,
                   count(DISTINCT account_id) AS players,
                   round(avg(kills), 1) AS avg_kills,
                   round(avg(deaths), 1) AS avg_deaths,
                   round(avg(assists), 1) AS avg_assists,
                   round(avg(net_worth / nullif(duration_s, 0) * 60)) AS avg_gpm,
                   round(avg(net_worth)) AS avg_net_worth,
                   epoch(max(start_time)) AS last_match
            FROM matches
            GROUP BY 1
            ORDER BY matches DESC, hero_id
            """,
        )


WEIGHTS = {
    "winrate": 0.40,
    "kda": 0.20,
    "avg_gpm": 0.15,
    "avg_net_worth": 0.10,
    "avg_last_hits": 0.10,
    "avg_denies": 0.05,
}
SMOOTHING = 4.0
# Below this many games a hero winrate swings too much to rank a player on it.
MIN_MATCHES = 5


def rank_players(players: list[dict]) -> list[dict]:
    """Score players 0-100 on a hero by normalising each metric across the group.

    Players below MIN_MATCHES stay in the response but are not ranked.
    """
    if not players:
        return players

    for player in players:
        matches = player["matches"] or 0
        wins = player["wins"] or 0
        player["qualified"] = matches >= MIN_MATCHES
        player["adjusted_winrate"] = round(
            (wins + SMOOTHING / 2) * 100.0 / (matches + SMOOTHING), 1
        ) if matches else 0.0

    ranked = [p for p in players if p["qualified"]]
    for player in players:
        if not player["qualified"]:
            player["score"] = None
            player["rank"] = None

    if ranked:
        def normalise(key: str) -> dict[int, float]:
            values = [p[key] for p in ranked if p.get(key) is not None]
            if not values:
                return {p["account_id"]: 0.5 for p in ranked}
            low, high = min(values), max(values)
            result = {}
            for player in ranked:
                value = player.get(key)
                if value is None or high == low:
                    result[player["account_id"]] = 0.5
                else:
                    result[player["account_id"]] = (value - low) / (high - low)
            return result

        scores = {player["account_id"]: 0.0 for player in ranked}
        for key, weight in WEIGHTS.items():
            source = "adjusted_winrate" if key == "winrate" else key
            for account_id, value in normalise(source).items():
                scores[account_id] += weight * value

        for player in ranked:
            player["score"] = round(scores[player["account_id"]] * 100, 1)

        ranked.sort(key=lambda p: (p["score"], p["matches"]), reverse=True)
        for index, player in enumerate(ranked, 1):
            player["rank"] = index

    players.sort(
        key=lambda p: (
            p["qualified"],
            p["score"] if p["qualified"] else 0,
            p["matches"],
        ),
        reverse=True,
    )
    return players


@app.get("/api/heroes/{hero_id}")
def hero_detail(hero_id: int) -> dict:
    """Per-player breakdown for one hero, ranked by a composite score."""
    with session() as con:
        players = rows(
            con,
            f"""
            WITH p AS ({players_cte(con)})
            SELECT m.account_id,
                   p.personaname,
                   p.avatarfull,
                   count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / count(*), 1)
                       AS winrate,
                   round(avg(m.kills), 1) AS avg_kills,
                   round(avg(m.deaths), 1) AS avg_deaths,
                   round(avg(m.assists), 1) AS avg_assists,
                   round((avg(m.kills) + avg(m.assists)) / nullif(avg(m.deaths), 0), 2) AS kda,
                   round(avg(m.net_worth / nullif(m.duration_s, 0) * 60)) AS avg_gpm,
                   round(avg(m.net_worth)) AS avg_net_worth,
                   round(avg(m.last_hits)) AS avg_last_hits,
                   round(avg(m.denies)) AS avg_denies,
                   round(avg(m.duration_s)) AS avg_duration,
                   epoch(max(m.start_time)) AS last_match
            FROM matches m
            LEFT JOIN p ON p.account_id = m.account_id
            WHERE {hero_id_sql("m.hero_id")} = ?
            GROUP BY 1, 2, 3
            """,
            [hero_id],
        )
        team = one(
            con,
            f"""
            SELECT count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / nullif(count(*), 0), 1)
                       AS winrate,
                   count(DISTINCT account_id) AS players,
                   round(avg(net_worth / nullif(duration_s, 0) * 60)) AS avg_gpm,
                   round(avg(duration_s)) AS avg_duration
            FROM matches WHERE {hero_id_sql()} = ?
            """,
            [hero_id],
        )
    return {
        "hero_id": hero_id,
        "team": team,
        "players": rank_players(players),
        "min_matches": MIN_MATCHES,
    }


def _side(player: dict, winning_team: str | None) -> str:
    """Team of a row; history rows lack `team`, so fall back to the result."""
    if player.get("team"):
        return player["team"]
    if winning_team:
        if player.get("won"):
            return winning_team
        return "Team1" if winning_team == "Team0" else "Team0"
    return "Team0" if player.get("won") else "Team1"


def _match_items(player: dict, shop_items: set[int]) -> list[dict]:
    ids = player.pop("item_ids", None) or []
    times = player.pop("item_times", None) or []
    sold = player.pop("item_sold", None) or []
    flags = player.pop("item_flags", None) or []
    items = []
    for item_id, game_time, sold_time, flag in zip(ids, times, sold, flags):
        if not item_id or (shop_items and item_id not in shop_items):
            continue
        items.append(
            {
                "item_id": item_id,
                "game_time_s": game_time,
                "sold_time_s": sold_time,
                "flags": flag,
            }
        )
    return items


@app.get("/api/matches/filters")
def match_filters() -> dict:
    """Available filter values for the match search."""
    with session() as con:
        modes = [
            row["match_mode"]
            for row in rows(
                con,
                "SELECT DISTINCT match_mode FROM matches "
                "WHERE match_mode IS NOT NULL ORDER BY 1",
            )
        ]
        game_modes = [
            row["game_mode"]
            for row in rows(
                con,
                "SELECT DISTINCT game_mode FROM matches "
                "WHERE game_mode IS NOT NULL ORDER BY 1",
            )
        ]
        span = one(
            con,
            "SELECT epoch(min(start_time)) AS min_start, "
            "epoch(max(start_time)) AS max_start FROM matches",
        )
        parties: list[int] = []
        if has_column(con, "matches", "party"):
            parties = [
                row["party"]
                for row in rows(
                    con,
                    "SELECT DISTINCT party FROM matches "
                    "WHERE party IS NOT NULL ORDER BY 1",
                )
            ]
    return {
        "match_modes": modes,
        "game_modes": game_modes,
        "parties": parties,
        **span,
    }


@app.get("/api/matches")
def search_matches(
    account_id: int | None = None,
    hero_id: int | None = None,
    match_mode: str | None = None,
    game_mode: str | None = None,
    won: bool | None = None,
    party: int | None = None,
    from_ts: int | None = Query(None, alias="from"),
    to_ts: int | None = Query(None, alias="to"),
    min_duration: int | None = None,
    max_duration: int | None = None,
    match_id: int | None = None,
    q: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> dict:
    """Search matches by player, hero, mode, result, party and time range.

    Returns one entry per match with all team accounts that played in it.
    """
    with session() as con:
        p = players_cte(con)
        where: list[str] = []
        params: list[Any] = []
        if account_id is not None:
            where.append("m.account_id = ?")
            params.append(account_id)
        if hero_id is not None:
            where.append(f"{hero_id_sql('m.hero_id')} = ?")
            params.append(hero_id)
        if match_mode:
            where.append("m.match_mode = ?")
            params.append(match_mode)
        if game_mode:
            where.append("m.game_mode = ?")
            params.append(game_mode)
        if won is not None:
            where.append("m.won = ?")
            params.append(won)
        if party is not None and has_column(con, "matches", "party"):
            where.append("m.party = ?")
            params.append(party)
        if from_ts is not None:
            where.append("epoch(m.start_time) >= ?")
            params.append(from_ts)
        if to_ts is not None:
            where.append("epoch(m.start_time) <= ?")
            params.append(to_ts)
        if min_duration is not None:
            where.append("m.duration_s >= ?")
            params.append(min_duration)
        if max_duration is not None:
            where.append("m.duration_s <= ?")
            params.append(max_duration)
        if match_id is not None:
            where.append("m.match_id = ?")
            params.append(match_id)
        if q and q.strip():
            like = f"%{q.strip()}%"
            where.append(
                "(CAST(m.match_id AS VARCHAR) LIKE ? OR p.personaname ILIKE ?)"
            )
            params.extend([like, like])
        where_sql = " AND ".join(where) if where else "TRUE"
        filtered = f"""
            SELECT DISTINCT m.match_id
            FROM matches m
            LEFT JOIN p ON p.account_id = m.account_id
            WHERE {where_sql}
        """
        total = one(
            con,
            f"WITH p AS ({p}), filtered AS ({filtered}) "
            "SELECT count(*) AS n FROM filtered",
            params,
        )["n"]

        badge = (
            "any_value(m.average_badge) AS average_badge"
            if has_column(con, "matches", "average_badge")
            else "NULL::INTEGER AS average_badge"
        )
        ranked_type = (
            "any_value(m.ranked_type) AS ranked_type"
            if has_column(con, "matches", "ranked_type")
            else "NULL::VARCHAR AS ranked_type"
        )
        match_rows = rows(
            con,
            f"""
            WITH p AS ({p}), filtered AS ({filtered})
            SELECT m.match_id,
                   epoch(min(m.start_time)) AS start_time,
                   max(m.duration_s) AS duration_s,
                   any_value(m.match_mode) AS match_mode,
                   any_value(m.game_mode) AS game_mode,
                   any_value(m.winning_team) AS winning_team,
                   {badge},
                   {ranked_type}
            FROM matches m
            WHERE m.match_id IN (SELECT match_id FROM filtered)
            GROUP BY m.match_id
            ORDER BY start_time DESC, m.match_id DESC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        )

        ids = [row["match_id"] for row in match_rows]
        if ids:
            placeholders = ", ".join("?" for _ in ids)
            mvp = opt_prefixed(con, "mvp_rank", "m.", "NULL::INTEGER")
            party_col = opt_prefixed(con, "party", "m.", "NULL::INTEGER")
            player_rows = rows(
                con,
                f"""
                WITH p AS ({p})
                SELECT m.match_id, m.account_id, p.personaname, p.avatarfull,
                       {hero_id_sql("m.hero_id")} AS hero_id, m.team, m.won,
                       m.kills, m.deaths, m.assists, m.net_worth,
                       m.last_hits, m.denies, {mvp}, {party_col}
                FROM matches m
                LEFT JOIN p ON p.account_id = m.account_id
                WHERE m.match_id IN ({placeholders})
                ORDER BY m.match_id, m.won DESC, m.account_id
                """,
                ids,
            )
            by_match: dict[int, list[dict]] = {}
            for player in player_rows:
                by_match.setdefault(player.pop("match_id"), []).append(player)
            for match in match_rows:
                match["players"] = by_match.get(match["match_id"], [])
        else:
            for match in match_rows:
                match["players"] = []

    return {"total": total, "limit": limit, "offset": offset, "matches": match_rows}


@app.get("/api/matches/{match_id}")
def match_detail(match_id: int) -> dict:
    """Full scoreboard: match meta, both teams, per-player stats and items."""
    with session() as con:
        badge = opt_prefixed(con, "player_rank_initial_display_rank", "m.", "NULL::INTEGER")
        mvp = opt_prefixed(con, "mvp_rank", "m.", "NULL::INTEGER")
        slot = opt_prefixed(con, "player_slot", "m.", "NULL::INTEGER")
        party = opt_prefixed(con, "party", "m.", "NULL::INTEGER")
        level = opt_prefixed(con, "player_level", "m.", "NULL::INTEGER")
        abandon = opt_prefixed(con, "abandon_match_time_s", "m.", "NULL::INTEGER")
        build_id = opt_prefixed(con, "hero_build_id", "m.", "NULL::BIGINT")
        has_items = has_column(con, "matches", "items.item_id")
        item_cols = (
            '"items.item_id" AS item_ids, "items.game_time_s" AS item_times, '
            '"items.sold_time_s" AS item_sold, "items.flags" AS item_flags'
            if has_items
            else "NULL AS item_ids, NULL AS item_times, NULL AS item_sold, NULL AS item_flags"
        )
        players = rows(
            con,
            f"""
            WITH p AS ({players_cte(con)})
            SELECT m.match_id, epoch(m.start_time) AS start_time, m.duration_s,
                   m.match_mode, m.game_mode, m.winning_team,
                   m.account_id, p.personaname, p.avatarfull,
                   m.hero_id, m.team, {slot}, m.kills, m.deaths, m.assists,
                   m.net_worth, m.last_hits, m.denies, {level}, m.won,
                   {badge}, {mvp}, {party}, {abandon}, {build_id},
                   {item_cols}
            FROM matches m
            LEFT JOIN p ON p.account_id = m.account_id
            WHERE m.match_id = ?
            ORDER BY m.team NULLS LAST, m.account_id
            """,
            [match_id],
        )
        if not players:
            raise HTTPException(status_code=404, detail="Unknown match id")
        meta = one(
            con,
            f"""
            SELECT m.match_id, epoch(m.start_time) AS start_time, m.duration_s,
                   m.match_mode, m.game_mode, m.winning_team,
                   {opt_prefixed(con, "average_badge", "m.", "NULL::INTEGER")},
                   {opt_prefixed(con, "average_badge_team0", "m.", "NULL::INTEGER")},
                   {opt_prefixed(con, "average_badge_team1", "m.", "NULL::INTEGER")},
                   {opt_prefixed(con, "ranked_type", "m.", "NULL::VARCHAR")},
                   {opt_prefixed(con, "rank_interval", "m.", "NULL::INTEGER")}
            FROM matches m WHERE m.match_id = ? LIMIT 1
            """,
            [match_id],
        )
    shop_items = shop_item_ids()
    winning_team = meta.get("winning_team")
    teams: dict[str, dict] = {}
    for player in players:
        player["side"] = _side(player, winning_team)
        player["items"] = _match_items(player, shop_items)
        duration = player.get("duration_s") or 0
        player["gpm"] = (
            round(player["net_worth"] / duration * 60)
            if duration and player.get("net_worth") is not None
            else None
        )
        deaths = player.get("deaths") or 0
        player["kda"] = (
            round((player["kills"] + player["assists"]) / deaths, 2) if deaths else None
        )
        team = teams.setdefault(
            player["side"],
            {
                "team": player["side"],
                "won": bool(player.get("won")),
                "players": 0,
                "kills": 0,
                "deaths": 0,
                "assists": 0,
                "net_worth": 0,
                "last_hits": 0,
                "denies": 0,
                "gpm_sum": 0,
                "gpm_count": 0,
            },
        )
        team["players"] += 1
        for key in ("kills", "deaths", "assists", "net_worth", "last_hits", "denies"):
            team[key] += player.get(key) or 0
        if player["gpm"] is not None:
            team["gpm_sum"] += player["gpm"]
            team["gpm_count"] += 1
    for team in teams.values():
        team["avg_gpm"] = (
            round(team.pop("gpm_sum") / team["gpm_count"]) if team["gpm_count"] else None
        )
        team.pop("gpm_count")
    return {
        "match_id": match_id,
        "match": meta,
        "teams": sorted(teams.values(), key=lambda t: t["team"]),
        "players": players,
    }


@app.get("/api/parties")
def parties() -> list[dict]:
    """Same-team pair statistics across all team accounts.

    `team` is NULL on history rows, so same-team is inferred from `won`: two
    accounts in the same match with the same result played on the same side.
    """
    with session() as con:
        sql = f"""
            WITH p AS ({players_cte(con)}),
            m AS (SELECT match_id, account_id, won FROM matches),
            pairs AS (
                SELECT a.account_id AS a_id, b.account_id AS b_id,
                       a.won AS a_won, b.won AS b_won
                FROM m a
                JOIN m b ON a.match_id = b.match_id AND a.account_id < b.account_id
            ),
            agg AS (
                SELECT a_id, b_id,
                       count(*) AS matches,
                       sum(CASE WHEN a_won = b_won THEN 1 ELSE 0 END) AS together,
                       sum(CASE WHEN a_won = b_won AND a_won THEN 1 ELSE 0 END) AS wins,
                       sum(CASE WHEN a_won <> b_won THEN 1 ELSE 0 END) AS opponents
                FROM pairs GROUP BY 1, 2
            )
            SELECT agg.a_id, pa.personaname AS a_name, pa.avatarfull AS a_avatar,
                   agg.b_id, pb.personaname AS b_name, pb.avatarfull AS b_avatar,
                   agg.matches, agg.together, agg.wins, agg.opponents,
                   round(agg.wins * 100.0 / nullif(agg.together, 0), 1) AS winrate
            FROM agg
            LEFT JOIN p pa ON pa.account_id = agg.a_id
            LEFT JOIN p pb ON pb.account_id = agg.b_id
            WHERE agg.together > 0
            ORDER BY agg.together DESC, winrate DESC NULLS LAST
        """
        return rows(con, sql)


@app.get("/api/players/{account_id}/partners")
def player_partners(account_id: int) -> list[dict]:
    """How a player fares with and without each teammate."""
    with session() as con:
        sql = f"""
            WITH p AS ({players_cte(con)}),
            mine AS (SELECT match_id, won FROM matches WHERE account_id = ?),
            others AS (
                SELECT o.account_id, o.won, mine.won AS my_won
                FROM matches o
                JOIN mine ON mine.match_id = o.match_id
                WHERE o.account_id <> ?
            ),
            agg AS (
                SELECT account_id,
                       count(*) AS matches,
                       sum(CASE WHEN won = my_won THEN 1 ELSE 0 END) AS together,
                       sum(CASE WHEN won = my_won AND won THEN 1 ELSE 0 END) AS wins_together,
                       sum(CASE WHEN won <> my_won THEN 1 ELSE 0 END) AS opponents,
                       sum(CASE WHEN my_won THEN 1 ELSE 0 END) AS my_wins_with
                FROM others GROUP BY 1
            ),
            total AS (
                SELECT count(*) AS my_matches, sum(CASE WHEN won THEN 1 ELSE 0 END) AS my_wins
                FROM mine
            )
            SELECT agg.account_id, p.personaname, p.avatarfull,
                   agg.matches, agg.together, agg.wins_together, agg.opponents,
                   round(agg.wins_together * 100.0 / nullif(agg.together, 0), 1)
                       AS winrate_together,
                   total.my_matches - agg.matches AS matches_without,
                   round((total.my_wins - agg.my_wins_with) * 100.0
                       / nullif(total.my_matches - agg.matches, 0), 1) AS winrate_without
            FROM agg
            CROSS JOIN total
            LEFT JOIN p ON p.account_id = agg.account_id
            WHERE agg.together > 0
            ORDER BY agg.together DESC, winrate_together DESC NULLS LAST
        """
        return rows(con, sql, [account_id, account_id])


@app.get("/api/players/{account_id}/trend")
def player_trend(account_id: int) -> dict:
    """Cumulative and rolling-20 winrate over a player's matches."""
    with session() as con:
        badge = opt(con, "player_rank_initial_display_rank", "NULL::INTEGER")
        points = rows(
            con,
            f"""
            SELECT match_id, epoch(start_time) AS start_time, won,
                   round(avg(CASE WHEN won THEN 100.0 ELSE 0 END) OVER (
                       ORDER BY start_time, match_id
                       ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 1) AS winrate,
                   round(avg(CASE WHEN won THEN 100.0 ELSE 0 END) OVER (
                       ORDER BY start_time, match_id
                       ROWS BETWEEN 19 PRECEDING AND CURRENT ROW), 1) AS form20,
                   {badge}
            FROM matches WHERE account_id = ?
            ORDER BY start_time, match_id
            """,
            [account_id],
        )
        if not points:
            raise HTTPException(status_code=404, detail="Unknown account id")
    return {"account_id": account_id, "points": points}


@app.get("/api/trend")
def team_trend() -> list[dict]:
    """Team winrate per month."""
    with session() as con:
        return rows(
            con,
            """
            SELECT strftime(start_time, '%Y-%m') AS month,
                   epoch(date_trunc('month', start_time)) AS month_epoch,
                   count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0 / count(*), 1)
                       AS winrate
            FROM matches
            GROUP BY 1, 2
            ORDER BY 2
            """,
        )


def _rank_history(con, account_id: int | None = None) -> list[dict]:
    """Ranked matches with badge, ladder progress and the delta per match."""
    if not (
        has_column(con, "matches", "player_rank_final_flat_progress")
        and has_column(con, "matches", "player_rank_initial_display_rank")
    ):
        return []
    badge = opt(con, "player_rank_initial_display_rank", "NULL::INTEGER")
    final_progress = opt(con, "player_rank_final_flat_progress", "NULL::BIGINT")
    initial_progress = opt(con, "player_rank_initial_flat_progress", "NULL::BIGINT")
    interval = opt(con, "rank_interval", "NULL::INTEGER")
    desired = opt(con, "player_rank_desired_progress_change", "NULL::INTEGER")
    account_filter = "AND account_id = ?" if account_id is not None else ""
    params = [account_id] if account_id is not None else []
    sql = f"""
        WITH base AS (
            SELECT account_id, match_id, start_time, won,
                   {hero_id_sql()} AS hero_id,
                   {badge}, {final_progress}, {initial_progress},
                   {interval}, {desired}
            FROM matches
            WHERE (player_rank_final_flat_progress IS NOT NULL
                   OR player_rank_initial_display_rank > 0)
            {account_filter}
        ),
        calc AS (
            SELECT *,
                   lag(player_rank_final_flat_progress) OVER (
                       PARTITION BY account_id, rank_interval
                       ORDER BY start_time, match_id
                   ) AS prev_progress
            FROM base
        )
        SELECT account_id, match_id, epoch(start_time) AS start_time, won, hero_id,
               player_rank_initial_display_rank AS badge,
               player_rank_final_flat_progress AS flat_progress,
               player_rank_initial_flat_progress AS initial_progress,
               rank_interval,
               player_rank_desired_progress_change AS desired_change,
               CASE
                   WHEN player_rank_initial_flat_progress IS NOT NULL
                        AND player_rank_final_flat_progress IS NOT NULL
                   THEN CAST(player_rank_final_flat_progress AS BIGINT)
                        - CAST(player_rank_initial_flat_progress AS BIGINT)
                   WHEN prev_progress IS NOT NULL
                        AND player_rank_final_flat_progress IS NOT NULL
                   THEN CAST(player_rank_final_flat_progress AS BIGINT)
                        - CAST(prev_progress AS BIGINT)
                   ELSE NULL
               END AS delta
        FROM calc
        ORDER BY account_id, start_time, match_id
    """
    return rows(con, sql, params)


@app.get("/api/players/{account_id}/rank-history")
def player_rank_history(account_id: int) -> dict:
    """Ranked match history for one player."""
    with session() as con:
        points = _rank_history(con, account_id)
    return {"account_id": account_id, "points": points}


@app.get("/api/ranks")
def ranks_overview() -> dict:
    """Latest rank and rank history for every team account."""
    with session() as con:
        p = players_cte(con)
        players = rows(
            con,
            f"SELECT account_id, personaname, avatarfull FROM ({p}) "
            "ORDER BY personaname NULLS LAST, account_id",
        )
        history = _rank_history(con)
    by_account: dict[int, list[dict]] = {}
    for point in history:
        by_account.setdefault(point["account_id"], []).append(point)
    result = []
    for player in players:
        points = by_account.get(player["account_id"], [])
        latest = points[-1] if points else None
        last_badge = next(
            (point["badge"] for point in reversed(points) if point["badge"]), None
        )
        result.append(
            {
                **player,
                "rank_badge": last_badge,
                "flat_progress": latest["flat_progress"] if latest else None,
                "ranked_matches": len(points),
                "last_ranked": latest["start_time"] if latest else None,
                "history": points,
            }
        )
    result.sort(
        key=lambda entry: (
            entry["flat_progress"] is None,
            -(entry["flat_progress"] or 0),
            -(entry["ranked_matches"] or 0),
        )
    )
    return {"players": result}


@app.get("/api/records")
def records() -> dict:
    """Team records: best single-match performances, streaks and match extremes."""
    with session() as con:
        p = players_cte(con)
        players = {
            row["account_id"]: row
            for row in rows(con, f"SELECT account_id, personaname, avatarfull FROM ({p})")
        }

        def with_player(entry: dict) -> dict:
            info = players.get(entry.get("account_id"), {})
            entry["personaname"] = info.get("personaname")
            entry["avatarfull"] = info.get("avatarfull")
            return entry

        def top_matches(
            key: str, label: str, unit: str, expr: str, extra_where: str = ""
        ) -> dict:
            entries = rows(
                con,
                f"""
                SELECT m.account_id, m.match_id,
                       {hero_id_sql("m.hero_id")} AS hero_id,
                       epoch(m.start_time) AS start_time, m.won,
                       {expr} AS value
                FROM matches m
                WHERE ({expr}) IS NOT NULL {extra_where}
                ORDER BY value DESC, m.start_time DESC
                LIMIT 5
                """,
            )
            for entry in entries:
                with_player(entry)
            return {"key": key, "label": label, "unit": unit, "entries": entries}

        def top_aggregate(
            key: str, label: str, unit: str, sql: str, params: list | None = None
        ) -> dict:
            entries = rows(con, sql, params)
            for entry in entries:
                with_player(entry)
            return {"key": key, "label": label, "unit": unit, "entries": entries}

        result = [
            top_matches("kills", "Meiste Kills", "int", "m.kills"),
            top_matches("deaths", "Meiste Deaths", "int", "m.deaths"),
            top_matches("assists", "Meiste Assists", "int", "m.assists"),
            top_matches("net_worth", "Höchstes Net Worth", "int", "m.net_worth"),
            top_matches(
                "gpm",
                "Höchstes GPM",
                "int",
                "round(m.net_worth / nullif(m.duration_s, 0) * 60)",
            ),
            top_matches("last_hits", "Meiste Last Hits", "int", "m.last_hits"),
            top_matches("denies", "Meiste Denies", "int", "m.denies"),
            top_matches(
                "kda",
                "Beste KDA",
                "decimal",
                "round((m.kills + m.assists) / greatest(m.deaths, 1), 2)",
                "AND m.kills + m.assists >= 5",
            ),
        ]

        match_rows = rows(
            con,
            f"""
            SELECT account_id, match_id, epoch(start_time) AS start_time, won,
                   {hero_id_sql()} AS hero_id
            FROM matches
            ORDER BY account_id, start_time, match_id
            """,
        )

        def streak_record(key: str, label: str, want_win: bool) -> dict:
            entries = []
            for account_id, group in itertools.groupby(
                match_rows, key=lambda row: row["account_id"]
            ):
                current = 0
                best_len = 0
                best_match = None
                for row in group:
                    if bool(row["won"]) == want_win:
                        current += 1
                        if current > best_len:
                            best_len = current
                            best_match = row
                    else:
                        current = 0
                if best_len and best_match:
                    entries.append(
                        {
                            "account_id": account_id,
                            "match_id": best_match["match_id"],
                            "hero_id": best_match["hero_id"],
                            "start_time": best_match["start_time"],
                            "won": best_match["won"],
                            "value": best_len,
                        }
                    )
            entries.sort(key=lambda entry: (-entry["value"], -(entry["start_time"] or 0)))
            for entry in entries:
                with_player(entry)
            return {"key": key, "label": label, "unit": "int", "entries": entries[:5]}

        result.append(streak_record("win_streak", "Längste Siegesserie", True))
        result.append(streak_record("loss_streak", "Längste Niederlagenserie", False))

        if has_column(con, "matches", "mvp_rank"):
            result.append(
                top_aggregate(
                    "mvps",
                    "Meiste MVPs",
                    "int",
                    f"""
                    SELECT account_id, count(*) AS value,
                           arg_max(match_id, start_time) AS match_id,
                           arg_max(epoch(start_time), start_time) AS start_time,
                           arg_max({hero_id_sql()}, start_time) AS hero_id,
                           true AS won
                    FROM matches
                    WHERE mvp_rank = 1
                    GROUP BY 1
                    ORDER BY value DESC, start_time DESC
                    LIMIT 5
                    """,
                )
            )

        if has_column(con, "matches", "abandon_match_time_s"):
            result.append(
                top_aggregate(
                    "abandons",
                    "Meiste Abbrüche",
                    "int",
                    f"""
                    SELECT account_id, count(*) AS value,
                           arg_max(match_id, start_time) AS match_id,
                           arg_max(epoch(start_time), start_time) AS start_time,
                           arg_max({hero_id_sql()}, start_time) AS hero_id,
                           false AS won
                    FROM matches
                    WHERE abandon_match_time_s > 0
                    GROUP BY 1
                    ORDER BY value DESC, start_time DESC
                    LIMIT 5
                    """,
                )
            )

        hero_entries = rows(
            con,
            f"""
            SELECT account_id, count(DISTINCT {hero_id_sql()}) AS value
            FROM matches
            GROUP BY 1
            ORDER BY value DESC, account_id
            LIMIT 5
            """,
        )
        for entry in hero_entries:
            entry.update(match_id=None, hero_id=None, start_time=None, won=None)
            with_player(entry)
        result.append(
            {
                "key": "heroes",
                "label": "Meiste verschiedene Helden",
                "unit": "int",
                "entries": hero_entries,
            }
        )

        def match_extreme(key: str, label: str, order: str) -> dict:
            entries = rows(
                con,
                f"""
                SELECT match_id, epoch(min(start_time)) AS start_time,
                       max(duration_s) AS value,
                       any_value(match_mode) AS match_mode,
                       any_value(game_mode) AS game_mode
                FROM matches
                WHERE duration_s > 0
                GROUP BY match_id
                ORDER BY value {order}, start_time DESC
                LIMIT 5
                """,
            )
            for entry in entries:
                entry.update(
                    account_id=None,
                    personaname=None,
                    avatarfull=None,
                    hero_id=None,
                    won=None,
                )
            return {"key": key, "label": label, "unit": "duration", "entries": entries}

        result.append(match_extreme("longest_match", "Längstes Match", "DESC"))
        result.append(match_extreme("shortest_match", "Kürzestes Match", "ASC"))

    return {"records": result}


@app.get("/api/items")
def item_analysis(
    account_id: int | None = None,
    hero_id: int | None = None,
    match_mode: str | None = None,
    from_ts: int | None = Query(None, alias="from"),
    to_ts: int | None = Query(None, alias="to"),
    min_matches: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=500),
) -> dict:
    """Item purchase statistics: winrate, purchase timing and sold/kept counts."""
    with session() as con:
        if not (
            has_column(con, "matches", "items.item_id")
            and has_column(con, "matches", "items.game_time_s")
        ):
            return {"items": [], "total_purchases": 0, "shop_items": 0}
        filters: list[str] = []
        params: list[Any] = []
        if account_id is not None:
            filters.append("m.account_id = ?")
            params.append(account_id)
        if hero_id is not None:
            filters.append(f"{hero_id_sql('m.hero_id')} = ?")
            params.append(hero_id)
        if match_mode:
            filters.append("m.match_mode = ?")
            params.append(match_mode)
        if from_ts is not None:
            filters.append("epoch(m.start_time) >= ?")
            params.append(from_ts)
        if to_ts is not None:
            filters.append("epoch(m.start_time) <= ?")
            params.append(to_ts)
        filter_sql = f"AND {' AND '.join(filters)}" if filters else ""
        sold_expr = (
            'unnest("items.sold_time_s")'
            if has_column(con, "matches", "items.sold_time_s")
            else 'unnest(list_transform("items.item_id", x -> 0))'
        )
        flags_expr = (
            'unnest("items.flags")'
            if has_column(con, "matches", "items.flags")
            else 'unnest(list_transform("items.item_id", x -> 0))'
        )
        shop = sorted(shop_item_ids())
        shop_filter = ""
        query_params: list[Any] = [*params]
        if shop:
            shop_filter = "AND list_contains(?, item_id)"
            query_params.append(shop)
        query_params.extend([min_matches, limit])
        item_rows = rows(
            con,
            f"""
            WITH exploded AS (
                SELECT m.match_id, m.account_id, m.won,
                       unnest("items.item_id") AS item_id,
                       unnest("items.game_time_s") AS game_time_s,
                       {sold_expr} AS sold_time_s,
                       {flags_expr} AS flags
                FROM matches m
                WHERE len("items.item_id") > 0 {filter_sql}
            ),
            filtered AS (
                SELECT * FROM exploded
                WHERE item_id IS NOT NULL AND item_id <> 0 {shop_filter}
            ),
            per_match AS (
                SELECT item_id, match_id, account_id,
                       any_value(won) AS won,
                       min(game_time_s) AS first_time,
                       sum(CASE WHEN sold_time_s > 0 THEN 1 ELSE 0 END) AS sold,
                       sum(CASE WHEN coalesce(sold_time_s, 0) = 0
                                 AND coalesce(flags, 0) = 0 THEN 1 ELSE 0 END) AS kept,
                       count(*) AS purchases
                FROM filtered
                GROUP BY item_id, match_id, account_id
            )
            SELECT item_id,
                   count(*) AS matches,
                   sum(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   round(sum(CASE WHEN won THEN 1 ELSE 0 END) * 100.0
                         / count(*), 1) AS winrate,
                   round(avg(first_time)) AS avg_time_s,
                   round(median(first_time)) AS median_time_s,
                   sum(purchases) AS purchases,
                   sum(kept) AS kept,
                   sum(sold) AS sold,
                   count(DISTINCT account_id) AS players
            FROM per_match
            GROUP BY item_id
            HAVING count(*) >= ?
            ORDER BY matches DESC, item_id
            LIMIT ?
            """,
            query_params,
        )
    assets = item_assets()
    for item in item_rows:
        info = assets.get(item["item_id"], {})
        item["name"] = info.get("name")
        item["item_tier"] = info.get("item_tier")
        item["cost"] = info.get("cost")
        item["image_webp"] = info.get("image_webp")
        item["item_slot_type"] = info.get("item_slot_type")
    return {
        "items": item_rows,
        "total_purchases": sum(item["purchases"] or 0 for item in item_rows),
        "shop_items": len(shop),
    }


BERLIN = ZoneInfo("Europe/Berlin")


@app.get("/api/sessions")
def session_analysis(
    gap: int = Query(10800, ge=600, le=86400),
    limit: int = Query(100, ge=1, le=500),
) -> dict:
    """Group matches into play sessions and analyse winrate patterns."""
    with session() as con:
        p = players_cte(con)
        session_cte = """
            WITH unique_matches AS (
                SELECT match_id, min(start_time) AS start_time,
                       max(duration_s) AS duration_s
                FROM matches GROUP BY match_id
            ),
            marked AS (
                SELECT match_id, start_time, duration_s,
                       CASE WHEN epoch(start_time)
                                  - lag(epoch(start_time)) OVER (
                                        ORDER BY start_time, match_id
                                    ) > ?
                            THEN 1 ELSE 0 END AS new_session
                FROM unique_matches
            ),
            assigned AS (
                SELECT match_id, start_time, duration_s,
                       sum(new_session) OVER (ORDER BY start_time, match_id)
                           AS session_id
                FROM marked
            )
        """
        data = rows(
            con,
            session_cte
            + f"""
            SELECT a.session_id, a.match_id,
                   epoch(a.start_time) AS start_time, a.duration_s,
                   m.account_id, p.personaname, p.avatarfull, m.won,
                   {hero_id_sql("m.hero_id")} AS hero_id
            FROM assigned a
            JOIN matches m ON m.match_id = a.match_id
            LEFT JOIN ({p}) p ON p.account_id = m.account_id
            ORDER BY a.start_time, a.match_id, m.account_id
            """,
            [gap],
        )

    sessions_by_id: dict[int, list[dict]] = {}
    for row in data:
        sessions_by_id.setdefault(row["session_id"], []).append(row)

    all_sessions = []
    for session_id, session_rows in sessions_by_id.items():
        match_ids: list[int] = []
        match_durations: dict[int, int] = {}
        player_stats: dict[int, dict] = {}
        wins = 0
        for row in session_rows:
            match_id = row["match_id"]
            if match_id not in match_durations:
                match_ids.append(match_id)
                match_durations[match_id] = row["duration_s"] or 0
            if row["won"]:
                wins += 1
            account_id = row["account_id"]
            stat = player_stats.setdefault(
                account_id,
                {
                    "account_id": account_id,
                    "personaname": row["personaname"],
                    "avatarfull": row["avatarfull"],
                    "matches": 0,
                    "wins": 0,
                },
            )
            stat["matches"] += 1
            if row["won"]:
                stat["wins"] += 1
        player_matches = len(session_rows)
        start_time = min(row["start_time"] for row in session_rows)
        end_time = max(
            row["start_time"] + (row["duration_s"] or 0) for row in session_rows
        )
        total_duration = sum(match_durations.values())
        stats = sorted(
            player_stats.values(),
            key=lambda stat: (-stat["matches"], -stat["wins"], stat["account_id"]),
        )
        for stat in stats:
            stat["winrate"] = (
                round(stat["wins"] * 100.0 / stat["matches"], 1)
                if stat["matches"]
                else None
            )
        all_sessions.append(
            {
                "session_id": session_id,
                "start_time": start_time,
                "end_time": end_time,
                "span_s": end_time - start_time,
                "matches": len(match_ids),
                "match_ids": match_ids,
                "player_matches": player_matches,
                "wins": wins,
                "winrate": round(wins * 100.0 / player_matches, 1)
                if player_matches
                else None,
                "players": len(stats),
                "player_stats": stats,
                "total_duration": total_duration,
                "avg_duration": round(total_duration / len(match_ids))
                if match_ids
                else None,
            }
        )

    all_sessions.sort(key=lambda session: session["start_time"], reverse=True)

    pattern_keys = ["session_start", "after_win", "after_loss", "after_two_losses"]
    pattern_counts = {key: {"matches": 0, "wins": 0} for key in pattern_keys}
    for session_rows in sessions_by_id.values():
        by_account: dict[int, list[dict]] = {}
        for row in session_rows:
            by_account.setdefault(row["account_id"], []).append(row)
        for account_rows in by_account.values():
            prev_won = None
            prev2_won = None
            for row in account_rows:
                won = bool(row["won"])
                if prev_won is None:
                    key = "session_start"
                elif prev_won:
                    key = "after_win"
                else:
                    key = "after_loss"
                    if prev2_won is False:
                        pattern_counts["after_two_losses"]["matches"] += 1
                        if won:
                            pattern_counts["after_two_losses"]["wins"] += 1
                pattern_counts[key]["matches"] += 1
                if won:
                    pattern_counts[key]["wins"] += 1
                prev2_won = prev_won
                prev_won = won

    patterns = []
    for key in pattern_keys:
        counts = pattern_counts[key]
        patterns.append(
            {
                "key": key,
                "matches": counts["matches"],
                "wins": counts["wins"],
                "winrate": round(counts["wins"] * 100.0 / counts["matches"], 1)
                if counts["matches"]
                else None,
            }
        )

    hour_counts = {hour: {"matches": 0, "wins": 0} for hour in range(24)}
    weekday_counts = {day: {"matches": 0, "wins": 0} for day in range(7)}
    for row in data:
        local = datetime.fromtimestamp(row["start_time"], tz=BERLIN)
        for bucket in (hour_counts[local.hour], weekday_counts[local.weekday()]):
            bucket["matches"] += 1
            if row["won"]:
                bucket["wins"] += 1
    by_hour = [
        {
            "hour": hour,
            "matches": counts["matches"],
            "wins": counts["wins"],
            "winrate": round(counts["wins"] * 100.0 / counts["matches"], 1)
            if counts["matches"]
            else None,
        }
        for hour, counts in hour_counts.items()
    ]
    by_weekday = [
        {
            "weekday": day,
            "matches": counts["matches"],
            "wins": counts["wins"],
            "winrate": round(counts["wins"] * 100.0 / counts["matches"], 1)
            if counts["matches"]
            else None,
        }
        for day, counts in weekday_counts.items()
    ]

    total_player_matches = sum(session["player_matches"] for session in all_sessions)
    total_wins = sum(session["wins"] for session in all_sessions)
    total_matches = sum(session["matches"] for session in all_sessions)
    total_duration = sum(session["total_duration"] for session in all_sessions)
    best = next(
        (
            session
            for session in sorted(
                (s for s in all_sessions if s["matches"] >= 3),
                key=lambda s: (-(s["winrate"] or 0), -s["matches"]),
            )
        ),
        None,
    )
    longest = max(all_sessions, key=lambda s: s["span_s"], default=None)
    summary = {
        "sessions": len(all_sessions),
        "matches": total_matches,
        "player_matches": total_player_matches,
        "wins": total_wins,
        "winrate": round(total_wins * 100.0 / total_player_matches, 1)
        if total_player_matches
        else None,
        "total_duration": total_duration,
        "avg_matches": round(total_matches / len(all_sessions), 1)
        if all_sessions
        else None,
        "avg_span": round(
            sum(session["span_s"] for session in all_sessions) / len(all_sessions)
        )
        if all_sessions
        else None,
        "longest_session": {
            "start_time": longest["start_time"],
            "matches": longest["matches"],
            "span_s": longest["span_s"],
        }
        if longest
        else None,
        "best_session": {
            "start_time": best["start_time"],
            "matches": best["matches"],
            "winrate": best["winrate"],
        }
        if best
        else None,
    }

    return {
        "gap": gap,
        "summary": summary,
        "patterns": patterns,
        "by_hour": by_hour,
        "by_weekday": by_weekday,
        "sessions": all_sessions[:limit],
    }


@app.get("/api/assets/heroes")
def asset_heroes(language: str = "english") -> Any:
    return cached_json(f"{ASSETS_BASE}/heroes?language={language}")


@app.get("/api/assets/items")
def asset_items(language: str = "english") -> Any:
    return cached_json(f"{ASSETS_BASE}/items?language={language}")


@app.get("/api/assets/ranks")
def asset_ranks() -> Any:
    return cached_json(f"{ASSETS_BASE}/ranks")


# ---------- grabber refresh ----------

_refresh_lock = threading.Lock()
_refresh_state: dict[str, Any] = {
    "running": False,
    "started_at": None,
    "finished_at": None,
    "exit_code": None,
    "error": None,
    "cancelled": False,
    "proc": None,
    "log": deque(maxlen=200),
}


def _refresh_snapshot() -> dict:
    """Caller must hold _refresh_lock."""
    return {
        "running": _refresh_state["running"],
        "started_at": _refresh_state["started_at"],
        "finished_at": _refresh_state["finished_at"],
        "exit_code": _refresh_state["exit_code"],
        "error": _refresh_state["error"],
        "cancelled": _refresh_state["cancelled"],
        "log": list(_refresh_state["log"]),
    }


def _append_log(line: str) -> None:
    with _refresh_lock:
        _refresh_state["log"].append(line)


def _run_grabber() -> None:
    """Run get_history.py against a copy of the DB, then swap it in.

    DuckDB locks the database file across processes, so the grabber cannot
    write to the live file while the API serves reads. It works on a copy and
    replaces the live file atomically when it finishes.
    """
    live = db_manager.db_path
    tmp = live.with_name(f"{live.name}.refresh")
    tmp_wal = tmp.with_name(f"{tmp.name}.wal")
    live_wal = live.with_name(f"{live.name}.wal")
    exit_code = None
    error = None
    try:
        if live.exists():
            shutil.copy2(live, tmp)
        if live_wal.exists():
            shutil.copy2(live_wal, tmp_wal)
        env = os.environ.copy()
        # The project's .env is authoritative for the grabber; a stale shell
        # export (e.g. an old MANIFEST_URL) must not win over it.
        for key, value in ENV_FILE.items():
            if value:
                env[key] = value
        env["DB_PATH"] = str(tmp)
        proc = subprocess.Popen(
            [sys.executable, str(BASE_DIR / "get_history.py")],
            cwd=BASE_DIR,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        with _refresh_lock:
            _refresh_state["proc"] = proc
        for raw in proc.stdout:
            for part in raw.replace("\r", "\n").splitlines():
                part = part.strip()
                # Drop the grabber's spinner frames; keep the "OK ..." result lines.
                if not part or (" | Hits: " in part and " OK  " not in part):
                    continue
                _append_log(part)
        exit_code = proc.wait()
        if exit_code == 0:
            os.replace(tmp, live)
            if live_wal.exists():
                live_wal.unlink()
            if tmp_wal.exists():
                tmp_wal.unlink()
        elif _refresh_state["cancelled"]:
            error = "Abgebrochen"
        else:
            error = f"Grabber beendet mit Code {exit_code}"
    except Exception as exc:  # noqa: BLE001
        error = f"{type(exc).__name__}: {exc}"
    finally:
        for leftover in (tmp, tmp_wal):
            if leftover.exists():
                try:
                    leftover.unlink()
                except OSError:
                    pass
        with _refresh_lock:
            _refresh_state["running"] = False
            _refresh_state["finished_at"] = time.time()
            _refresh_state["exit_code"] = exit_code
            _refresh_state["error"] = error
            _refresh_state["proc"] = None


@app.post("/api/refresh")
def start_refresh() -> dict:
    """Start the grabber in the background to fetch new matches."""
    with _refresh_lock:
        if _refresh_state["running"]:
            return {"started": False, **_refresh_snapshot()}
        _refresh_state["running"] = True
        _refresh_state["started_at"] = time.time()
        _refresh_state["finished_at"] = None
        _refresh_state["exit_code"] = None
        _refresh_state["error"] = None
        _refresh_state["cancelled"] = False
        _refresh_state["log"].clear()
        snapshot = _refresh_snapshot()
    threading.Thread(target=_run_grabber, daemon=True).start()
    return {"started": True, **snapshot}


@app.post("/api/refresh/cancel")
def cancel_refresh() -> dict:
    """Stop a running grabber; the live database stays unchanged."""
    with _refresh_lock:
        proc = _refresh_state["proc"]
        if not _refresh_state["running"] or proc is None:
            return {"cancelled": False, **_refresh_snapshot()}
        _refresh_state["cancelled"] = True
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()
    with _refresh_lock:
        return {"cancelled": True, **_refresh_snapshot()}


@app.get("/api/refresh")
def refresh_status() -> dict:
    with _refresh_lock:
        return _refresh_snapshot()


@app.get("/api/info")
def app_info() -> dict:
    """Program and database metadata for the settings page."""
    db_path = db_manager.db_path
    info: dict[str, Any] = {
        "name": "Deadlock Team Dashboard",
        "version": APP_VERSION,
        "python": platform.python_version(),
        "duckdb": duckdb.__version__,
        "manifest_url": _env_file_value("MANIFEST_URL")
        or os.getenv("MANIFEST_URL", "https://data.deadlock-api.com/v2/manifest.json"),
        "db_path": str(db_path.relative_to(BASE_DIR))
        if db_path.is_relative_to(BASE_DIR)
        else str(db_path),
        "db_exists": db_manager.exists(),
        "db_size_bytes": db_path.stat().st_size if db_manager.exists() else None,
        "schema_version": None,
        "matches": None,
        "players": None,
        "processed_files": None,
        "account_count": None,
        "first_match": None,
        "last_match": None,
    }
    if db_manager.exists():
        try:
            with db_manager.session() as con:
                if has_table(con, "matches"):
                    info["matches"] = con.execute("SELECT count(*) FROM matches").fetchone()[0]
                    info["account_count"] = con.execute(
                        "SELECT count(DISTINCT account_id) FROM matches"
                    ).fetchone()[0]
                    info["first_match"] = con.execute(
                        "SELECT epoch(min(start_time)) FROM matches"
                    ).fetchone()[0]
                    info["last_match"] = con.execute(
                        "SELECT epoch(max(start_time)) FROM matches"
                    ).fetchone()[0]
                if has_table(con, "players"):
                    info["players"] = con.execute("SELECT count(*) FROM players").fetchone()[0]
                if has_table(con, "processed_files"):
                    info["processed_files"] = con.execute(
                        "SELECT count(*) FROM processed_files"
                    ).fetchone()[0]
                if has_table(con, "meta"):
                    row = con.execute(
                        "SELECT value FROM meta WHERE key = 'schema_version'"
                    ).fetchone()
                    info["schema_version"] = row[0] if row else None
        except duckdb.Error as exc:
            info["db_error"] = str(exc)
    return info
