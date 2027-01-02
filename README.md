# deadlock

Ein selbst hostbares Dashboard für ein Deadlock-Team. Ein Python-Grabber zieht die
Match-Historie aller Team-Konten aus der Deadlock-API in eine lokale DuckDB, ein
FastAPI-Backend aggregiert sie und ein React-Frontend stellt sie mit den
[Deadlock-UI-Komponenten](https://ui.deadlock-api.com/) dar.

## Aufbau

| Teil | Datei | Aufgabe |
|---|---|---|
| Grabber | `get_history.py` | Lädt `match_player`-Vortex-Dateien, filtert auf die Team-Konten, schreibt nach DuckDB |
| Datenbank | `db.py` | `DatabaseManager` für Lese-Sessions auf `data/history.duckdb` |
| Backend | `main.py` | FastAPI, alle Aggregationen als SQL, read-only |
| Frontend | `frontend/` | React 19 + Vite, React Router, Recharts, `@deadlock-api/ui-core` |

## Voraussetzungen

- Python 3.13 mit [uv](https://docs.astral.sh/uv/)
- Node.js 20+ mit npm

## Einrichtung

```bash
cp .env.example .env
```

Die Team-Konten stehen in `data/accounts.json` und lassen sich in der App unter
**Einstellungen → Konten hinzufügen** pflegen. Benötigt wird die 32-Bit-Account-ID
(SteamID3 ohne `[U:1:…]`, z. B. `235303166`); auf <https://steamid.io/> ablesbar.
SteamID64, `[U:1:…]` und Profil-URLs werden ebenfalls erkannt. Fehlt die Datei,
legt der erste Zugriff sie aus `ACCOUNT_IDS` in `.env` an (Kommentare wie
`235303166 # rene` werden als Name übernommen). Alles Weitere steht in `.env`
kommentiert.

```bash
uv sync
uv run python get_history.py
```

Der erste Lauf verarbeitet rund 2.500 Dateien und dauert etwa 30–45 Minuten. Der
Fortschritt steht in `processed_files`, ein Abbruch ist unschädlich: der nächste
Lauf macht bei der ersten offenen Datei weiter.

Danach Backend und Frontend zusammen starten (einmalig vorher `cd frontend && npm install`):

```bash
uv run dev
```

Alternativ getrennt in zwei Terminals:

```bash
uv run uvicorn main:app --reload --port 8000
```

```bash
cd frontend
npm run dev
```

Das Frontend läuft auf <http://localhost:5173> und leitet `/api` per Vite-Proxy an
Port 8000 weiter.

## Datenquelle

Alle Match-Daten kommen aus den frei verfügbaren Vortex-Tabellen von
`data.deadlock-api.com` (das v2-Manifest liefert nur noch `.vortex`-Dateien; der
Grabber lädt dafür die DuckDB-Extension `vortex`). Der Grabber liest
`manifest.json`, nimmt nur Dateien der aktuellen Generation und überspringt
bereits verarbeitete.

Die Kostenpflichtigen Endpunkte von `api.deadlock-api.com` werden bewusst **nicht**
verwendet. Rangdaten stammen stattdessen aus den Dump-Spalten
`player_rank_initial_display_rank` und `player_rank_final_flat_progress`. Genutzt
werden dort nur die freien Asset-Endpunkte (`/v1/assets/heroes`, `/v1/assets/items`,
`/v1/assets/ranks`), die das Backend fünf Minuten lang cacht.

### Match-History als Lückenfüller

Der Dump enthält vor November 2024 nur einen Bruchteil der gespielten
Matches. Nach dem Datei-Loop ruft der Grabber deshalb pro Account
`/v1/players/{account_id}/match-history` ab und fügt nur die fehlenden
`(match_id, account_id)`-Paare ein. Die Spalte `source` sagt, woher eine Zeile
kommt: `parquet` oder `history`.

History-Zeilen haben weniger Spalten (`player_slot`, `team`, `party`,
`player_level`, `winning_team`, `average_badge*`, `ranked_*`, `mvp_rank`,
`hero_build_id`, `items.*` bleiben NULL).
`won` wird aus `match_result == player_team` abgeleitet, `match_mode` und
`game_mode` werden von Zahlen auf die Namen des Dumps abgebildet.

Taucht ein Match später doch im Dump auf, ersetzt die Dump-Zeile die
History-Zeile: `reconcile_sources()` räumt das einmal am Ende des Laufs auf,
statt in jeder Datei zu prüfen. Der Schritt ist idempotent: ein zweiter Lauf
fügt 0 Zeilen ein und ersetzt 0.

`matches` enthält pro `(match_id, account_id)` genau eine Zeile. Überlappende
base/delta/residual-Dateien werden beim Einfügen übersprungen, nicht nachträglich
gezählt.

### Schema-Versionen

`get_history.py` führt eine `meta`-Tabelle mit `schema_version`. Weicht die
gespeicherte Version von `SCHEMA_VERSION` im Skript ab, werden `matches` und
`processed_files` verworfen und neu aufgebaut. Nach einer Änderung an
`MATCH_COLUMNS` in `.env` muss die Version erhöht werden.

Verschachtelte Felder wie `items.item_id` müssen in `MATCH_COLUMNS` mit Punkt
geschrieben werden; der Grabber setzt die nötigen Anführungszeichen selbst.

Die Einstellungen heißen bewusst nicht `COLUMNS` oder `LINES`: die setzt bash auf
die Terminalgröße, und `load_dotenv` überschreibt vorhandene Umgebungsvariablen
nicht. Der Grabber prüft die Spaltenliste beim Start und bricht bei ungültigen
Namen mit einer klaren Meldung ab.

### Dump-Spalten

Der Dump hat 166 Spalten im `match_player`-Schema; aktiv geladen werden 35 laut
`MATCH_COLUMNS`. Die vollständige Gegenüberstellung mit Typ und Kommentar steht in
[`docs/dump-columns.md`](docs/dump-columns.md). Die fehlenden Spalten sind
überwiegend große Arrays (`stats.*`, `objectives.*`, `death_details.*`), die die
Datenbank stark aufblähen würden. Für den Rangverlauf wären zusätzlich
`player_rank_initial_flat_progress` und `player_rank_desired_progress_change`
interessant; sie fehlen in der aktuellen Spaltenliste, die Endpunkte fallen
entsprechend auf den Delta zum vorherigen Match zurück.

## API

| Endpunkt | Inhalt |
|---|---|
| `GET /api/health` | Status, Zeilenzahl, Schema-Version, letztes Match |
| `GET /api/players` | Teamliste mit Avatar, Rang, Spielen, Siegen |
| `GET /api/accounts` | Konfigurierte Team-Konten aus `data/accounts.json` mit Profil und Matchzahl |
| `POST /api/accounts` | Konto hinzufügen (`{"account_id": "235303166"}`); prüft die ID gegen deadlock-api |
| `GET /api/overview` | Teamvergleich: Winrate, KDA, GPM, Net Worth, Form der letzten 10 |
| `GET /api/trend` | Team-Winrate und Matchanzahl pro Monat |
| `GET /api/parties` | Duo-Statistik: Paare, gemeinsame Matches, Siege, Winrate, Gegeneinander |
| `GET /api/players/{account_id}` | Profil mit Rang, Gesamtstats, Hero-Pool, Matches, Builds |
| `GET /api/players/{account_id}/matches?limit=50` | Match-History |
| `GET /api/players/{account_id}/heroes` | Stats pro Held |
| `GET /api/players/{account_id}/builds?limit=10` | Zuletzt genutzte Builds (nur Shop-Items) |
| `GET /api/players/{account_id}/partners` | Winrate mit und ohne jeden Teamkollegen |
| `GET /api/players/{account_id}/trend` | Kumulative und rollende Winrate (letzte 20) pro Match |
| `GET /api/players/{account_id}/rank-history` | Rang, Ladder-Fortschritt und Delta pro Ranked-Match |
| `GET /api/ranks` | Aktueller Rang und Rangverlauf aller Team-Konten |
| `GET /api/records` | Rekorde: Einzelleistungen, Serien, Match-Extreme |
| `GET /api/matches` | Match-Suche mit Filtern (Spieler, Held, Modus, Ergebnis, Party, Zeitraum, Suche) |
| `GET /api/matches/filters` | Verfügbare Filterwerte für die Match-Suche |
| `GET /api/items` | Itemanalyse: Käufe, Winrate, Kaufzeit, verkauft/behalten |
| `GET /api/sessions` | Session-Analyse: Spielabende, Muster nach Sieg/Niederlage, Tageszeit |
| `GET /api/heroes` | Team-Aggregat pro Held |
| `GET /api/heroes/{hero_id}` | Rangliste der Spieler auf einem Helden |
| `GET /api/matches/{match_id}` | Match-Detail: Meta, Team-Summen, Spieler-Stats, Items mit Kaufzeit |
| `GET /api/info` | Programm- und Datenbank-Infos für die Einstellungen |
| `GET /api/refresh` | Status des letzten Grabber-Laufs (läuft, Log, Exit-Code) |
| `POST /api/refresh` | Startet den Grabber im Hintergrund (läuft schon → Status) |
| `POST /api/refresh/cancel` | Bricht einen laufenden Grabber ab; Live-DB bleibt unverändert |
| `GET /api/assets/heroes`, `GET /api/assets/ranks`, `GET /api/assets/items` | Gecachte Asset-Proxy-Calls |

Fehlt die `matches`-Tabelle, antworten die Datenendpunkte mit `503` und einem
Hinweis, den Grabber zu starten.

## Frontend

| Route | Seite |
|---|---|
| `/` | Übersicht: sortierbare Vergleichstabelle aller Konten, Winrate-Balken, Form |
| `/compare` | Zwei Spieler im direkten Vergleich, Radar plus Kennzahlen |
| `/heroes` | Alle spielbaren Helden als Raster, sortierbar |
| `/heroes/:heroId` | Rangliste „Wer spielt ihn am besten?" |
| `/parties` | Duo-Übersicht: wer mit wem spielt und wie oft gewinnt |
| `/ranks` | Rangverlauf: Fortschritt über die Zeit und aktueller Stand pro Spieler |
| `/records` | Rekorde: Bestenlisten für Einzelleistungen, Serien und Match-Extreme |
| `/matches` | Match-Suche mit Filtern und Pagination |
| `/items` | Itemanalyse: Käufe, Winrate, Kaufzeit, verkauft/behalten |
| `/sessions` | Session-Analyse: Spielabende, Muster, Tageszeit und Wochentag |
| `/players/:accountId` | Spielerprofil mit Stats, Verlauf, Rangverlauf, Hero-Pool, Duos, Match-History, Builds |
| `/matches/:matchId` | Match-Detail: Team-Summen, Vergleich, Aufstellung, Items pro Spieler |
| `/settings` | Einstellungen: neue Matches laden, Team-Konten hinzufügen, Programm- und Datenbank-Infos |

Der Button **Aktualisieren** in der Seitenleiste lädt alle API-Daten der aktuellen
Seite neu, ohne die Seite zu verlassen. Auf der Einstellungsseite startet
**Neue Matches laden** den Grabber im Hintergrund.

## Neue Matches laden

`POST /api/refresh` startet `get_history.py` als Subprozess. DuckDB sperrt die
Datenbankdatei prozessübergreifend, deshalb arbeitet der Grabber auf einer Kopie
(`history.duckdb.refresh`), während die API weiter aus der alten Datei liest. Ist
der Lauf erfolgreich, wird die Kopie atomar an die Stelle der Live-Datei gesetzt;
die nächsten Anfragen sehen die neuen Daten. Schlägt der Lauf fehl, bleibt die
alte Datenbank unverändert.

Der Status (`GET /api/refresh`) enthält `running`, Start-/Endzeit, Exit-Code,
Fehlermeldung, `cancelled` und die letzten Log-Zeilen. Die Einstellungsseite fragt
ihn alle zwei Sekunden ab, zeigt den Fortschritt an und lädt die Daten nach
Abschluss neu. Es läuft immer nur ein Grabber gleichzeitig. **Abbrechen**
(`POST /api/refresh/cancel`) beendet den Subprozess; die Kopie wird verworfen und
die Live-Datenbank bleibt unverändert.

### Inkrementell über den Watermark

Das Manifest ist nach `created_at` append-only: jede Datei hat ein `hi` (den
Watermark, bis zu dem sie Daten enthält), `delta`/`residual`-Dateien tragen ihr
Zeitfenster im Namen. Der Grabber merkt sich in `meta` den höchsten verarbeiteten
`hi` (`watermark_hi`) und lädt nur Dateien mit höherem `hi`.

Deckt die Summe der neuen `delta`/`residual`-Dateien `(watermark, watermark_hi]`
lückenlos ab, werden **alle `base`-Dateien übersprungen** — auch nach einem
Generationswechsel (`g3` → `g4`), denn die Generation ändert nur die Verpackung,
nicht die Zeitachse. Nur wenn die Abdeckung eine Lücke hat (erster Lauf mit leerer
Datenbank, oder länger offline als das Fold-Fenster), werden zusätzlich die
`base`-Dateien mit `hi > watermark` gelesen. Bestehende Datenbanken ohne
`watermark_hi` leiten den Watermark aus den Keys in `processed_files` ab (Ende des
Delta-Fensters bzw. Fold-Zeit der Base-Datei), sodass auch der erste Lauf nach
diesem Update nur die neuen Dateien lädt.

## Duo-Statistik

Die Spalte `team` ist nur bei Parquet-Zeilen gefüllt; History-Zeilen haben sie
nicht. Ob zwei Team-Konten zusammen gespielt haben, wird deshalb aus `won`
abgeleitet: gleiches Ergebnis im selben Match heißt gleiches Team,
unterschiedliches Ergebnis heißt Gegner.

`/api/parties` zählt pro Paar die gemeinsamen Matches auf derselben Seite
(`together`), die Siege (`wins`) und die Matches gegeneinander (`opponents`).
`/api/players/{account_id}/partners` stellt für jeden Teamkollegen die Winrate
zusammen der Winrate ohne ihn gegenüber.

## Verlauf

`/api/players/{account_id}/trend` liefert pro Match die kumulative Winrate und
die rollende Winrate der letzten 20 Spiele (Fensterfunktion in DuckDB).
`/api/trend` fasst die Team-Winrate nach Monat zusammen. Beide speisen die
Recharts-Diagramme auf Übersicht und Spielerprofil.

## Match-Detail

`/api/matches/{match_id}` liefert neben den Spieler-Stats die Team-Summen
(Kills, Deaths, Assists, Net Worth, Ø GPM), die Ø-Ränge beider Teams, MVP-Ränge
und die Item-Käufe mit Kauf- und Verkaufszeit. Items werden wie bei den Builds
auf Shop-Items gefiltert. Fehlt `team` (History-Zeile), wird die Seite aus
`winning_team` und `won` abgeleitet, damit auch History-Matches vollständig
angezeigt werden.

## Bewertung auf der Heldenseite

Jede Kennzahl wird innerhalb der Spieler auf 0–100 normalisiert und gewichtet
summiert: Winrate 40 %, KDA 20 %, GPM 15 %, Net Worth 10 %, Last Hits 10 %, Denies
5 %. Die Winrate wird vorher mit vier Spielen bei 50 % gedämpft.

In die Rangliste kommen nur Spieler mit mindestens `MIN_MATCHES = 5` Spielen auf dem
Helden. Wer darunter liegt, erscheint getrennt im Abschnitt „Zu wenige Spiele für
eine Bewertung" — versteckt wird niemand.

## Wiki: alle Formeln

Jede Berechnung im Projekt (Hero-Bewertung, Kennzahlen, Rangverlauf, Rekorde,
Items, Sessions, Match-Suche, Grabber, Formatierung) steht im
[GitHub-Wiki](https://github.com/dieserrene/deadboard/wiki). Einstieg:
[Home](https://github.com/dieserrene/deadboard/wiki/Home).

## Helden-IDs

Die Asset-API liefert 65 Helden, davon sind 44 spielbar (`player_selectable`). Die
übrigen sind nie erschienene Entwicklungs-Reste. Zwei davon sind Umbenennungen und
werden in `HERO_ALIASES` (Backend) und `frontend/src/lib/heroes.js` aufgelöst:

| Alt | Neu |
|---|---|
| Kali (21) | Vyper (58) |
| hero_testhero (83) | Calico (16) |

Das Frontend zeigt nur spielbare Helden. Alle übrigen Umbenennungen aus der
Neon-Prime-Zeit (Gigawatt → Seven, Familiar → Rem, Bookworm → Paige und weitere)
sind bereits über `class_name` in den Asset-Daten aufgelöst.

## Entwicklung

Die Programmversion steht nur in `pyproject.toml`; Backend und Einstellungsseite
lesen sie von dort (`/api/info`). Die Schema-Version der Datenbank in
`get_history.py` ist davon unabhängig.

```bash
uv run ruff check .
cd frontend && npm run lint && npm run build
```

### CI

`.github/workflows/ci.yml` läuft bei jedem Push auf `main` und `ai` sowie bei
Pull Requests. Zwei Jobs:

- **backend**: `uv sync --frozen`, `uv run ruff check .`, Import-Check von `main`
- **frontend**: `npm ci`, `npm run lint`, `npm run build` (Node 22)

## Hinweis

Das Frontend lädt Hero- und Item-Bilder direkt von `assets-bucket.deadlock-api.com`,
die Komponenten holen ihre Daten selbst von der Asset-API. Ohne Internetzugang
bleiben diese Bilder leer, die restlichen Statistiken funktionieren weiter.
