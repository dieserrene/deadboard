import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../api/client'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import WinrateBar from '../components/WinrateBar'
import { fmtDecimal, fmtInt } from '../lib/format'

const MIN_GAMES = 20

const SORTS = [
  { key: 'together', label: 'Meiste Spiele zusammen' },
  { key: 'winrate', label: 'Beste Winrate zusammen' },
  { key: 'opponents', label: 'Am häufigsten gegeneinander' },
]

function PairPlayer({ id, name, avatar }) {
  return (
    <Link to={`/players/${id}`} className="ledger-player">
      {avatar ? (
        <img className="ledger-avatar" src={avatar} alt="" loading="lazy" />
      ) : (
        <span className="ledger-avatar ledger-avatar--empty" aria-hidden="true" />
      )}
      <span className="ledger-name">{name ?? id}</span>
    </Link>
  )
}

function PairTable({ pairs }) {
  return (
    <div className="table-wrap">
      <table className="table table--parties">
        <thead>
          <tr>
            <th scope="col">Paar</th>
            <th scope="col" className="is-num">
              Zusammen
            </th>
            <th scope="col" className="is-num">
              Siege
            </th>
            <th scope="col">Winrate zusammen</th>
            <th scope="col" className="is-num">
              Gegeneinander
            </th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((pair) => (
            <tr key={`${pair.a_id}-${pair.b_id}`}>
              <td>
                <span className="pair">
                  <PairPlayer id={pair.a_id} name={pair.a_name} avatar={pair.a_avatar} />
                  <span className="pair-amp display">&amp;</span>
                  <PairPlayer id={pair.b_id} name={pair.b_name} avatar={pair.b_avatar} />
                </span>
              </td>
              <td className="is-num num">{fmtInt(pair.together)}</td>
              <td className="is-num num">{fmtInt(pair.wins)}</td>
              <td>
                <WinrateBar value={pair.winrate} width={90} />
              </td>
              <td className="is-num num">{fmtInt(pair.opponents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Parties() {
  const { data, error, loading } = useApi('/parties')
  const [sort, setSort] = useState('together')

  const pairs = useMemo(() => {
    const list = [...(data ?? [])]
    list.sort((a, b) => {
      if (sort === 'winrate') {
        return (b.winrate ?? -1) - (a.winrate ?? -1) || b.together - a.together
      }
      return (b[sort] ?? 0) - (a[sort] ?? 0) || (b.winrate ?? 0) - (a.winrate ?? 0)
    })
    return list
  }, [data, sort])

  if (loading) return <p className="state">Lade Duo-Statistik ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Duo-Daten</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const best = [...(data ?? [])]
    .filter((pair) => pair.together >= MIN_GAMES)
    .sort((a, b) => (b.winrate ?? 0) - (a.winrate ?? 0))[0]
  const mostPlayed = [...(data ?? [])].sort((a, b) => b.together - a.together)[0]
  const rankByWinrate = sort === 'winrate'
  const mainPairs = rankByWinrate
    ? pairs.filter((pair) => pair.together >= MIN_GAMES)
    : pairs
  const smallPairs = rankByWinrate
    ? pairs
        .filter((pair) => pair.together < MIN_GAMES)
        .sort((a, b) => b.together - a.together || (b.winrate ?? 0) - (a.winrate ?? 0))
    : []

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Duos · Team</span>
        <h1 className="page-title display">Zusammen gespielt</h1>
        <p className="page-lede">
          Welche Team-Konten zusammen auf derselben Seite stehen und wie oft sie gewinnen.
          Gleichstand im Ergebnis heißt gleiches Team, unterschiedliches Ergebnis heißt
          Gegner.
        </p>
      </header>

      <div className="stat-row">
        <StatCard label="Paare" value={fmtInt(data?.length)} hint="mit gemeinsamen Matches" />
        <StatCard
          label="Meistgespielt"
          value={mostPlayed ? fmtInt(mostPlayed.together) : '—'}
          hint={
            mostPlayed
              ? `${mostPlayed.a_name ?? mostPlayed.a_id} & ${mostPlayed.b_name ?? mostPlayed.b_id}`
              : undefined
          }
        />
        <StatCard
          label="Beste Winrate"
          value={best ? `${fmtDecimal(best.winrate, 1)} %` : '—'}
          hint={
            best
              ? `${best.a_name ?? best.a_id} & ${best.b_name ?? best.b_id} (ab ${MIN_GAMES} Spielen)`
              : `noch kein Paar mit ${MIN_GAMES} Spielen`
          }
          tone={best && best.winrate >= 50 ? 'good' : best ? 'bad' : undefined}
        />
        <StatCard
          label="Gegeneinander"
          value={fmtInt((data ?? []).reduce((sum, pair) => sum + (pair.opponents ?? 0), 0))}
          hint="Matches auf verschiedenen Seiten"
        />
      </div>

      <Panel
        eyebrow="Paare"
        title="Duo-Übersicht"
        actions={
          <label className="select select--inline">
            <span className="eyebrow">Sortierung</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              {SORTS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        {mainPairs.length ? (
          <PairTable pairs={mainPairs} />
        ) : rankByWinrate ? (
          <p className="empty">
            Noch kein Paar mit mindestens {MIN_GAMES} gemeinsamen Spielen.
          </p>
        ) : (
          <p className="empty">Noch keine gemeinsamen Matches zwischen Team-Konten.</p>
        )}
      </Panel>

      {smallPairs.length ? (
        <Panel
          eyebrow={`Unter ${MIN_GAMES} Spielen`}
          title="Zu wenige Spiele für die Winrate-Wertung"
        >
          <p className="panel-prose">
            Diese Paare haben weniger als {MIN_GAMES} gemeinsame Spiele. Ihre Winrate ist
            statistisch nicht aussagekräftig und taucht deshalb nicht in der Rangliste
            oben auf.
          </p>
          <PairTable pairs={smallPairs} />
        </Panel>
      ) : null}
    </div>
  )
}
