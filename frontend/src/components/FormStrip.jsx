export default function FormStrip({ results, max = 10 }) {
  const list = (results ?? []).slice(0, max)
  if (!list.length) return <span className="form form--empty">—</span>
  return (
    <span className="form" aria-label={`Letzte ${list.length} Spiele`}>
      {list.map((won, index) => (
        <span
          key={index}
          className={`form-pip${won ? ' is-win' : ' is-loss'}`}
          title={won ? 'Sieg' : 'Niederlage'}
        />
      ))}
    </span>
  )
}
