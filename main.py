import time
from typing import Any

import requests
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from db import db_manager

ASSETS_BASE = "https://api.deadlock-api.com/v1/assets"
CACHE_TTL = 300
_cache: dict[str, tuple[float, Any]] = {}

app = FastAPI(title="Deadlock Team Dashboard", version="1.0.0")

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
            WHERE player_rank_initial_display_rank IS NOT NULL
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
                FROM base WHERE player_rank_initial_display_rank IS NOT NULL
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
            WHERE account_id = ? AND player_rank_initial_display_rank IS NOT NULL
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


def shop_item_ids() -> set[int]:
    """IDs of purchasable shop items; ability unlocks share the items array."""
    try:
        items = cached_json(f"{ASSETS_BASE}/items?language=english")
    except HTTPException:
        return set()
    return {item["id"] for item in items if item.get("type") == "upgrade"}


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


@app.get("/api/matches/{match_id}")
def match_detail(match_id: int) -> dict:
    with session() as con:
        badge = opt_prefixed(con, "player_rank_initial_display_rank", "m.", "NULL::INTEGER")
        mvp = opt_prefixed(con, "mvp_rank", "m.", "NULL::INTEGER")
        slot = opt_prefixed(con, "player_slot", "m.", "NULL::INTEGER")
        players = rows(
            con,
            f"""
            WITH p AS ({players_cte(con)})
            SELECT m.match_id, epoch(m.start_time) AS start_time, m.duration_s,
                   m.match_mode, m.account_id, p.personaname, p.avatarfull,
                   m.hero_id, m.team, {slot}, m.kills, m.deaths, m.assists,
                   m.net_worth, m.last_hits, m.denies, m.player_level, m.won,
                   {badge}, {mvp}
            FROM matches m
            LEFT JOIN p ON p.account_id = m.account_id
            WHERE m.match_id = ?
            ORDER BY m.team, m.account_id
            """,
            [match_id],
        )
        if not players:
            raise HTTPException(status_code=404, detail="Unknown match id")
    return {"match_id": match_id, "players": players}


@app.get("/api/assets/heroes")
def asset_heroes(language: str = "english") -> Any:
    return cached_json(f"{ASSETS_BASE}/heroes?language={language}")


@app.get("/api/assets/ranks")
def asset_ranks() -> Any:
    return cached_json(f"{ASSETS_BASE}/ranks")
