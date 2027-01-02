# Items

## Itemanalyse (`GET /api/items`)

Die Item-Arrays (`items.item_id`, `items.game_time_s`, `items.sold_time_s`,
`items.flags`) werden per `unnest` parallel expandiert. Danach:

1. Filter: `item_id` nicht `NULL` und nicht 0; ist die Shop-Item-Liste
   verfügbar (`type == "upgrade"` aus `/api/assets/items`), bleiben nur
   Shop-Items übrig.
2. Pro `(item_id, match_id, account_id)`:
   - `first_time = min(game_time_s)` (erster Kauf im Match)
   - `sold = sum(sold_time_s > 0)`
   - `kept = sum(sold_time_s = 0 AND flags = 0)` (am Ende noch im Inventar,
     weder verkauft noch in ein Upgrade eingegangen)
   - `purchases = count(*)`
3. Pro Item:

| Feld | Formel |
|---|---|
| `matches` | Anzahl Spieler-Matches mit dem Item |
| `wins` | davon gewonnen |
| `winrate` | `round(wins * 100.0 / matches, 1)` |
| `avg_time_s` | `round(avg(first_time))` |
| `median_time_s` | `round(median(first_time))` |
| `purchases` | `sum(purchases)` |
| `kept` | `sum(kept)` |
| `sold` | `sum(sold)` |
| `players` | `count(DISTINCT account_id)` |

Filter: `account_id`, `hero_id`, `match_mode`, `from`/`to` (Epoch, inklusiv),
`min_matches` (`HAVING matches >= min_matches`), `limit`. Sortierung
`matches DESC, item_id`. `total_purchases` = Summe der `purchases` der
zurückgegebenen Items.

## Frontend (`Items.jsx`)

- „Top Items nach Matches“: die 12 Items mit den meisten `matches`.
- „Top Items nach Winrate“: Items mit `matches >= max(min_matches, 10)`,
  sortiert nach `winrate DESC`, dann `matches DESC`, Top 12.
- Karte „Beste Winrate“ = erstes Item dieser Liste.
- Tabelle sortierbar nach jeder Spalte (`NULL` zuletzt).

## Builds (`GET /api/players/{account_id}/builds`)

Letzte `limit` Matches (Standard 10, im Profil 3). Ein Item zählt, wenn
`items.sold_time_s` leer/0 ist und es ein Shop-Item ist (sonst alle Items).
