# Hero-Bewertung

Die Rangliste auf der Heldenseite (`/heroes/:heroId`, Endpunkt
`GET /api/heroes/{hero_id}`) bewertet jeden Spieler mit einem Score von 0 bis
100. Berechnet wird das in `rank_players()` in `main.py`.

## 1. Grundwerte pro Spieler und Held

SQL in `hero_detail()`:

| Kennzahl | Formel |
|---|---|
| `matches` | `count(*)` |
| `wins` | `sum(CASE WHEN won THEN 1 ELSE 0 END)` |
| `winrate` | `round(wins * 100.0 / matches, 1)` |
| `avg_kills`, `avg_deaths`, `avg_assists` | `round(avg(kills), 1)` usw. |
| `kda` | `round((avg(kills) + avg(assists)) / nullif(avg(deaths), 0), 2)` |
| `avg_gpm` | `round(avg(net_worth / nullif(duration_s, 0) * 60))` |
| `avg_net_worth` | `round(avg(net_worth))` |
| `avg_last_hits` | `round(avg(last_hits))` |
| `avg_denies` | `round(avg(denies))` |
| `avg_duration` | `round(avg(duration_s))` |
| `last_match` | `epoch(max(start_time))` |

Wichtig: KDA ist `(Ø Kills + Ø Assists) / Ø Deaths`, nicht der Mittelwert der
KDA pro Match. GPM ist der Mittelwert der GPM pro Match, nicht
Gesamt-Net-Worth / Gesamtzeit.

## 2. Mindestspiele

`MIN_MATCHES = 5`. Spieler mit `matches < 5` sind `qualified = false`:
Sie bekommen `score = null`, `rank = null` und stehen in der Tabelle
„Zu wenige Spiele für eine Bewertung“ unter der Rangliste.

## 3. Winrate-Dämpfung

Vor der Normalisierung wird die Winrate geglättet:

```
adjusted_winrate = round((wins + 2) * 100 / (matches + 4), 1)
```

Das entspricht `SMOOTHING = 4` Pseudo-Spielen, je 2 Siege und 2 Niederlagen
(`SMOOTHING / 2`). Wenige Spiele werden Richtung 50 % gezogen, viele Spiele
kaum. Beispiele:

| Bilanz | echte Winrate | adjusted_winrate |
|---|---|---|
| 1–0 | 100 % | (1+2)/(1+4) = 60,0 % |
| 4–1 | 80 % | (4+2)/(5+4) = 66,7 % |
| 20–10 | 66,7 % | (20+2)/(30+4) = 64,7 % |

## 4. Normalisierung

Für jede Kennzahl werden die Werte der qualifizierten Spieler auf 0–1
skaliert (Min-Max):

```
normiert = (wert - minimum) / (maximum - minimum)
```

- Der beste Spieler einer Kennzahl bekommt 1,0, der schlechteste 0,0.
- Sind `maximum == minimum` oder fehlt der Wert (`NULL`), gibt es 0,5.
- Gibt es für eine Kennzahl gar keinen Wert, bekommen alle 0,5.
- Normalisiert wird nur über die qualifizierten Spieler auf diesem Helden.

## 5. Score

```
score = round(100 * Σ(gewicht * normiert), 1)
```

| Kennzahl | Gewicht | Quelle |
|---|---:|---|
| Winrate | 40 % | `adjusted_winrate` |
| KDA | 20 % | `kda` |
| Ø GPM | 15 % | `avg_gpm` |
| Ø Net Worth | 10 % | `avg_net_worth` |
| Ø Last Hits | 10 % | `avg_last_hits` |
| Ø Denies | 5 % | `avg_denies` |

Die Gewichte summieren sich auf 1,0; der Score liegt damit zwischen 0 und 100.

## 6. Rang und Sortierung

- Qualifizierte Spieler werden nach `(score, matches)` absteigend sortiert und
  erhalten `rank = 1, 2, 3, …`.
- Nicht qualifizierte Spieler stehen immer dahinter, sortiert nach `matches`.
- Der Score ist **relativ zur Gruppe**: Auf einem Helden mit nur einem
  qualifizierten Spieler sind alle Kennzahlen `maximum == minimum`, also
  0,5 → Score 50,0. Mit zwei Spielern bekommt der bessere je Kennzahl 1,0 und
  der schlechtere 0,0 (außer bei Gleichstand).

## 7. Beispiel

Drei Spieler auf einem Helden (alle qualifiziert):

| Spieler | Spiele | Siege | Winrate | adj. Winrate | KDA | GPM | Net Worth | LH | Denies |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 10 | 7 | 70,0 % | 64,3 % | 3,00 | 600 | 20000 | 150 | 10 |
| B | 12 | 6 | 50,0 % | 50,0 % | 4,00 | 700 | 25000 | 200 | 20 |
| C | 8 | 2 | 25,0 % | 33,3 % | 2,00 | 500 | 15000 | 100 | 5 |

Normalisierung (A / B / C):
- adj. Winrate: 1,0 / 0,54 / 0,0
- KDA: 0,5 / 1,0 / 0,0
- GPM: 0,5 / 1,0 / 0,0
- Net Worth: 0,5 / 1,0 / 0,0
- Last Hits: 0,5 / 1,0 / 0,0
- Denies: 0,33 / 1,0 / 0,0

Score:
- A = 100 × (0,4·1,0 + 0,2·0,5 + 0,15·0,5 + 0,1·0,5 + 0,1·0,5 + 0,05·0,33) = 100 × 0,6917 ≈ 69,2
- B = 100 × (0,4·0,54 + 0,2·1,0 + 0,15·1,0 + 0,1·1,0 + 0,1·1,0 + 0,05·1,0) = 100 × 0,8155 ≈ 81,5
- C = 0,0

Rang: 1. B (81,5), 2. A (69,2), 3. C (0,0).
