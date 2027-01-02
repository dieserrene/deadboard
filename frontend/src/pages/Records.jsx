import { Link } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import { fmtDate, fmtDecimal, fmtDuration, fmtInt, fmtPct } from '../lib/format'

function fmtRecordValue(record, value) {
  if (value === null || value === undefined) return '—'
  if (record.unit === 'duration') return fmtDuration(value)
  if (record.unit === 'decimal') return fmtDecimal(value, 2)
  if (record.unit === 'percent') return fmtPct(value)
  return fmtInt(value)
}

function RecordEntry({ record, entry, index }) {
  const { byId } = useHeroes()
  const hero = entry.hero_id ? byId.get(entry.hero_id) : null
  return (
    <li className="record-entry">
      <span className="record-rank display">{index + 1}</span>
      <span className="record-main">
        {entry.account_id ? (
          <Link to={`/players/${entry.account_id}`} className="ledger-player">
            {entry.avatarfull ? (
              <img className="ledger-avatar" src={entry.avatarfull} alt="" loading="lazy" />
            ) : (
              <span className="ledger-avatar ledger-avatar--empty" aria-hidden="true" />
            )}
            <span className="ledger-name">{entry.personaname ?? entry.account_id}</span>
          </Link>
        ) : entry.match_id ? (
          <Link to={`/matches/${entry.match_id}`} className="record-match">
            Match {entry.match_id}
          </Link>
        ) : (
          <span className="ledger-name">—</span>
        )}
        <span className="record-meta">
          {hero ? <span className="record-hero">{hero.name}</span> : null}
          {entry.match_mode ? <span>{entry.match_mode}</span> : null}
          {entry.start_time ? <span className="num">{fmtDate(entry.start_time)}</span> : null}
          {entry.match_id && entry.account_id ? (
            <Link to={`/matches/${entry.match_id}`} className="record-match-link">
              Match
            </Link>
          ) : null}
        </span>
      </span>
      <span className="record-value display num">{fmtRecordValue(record, entry.value)}</span>
    </li>
  )
}

export default function Records() {
  const { data, error, loading } = useApi('/records')

  if (loading) return <p className="state">Lade Rekorde ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Rekorde</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const records = data?.records ?? []
  const byKey = Object.fromEntries(records.map((record) => [record.key, record]))
  const kills = byKey.kills?.entries?.[0]
  const winStreak = byKey.win_streak?.entries?.[0]
  const longest = byKey.longest_match?.entries?.[0]

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Rekorde · Team</span>
        <h1 className="page-title display">Bestenliste</h1>
        <p className="page-lede">
          Die besten Einzelleistungen, längsten Serien und extremsten Matches aller
          Team-Konten. Jede Kategorie zeigt die Top 5.
        </p>
      </header>

      <div className="stat-row">
        <StatCard label="Kategorien" value={fmtInt(records.length)} hint="Rekordlisten" />
        <StatCard
          label="Meiste Kills"
          value={kills ? fmtInt(kills.value) : '—'}
          hint={kills ? kills.personaname ?? kills.account_id : undefined}
        />
        <StatCard
          label="Längste Siegesserie"
          value={winStreak ? fmtInt(winStreak.value) : '—'}
          hint={winStreak ? winStreak.personaname ?? winStreak.account_id : undefined}
        />
        <StatCard
          label="Längstes Match"
          value={longest ? fmtDuration(longest.value) : '—'}
          hint={longest ? `Match ${longest.match_id}` : undefined}
        />
      </div>

      <div className="records-grid">
        {records.map((record) => (
          <Panel key={record.key} eyebrow="Rekord" title={record.label}>
            {record.entries?.length ? (
              <ol className="record-list">
                {record.entries.map((entry, index) => (
                  <RecordEntry
                    key={`${entry.account_id ?? 'match'}-${entry.match_id ?? index}-${index}`}
                    record={record}
                    entry={entry}
                    index={index}
                  />
                ))}
              </ol>
            ) : (
              <p className="empty">Noch keine Daten für diese Kategorie.</p>
            )}
          </Panel>
        ))}
      </div>
    </div>
  )
}
