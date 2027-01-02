import { useEffect, useRef, useState } from 'react'
import { apiGet, apiPost, useApi, useRefresh } from '../api/client'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import { fmtDateTime, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

function fmtBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—'
  if (bytes < 1024 * 1024) return `${fmtInt(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} MB`
}

function InfoRow({ label, value, mono = false }) {
  return (
    <div className="info-row">
      <span className="eyebrow">{label}</span>
      <span className={`info-value${mono ? ' num' : ''}`}>{value ?? '—'}</span>
    </div>
  )
}

function RefreshPanel() {
  const { refresh } = useRefresh()
  const [status, setStatus] = useState(null)
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [startError, setStartError] = useState(null)
  const wasRunning = useRef(false)

  useEffect(() => {
    let active = true
    apiGet('/refresh')
      .then((value) => {
        if (active) setStatus(value)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!status?.running) return undefined
    const timer = setInterval(() => {
      apiGet('/refresh')
        .then(setStatus)
        .catch(() => {})
    }, 2000)
    return () => clearInterval(timer)
  }, [status?.running])

  useEffect(() => {
    if (wasRunning.current && status && !status.running) {
      refresh()
    }
    wasRunning.current = Boolean(status?.running)
  }, [status, refresh])

  async function start() {
    setStarting(true)
    setStartError(null)
    try {
      const result = await apiPost('/refresh')
      setStatus(result)
    } catch (error) {
      setStartError(error.message)
    } finally {
      setStarting(false)
    }
  }

  async function cancel() {
    setCancelling(true)
    setStartError(null)
    try {
      const result = await apiPost('/refresh/cancel')
      setStatus(result)
    } catch (error) {
      setStartError(error.message)
    } finally {
      setCancelling(false)
    }
  }

  const running = Boolean(status?.running)
  const busy = running || starting
  const log = status?.log ?? []
  const duration =
    status?.started_at && status?.finished_at
      ? status.finished_at - status.started_at
      : null

  return (
    <Panel
      eyebrow="Datenquelle · Grabber"
      title="Neue Matches laden"
      actions={
        <span className="refresh-actions">
          <button type="button" className="btn-primary" onClick={start} disabled={busy}>
            {busy ? 'Lädt ...' : 'Neue Matches laden'}
          </button>
          {running ? (
            <button
              type="button"
              className="btn-danger"
              onClick={cancel}
              disabled={cancelling}
            >
              {cancelling ? 'Bricht ab ...' : 'Abbrechen'}
            </button>
          ) : null}
        </span>
      }
    >
      <p className="panel-prose">
        Startet <code>get_history.py</code> im Hintergrund: neue Dateien aus dem Manifest
        werden geladen, die Match-History der Team-Konten abgefragt und bekannte Dateien
        übersprungen. Maßgeblich ist der Watermark der zuletzt verarbeiteten Datei, nicht
        die Generation — ein Generationswechsel lädt nur die neuen Delta-Dateien nach.
        Der Lauf arbeitet auf einer Kopie der Datenbank, damit die App währenddessen
        erreichbar bleibt; nach Abschluss wird die neue Datenbank übernommen und die
        Seite aktualisiert. Ein erster Lauf kann 30–45 Minuten dauern, spätere Läufe
        meist nur Sekunden bis wenige Minuten. <strong>Abbrechen</strong> beendet den
        Lauf, ohne die Live-Datenbank zu verändern.
      </p>

      {startError ? <p className="refresh-error">{startError}</p> : null}

      <div className="refresh-status">
        {running ? (
          <span className="refresh-state is-running">
            <span className="refresh-dot" aria-hidden="true" />
            Läuft seit {fmtRelative(status.started_at)}
          </span>
        ) : status?.finished_at ? (
          status.cancelled ? (
            <span className="refresh-state">
              Abgebrochen {fmtRelative(status.finished_at)}
            </span>
          ) : status.error ? (
            <span className="refresh-state is-error">{status.error}</span>
          ) : (
            <span className="refresh-state is-done">
              Fertig {fmtRelative(status.finished_at)}
              {duration !== null ? ` · Dauer ${fmtDuration(duration)}` : ''}
            </span>
          )
        ) : (
          <span className="refresh-state">Noch kein Lauf in dieser Sitzung.</span>
        )}
      </div>

      {log.length ? (
        <pre className="refresh-log" aria-label="Grabber-Ausgabe">
          {log.slice(-12).join('\n')}
        </pre>
      ) : null}
    </Panel>
  )
}

export default function Settings() {
  const { data: info, error, loading } = useApi('/info')

  if (loading) return <p className="state">Lade Programm-Infos ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Programm-Infos</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">System · Programm</span>
        <h1 className="page-title display">Einstellungen</h1>
        <p className="page-lede">
          Datenstand aktualisieren und nachlesen, wie das Dashboard aufgebaut ist.
        </p>
      </header>

      <RefreshPanel />

      <div className="stat-row">
        <StatCard label="Matches" value={fmtInt(info.matches)} hint="in der Datenbank" />
        <StatCard label="Spieler" value={fmtInt(info.players)} hint="Team-Konten" />
        <StatCard
          label="Verarbeitete Dateien"
          value={fmtInt(info.processed_files)}
          hint="aus dem Manifest"
        />
        <StatCard
          label="Datenbank"
          value={fmtBytes(info.db_size_bytes)}
          hint={info.db_exists ? info.db_path : 'fehlt'}
          tone={info.db_exists ? undefined : 'bad'}
        />
      </div>

      <div className="settings-grid">
        <Panel eyebrow="Über das Programm" title="Deadlock Team Dashboard">
          <p className="panel-prose">
            Ein selbst gehostetes Dashboard für eine feste Gruppe Deadlock-Spieler. Ein
            Grabber lädt die frei verfügbaren Match-Dumps von{' '}
            <code>data.deadlock-api.com</code>, filtert auf die Team-Konten und schreibt
            alles in eine lokale DuckDB. Das FastAPI-Backend rechnet daraus Winrates, KDA,
            GPM, Helden- und Duo-Statistiken; das React-Frontend zeigt sie als Übersicht,
            Vergleich, Heldenrangliste, Verlauf und Match-Detail. Kostenpflichtige
            API-Endpunkte werden nicht verwendet.
          </p>
          <div className="info-grid">
            <InfoRow label="Version" value={info.version} mono />
            <InfoRow label="Schema-Version" value={info.schema_version} mono />
            <InfoRow label="Python" value={info.python} mono />
            <InfoRow label="DuckDB" value={info.duckdb} mono />
            <InfoRow label="Datenbank" value={info.db_path} mono />
            <InfoRow label="Manifest" value={info.manifest_url} mono />
          </div>
        </Panel>

        <Panel eyebrow="Datenstand" title="Zeitraum">
          <div className="info-grid info-grid--single">
            <InfoRow
              label="Ältestes Match"
              value={info.first_match ? fmtDateTime(info.first_match) : '—'}
              mono
            />
            <InfoRow
              label="Neuestes Match"
              value={info.last_match ? fmtDateTime(info.last_match) : '—'}
              mono
            />
            <InfoRow
              label="Zuletzt geladen"
              value={info.last_match ? fmtRelative(info.last_match) : '—'}
            />
            <InfoRow label="Konten in Matches" value={fmtInt(info.account_count)} mono />
            <InfoRow label="Datenbankgröße" value={fmtBytes(info.db_size_bytes)} mono />
          </div>
          {info.db_error ? <p className="refresh-error">{info.db_error}</p> : null}
        </Panel>
      </div>
    </div>
  )
}
