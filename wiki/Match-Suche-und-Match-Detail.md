# Match-Suche und Match-Detail

## Suche (`GET /api/matches`)

Filter (alle optional, UND-verknüpft):
- `account_id`, `hero_id` (mit Alias-Faltung), `match_mode`, `game_mode`,
  `won` (bool), `party`
- `from` / `to`: `epoch(start_time) >= from` bzw. `<= to` (inklusive)
- `min_duration` / `max_duration`: `duration_s`
- `match_id`: exakte ID
- `q`: `CAST(match_id AS VARCHAR) LIKE '%q%'` ODER `personaname ILIKE '%q%'`

`total` = Anzahl eindeutiger `match_id` nach Filtern. Rückgabe: pro Match
`match_id`, `start_time`, `duration_s`, `match_mode`, `game_mode`,
`winning_team`, `average_badge`, `ranked_type` und `players` (alle Team-Konten
im Match mit Held, Team, `won`, K/D/A, Net Worth, LH/D, `mvp_rank`, `party`).
Sortierung `start_time DESC, match_id DESC`; `limit` 1–200 (Standard 50),
`offset`.

Frontend (`Matches.jsx`):
- `limit = 25`, Pagination über `offset`.
- Eingaben werden 300 ms nach der letzten Änderung angewendet.
- Datumsfilter: `from` = lokales 00:00:00, `to` = lokales 23:59:59, jeweils
  als Epoch-Sekunden.

## Match-Detail (`GET /api/matches/{match_id}`)

- `side` pro Spieler: `team`, falls vorhanden; sonst aus `won` und
  `winning_team` abgeleitet (History-Zeilen haben kein `team`).
- Pro Spieler:
  - `gpm = round(net_worth / duration_s * 60)`
  - `kda = round((kills + assists) / deaths, 2)`, `NULL` bei 0 Deaths
  - `items`: nur Shop-Items, mit `game_time_s`, `sold_time_s`, `flags`
- Team-Summen: `players`, `kills`, `deaths`, `assists`, `net_worth`,
  `last_hits`, `denies` summiert; `avg_gpm = round(Summe GPM / Anzahl Spieler
  mit GPM)`.
- `match`: Meta inkl. `average_badge`, `average_badge_team0/1`,
  `ranked_type`, `rank_interval`.

Frontend:
- Teamvergleich: `deaths` ist „lower is better“, alle anderen Werte höher ist
  besser.
- MVP-Badge: `mvp_rank = 1` → „MVP“, sonst „MVP #n“.
- „Verlassen“-Badge bei `abandon_match_time_s > 0`.
