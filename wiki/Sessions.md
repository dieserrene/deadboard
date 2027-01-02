# Sessions (`GET /api/sessions`)

Parameter: `gap` (Sekunden, Standard 10800 = 3 h, 600–86400), `limit`
(Standard 100).

## Session-Bildung

```
unique_matches: pro match_id min(start_time), max(duration_s)
new_session = 1, wenn epoch(start_time) - lag(epoch(start_time)) > gap
              (über start_time, match_id), sonst 0
session_id  = sum(new_session) über (start_time, match_id)
```

Das erste Match hat kein `lag` und landet in Session 0. Eine Session ist also
eine Kette von Matches, deren Abstand jeweils höchstens `gap` beträgt.

## Werte pro Session

| Feld | Formel |
|---|---|
| `start_time` | `min(start_time)` |
| `end_time` | `max(start_time + duration_s)` |
| `span_s` | `end_time - start_time` |
| `matches` | Anzahl eindeutiger `match_id` |
| `player_matches` | Anzahl Zeilen (Spieler-Matches) |
| `wins` | Zeilen mit `won = true` |
| `winrate` | `round(wins * 100.0 / player_matches, 1)` |
| `players` | Anzahl verschiedener Konten |
| `total_duration` | Summe der `duration_s` der eindeutigen Matches |
| `avg_duration` | `round(total_duration / matches)` |
| `player_stats` | pro Konto `matches`, `wins`, `winrate = round(wins * 100.0 / matches, 1)` |

## Muster

Pro Session und Konto, Matches nach `(start_time, match_id)`:

| Schlüssel | Bedingung |
|---|---|
| `session_start` | erstes Match des Kontos in der Session |
| `after_win` | vorheriges Match gewonnen |
| `after_loss` | vorheriges Match verloren |
| `after_two_losses` | die zwei vorherigen Matches verloren (zusätzlich zu `after_loss`) |

`winrate = round(wins * 100.0 / matches, 1)` je Schlüssel. `after_two_losses`
ist eine Teilmenge von `after_loss`.

## Tageszeit und Wochentag

Pro Spieler-Match in lokaler Zeit `Europe/Berlin`:
- `by_hour`: Stunde 0–23
- `by_weekday`: Wochentag 0 = Montag … 6 = Sonntag (Python `weekday()`)

Je Bucket `matches`, `wins`, `winrate = round(wins * 100.0 / matches, 1)`.

## Zusammenfassung

| Feld | Formel |
|---|---|
| `sessions` | Anzahl Sessions |
| `matches` | Summe eindeutiger Matches |
| `player_matches` | Summe Spieler-Matches |
| `wins` | Summe Siege |
| `winrate` | `round(wins * 100.0 / player_matches, 1)` |
| `total_duration` | Summe `total_duration` |
| `avg_matches` | `round(matches / sessions, 1)` |
| `avg_span` | `round(Summe span_s / sessions)` |
| `longest_session` | Session mit größtem `span_s` |
| `best_session` | beste Winrate unter Sessions mit `matches >= 3` (dann mehr Matches) |

## Frontend (`Sessions.jsx`)

- Pausen-Auswahl: 2 h, 3 h, 4 h, 6 h.
- `fmtSpan`: ab 1 h „X h Y min“, sonst „Y min“.
- Session-Tabelle mit aufklappbaren Details (Spieler, Match-IDs).
