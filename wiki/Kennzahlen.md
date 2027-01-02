# Kennzahlen

Alle Basiswerte entstehen in SQL in `main.py`. Eine Zeile in `matches` ist ein
Spieler-Match (`match_id` + `account_id`).

## Einzelwerte

| Kennzahl | Formel | Rundung |
|---|---|---|
| Siege | `sum(CASE WHEN won THEN 1 ELSE 0 END)` | – |
| Winrate | `wins * 100.0 / matches` | 1 Stelle |
| KDA (Aggregat) | `(avg(kills) + avg(assists)) / nullif(avg(deaths), 0)` | 2 Stellen |
| KDA (ein Match) | `(kills + assists) / deaths` | 2 Stellen |
| GPM (ein Match) | `net_worth / nullif(duration_s, 0) * 60` | ganzzahlig |
| Ø GPM | `avg(net_worth / nullif(duration_s, 0) * 60)` | ganzzahlig |
| Ø Net Worth | `avg(net_worth)` | ganzzahlig |
| Ø Kills / Deaths / Assists | `avg(kills)` usw. | 1 Stelle |
| Ø Last Hits / Denies | `avg(last_hits)` / `avg(denies)` | ganzzahlig |
| Ø Dauer | `avg(duration_s)` | ganzzahlig |

- `nullif(x, 0)` verhindert Division durch 0; das Ergebnis ist dann `NULL`.
- KDA ist immer ein Verhältnis von Durchschnitten, nie der Mittelwert der
  KDA pro Match.
- GPM wird pro Match berechnet und dann gemittelt (nicht Summe Net Worth /
  Summe Dauer).

## Form (letzte 10)

`form` in `/api/overview`: die letzten 10 Matches eines Kontos, neueste zuerst,
als Liste von `won`-Werten. Das Frontend zeigt daraus bis zu 10 Punkte
(`FormStrip`, `max = 10`).

## Teamwerte

`/api/overview` → `team` und `/api/heroes/{id}` → `team` aggregieren über alle
Zeilen (Spieler-Matches), nicht über eindeutige Matches:

| Kennzahl | Formel |
|---|---|
| `matches` | `count(*)` |
| `wins` | `sum(won)` |
| `winrate` | `round(wins * 100.0 / nullif(matches, 0), 1)` |
| `avg_gpm` | `round(avg(net_worth / nullif(duration_s, 0) * 60))` |
| `avg_duration` | `round(avg(duration_s))` |

## Rang-Badge

Der aktuelle Rang eines Kontos ist die `player_rank_initial_display_rank` des
neuesten Matches mit `player_rank_initial_display_rank > 0`
(`ranked_cte()` in `main.py`). Dekodiert wird im Frontend, siehe
[Rangverlauf](Rangverlauf.md).

## Top-Held

`top_hero_id` in `/api/overview`: der Held mit den meisten Matches pro Konto
(`arg_max(hero_id, count)`).

## Heldenübersicht (`GET /api/heroes`)

Pro Held: `matches`, `wins`, `winrate`, `players` (verschiedene Konten),
`avg_kills`, `avg_deaths`, `avg_assists`, `avg_gpm`, `avg_net_worth`,
`last_match`. Sortierung `matches DESC, hero_id`.
