export default function Panel({ title, eyebrow, actions, children, className = '' }) {
  return (
    <section className={`panel ${className}`.trim()}>
      {(title || eyebrow || actions) && (
        <header className="panel-head">
          <div>
            {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
            {title ? <h2 className="panel-title display">{title}</h2> : null}
          </div>
          {actions ? <div className="panel-actions">{actions}</div> : null}
        </header>
      )}
      {children}
    </section>
  )
}
