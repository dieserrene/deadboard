# Team und Spieler

## Übersicht (`GET /api/overview`)

Pro Konto: `matches`, `wins`, `winrate`, `avg_kills`, `avg_deaths`,
`avg_assists`, `kda`, `avg_net_worth`, `avg_gpm`, `avg_last_hits`,
`avg_denies`, `avg_duration`, `last_match`, `rank_badge`, `form` (letzte 10),
`top_hero_id`. Sortierung im Backend: `winrate DESC NULLS LAST, matches DESC`;
das Frontend sortiert um.

## Spielerprofil (`GET /api/players/{account_id}`)

- `player`: dieselben Aggregate wie oben plus `avg_level`, `first_match`,
  `last_match`, `rank_badge` (neuestes Ranked-Match), `rank_updated`.
- `heroes`: pro Held `matches`, `wins`, `winrate`, `avg_kills/deaths/assists`,
  `avg_gpm`; sortiert nach `matches DESC`.
- `matches`: letzte 10 Matches.
- `builds`: letzte 3 Matches mit Items (siehe [Items](Items.md)).

## Winrate-Verlauf (`GET /api/players/{account_id}/trend`)

Pro Match, sortiert nach `(start_time, match_id)`:

```
winrate  = round(avg(CASE WHEN won THEN 100.0 ELSE 0 END)
                 OVER (ORDER BY start_time, match_id
                       ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 1)
form20   = round(avg(CASE WHEN won THEN 100.0 ELSE 0 END)
                 OVER (ORDER BY start_time, match_id
                       ROWS BETWEEN 19 PRECEDING AND CURRENT ROW), 1)
```

`winrate` ist die kumulative Winrate bis zu diesem Match, `form20` die
rollende Winrate der letzten 20 Matches (aktuelles Match eingeschlossen).

## Team-Verlauf (`GET /api/trend`)

Pro Kalendermonat (`strftime(start_time, '%Y-%m')`): `matches`, `wins`,
`winrate = round(wins * 100.0 / matches, 1)`, `month_epoch`.

## Partner (`GET /api/players/{account_id}/partners`)

Für jedes andere Konto, das im selben Match wie der Spieler war:

| Feld | Formel |
|---|---|
| `matches` | gemeinsame Matches |
| `together` | gleiches Ergebnis (`won` gleich) → gleiches Team |
| `wins_together` | gleiches Ergebnis und Sieg |
| `opponents` | unterschiedliches Ergebnis |
| `winrate_together` | `round(wins_together * 100.0 / together, 1)` |
| `matches_without` | `my_matches - matches` |
| `winrate_without` | `round((my_wins - my_wins_with) * 100.0 / matches_without, 1)` |

Nur Partner mit `together > 0`; sortiert nach `together DESC`,
`winrate_together DESC`.

## Duos (`GET /api/parties`)

Paare `a_id < b_id` aus gemeinsamen Matches:

| Feld | Formel |
|---|---|
| `matches` | gemeinsame Matches |
| `together` | gleiches Ergebnis |
| `wins` | gleiches Ergebnis und Sieg |
| `opponents` | unterschiedliches Ergebnis |
| `winrate` | `round(wins * 100.0 / nullif(together, 0), 1)` |

Nur Paare mit `together > 0`; sortiert nach `together DESC`, `winrate DESC`.

Frontend (`Parties.jsx`):
- `MIN_GAMES = 20`.
- Sortierung „Beste Winrate zusammen“: Haupttabelle nur Paare mit
  `together >= 20`; Paare mit weniger als 20 Spielen stehen darunter im Panel
  „Unter 20 Spielen“, sortiert nach `together DESC`, dann `winrate DESC`.
- Die anderen Sortierungen zeigen alle Paare in einer Tabelle.
- Karte „Beste Winrate“: bestes Paar mit `together >= 20`.
- Karte „Meistgespielt“: Paar mit den meisten gemeinsamen Spielen.

Hinweis: History-Zeilen haben kein `team`; „gleiches Team“ wird deshalb aus
gleichem `won` abgeleitet.
