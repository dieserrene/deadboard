# Rangverlauf

## Rang-Badge dekodieren (`frontend/src/lib/ranks.js`)

```
tier    = floor(badge / 10)
subrank = badge % 10
```

Gültig ist `tier <= 11` und `subrank` 1–6 (römisch I–VI). Der Name kommt aus
`/api/assets/ranks` (`tier`-Eintrag), z. B. „Eternus III“. Ungültig oder 0 →
„Unranked“.

## Rang-Historie (`_rank_history()` in `main.py`)

Basis sind Matches mit `player_rank_final_flat_progress IS NOT NULL` oder
`player_rank_initial_display_rank > 0`.

Pro Match:
- `badge` = `player_rank_initial_display_rank`
- `flat_progress` = `player_rank_final_flat_progress` (Leiterposition nach dem Match)
- `initial_progress` = `player_rank_initial_flat_progress`
- `prev_progress` = `lag(player_rank_final_flat_progress)` über
  `(account_id, rank_interval)`, sortiert nach `(start_time, match_id)`

Delta:

```
delta = final - initial            wenn initial_progress vorhanden
      = final - prev_progress      sonst, wenn ein vorheriges Match existiert
      = NULL                       sonst
```

Beide Werte werden vor der Subtraktion nach `BIGINT` gecastet (die Spalten sind
`UINT32`, sonst Überlauf bei negativem Delta).

## Endpunkte

- `GET /api/players/{account_id}/rank-history` → `points` (alle Ranked-Matches).
- `GET /api/ranks` → pro Konto:
  - `rank_badge`: letztes Badge ungleich 0 in der Historie
  - `flat_progress`: Fortschritt des letzten Punkts
  - `ranked_matches`: Anzahl Punkte
  - `last_ranked`: `start_time` des letzten Punkts
  - `history`: alle Punkte
  - Sortierung: `flat_progress` absteigend (`NULL` zuletzt), dann
    `ranked_matches` absteigend.

## Anzeige

- `RankChart` zeichnet `flat_progress` über die Zeit, eine Linie pro Spieler.
- Tooltip: Datum, Spieler, Ergebnis, Rang-Label, Fortschritt, Delta.
- Spielerseite: Tabelle der letzten 10 Ranked-Matches (Datum, Ergebnis, Rang,
  Fortschritt, Delta); Delta positiv grün, negativ rot.
