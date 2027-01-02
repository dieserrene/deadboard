# todo

## Erledigt

- [x] Grabber auf v2-Manifest und Vortex-Dateien umgestellt
- [x] Match-History aus der API als Lückenfüller
- [x] `uv run dev` startet Backend und Frontend zusammen
- [x] CI für Lint und Frontend-Build (`.github/workflows/ci.yml`)
- [x] Refresh-Button in der Seitenleiste
- [x] Match-Detail mit Team-Summen, Vergleich und Items
- [x] Duo-Statistik (`/api/parties`, `/api/players/{id}/partners`)
- [x] Verlauf über die Zeit (`/api/trend`, `/api/players/{id}/trend`)
- [x] Einstellungsseite mit Programm-Infos und „Neue Matches laden" (`POST /api/refresh`)
- [x] Inkrementeller Grabber über Watermark statt Generation (kein Vollscan bei g3 → g4)
- [x] Abbrechen-Knopf für den laufenden Grabber (`POST /api/refresh/cancel`)
- [x] Rangverlauf (`/api/ranks`, `/api/players/{id}/rank-history`, `/ranks`)
- [x] Rekorde (`/api/records`, `/records`)
- [x] Match-Suche mit Filtern (`/api/matches`, `/api/matches/filters`, `/matches`)
- [x] Itemanalyse (`/api/items`, `/items`)
- [x] Session-Analyse (`/api/sessions`, `/sessions`)
- [x] Dump-Spaltenübersicht (`docs/dump-columns.md`)
- [x] Team-Konten in `data/accounts.json` mit Hinzufügen-Feld in den Einstellungen

## Offen

- [ ] `get_history.py` periodisch laufen lassen (launchd/cron oder `--watch`)
- [ ] Zusätzliche Rangspalten (`player_rank_initial_flat_progress`,
      `player_rank_desired_progress_change`) in `MATCH_COLUMNS` aufnehmen und
      `SCHEMA_VERSION` erhöhen (erfordert Neuaufbau der DB)
- [ ] Tests für Grabber-Logik (`history_row`, `mode_name`, `read_files`) und
      `rank_players`; `pytest` als Dev-Abhängigkeit
- [ ] Grabber-Einstellungen aus dem Import-Zeitpunkt lösen (`load_config()`),
      damit `get_history.py` testbar ist
- [ ] Retry/Backoff für `fetch_history()` und pro Account weiterlaufen statt
      abzubrechen
- [ ] Schwere Aggregationen (`/api/overview`, `/api/heroes`) kurz cachen
- [ ] `frontend/README.md` durch eine echte Frontend-Doku ersetzen
- [ ] Dockerfile / Compose für Self-Hosting
