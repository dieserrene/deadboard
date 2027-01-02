import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useApi, useHeroes } from '../api/client'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import WinrateBar from '../components/WinrateBar'
import { fmtDecimal, fmtDuration, fmtInt } from '../lib/format'

const COLUMNS = [
  { key: 'matches', label: 'Matches' },
  { key: 'purchases', label: 'Käufe' },
  { key: 'winrate', label: 'Winrate' },
  { key: 'avg_time_s', label: 'Ø Kaufzeit' },
  { key: 'median_time_s', label: 'Median' },
  { key: 'sold', label: 'Verkauft' },
  { key: 'kept', label: 'Behalten' },
  { key: 'players', label: 'Spieler' },
]

function ItemBarChart({ data, dataKey, color, formatter, domain }) {
  if (!data.length) return <p className="empty">Noch keine Daten für dieses Diagramm.</p>
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={Math.max(220, data.length * 28 + 40)}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
        >
          <CartesianGrid stroke="#2b2537" strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            domain={domain}
            tick={{ fill: '#8b8496', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#2b2537' }}
            tickFormatter={formatter}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={150}
            tick={{ fill: '#8b8496', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(200, 162, 74, 0.06)' }}
            contentStyle={{
              background: '#100e17',
              border: '1px solid #2b2537',
              color: '#ede6d6',
              fontSize: 12,
            }}
            formatter={(value) => [formatter(value), dataKey === 'winrate' ? 'Winrate' : 'Matches']}
          />
          <Bar dataKey={dataKey} fill={color} radius={[0, 2, 2, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function Items() {
  const [accountId, setAccountId] = useState('')
  const [heroId, setHeroId] = useState('')
  const [matchMode, setMatchMode] = useState('')
  const [minMatches, setMinMatches] = useState('5')
  const [sort, setSort] = useState({ key: 'matches', dir: 'desc' })

  const path = useMemo(() => {
    const params = new URLSearchParams()
    if (accountId) params.set('account_id', accountId)
    if (heroId) params.set('hero_id', heroId)
    if (matchMode) params.set('match_mode', matchMode)
    params.set('min_matches', minMatches)
    params.set('limit', '200')
    return `/items?${params.toString()}`
  }, [accountId, heroId, matchMode, minMatches])

  const { data, error, loading } = useApi(path)
  const { data: players } = useApi('/players')
  const { data: filterData } = useApi('/matches/filters')
  const { selectable } = useHeroes()

  const items = useMemo(() => data?.items ?? [], [data])

  const sorted = useMemo(() => {
    const list = [...items]
    const direction = sort.dir === 'asc' ? 1 : -1
    list.sort((a, b) => {
      const left = a[sort.key]
      const right = b[sort.key]
      if (left === null || left === undefined) return 1
      if (right === null || right === undefined) return -1
      return (left - right) * direction || (b.matches ?? 0) - (a.matches ?? 0)
    })
    return list
  }, [items, sort])

  const topByMatches = useMemo(
    () => [...items].sort((a, b) => b.matches - a.matches).slice(0, 12),
    [items],
  )
  const topByWinrate = useMemo(
    () =>
      [...items]
        .filter((item) => item.matches >= Math.max(Number(minMatches), 10))
        .sort((a, b) => (b.winrate ?? 0) - (a.winrate ?? 0) || b.matches - a.matches)
        .slice(0, 12),
    [items, minMatches],
  )

  const toggleSort = (key) =>
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' },
    )

  if (loading) return <p className="state">Lade Itemanalyse ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Item-Daten</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const bestWinrate = topByWinrate[0]
  const mostBought = topByMatches[0]

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Itemanalyse · Team</span>
        <h1 className="page-title display">Was wird gekauft?</h1>
        <p className="page-lede">
          Käufe, Winrate und Kaufzeitpunkt aller Shop-Items. „Behalten“ heißt: am
          Matchende noch im Inventar, weder verkauft noch in ein Upgrade eingegangen.
        </p>
      </header>

      <div className="stat-row">
        <StatCard label="Items" value={fmtInt(items.length)} hint="mit mindestens 1 Match" />
        <StatCard
          label="Käufe"
          value={fmtInt(data?.total_purchases)}
          hint="in den angezeigten Items"
        />
        <StatCard
          label="Beste Winrate"
          value={bestWinrate ? `${fmtDecimal(bestWinrate.winrate, 1)} %` : '—'}
          hint={
            bestWinrate
              ? `${bestWinrate.name ?? bestWinrate.item_id} (ab 10 Spielen)`
              : 'noch kein Item mit 10 Spielen'
          }
          tone={bestWinrate && bestWinrate.winrate >= 50 ? 'good' : bestWinrate ? 'bad' : undefined}
        />
        <StatCard
          label="Meistgekauft"
          value={mostBought ? fmtInt(mostBought.matches) : '—'}
          hint={mostBought ? mostBought.name ?? mostBought.item_id : undefined}
        />
      </div>

      <Panel eyebrow="Filter" title="Auswahl eingrenzen">
        <div className="filter-grid">
          <label className="filter-field">
            <span className="eyebrow">Spieler</span>
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Alle</option>
              {(players ?? []).map((player) => (
                <option key={player.account_id} value={player.account_id}>
                  {player.personaname ?? player.account_id}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Held</span>
            <select value={heroId} onChange={(event) => setHeroId(event.target.value)}>
              <option value="">Alle</option>
              {selectable.map((hero) => (
                <option key={hero.id} value={hero.id}>
                  {hero.name}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Match-Modus</span>
            <select value={matchMode} onChange={(event) => setMatchMode(event.target.value)}>
              <option value="">Alle</option>
              {(filterData?.match_modes ?? []).map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Mindestens Matches</span>
            <select value={minMatches} onChange={(event) => setMinMatches(event.target.value)}>
              {['1', '5', '10', '25', '50'].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>

      <div className="items-charts">
        <Panel eyebrow="Meistgekauft" title="Top Items nach Matches">
          <ItemBarChart
            data={topByMatches}
            dataKey="matches"
            color="rgba(200, 162, 74, 0.75)"
            formatter={(value) => fmtInt(value)}
          />
        </Panel>
        <Panel eyebrow="Winrate" title="Top Items nach Winrate">
          <ItemBarChart
            data={topByWinrate}
            dataKey="winrate"
            color="#4e8c7e"
            domain={[0, 100]}
            formatter={(value) => `${fmtDecimal(value, 1)} %`}
          />
        </Panel>
      </div>

      <Panel
        eyebrow="Item-Tabelle"
        title="Alle Items"
        actions={<span className="panel-note">Klick auf eine Spalte sortiert</span>}
      >
        {sorted.length ? (
          <div className="table-wrap">
            <table className="table table--items">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  {COLUMNS.map((column) => (
                    <th key={column.key} scope="col" className="is-num">
                      <button
                        type="button"
                        className={`sort${sort.key === column.key ? ' is-active' : ''}`}
                        onClick={() => toggleSort(column.key)}
                      >
                        {column.label}
                        <span className="sort-mark" aria-hidden="true">
                          {sort.key === column.key ? (sort.dir === 'asc' ? '▲' : '▼') : '·'}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((item) => (
                  <tr key={item.item_id}>
                    <td>
                      <span className="item-cell">
                        {item.image_webp ? (
                          <img
                            className="item-thumb"
                            src={item.image_webp}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span className="item-thumb item-thumb--empty" aria-hidden="true" />
                        )}
                        <span className="item-name">
                          {item.name ?? `Item ${item.item_id}`}
                          <span className="item-meta">
                            {item.item_tier ? `Tier ${item.item_tier}` : ''}
                            {item.cost ? ` · ${fmtInt(item.cost)}` : ''}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="is-num num">{fmtInt(item.matches)}</td>
                    <td className="is-num num">{fmtInt(item.purchases)}</td>
                    <td>
                      <WinrateBar value={item.winrate} width={90} />
                    </td>
                    <td className="is-num num">{fmtDuration(item.avg_time_s)}</td>
                    <td className="is-num num">{fmtDuration(item.median_time_s)}</td>
                    <td className="is-num num">{fmtInt(item.sold)}</td>
                    <td className="is-num num">{fmtInt(item.kept)}</td>
                    <td className="is-num num">{fmtInt(item.players)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">
            Noch keine Item-Daten. Items kommen nur aus den Parquet-Dateien;
            History-Zeilen enthalten keine Items.
          </p>
        )}
      </Panel>
    </div>
  )
}
