# Anzeige und Formatierung

## Zahlen und Datum (`frontend/src/lib/format.js`)

| Funktion | Verhalten |
|---|---|
| `fmtInt` | `Math.round`, `de-DE` (Tausenderpunkt) |
| `fmtDecimal(v, n)` | feste `n` Nachkommastellen, `de-DE` (Komma) |
| `fmtPct(v)` | `fmtDecimal(v, 1)` + ` %` |
| `fmtDuration(s)` | `m:ss` (gerundet) |
| `fmtDate(epoch)` | `dd.mm.yyyy` |
| `fmtDateTime(epoch)` | `dd.mm.yyyy, hh:mm` |
| `fmtRelative(epoch)` | < 1 h „gerade eben“, < 1 Tag „vor N h“, < 30 Tage „vor N T“, < 365 Tage „vor N Mon.“, sonst „vor N J.“ |
| `fmtSpan(s)` (Sessions) | ab 1 h „X h Y min“, sonst „Y min“ |

Epoch-Werte sind Sekunden; das Frontend multipliziert mit 1000 für `Date`.

## Winrate-Balken (`WinrateBar.jsx`)

- Wert wird auf 0–100 begrenzt (`Math.max(0, Math.min(100, value))`).
- Füllbreite = Wert in Prozent; ab 50 % grün, darunter rot.
- `null`/`undefined` → „—“.

## Form (`FormStrip.jsx`)

Zeigt bis zu `max = 10` Ergebnisse der Liste (neueste zuerst) als Punkte:
Sieg oder Niederlage.

## Vergleich (`Compare.jsx`)

Radar: jeder Wert wird auf 0–100 skaliert:

```
wert_normiert = min(100, wert / max * 100)
```

| Kennzahl | `max` |
|---|---:|
| Winrate | 100 |
| KDA | 6 |
| GPM | 2000 |
| Net Worth | 70000 |
| Last Hits | 350 |
| Assists | 25 |

Tabelle: der bessere Wert wird hervorgehoben; nur `avg_deaths` ist „lower is
better“.

## Rang-Badge (`RankBadge.jsx`, `ranks.js`)

Siehe [Rangverlauf](Rangverlauf.md): `tier = floor(badge / 10)`,
`subrank = badge % 10`, gültig für `tier <= 11` und `subrank` 1–6.

## Sortierungen im Frontend

- Übersicht: Klick auf Spalte sortiert auf-/absteigend; `null` zählt als
  `-Infinity` (landet bei absteigender Sortierung am Ende).
- Items: sortierbar nach allen Spalten, `NULL` zuletzt.
- Helden: nach Matches, Winrate, Spieler oder Name; nicht gespielte Helden
  zählen als `-1`.
