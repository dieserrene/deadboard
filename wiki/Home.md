# Deadlock Team Dashboard – Formel-Wiki

Dieses Wiki beschreibt jede Berechnung im Projekt: welche Kennzahl wo entsteht,
mit welcher Formel sie berechnet wird und wie gerundet wird. Es liegt bewusst
als Markdown im Repo und nicht in der App.

## Seiten

| Seite | Inhalt |
|---|---|
| [Hero-Bewertung](Hero-Bewertung.md) | Rangliste pro Held: Gewichte, Dämpfung, Normalisierung |
| [Kennzahlen](Kennzahlen.md) | Winrate, KDA, GPM, Durchschnitte, Form, Teamwerte |
| [Team und Spieler](Team-und-Spieler.md) | Übersicht, Spielerprofil, Trend, Partner, Duos |
| [Rangverlauf](Rangverlauf.md) | Rang-Badge, Ladder-Fortschritt, Delta |
| [Rekorde](Rekorde.md) | Bestenlisten, Serien, Match-Extreme |
| [Items](Items.md) | Käufe, Winrate, Kaufzeit, verkauft/behalten |
| [Sessions](Sessions.md) | Spielabende, Muster, Tageszeit, Wochentag |
| [Match-Suche und Match-Detail](Match-Suche-und-Match-Detail.md) | Filter, Pagination, Team-Summen |
| [Daten und Grabber](Daten-und-Grabber.md) | Schema, Watermark, History-Lücken, Konten |
| [Anzeige und Formatierung](Anzeige-und-Formatierung.md) | Rundung, Datum, Radar, Winrate-Balken |

## Grundlagen

- **Datenbasis:** Tabelle `matches` in DuckDB, eine Zeile pro
  `(match_id, account_id)`. Parquet-Zeilen aus dem Dump haben alle Spalten,
  History-Zeilen nur die in `HISTORY_COLUMNS` (Rang, Party, Items, MVP usw.
  sind dort `NULL`).
- **Team-Konten:** `data/accounts.json`; der Grabber filtert auf diese IDs.
- **Held-IDs:** `hero_id_sql()` faltet alte IDs vor jeder Auswertung:
  `21 → 58` (Kali → Vyper) und `83 → 16` (hero_testhero → Calico).
- **Rundung:** SQL rundet mit `round(x, n)` auf n Stellen, das Frontend
  formatiert mit `de-DE` (Komma als Dezimaltrenner).
- **Zeit:** `start_time` ist ein Zeitstempel mit Zeitzone; die API liefert
  `epoch(start_time)` in Sekunden. Sessions rechnen lokal in `Europe/Berlin`.
- **Quellen:** Backend `main.py`, Grabber `get_history.py`, Konten `accounts.py`,
  Frontend `frontend/src/`.
