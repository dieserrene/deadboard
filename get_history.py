import datetime
import os
import re
import sys
import threading
import time
from pathlib import Path

import duckdb
import requests
from dotenv import load_dotenv

BASE_DIR = Path(__file__).parent
load_dotenv(BASE_DIR / ".env")


def require(name: str) -> str:
    """Return a required setting from the environment or exit with an error."""
    value = os.getenv(name)
    if not value:
        sys.exit(f"Missing setting '{name}' in .env")
    return value


# A column is a plain identifier, optionally qualified by a struct field.
COLUMN_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?")


# Settings are read from the process environment first, so their names must not
# collide with shell variables. `COLUMNS` and `LINES` are set by bash to the
# terminal size, which would silently replace the value from .env.
def require_columns(name: str) -> list[str]:
    """Return the configured match columns, rejecting anything that is not a name."""
    columns = [c.strip() for c in require(name).split(",") if c.strip()]
    invalid = [c for c in columns if not COLUMN_NAME.fullmatch(c)]
    if invalid:
        sys.exit(
            f"Setting '{name}' contains invalid column names: {', '.join(invalid)}. "
            "Expected names like 'kills' or 'items.item_id'."
        )
    return columns


ACCOUNT_IDS = [
    int(line.split("#", 1)[0].strip())
    for line in require("ACCOUNT_IDS").replace(",", "\n").splitlines()
    if line.split("#", 1)[0].strip()
]
DB_PATH = BASE_DIR / os.getenv("DB_PATH", "data/history.duckdb")
MANIFEST_URL = os.getenv(
    "MANIFEST_URL", "https://data.deadlock-api.com/v2/manifest.json"
)
REQUEST_TIMEOUT = int(os.getenv("REQUEST_TIMEOUT", "60"))


def quote_column(name: str) -> str:
    """DuckDB exposes nested struct fields as flat names that must be quoted."""
    return f'"{name}"' if "." in name else name


COLUMNS = ", ".join(quote_column(c) for c in require_columns("MATCH_COLUMNS"))

# Bump when COLUMNS changes: the matches table is rebuilt from scratch on mismatch
SCHEMA_VERSION = 2
PROFILE_COLUMNS = (
    "account_id, personaname, avatar, avatarmedium, avatarfull, profileurl, countrycode"
)

HISTORY_URL = "https://api.deadlock-api.com/v1/players/{account_id}/match-history"

# The parquet dump only holds a fraction of the matches played before 2024-11.
# The match history has the rest, but with fewer columns: everything missing
# stays NULL and `won` is derived from the winning team.
HISTORY_COLUMNS = {
    "match_id": "BIGINT",
    "start_time": "TIMESTAMP WITH TIME ZONE",
    "duration_s": "UINTEGER",
    "match_mode": "VARCHAR",
    "game_mode": "VARCHAR",
    "account_id": "UINTEGER",
    "hero_id": "UTINYINT",
    "kills": "UINTEGER",
    "deaths": "UINTEGER",
    "assists": "UINTEGER",
    "net_worth": "UINTEGER",
    "last_hits": "UINTEGER",
    "denies": "UINTEGER",
    "abandon_match_time_s": "UINTEGER",
    "won": "BOOLEAN",
}
HISTORY_SCHEMA = ", ".join(f"{name} {kind}" for name, kind in HISTORY_COLUMNS.items())
HISTORY_PLACEHOLDERS = ", ".join("?" * len(HISTORY_COLUMNS))

# The dump stores the modes as names, the history as numbers
MATCH_MODES = {
    0: "Invalid",
    1: "Unranked",
    2: "PrivateLobby",
    3: "CoopBot",
    4: "Ranked",
    5: "ServerTest",
    6: "Tutorial",
    7: "HeroLabs",
    8: "NewPlayerPlacement",
}
GAME_MODES = {
    0: "Invalid",
    1: "Normal",
    2: "OneVsOneTest",
    3: "Sandbox",
    4: "StreetBrawl",
    5: "ExploreNYC",
    6: "Internal",
    7: "Internal02",
}


def fmt(seconds: float) -> str:
    """Format seconds as mm:ss or h:mm:ss."""
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m:02d}:{s:02d}"


def scalar(con: duckdb.DuckDBPyConnection, sql: str) -> int:
    """Run a query that returns a single integer value."""
    row = con.execute(sql).fetchone()
    assert row is not None
    return int(row[0])


def table_exists(con: duckdb.DuckDBPyConnection, name: str) -> bool:
    """Whether a table of that name exists in the database."""
    row = con.execute(
        "SELECT count(*) FROM information_schema.tables WHERE table_name = ?", [name]
    ).fetchone()
    return bool(row and row[0])


def ensure_schema(con: duckdb.DuckDBPyConnection) -> None:
    """Create the bookkeeping tables and migrate `matches` to the current schema."""
    con.execute("CREATE TABLE IF NOT EXISTS meta (key VARCHAR PRIMARY KEY, value VARCHAR)")
    row = con.execute("SELECT value FROM meta WHERE key = 'schema_version'").fetchone()
    current = int(row[0]) if row else 1
    if current != SCHEMA_VERSION:
        print(f"Schema {current} -> {SCHEMA_VERSION}: rebuilding matches from scratch.")
        con.execute("DROP TABLE IF EXISTS matches")
        con.execute("DROP TABLE IF EXISTS processed_files")
        con.execute(
            "INSERT OR REPLACE INTO meta VALUES ('schema_version', ?)", [str(SCHEMA_VERSION)]
        )
    # Registry of finished files (also records files with zero matches)
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS processed_files (
            source_key VARCHAR PRIMARY KEY,
            row_count BIGINT,
            seconds DOUBLE,
            finished_at TIMESTAMP DEFAULT current_timestamp
        )
        """
    )
    # `source` arrived after the first release: migrate instead of rebuilding
    if table_exists(con, "matches"):
        con.execute(
            "ALTER TABLE matches ADD COLUMN IF NOT EXISTS source VARCHAR DEFAULT 'parquet'"
        )


def read_files(paths: list[str]) -> str:
    """DuckDB table function matching the manifest's file format."""
    if all(p.endswith(".vortex") for p in paths):
        return f"read_vortex({paths})"
    if all(p.endswith(".parquet") for p in paths):
        return f"read_parquet({paths})"
    raise ValueError(f"Unsupported file format in manifest: {paths}")


def sync_profiles(
    con: duckdb.DuckDBPyConnection, manifest: dict, base: str, ids: str
) -> int:
    """Refresh the players table from the steam_profiles snapshot."""
    table = manifest["tables"]["steam_profiles"]
    gen = table.get("generation", 0)
    keys = sorted(f["key"] for f in table["files"] if f.get("generation", 0) == gen)
    if not keys:
        return 0
    sources = [f"{base}/{k}" for k in keys]
    con.execute(
        f"""
        CREATE OR REPLACE TABLE players AS
        SELECT {PROFILE_COLUMNS}
        FROM {read_files(sources)}
        WHERE account_id IN ({ids})
        """
    )
    return scalar(con, "SELECT count(*) FROM players")


def insert_matches(con: duckdb.DuckDBPyConnection, query: str, source: str) -> int:
    """Add the rows of `query` that `matches` is missing; return how many.

    Base, delta and residual files overlap, so the same (match_id, account_id)
    can appear in several files. Rows already stored are skipped; which source
    wins for a match is decided once by `reconcile_sources`.
    """
    if not table_exists(con, "matches"):
        con.execute(
            f"CREATE TABLE matches AS SELECT *, ? AS source FROM ({query})", [source]
        )
        return scalar(con, "SELECT count(*) FROM matches")
    inserted = con.execute(
        f"""
        INSERT INTO matches BY NAME
        SELECT *, ? AS source FROM ({query}) AS src
        WHERE NOT EXISTS (
            SELECT 1 FROM matches m
            WHERE m.match_id = src.match_id AND m.account_id = src.account_id
        )
        RETURNING 1
        """,
        [source],
    ).fetchall()
    return len(inserted)


def reconcile_sources(con: duckdb.DuckDBPyConnection) -> int:
    """Drop history rows that a parquet row covers; return how many.

    History rows carry fewer columns, so the parquet version of a match is the
    better one and replaces it.
    """
    removed = con.execute(
        """
        DELETE FROM matches WHERE source = 'history' AND EXISTS (
            SELECT 1 FROM matches p
            WHERE p.match_id = matches.match_id
              AND p.account_id = matches.account_id
              AND p.source = 'parquet'
        )
        RETURNING 1
        """
    ).fetchall()
    return len(removed)


def fetch_history(account_id: int) -> list[dict]:
    """Return the stored match history of one account."""
    response = requests.get(
        HISTORY_URL.format(account_id=account_id), timeout=REQUEST_TIMEOUT
    )
    response.raise_for_status()
    return response.json()


def mode_name(modes: dict[int, str], value: int) -> str:
    """Name of a game mode; an unknown id keeps its number instead of a wrong name."""
    return modes.get(value, f"Unknown({value})")


def history_row(entry: dict) -> tuple:
    """Map one match-history entry onto the columns of `matches`."""
    values = {
        "match_id": entry["match_id"],
        "start_time": datetime.datetime.fromtimestamp(entry["start_time"], datetime.UTC),
        "duration_s": entry["match_duration_s"],
        "match_mode": mode_name(MATCH_MODES, entry["match_mode"]),
        "game_mode": mode_name(GAME_MODES, entry["game_mode"]),
        "account_id": entry["account_id"],
        "hero_id": entry["hero_id"],
        "kills": entry["player_kills"],
        "deaths": entry["player_deaths"],
        "assists": entry["player_assists"],
        "net_worth": entry["net_worth"],
        "last_hits": entry["last_hits"],
        "denies": entry["denies"],
        "abandon_match_time_s": entry["abandoned_time_s"],
        "won": entry["match_result"] == entry["player_team"],
    }
    return tuple(values[name] for name in HISTORY_COLUMNS)


def sync_history(con: duckdb.DuckDBPyConnection, account_ids: list[int]) -> int:
    """Fill in the matches the parquet dump never contained; return how many."""
    added = 0
    for account_id in account_ids:
        entries = fetch_history(account_id)
        con.execute(f"CREATE OR REPLACE TEMP TABLE history_batch ({HISTORY_SCHEMA})")
        con.executemany(
            f"INSERT INTO history_batch VALUES ({HISTORY_PLACEHOLDERS})",
            [history_row(entry) for entry in entries],
        )
        added += insert_matches(con, "SELECT * FROM history_batch", source="history")
    return added


class Spinner:
    """Shows the live elapsed time while a blocking query is running."""

    def __init__(self, prefix: str):
        self.prefix = prefix
        self.start = time.time()
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def _run(self) -> None:
        frames = "|/-\\"
        i = 0
        while not self._stop.is_set():
            sys.stdout.write(
                f"\r{self.prefix} {frames[i % 4]} {fmt(time.time() - self.start)}   "
            )
            sys.stdout.flush()
            i += 1
            time.sleep(0.2)

    def __enter__(self):
        self._thread.start()
        return self

    def __exit__(self, *exc):
        self._stop.set()
        self._thread.join()
        # Clear the spinner line
        sys.stdout.write("\r" + " " * 100 + "\r")
        sys.stdout.flush()


def main() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    # Fetch the manifest and collect the current-generation match_player files
    manifest = requests.get(MANIFEST_URL, timeout=REQUEST_TIMEOUT).json()
    base = manifest["public_url"].rstrip("/")
    table = manifest["tables"]["match_player"]
    gen = table.get("generation", 0)
    keys = sorted(f["key"] for f in table["files"] if f.get("generation", 0) == gen)
    ids = ", ".join(str(a) for a in ACCOUNT_IDS)

    con = duckdb.connect(str(DB_PATH))
    con.execute("INSTALL httpfs; LOAD httpfs; INSTALL vortex; LOAD vortex;")
    ensure_schema(con)

    profiles = sync_profiles(con, manifest, base, ids)

    done = {
        r[0] for r in con.execute("SELECT source_key FROM processed_files").fetchall()
    }
    todo = [k for k in keys if k not in done]

    print(f"Database: {DB_PATH}")
    print(f"Account IDs: {ACCOUNT_IDS}")
    print(f"Profiles synced: {profiles}")
    print(f"Files total: {len(keys)} | already done: {len(done)} | remaining: {len(todo)}\n")

    total_rows = scalar(con, "SELECT count(*) FROM matches") if table_exists(con, "matches") else 0
    t0 = time.time()
    durations: list[float] = []

    try:
        for i, key in enumerate(todo, 1):
            short = key.split("match_player/")[-1]
            # Rough ETA based on the average duration so far
            eta = (
                f" | ETA ~{fmt(sum(durations) / len(durations) * (len(todo) - i + 1))}"
                if durations
                else ""
            )
            prefix = f"[{i}/{len(todo)}] {short} | Hits: {total_rows}{eta} |"
            query = f"""
                SELECT {COLUMNS}
                FROM {read_files([f'{base}/{key}'])}
                WHERE account_id IN ({ids})
            """
            start = time.time()
            with Spinner(prefix):
                # One transaction per file: data and registry entry stay consistent
                con.execute("BEGIN")
                n = insert_matches(con, query, source="parquet")
                con.execute(
                    "INSERT INTO processed_files (source_key, row_count, seconds) VALUES (?, ?, ?)",
                    [key, n, time.time() - start],
                )
                con.execute("COMMIT")
            took = time.time() - start
            durations.append(took)
            total_rows += n
            print(
                f"[{i}/{len(todo)}] OK  {short}  +{n} rows  ({fmt(took)})  total: {total_rows}"
            )

        history_added = sync_history(con, ACCOUNT_IDS)
        replaced = reconcile_sources(con)
    except KeyboardInterrupt:
        try:
            con.execute("ROLLBACK")
        except duckdb.Error:
            pass
        print("\nAborted. The next run resumes with the unfinished file.")
        sys.exit(130)

    total_rows = scalar(con, "SELECT count(*) FROM matches")
    print(f"\nDone in {fmt(time.time() - t0)}. Rows in 'matches': {total_rows}")
    print(f"Filled in from the match history: +{history_added}")
    print(f"Replaced by parquet rows: {replaced}")
    con.close()


if __name__ == "__main__":
    main()
