# Daten und Grabber

## Schema (`get_history.py`)

- `SCHEMA_VERSION = 2`. Weicht `meta.schema_version` ab, werden `matches` und
  `processed_files` verworfen und neu aufgebaut.
- `matches`: eine Zeile pro `(match_id, account_id)`, Spalten aus
  `MATCH_COLUMNS` in `.env`, plus `source` (`parquet` oder `history`).
- `processed_files`: `source_key` (PK), `row_count`, `seconds`, `finished_at`,
  `hi` (Manifest-Watermark der Datei).
- `meta`: `schema_version`, `watermark_hi`.
- `players`: aus dem `steam_profiles`-Snapshot, gefiltert auf die Team-Konten.

## Watermark und Dateiauswahl

- `watermark_hi` = höchstes verarbeitetes `hi` aus dem Manifest. Ältere DBs
  leiten ihn aus den `processed_files`-Keys ab.
- `select_files()`:
  1. Nur Dateien der aktuellen `generation`.
  2. `incremental` = `delta`/`residual`-Dateien mit `hi > watermark`,
     sortiert nach `hi`.
  3. `target` = `table.watermark_hi` (oder max `hi`).
  4. Abdeckung prüfen: `incremental` nicht leer, jede Datei beginnt
     (`window[0]`) höchstens bei `covered`, `covered = max(covered, window[1], hi)`.
  5. Ist die Abdeckung vollständig und `covered >= target`: nur `incremental`
     (inkrementell). Sonst `base`-Dateien mit `hi > watermark` plus
     `incremental` (Vollscan).
- `file_window(key)` liest `(start, end)` aus
  `/(\d{8}T\d{6}Z)-(\d{8}T\d{6}Z)-[0-9a-f]+\.vortex$`;
  `parse_ts()` = `calendar.timegm(strptime(..., "%Y%m%dT%H%M%SZ"))`.

## Einfügen und Abgleich

- `insert_matches()`: fügt nur Zeilen ein, deren `(match_id, account_id)` noch
  nicht in `matches` steht; beim ersten Lauf wird die Tabelle direkt angelegt.
- `reconcile_sources()`: löscht `history`-Zeilen, für die es eine
  `parquet`-Zeile mit gleichem `(match_id, account_id)` gibt (Parquet hat mehr
  Spalten).
- Pro Datei läuft alles in einer Transaktion (Daten, `processed_files`,
  `watermark_hi`).

## History-Lücken

- `HISTORY_URL = https://api.deadlock-api.com/v1/players/{account_id}/match-history`
  liefert Matches, die der Parquet-Dump nicht enthält (vor 2024-11).
- Gemappte Spalten (`HISTORY_COLUMNS`): `match_id`, `start_time`, `duration_s`,
  `match_mode`, `game_mode`, `account_id`, `hero_id`, `kills`, `deaths`,
  `assists`, `net_worth`, `last_hits`, `denies`, `abandon_match_time_s`, `won`.
- `won = (match_result == player_team)`.
- Modi werden von Zahlen auf Namen gemappt (`MATCH_MODES`, `GAME_MODES`);
  unbekannte IDs werden zu `Unknown(<id>)`.
- Alle anderen Spalten bleiben `NULL`.

## Konten (`accounts.py`)

`data/accounts.json` ist die Quelle für die Team-Konten. `parse_account_id()`
akzeptiert:
- 32-Bit-Account-ID (z. B. `235303166`)
- SteamID64 (`76561198…` → minus `76561197960265728`)
- `[U:1:235303166]`
- `STEAM_0:0:117651583` (`Z * 2 + Y`)
- Profil-URL `steamcommunity.com/profiles/<id>`

Gültig ist `1 … 2^32-1`. Beim ersten Zugriff wird `data/accounts.json` aus
`ACCOUNT_IDS` in `.env` befüllt (Kommentare wie `# name` werden als Name
übernommen).

## Assets und Cache

- Asset-Proxy (`/api/assets/heroes`, `/api/assets/items`, `/api/assets/ranks`)
  cached Antworten 300 s (`CACHE_TTL`); bei Fehlern wird die letzte Antwort
  zurückgegeben, sonst 502.
- Held-Aliase: `21 → 58`, `83 → 16` (`HERO_ALIASES`, `hero_id_sql()`).
