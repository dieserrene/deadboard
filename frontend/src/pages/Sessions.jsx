import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../api/client'
import Panel from '../components/Panel'
import TimeDistributionChart from '../components/SessionCharts'
import StatCard from '../components/StatCard'
import WinrateBar from '../components/WinrateBar'
import { fmtDate, fmtDateTime, fmtDecimal, fmtInt } from '../lib/format'

const GAPS = [
  { value: 7200, label: '2 Stunden' },
  { value: 10800, label: '3 Stunden' },
  { value: 14400, label: '4 Stunden' },
  { value: 21600, label: '6 Stunden' },
]

const PATTERN_LABELS = {
  session_start: 'Erstes Match der Session',
  after_win: 'Nach einem Sieg',
  after_loss: 'Nach einer Niederlage',
  after_two_losses: 'Nach 2 Niederlagen in Folge',
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function fmtSpan(seconds) {
  if (!seconds && seconds !== 0) return '—'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours > 0) return `${hours} h ${minutes} min`
  return `${minutes} min`
}

export default function Sessions() {
  const [gap, setGap] = useState(10800)
  const [openId, setOpenId] = useState(null)
  const { data, error, loading } = useApi(`/sessions?gap=${gap}&limit=100`)

  if (loading) return <p className="state">Lade Sessions ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Session-Daten</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const summary = data?.summary ?? {}
  const sessions = data?.sessions ?? []
  const patterns = data?.patterns ?? []
  const longest = summary.longest_session
  const best = summary.best_session

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Sessions · Team</span>
        <h1 className="page-title display">Spielabende</h1>
        <p className="page-lede">
          Matches werden zu Sessions gebündelt: Alles, was innerhalb der gewählten
          Pause nacheinander gespielt wurde, gehört zusammen. Die Muster zeigen, wie
          es nach Siegen und Niederlagen innerhalb einer Session weitergeht.
        </p>
      </header>

      <div className="stat-row stat-row--six">
        <StatCard label="Sessions" value={fmtInt(summary.sessions)} hint="gesamt" />
        <StatCard
          label="Ø Matches"
          value={summary.avg_matches === null ? '—' : fmtDecimal(summary.avg_matches, 1)}
          hint="pro Session"
        />
        <StatCard
          label="Winrate"
          value={summary.winrate === null ? '—' : `${fmtDecimal(summary.winrate, 1)} %`}
          hint={`${fmtInt(summary.player_matches)} Spieler-Matches`}
          tone={summary.winrate >= 50 ? 'good' : 'bad'}
        />
        <StatCard
          label="Längste Session"
          value={longest ? fmtSpan(longest.span_s) : '—'}
          hint={longest ? `${longest.matches} Matches · ${fmtDate(longest.start_time)}` : undefined}
        />
        <StatCard
          label="Beste Session"
          value={best ? `${fmtDecimal(best.winrate, 1)} %` : '—'}
          hint={best ? `${best.matches} Matches · ${fmtDate(best.start_time)}` : 'ab 3 Matches'}
          tone={best && best.winrate >= 50 ? 'good' : best ? 'bad' : undefined}
        />
        <StatCard
          label="Gesamtspielzeit"
          value={fmtSpan(summary.total_duration)}
          hint="Matchdauer summiert"
        />
      </div>

      <Panel
        eyebrow="Muster"
        title="Nach Sieg oder Niederlage"
        actions={
          <label className="select select--inline">
            <span className="eyebrow">Pause</span>
            <select value={gap} onChange={(event) => setGap(Number(event.target.value))}>
              {GAPS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <div className="patterns-grid">
          {patterns.map((pattern) => (
            <article key={pattern.key} className="pattern-card">
              <span className="eyebrow">{PATTERN_LABELS[pattern.key] ?? pattern.key}</span>
              <span className="pattern-value display num">
                {pattern.winrate === null ? '—' : `${fmtDecimal(pattern.winrate, 1)} %`}
              </span>
              <WinrateBar value={pattern.winrate} width={120} />
              <span className="pattern-count num">
                {fmtInt(pattern.matches)} Spieler-Matches · {fmtInt(pattern.wins)} Siege
              </span>
            </article>
          ))}
        </div>
      </Panel>

      <div className="chart-grid">
        <Panel eyebrow="Tageszeit" title="Matches nach Stunde">
          <TimeDistributionChart
            data={data?.by_hour}
            xKey="hour"
            labels={(hour) => `${hour}:00`}
          />
        </Panel>
        <Panel eyebrow="Wochentag" title="Matches nach Wochentag">
          <TimeDistributionChart data={data?.by_weekday} xKey="weekday" labels={WEEKDAYS} />
        </Panel>
      </div>

      <Panel eyebrow="Verlauf" title="Alle Sessions">
        {sessions.length ? (
          <div className="table-wrap">
            <table className="table table--sessions">
              <thead>
                <tr>
                  <th scope="col">Zeitraum</th>
                  <th scope="col" className="is-num">
                    Dauer
                  </th>
                  <th scope="col" className="is-num">
                    Matches
                  </th>
                  <th scope="col" className="is-num">
                    Spieler-Matches
                  </th>
                  <th scope="col">Winrate</th>
                  <th scope="col" className="is-num">
                    Spieler
                  </th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => {
                  const open = openId === session.session_id
                  return (
                    <Fragment key={session.session_id}>
                      <tr>
                        <td>
                          <span className="session-date num">
                            {fmtDateTime(session.start_time)}
                          </span>
                          <span className="session-end num">
                            bis {fmtDateTime(session.end_time)}
                          </span>
                        </td>
                        <td className="is-num num">{fmtSpan(session.span_s)}</td>
                        <td className="is-num num">{fmtInt(session.matches)}</td>
                        <td className="is-num num">{fmtInt(session.player_matches)}</td>
                        <td>
                          <WinrateBar value={session.winrate} width={90} />
                        </td>
                        <td className="is-num num">{fmtInt(session.players)}</td>
                        <td className="is-num">
                          <button
                            type="button"
                            className="session-expand"
                            onClick={() => setOpenId(open ? null : session.session_id)}
                            aria-expanded={open}
                          >
                            {open ? 'Schließen' : 'Details'}
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr className="session-detail-row">
                          <td colSpan={7}>
                            <div className="session-details">
                              <div className="session-detail-block">
                                <span className="eyebrow">Spieler</span>
                                <div className="session-player-list">
                                  {session.player_stats.map((stat) => (
                                    <Link
                                      key={stat.account_id}
                                      to={`/players/${stat.account_id}`}
                                      className="session-player"
                                    >
                                      {stat.avatarfull ? (
                                        <img
                                          className="ledger-avatar"
                                          src={stat.avatarfull}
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
                                        {stat.personaname ?? stat.account_id}
                                        <span className="ledger-sub num">
                                          {stat.matches} Spiele · {fmtDecimal(stat.winrate, 1)} %
                                        </span>
                                      </span>
                                    </Link>
                                  ))}
                                </div>
                              </div>
                              <div className="session-detail-block">
                                <span className="eyebrow">Matches</span>
                                <div className="session-match-links">
                                  {session.match_ids.map((matchId) => (
                                    <Link
                                      key={matchId}
                                      to={`/matches/${matchId}`}
                                      className="session-match-link num"
                                    >
                                      {matchId}
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Noch keine Matches für Sessions.</p>
        )}
      </Panel>
    </div>
  )
}
