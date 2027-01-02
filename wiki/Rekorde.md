# Rekorde (`GET /api/records`)

Jede Kategorie liefert die Top 5. Sortierung: `value DESC`, dann
`start_time DESC`.

## Einzelleistungen (pro Spieler-Match)

| Kategorie | Wert |
|---|---|
| Meiste Kills | `kills` |
| Meiste Deaths | `deaths` |
| Meiste Assists | `assists` |
| Höchstes Net Worth | `net_worth` |
| Höchstes GPM | `round(net_worth / nullif(duration_s, 0) * 60)` |
| Meiste Last Hits | `last_hits` |
| Meiste Denies | `denies` |
| Beste KDA | `round((kills + assists) / greatest(deaths, 1), 2)`, nur mit `kills + assists >= 5` |

## Serien

Pro Konto, Matches sortiert nach `(start_time, match_id)`:
- Längste Siegesserie: längste Folge von `won = true`.
- Längste Niederlagenserie: längste Folge von `won = false`.
- `value` = Länge der Serie; `match_id`, `hero_id`, `start_time` = das Match,
  in dem die Serie ihren Höchststand erreicht (bei gleicher Länge gewinnt die
  frühere Serie).
- Sortierung: `value DESC`, `start_time DESC`.

## Zählungen

| Kategorie | Wert |
|---|---|
| Meiste MVPs | `count(*)` mit `mvp_rank = 1` |
| Meiste Abbrüche | `count(*)` mit `abandon_match_time_s > 0` |
| Meiste verschiedene Helden | `count(DISTINCT hero_id)` (mit Alias-Faltung) |

Bei MVPs und Abbrüchen zeigt das Match-Feld das neueste Match
(`arg_max(..., start_time)`).

## Match-Extreme

Pro `match_id`: `value = max(duration_s)` (nur `duration_s > 0`),
`start_time = epoch(min(start_time))`.
- Längstes Match: `value DESC`
- Kürzestes Match: `value ASC`
