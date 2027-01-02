import { useEffect, useRef, useState } from 'react'
import { apiGet, apiPost, useApi, useRefresh } from '../api/client'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import { fmtDate, fmtDateTime, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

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

function AccountsPanel() {
  const { refresh } = useRefresh()
  const { data, loading, error } = useApi('/accounts')
  const [value, setValue] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)
  const [message, setMessage] = useState(null)

  async function submit(event) {
    event.preventDefault()
    const raw = value.trim()
    if (!raw) {
      setFormError('Bitte eine Account-ID eingeben.')
      return
    }
    setSubmitting(true)
    setFormError(null)
    setMessage(null)
    try {
      const result = await apiPost('/accounts', { account_id: raw })
      const account = result.account
      setValue('')
      setMessage(
        `${account.personaname ?? 'Konto'} (${account.account_id}) wurde hinzugefügt. ` +
          'Starte „Neue Matches laden“, damit Profil und Matches geladen werden.',
      )
      refresh()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const accounts = data?.accounts ?? []

  return (
    <Panel eyebrow="Team-Konten" title="Konten hinzufügen">
      <p className="panel-prose">
        Die Konten stehen in <code>data/accounts.json</code>. Der Grabber lädt Matches
        und Profile für alle hier eingetragenen Konten; ein neues Konto erscheint nach
        dem nächsten Lauf in der Seitenleiste.
      </p>

      <form className="account-form" onSubmit={submit}>
        <label className="filter-field account-field">
          <span className="eyebrow">Account-ID</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="z. B. 235303166"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={submitting}
          />
        </label>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Prüfe ...' : 'Konto hinzufügen'}
        </button>
      </form>

      <p className="account-help">
        Benötigt wird die <strong>32-Bit-Account-ID</strong> (SteamID3 ohne{' '}
        <code>[U:1:…]</code>), z. B. <code>235303166</code>. Auf{' '}
        <a href="https://steamid.io/" target="_blank" rel="noreferrer">
          steamid.io
        </a>{' '}
        die Profil-URL oder SteamID64 eingeben und die angezeigte Account-ID übernehmen.
        SteamID64 (<code>76561198…</code>), <code>[U:1:…]</code> und Profil-URLs werden
        hier auch direkt erkannt.
      </p>

      {formError ? <p className="refresh-error">{formError}</p> : null}
      {message ? <p className="account-success">{message}</p> : null}

      {loading ? (
        <p className="empty">Lade Konten ...</p>
      ) : error ? (
        <p className="empty">{error.message}</p>
      ) : accounts.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Konto</th>
                <th scope="col">Account-ID</th>
                <th scope="col" className="is-num">
                  Matches
                </th>
                <th scope="col">Hinzugefügt</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.account_id}>
                  <td>
                    <span className="ledger-player">
                      {account.avatarfull ? (
                        <img
                          className="ledger-avatar"
                          src={account.avatarfull}
                          alt=""
                          loading="lazy"
                        />
                      ) : (
                        <span
                          className="ledger-avatar ledger-avatar--empty"
                          aria-hidden="true"
                        />
                      )}
                      <span className="ledger-name">
                        {account.personaname ?? account.name ?? 'Unbekannt'}
                      </span>
                    </span>
                  </td>
                  <td className="num">{account.account_id}</td>
                  <td className="is-num num">{fmtInt(account.matches)}</td>
                  <td className="num">
                    {account.added_at ? fmtDate(Date.parse(account.added_at) / 1000) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">Noch keine Konten eingetragen.</p>
      )}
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

      <AccountsPanel />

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
